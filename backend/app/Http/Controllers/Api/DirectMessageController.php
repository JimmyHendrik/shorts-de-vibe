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
        $data = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'before_id' => ['nullable', 'integer', 'min:1'],
        ]);
        $viewer = $request->user();
        $other = User::findOrFail($data['user_id']);
        $this->ensureAllowed($viewer, $other);

        DirectMessage::query()
            ->where('sender_id', $other->id)
            ->where('receiver_id', $viewer->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        // Busca as mensagens mais recentes (antes era oldest()->limit(200),
        // e conversa com mais de 200 mensagens nunca mostrava as novas).
        // `before_id` é o cursor para carregar mensagens mais antigas.
        $messages = DirectMessage::query()
            ->where(function ($query) use ($viewer, $other): void {
                $query->where(function ($query) use ($viewer, $other): void {
                    $query->where('sender_id', $viewer->id)->where('receiver_id', $other->id);
                })->orWhere(function ($query) use ($viewer, $other): void {
                    $query->where('sender_id', $other->id)->where('receiver_id', $viewer->id);
                });
            })
            ->when(! empty($data['before_id']), fn ($query) => $query->where('id', '<', $data['before_id']))
            ->with(['sender:id,username,name,avatar_url'])
            ->latest('id')->limit(201)->get();

        $hasMore = $messages->count() > 200;
        $messages = $messages->take(200)->reverse()->values();

        return response()->json([
            'data' => $messages,
            'meta' => [
                'has_more' => $hasMore,
                'oldest_id' => $messages->first()?->id,
            ],
        ]);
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
        $this->ensureAdultMinorRule($sender, $recipient);
        $message = DirectMessage::create([
            'sender_id' => $sender->id,
            'receiver_id' => $recipient->id,
            'body' => trim($data['body']),
        ])->load('sender:id,username,name,avatar_url');

        return response()->json(['data' => ['message' => $message]], 201);
    }

    /**
     * Regra decidida pelo dono do produto: adulto não inicia DM com menor
     * de jeito nenhum. Se o menor já mandou mensagem nesta conversa, o
     * adulto pode responder. Menor com menor e adulto com adulto seguem
     * as regras normais. Idade desconhecida é tratada de forma
     * conservadora dos dois lados: quem envia sem nascimento conta como
     * adulto e quem recebe sem nascimento conta como menor (na prática o
     * gate legal já exige nascimento para usar DM).
     */
    private function ensureAdultMinorRule(User $sender, User $recipient): void
    {
        $senderCountsAsAdult = ! $sender->isMinor();
        $recipientCountsAsMinor = ! $recipient->isAdult();
        if (! $senderCountsAsAdult || ! $recipientCountsAsMinor) {
            return;
        }
        $minorStarted = DirectMessage::query()
            ->where('sender_id', $recipient->id)
            ->where('receiver_id', $sender->id)
            ->exists();
        abort_unless(
            $minorStarted,
            403,
            'Adultos não podem iniciar conversa com contas de menores de idade.',
        );
    }

    private function ensureAllowed(User $viewer, User $other): void
    {
        $blocked = DB::table('user_blocks')->where(function ($query) use ($viewer, $other): void {
            $query->where('blocker_id', $viewer->id)->where('blocked_id', $other->id);
        })->orWhere(function ($query) use ($viewer, $other): void {
            $query->where('blocker_id', $other->id)->where('blocked_id', $viewer->id);
        })->exists();
        abort_if($blocked, 404, 'Conversa indisponível.');
        if (! $other->is_private || $viewer->following()->whereKey($other->id)->exists()) {
            return;
        }
        // Conta privada que iniciou a conversa abriu o canal: quem recebeu
        // pode ler e responder mesmo sem segui-la. Sem conversa existente,
        // continua valendo a regra de só seguidor falar com conta privada.
        $conversationExists = DirectMessage::query()
            ->where(function ($query) use ($viewer, $other): void {
                $query->where('sender_id', $viewer->id)->where('receiver_id', $other->id);
            })
            ->orWhere(function ($query) use ($viewer, $other): void {
                $query->where('sender_id', $other->id)->where('receiver_id', $viewer->id);
            })
            ->exists();
        abort_unless($conversationExists, 404, 'Conversa indisponível.');
    }
}
