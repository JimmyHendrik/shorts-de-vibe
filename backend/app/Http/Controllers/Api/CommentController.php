<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\CommentResource;
use App\Models\Comment;
use App\Models\Video;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use App\Models\Notification;
use App\Models\User;
use App\Support\LikePattern;
use Illuminate\Validation\ValidationException;

class CommentController extends Controller
{
    public function index(Request $request, Video $video): AnonymousResourceCollection
    {
        $this->ensureVideoVisibleTo($request, $video);
        $this->ensureCommentsReadable($video);

        $perPage = min(max($request->integer('per_page', 20), 1), 50);
        $comments = $video->comments()
            ->whereNull('parent_id')
            ->when($request->user('sanctum'), function ($comments, $viewer): void {
                $comments->whereDoesntHave('user', fn ($query) => $query->whereIn('id', function ($blocked) use ($viewer): void {
                    $blocked->select('blocked_id')->from('user_blocks')->where('blocker_id', $viewer->id)
                        ->union(DB::table('user_blocks')->select('blocker_id')->where('blocked_id', $viewer->id));
                }));
            })
            ->when($video->user->hidden_words, fn ($query) => $this->excludeHiddenWords($query, $video->user->hidden_words))
            ->with('user')
            ->withCount(['replies' => fn ($query) => $this->excludeHiddenWords($query, $video->user->hidden_words)])
            ->orderByDesc('pinned_at')
            ->latest()
            ->cursorPaginate($perPage);

        return CommentResource::collection($comments)->withQuery(['per_page' => $perPage]);
    }

    public function replies(Request $request, Comment $comment): AnonymousResourceCollection
    {
        $comment->load('video');
        $this->ensureVideoVisibleTo($request, $comment->video);
        // Mesma regra da listagem principal: policy 'none' (ou comentários
        // desligados no vídeo) fecha também as respostas. 'followers' só
        // restringe quem escreve, não quem lê.
        $this->ensureCommentsReadable($comment->video);

        return CommentResource::collection(
            $comment->replies()
                ->when($comment->video->user->hidden_words, fn ($query) => $this->excludeHiddenWords($query, $comment->video->user->hidden_words))
                ->whereDoesntHave('user', function ($query) use ($request): void {
                    $viewerId = $request->user('sanctum')?->id;
                    if ($viewerId) {
                        $query->whereIn('id', function ($blocked) use ($viewerId): void {
                            $blocked->select('blocked_id')->from('user_blocks')->where('blocker_id', $viewerId)
                                ->union(DB::table('user_blocks')->select('blocker_id')->where('blocked_id', $viewerId));
                        });
                    } else {
                        $query->whereRaw('1 = 0');
                    }
                })
                ->with('user')->latest()->limit(50)->get(),
        );
    }

    public function store(Request $request, Video $video): JsonResponse
    {
        $this->ensureVideoVisibleTo($request, $video);
        $creator = $video->user;
        $policy = $this->commentPolicy($creator);
        // 'none' (ou comentários desligados no vídeo) vale para todos,
        // inclusive o criador: como a leitura também fecha nesse caso, um
        // comentário do dono nasceria invisível. Já em 'followers' o
        // criador sempre pode comentar no próprio vídeo.
        abort_unless($video->allow_comments && $policy !== 'none', 403, 'Comentários estão desativados para este vídeo.');
        if ($policy === 'followers' && $request->user()->id !== $creator->id) {
            abort_unless($request->user()->following()->whereKey($creator->id)->exists(), 403, 'Somente seguidores podem comentar neste perfil.');
        }

        $data = $request->validate([
            'body' => ['required', 'string', 'max:1000'],
            'parent_id' => ['nullable', 'integer', Rule::exists('comments', 'id')],
        ]);

        $data['body'] = $this->validateCommentBody($data['body']);
        if (isset($data['parent_id'])) {
            abort_unless(
                $video->comments()->whereKey($data['parent_id'])->exists(),
                422,
                'O comentário respondido não pertence a este vídeo.',
            );
        }

        $comment = new Comment([
            'body' => $data['body'],
            'parent_id' => $data['parent_id'] ?? null,
        ]);
        $comment->user()->associate($request->user());
        $video->comments()->save($comment);

        // Comentário que cai nas hidden_words do criador fica invisível na
        // listagem; notificar (criador ou mencionados) só apontaria para um
        // comentário que ninguém consegue ver.
        $isHidden = $this->matchesHiddenWords($comment->body, $creator->hidden_words);

        if (! $isHidden && $video->user_id !== $request->user()->id) {
            Notification::create(['user_id' => $video->user_id, 'actor_id' => $request->user()->id, 'video_id' => $video->id, 'type' => $comment->parent_id ? 'reply' : 'comment']);
        }

        preg_match_all('/(?<![\p{L}\p{N}_])@([A-Za-z0-9_]+)/u', $comment->body, $matches);
        $mentionedUsers = $isHidden
            ? collect()
            : User::whereIn('username', array_unique($matches[1] ?? []))->get();
        foreach ($mentionedUsers as $mentionedUser) {
            if ($mentionedUser->id === $request->user()->id || $mentionedUser->id === $video->user_id) continue;
            Notification::create([
                'user_id' => $mentionedUser->id,
                'actor_id' => $request->user()->id,
                'video_id' => $video->id,
                'type' => 'mention',
            ]);
        }

        $comment->load('user')->loadCount('replies');

        return (new CommentResource($comment))->response()->setStatusCode(201);
    }

