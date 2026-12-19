<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use App\Models\Notification;
use Illuminate\Support\Facades\DB;

class FollowController extends Controller
{
    public function indexFollowers(Request $request, User $user): JsonResponse
    {
        $this->ensureProfileVisible($request, $user);
        $blockedIds = $request->user('sanctum')
            ? DB::table('user_blocks')->where('blocker_id', $request->user('sanctum')->id)->orWhere('blocked_id', $request->user('sanctum')->id)->selectRaw('CASE WHEN blocker_id = ? THEN blocked_id ELSE blocker_id END', [$request->user('sanctum')->id])
            : null;
        return response()->json(['data' => $user->followers()->when($blockedIds, fn ($query) => $query->whereNotIn('users.id', $blockedIds))->select('users.id', 'users.name', 'users.username', 'users.avatar_url')->get()]);
    }

    public function indexFollowing(Request $request, User $user): JsonResponse
    {
        $this->ensureProfileVisible($request, $user);
        $blockedIds = $request->user('sanctum')
            ? DB::table('user_blocks')->where('blocker_id', $request->user('sanctum')->id)->orWhere('blocked_id', $request->user('sanctum')->id)->selectRaw('CASE WHEN blocker_id = ? THEN blocked_id ELSE blocker_id END', [$request->user('sanctum')->id])
            : null;
        return response()->json(['data' => $user->following()->when($blockedIds, fn ($query) => $query->whereNotIn('users.id', $blockedIds))->select('users.id', 'users.name', 'users.username', 'users.avatar_url')->get()]);
    }

    public function store(Request $request, User $user): JsonResponse
    {
        abort_if($request->user()->is($user), 422, 'Você não pode seguir a si mesmo.');
        abort_unless($user->allow_following, 403, 'Este perfil não aceita novos seguidores.');
        abort_if($request->user()->blockedUsers()->whereKey($user->id)->exists() || $request->user()->blockedByUsers()->whereKey($user->id)->exists(), 404);
        if ($request->user()->following()->whereKey($user->id)->exists()) {
            return response()->json(['data' => $this->status($request, $user, true)]);
        }
        if ($user->is_private) {
            DB::table('follow_requests')->updateOrInsert(
                ['requester_id' => $request->user()->id, 'requested_id' => $user->id],
                ['status' => 'pending', 'created_at' => now(), 'updated_at' => now()],
            );
            return response()->json(['data' => ['following' => false, 'requested' => true, 'followers_count' => $user->followers()->count()]]);
        }
        $changes = $request->user()->following()->syncWithoutDetaching([$user->id]);
        if (in_array($user->id, $changes['attached'], true)) {
            Notification::create(['user_id' => $user->id, 'actor_id' => $request->user()->id, 'type' => 'follow']);
        }

        return response()->json(['data' => $this->status($request, $user, true)]);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        $request->user()->following()->detach($user->id);
        DB::table('follow_requests')->where('requester_id', $request->user()->id)
            ->where('requested_id', $user->id)->where('status', 'pending')->delete();

        return response()->json(['data' => $this->status($request, $user, false)]);
    }

    private function status(Request $request, User $user, bool $following): array
    {
        return [
            'following' => $following,
            'followers_count' => $user->followers()->count(),
        ];
    }

    private function ensureProfileVisible(Request $request, User $user): void
    {
        $viewer = $request->user('sanctum');
        abort_if($viewer && ($viewer->blockedUsers()->whereKey($user->id)->exists() || $viewer->blockedByUsers()->whereKey($user->id)->exists()), 404);
        abort_unless(! $user->is_private || $viewer?->is($user) || $viewer?->following()->whereKey($user->id)->exists(), 404);
    }
}
