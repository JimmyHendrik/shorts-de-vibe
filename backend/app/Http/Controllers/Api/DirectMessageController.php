<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DirectMessage;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DirectMessageController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate(['user_id' => ['required', 'integer', 'exists:users,id']]);
        $viewer = $request->user();
        $other = User::findOrFail($data['user_id']);
        $this->ensureAllowed($viewer, $other);

        DirectMessage::query()
            ->where('sender_id', $other->id)
            ->where('receiver_id', $viewer->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        $messages = DirectMessage::query()
            ->where(function ($query) use ($viewer, $other): void {
                $query->where('sender_id', $viewer->id)->where('receiver_id', $other->id);
            })
            ->orWhere(function ($query) use ($viewer, $other): void {
                $query->where('sender_id', $other->id)->where('receiver_id', $viewer->id);
            })
            ->with(['sender:id,username,name,avatar_url'])
            ->oldest()->limit(200)->get();

        return response()->json(['data' => $messages]);
    }

    public function conversations(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        $blockedIds = DB::table('user_blocks')->where('blocker_id', $userId)->select('blocked_id')
            ->union(DB::table('user_blocks')->where('blocked_id', $userId)->select('blocker_id'));
        $lastMessages = DirectMessage::query()
            ->where(function ($query) use ($userId): void {
                $query->where('sender_id', $userId)->orWhere('receiver_id', $userId);
            })
            ->whereNotIn('sender_id', $blockedIds)
            ->whereNotIn('receiver_id', $blockedIds)
            ->latest('id')->limit(200)->get()
            ->unique(fn ($message) => (int) ($message->sender_id === $userId ? $message->receiver_id : $message->sender_id));

        $conversations = $lastMessages->map(function (DirectMessage $message) use ($userId): array {
            $otherId = (int) ($message->sender_id === $userId ? $message->receiver_id : $message->sender_id);
            return [
                'user' => User::query()->select('id', 'name', 'username', 'avatar_url')->find($otherId),
                'last_message' => $message->body,
                'created_at' => $message->created_at,
                'unread_count' => DirectMessage::where('sender_id', $otherId)->where('receiver_id', $userId)->whereNull('read_at')->count(),
            ];
        })->filter(fn ($row) => $row['user'] !== null)->values();

        return response()->json(['data' => $conversations]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'recipient_id' => ['required', 'integer', 'exists:users,id', 'different:sender_id'],
            'body' => ['required', 'string', 'max:2000'],
        ]);
        $sender = $request->user();
        $recipient = User::findOrFail($data['recipient_id']);
        abort_if($sender->is($recipient), 422, 'Você não pode enviar mensagens para si mesmo.');
        $this->ensureAllowed($sender, $recipient);
        $message = DirectMessage::create([
            'sender_id' => $sender->id,
            'receiver_id' => $recipient->id,
            'body' => trim($data['body']),
        ])->load('sender:id,username,name,avatar_url');

        return response()->json(['data' => ['message' => $message]], 201);
    }

    private function ensureAllowed(User $viewer, User $other): void
    {
        $blocked = DB::table('user_blocks')->where(function ($query) use ($viewer, $other): void {
            $query->where('blocker_id', $viewer->id)->where('blocked_id', $other->id);
        })->orWhere(function ($query) use ($viewer, $other): void {
            $query->where('blocker_id', $other->id)->where('blocked_id', $viewer->id);
        })->exists();
        abort_if($blocked, 404, 'Conversa indisponível.');
        abort_if($other->is_private && ! $viewer->following()->whereKey($other->id)->exists(), 404, 'Conversa indisponível.');
    }
}