    public function togglePin(Request $request, Comment $comment): CommentResource
    {
        $pinnedComment = DB::transaction(function () use ($request, $comment): Comment {
            $video = Video::query()
                ->whereKey($comment->video_id)
                ->lockForUpdate()
                ->firstOrFail();
            abort_unless(
                (int) $video->user_id === (int) $request->user()->id,
                403,
                'Somente o autor do vídeo pode fixar comentários.',
            );

            $lockedComment = Comment::query()
                ->whereKey($comment->id)
                ->lockForUpdate()
                ->firstOrFail();
            abort_unless($lockedComment->parent_id === null, 422, 'Somente comentários principais podem ser fixados.');

            if ($lockedComment->pinned_at !== null) {
                $lockedComment->update(['pinned_at' => null]);
            } else {
                $video->comments()->whereNotNull('pinned_at')->update(['pinned_at' => null]);
                $lockedComment->update(['pinned_at' => now()]);
            }

            return $lockedComment->load('user')->loadCount('replies');
        });

        return new CommentResource($pinnedComment);
    }

    public function update(Request $request, Comment $comment): CommentResource
    {
        $comment->load('video');
        $this->ensureVideoVisibleTo($request, $comment->video);
        abort_unless(
            $comment->user_id === $request->user()->id,
            403,
            'Você só pode editar seus próprios comentários.',
        );

        $data = $request->validate([
            'body' => ['required', 'string', 'max:1000'],
        ]);

        $body = $this->validateCommentBody($data['body']);
        $comment->update(['body' => $body]);
        $comment->load('user')->loadCount('replies');

        return new CommentResource($comment);
    }

    public function destroy(Request $request, Comment $comment): JsonResponse
    {
        $comment->load('video');
        $this->ensureVideoVisibleTo($request, $comment->video);
        abort_unless(
            $comment->user_id === $request->user()->id
                || $comment->video->user_id === $request->user()->id,
            403,
            'Você só pode excluir seus comentários ou comentários dos seus vídeos.',
        );

        $comment->delete();

        return response()->json(null, 204);
    }

    private function ensureVideoVisibleTo(Request $request, Video $video): void
    {
        abort_unless($video->isVisibleTo($request->user('sanctum')), 404);
    }

    private function commentPolicy(User $creator): string
    {
        return $creator->comment_policy ?? ($creator->allow_comments ? 'everyone' : 'none');
    }

    private function ensureCommentsReadable(Video $video): void
    {
        abort_unless(
            $video->allow_comments && $this->commentPolicy($video->user) !== 'none',
            403,
            'Comentários estão desativados para este vídeo.',
        );
    }

    /** @param  array<int, string>|null  $hiddenWords */
    private function excludeHiddenWords($query, ?array $hiddenWords): void
    {
        foreach ($hiddenWords ?? [] as $word) {
            $word = trim((string) $word);
            if ($word === '') {
                continue;
            }
            $query->whereRaw("body not like ? escape '!'", [LikePattern::contains($word)]);
        }
    }

    /** @param  array<int, string>|null  $hiddenWords */
    private function matchesHiddenWords(string $body, ?array $hiddenWords): bool
    {
        foreach ($hiddenWords ?? [] as $word) {
            $word = trim((string) $word);
            if ($word !== '' && mb_stripos($body, $word) !== false) {
                return true;
            }
        }

        return false;
    }

    private function validateCommentBody(string $body): string
    {
        $body = trim($body);
        $linkCount = preg_match_all('/https?:\/\/|www\./i', $body);

        if ($body === '' || $linkCount > 2 || preg_match('/(.)\1{8,}/u', $body) || substr_count($body, '@') > 10) {
            throw ValidationException::withMessages([
                'body' => $body === ''
                    ? 'O comentário não pode ficar vazio.'
                    : 'Este comentário parece spam. Revise o texto e tente novamente.',
            ]);
        }

        return $body;
    }
}
