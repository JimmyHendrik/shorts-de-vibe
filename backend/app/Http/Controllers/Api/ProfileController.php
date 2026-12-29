<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\VideoResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Support\Facades\DB;
use App\Services\CloudinaryImageUploader;
use App\Models\Comment;
use App\Models\Favorite;
use App\Models\Video;
use App\Models\VideoLike;
use Throwable;

class ProfileController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return $this->profileResponse($request, $request->user(), true);
    }

    public function showUser(Request $request, \App\Models\User $user): JsonResponse
    {
        $viewer = $request->user('sanctum');
        // Conta suspensa some do perfil público (o dono continua vendo o seu).
        abort_if($user->suspended_at && ! $viewer?->is($user), 404);
        abort_if($viewer && ($viewer->blockedUsers()->whereKey($user->id)->exists() || $viewer->blockedByUsers()->whereKey($user->id)->exists()), 404);
        abort_unless(
            ! $user->is_private
                || $viewer?->is($user)
                || $viewer?->following()->whereKey($user->id)->exists(),
            404,
        );
        return $this->profileResponse($request, $user, false);
    }

    public function recommended(Request $request): JsonResponse
    {
        $viewer = $request->user('sanctum');
        $followingIds = $viewer?->following()->pluck('users.id')->all() ?? [];
        $hiddenIds = $viewer?->hiddenUsers()->pluck('users.id')->all() ?? [];
        $blockedIds = $viewer
            ? DB::table('user_blocks')->where('blocker_id', $viewer->id)->select('blocked_id')
                ->union(DB::table('user_blocks')->where('blocked_id', $viewer->id)->select('blocker_id'))->pluck('blocked_id')->all()
            : [];
        $followingSet = array_fill_keys(array_map('intval', $followingIds), true);
        $interestTerms = collect($viewer?->interests ?? [])
            ->map(fn ($interest) => mb_strtolower(trim((string) $interest)))
            ->filter()->unique()->values();

        $users = \App\Models\User::query()
            ->when($viewer, fn ($query) => $query->where('id', '<>', $viewer->id))
            ->whereNotIn('id', array_merge($followingIds, $hiddenIds, $blockedIds))
            ->where('is_private', false)
            ->whereNull('suspended_at')
            ->withCount(['videos', 'followers'])
            ->limit(60)
            ->get();

        $recommendations = $users->map(function ($user) use ($interestTerms): array {
            $userInterests = collect($user->interests ?? [])
                ->map(fn ($interest) => mb_strtolower(trim((string) $interest)));
            $shared = $interestTerms->intersect($userInterests)->values()->all();
            $user->setAttribute('recommendation_score', count($shared) * 10 + ($user->followers_count ?? 0) + ($user->videos_count ?? 0));
            return [
                'user' => $user,
                'shared_interests' => $shared,
            ];
        })->sortByDesc(fn ($item) => $item['user']->recommendation_score)->take(8)->values();

        return response()->json(['data' => $recommendations->map(function (array $item) use ($followingSet): array {
            $user = $item['user'];
            return [
                'id' => $user->id,
                'name' => $user->name,
                'username' => $user->username,
                'avatar_url' => $user->avatar_url,
                'videos_count' => $user->videos_count ?? 0,
                'followers_count' => $user->followers_count ?? 0,
                'is_following' => isset($followingSet[(int) $user->id]),
                'shared_interests' => $item['shared_interests'],
            ];
        })]);
    }

    private function profileResponse(Request $request, $user, bool $includePrivate): JsonResponse
    {
        $viewer = $request->user('sanctum');
        $viewerId = $viewer?->id;
        if ($viewer) {
            $request->attributes->set(
                'following_user_ids',
                $viewer->following()->pluck('users.id')->flip()->all(),
            );
            $request->attributes->set(
                'follow_requested_user_ids',
                DB::table('follow_requests')
                    ->where('requester_id', $viewer->id)
                    ->where('status', 'pending')
                    ->pluck('requested_id')->flip()->all(),
            );
        }
        $tab = $request->string('tab', 'videos')->toString();
        if (! $includePrivate) $tab = 'videos';
        $user->loadCount(['videos', 'followers', 'following']);
        $user->loadSum('videos', 'view_count');

        $videos = match ($tab) {
            'liked' => \App\Models\Video::whereHas('likes', fn ($query) => $query->where('user_id', $user->id)),
            'favorites' => \App\Models\Video::whereHas('favorites', fn ($query) => $query->where('user_id', $user->id)),
            'drafts' => $includePrivate && $viewer?->is($user)
                ? $user->videos()->where('status', 'draft')
                : $user->videos()->whereRaw('1 = 0'),
            default => $user->videos(),
        };
        if ($tab !== 'drafts') {
            $videos->visibleTo($viewer);
        }
        $videos = $videos
            ->orderByRaw('pinned_at IS NULL')
            ->latest()
            ->with('user')
            ->withCount(['likes', 'comments', 'favorites'])
            ->withExists([
                'likes as liked_by_current_user' => fn ($query) => $query->where('user_id', $viewerId),
                'favorites as favorited_by_current_user' => fn ($query) => $query->where('user_id', $viewerId),
            ])
            ->get();

        return response()->json([
            'user' => array_merge($this->userData($user, $includePrivate), [
                'is_following' => (bool) ($viewer?->following()->whereKey($user->id)->exists()),
                'follow_requested' => (bool) ($viewer && DB::table('follow_requests')
                    ->where('requester_id', $viewer->id)
                    ->where('requested_id', $user->id)->where('status', 'pending')->exists()),
            ]),
            'videos' => VideoResource::collection($videos)->resolve(),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:100'],
            'username' => ['sometimes', 'string', 'min:3', 'max:30', 'alpha_dash', Rule::unique('users', 'username')->ignore($user)],
            'bio' => ['nullable', 'string', 'max:500'],
            'avatar_url' => ['nullable', 'url', 'max:2048', $this->cloudinaryUrlRule((int) $user->id)],
            'cover_url' => ['nullable', 'url', 'max:2048', $this->cloudinaryUrlRule((int) $user->id)],
            'is_private' => ['sometimes', 'boolean'],
            'show_liked_videos' => ['sometimes', 'boolean'],
            'allow_following' => ['sometimes', 'boolean'],
            'allow_comments' => ['sometimes', 'boolean'],
            'allow_downloads' => ['sometimes', 'boolean'],
            'comment_policy' => ['sometimes', Rule::in(['everyone', 'followers', 'none'])],
            'hidden_words' => ['sometimes', 'array', 'max:100'],
            'hidden_words.*' => ['string', 'min:1', 'max:80'],
            'interests' => ['sometimes', 'array', 'max:100'],
            'interests.*' => ['string', 'max:40'],
            'onboarding_completed' => ['sometimes', 'boolean'],
        ]);

        // allow_comments (legado) e comment_policy precisam andar juntos:
        // o front envia os dois, e uma combinação contraditória
        // (allow_comments=false + policy 'everyone') reabriria comentários
        // que o usuário desativou. O desligamento explícito vence.
        if (array_key_exists('allow_comments', $data) && ! $data['allow_comments']) {
            $data['comment_policy'] = 'none';
        } elseif (array_key_exists('comment_policy', $data)) {
            $data['allow_comments'] = $data['comment_policy'] !== 'none';
        } elseif (array_key_exists('allow_comments', $data) && $data['allow_comments'] && $user->comment_policy === 'none') {
            $data['comment_policy'] = 'everyone';
        }

        $user->update($data);
        $user->loadCount(['videos', 'followers', 'following']);
        $user->loadSum('videos', 'view_count');

        return response()->json(['user' => $this->userData($user, true)]);
    }

    public function uploadImage(Request $request, CloudinaryImageUploader $uploader): JsonResponse
    {
        $data = $request->validate([
            'image' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'type' => ['required', Rule::in(['avatar', 'cover'])],
        ]);

        $user = $request->user();
        try {
            $url = $uploader->upload($data['image'], 'vibe-shorts/profiles/'.$user->id);
        } catch (Throwable $exception) {
            report($exception);
            return response()->json(['message' => 'Não foi possível enviar a imagem agora. Verifique a configuração do armazenamento e tente novamente.'], 503);
        }

        $field = $data['type'] === 'cover' ? 'cover_url' : 'avatar_url';
        $user->update([$field => $url]);
        return response()->json(['user' => $this->userData($user, true)]);
    }

    private function userData($user, bool $includePrivate): array
    {
        $videoStats = Video::query()
            ->where('user_id', $user->id)
            ->selectRaw('COALESCE(SUM(view_count), 0) AS views')
            ->selectRaw('COALESCE(SUM(shares_count), 0) AS shares')
            ->selectRaw('COALESCE(MAX(view_count), 0) AS top_video_views')
            ->first();
        $stats = [
            'likes' => VideoLike::whereHas('video', fn ($query) => $query->where('user_id', $user->id))->count(),
            'comments' => Comment::whereHas('video', fn ($query) => $query->where('user_id', $user->id))->count(),
            'favorites' => Favorite::whereHas('video', fn ($query) => $query->where('user_id', $user->id))->count(),
            'shares' => (int) ($videoStats->shares ?? 0),
            'views' => (int) ($videoStats->views ?? 0),
            'top_video_views' => (int) ($videoStats->top_video_views ?? 0),
        ];
        $stats['average_views'] = ($user->videos_count ?? 0) > 0
            ? (int) round($stats['views'] / $user->videos_count)
            : 0;

        return [
            'id' => $user->id,
            'name' => $user->name,
            'username' => $user->username,
            ...($includePrivate ? ['email' => $user->email] : []),
            'bio' => $user->bio,
            'avatar_url' => $user->avatar_url,
            'cover_url' => $user->cover_url,
            'is_private' => (bool) $user->is_private,
            'show_liked_videos' => (bool) $user->show_liked_videos,
            'allow_following' => (bool) $user->allow_following,
            'allow_comments' => (bool) $user->allow_comments,
            ...($includePrivate ? [
                'has_google' => (bool) $user->google_id,
                'has_password' => $user->hasKnownPassword(),
                'allow_downloads' => (bool) $user->allow_downloads,
                'comment_policy' => $user->comment_policy ?? 'everyone',
                'hidden_words' => $user->hidden_words ?? [],
                'birth_date' => $user->birth_date?->toDateString(),
                'terms_accepted_at' => $user->terms_accepted_at,
                'terms_version' => $user->terms_version,
            ] : []),
            'interests' => $user->interests ?? [],
            'onboarding_completed' => (bool) $user->onboarding_completed,
            'videos_count' => $user->videos_count ?? 0,
            'views_count' => $user->videos_sum_view_count ?? 0,
            'followers_count' => $user->followers_count ?? 0,
            'following_count' => $user->following_count ?? 0,
            'stats' => $stats,
        ];
    }

    private function cloudinaryUrlRule(int $userId): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail) use ($userId): void {
            if ($value === null || $value === '') {
                return;
            }

            $cloudName = (string) config('services.cloudinary.cloud_name');
            $parts = parse_url((string) $value);
            $ownerFolder = '/vibe-shorts/profiles/'.$userId.'/';

            if (
                ($parts['scheme'] ?? null) !== 'https'
                || ($parts['host'] ?? null) !== 'res.cloudinary.com'
                || $cloudName === ''
                || ! str_starts_with($parts['path'] ?? '', '/'.$cloudName.'/')
                || ! str_contains($parts['path'] ?? '', $ownerFolder)
            ) {
                $fail('A imagem deve estar hospedada na conta Cloudinary configurada.');
            }
        };
    }
}
