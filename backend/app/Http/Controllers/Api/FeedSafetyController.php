<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Comment;
use App\Models\DirectMessage;
use App\Models\HiddenUser;
use App\Models\HiddenVideo;
use App\Models\User;
use App\Models\Video;
use App\Models\VideoReport;
use App\Models\Report;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class FeedSafetyController extends Controller
{
    public function hideVideo(Request $request, Video $video): JsonResponse
    {
        HiddenVideo::firstOrCreate(['user_id' => $request->user()->id, 'video_id' => $video->id]);
        return response()->json(['message' => 'Vídeo ocultado do seu feed.']);
    }

    public function hideUser(Request $request, User $user): JsonResponse
    {
        abort_unless($user->id !== $request->user()->id, 422, 'Você não pode ocultar sua própria conta.');
        HiddenUser::firstOrCreate(['user_id' => $request->user()->id, 'hidden_user_id' => $user->id]);
        return response()->json(['message' => 'Os vídeos deste usuário foram ocultados.']);
    }

    public function unhideUser(Request $request, User $user): JsonResponse
    {
        HiddenUser::where('user_id', $request->user()->id)->where('hidden_user_id', $user->id)->delete();
        return response()->json(['message' => 'Os vídeos deste usuário voltarão ao seu feed.']);
    }

    public function hiddenUsers(Request $request): JsonResponse
    {
        $users = $request->user()->hiddenUsers()->select('users.id', 'users.name', 'users.username', 'users.avatar_url')->get();
        return response()->json(['data' => $users]);
    }

    public function reportVideo(Request $request, Video $video): JsonResponse
    {
        abort_unless($this->canReportVideo($request, $video), 404);
        $data = $this->validatedReport($request);
        [$report, $created] = $this->createReport($request->user(), 'video', $video->id, $data);
        $this->syncLegacyVideoReport($request->user(), $video->id, null, $data['reason']);
        $this->maybeBlockAuthor($request, (int) $video->user_id, $data);

        return response()->json(
            ['message' => 'Denúncia enviada para análise.', 'created' => $created],
            $created ? 201 : 200,
        );
    }

    public function reportComment(Request $request, Comment $comment): JsonResponse
    {
        $comment->load('video');
        abort_unless($this->canReportVideo($request, $comment->video), 404);
        abort_unless(
            (int) $comment->user_id !== (int) $request->user()->id,
            422,
            'Você não pode denunciar seu próprio comentário.',
        );

        $data = $this->validatedReport($request);
        [$report, $created] = $this->createReport($request->user(), 'comment', $comment->id, $data);
        $this->syncLegacyVideoReport($request->user(), $comment->video_id, $comment->id, $data['reason']);
        $this->maybeBlockAuthor($request, (int) $comment->user_id, $data);

        return response()->json([
            'message' => 'Denúncia enviada para análise.',
            'created' => $created,
        ], $created ? 201 : 200);
    }

    public function reportMessage(Request $request, DirectMessage $message): JsonResponse
    {
        // Só quem participa da conversa denuncia a mensagem, e nunca a
        // própria. Terceiro recebe 404 para não vazar existência.
        abort_unless(
            in_array((int) $request->user()->id, [(int) $message->sender_id, (int) $message->receiver_id], true),
            404,
        );
        abort_unless(
            (int) $message->sender_id !== (int) $request->user()->id,
            422,
            'Você não pode denunciar sua própria mensagem.',
        );

        $data = $this->validatedReport($request);
        [$report, $created] = $this->createReport($request->user(), 'message', $message->id, $data);
        $this->maybeBlockAuthor($request, (int) $message->sender_id, $data);

        return response()->json([
            'message' => 'Denúncia enviada para análise.',
            'created' => $created,
        ], $created ? 201 : 200);
    }

    public function reportUser(Request $request, User $user): JsonResponse
    {
        abort_if($user->is($request->user()), 422, 'Você não pode denunciar sua própria conta.');
        // Bloquear antes não impede denunciar: bloquear + denunciar é o
        // fluxo natural de quem foi incomodado.
        $data = $this->validatedReport($request, reasonRequired: true);
        [$report, $created] = $this->createReport($request->user(), 'user', $user->id, $data);
        $this->maybeBlockAuthor($request, (int) $user->id, $data);

        return response()->json(
            ['message' => 'Denúncia enviada para análise.', 'created' => $created],
            $created ? 201 : 200,
        );
    }

    /** @return array{reason: string, details: ?string, block_author: bool} */
    private function validatedReport(Request $request, bool $reasonRequired = false): array
    {
        $data = $request->validate([
            'reason' => [$reasonRequired ? 'required' : 'sometimes', Rule::in(['spam', 'hate', 'nudity', 'violence', 'copyright', 'minor', 'other'])],
            'details' => ['nullable', 'string', 'max:2000'],
            'block_author' => ['sometimes', 'boolean'],
        ]);

        return [
            'reason' => $data['reason'] ?? 'other',
            'details' => $data['details'] ?? null,
            'block_author' => (bool) ($data['block_author'] ?? false),
        ];
    }

    /**
     * Uma denúncia pendente por denunciante/alvo (repetir não duplica),
     * mas denúncia já encerrada (descartada/revisada) não engole uma
     * nova: ela volta para a fila como pendente.
     *
     * @return array{0: Report, 1: bool}
     */
    private function createReport(User $reporter, string $targetType, int $targetId, array $data): array
    {
        $pending = Report::query()
            ->where('reporter_id', $reporter->id)
            ->where('target_type', $targetType)
            ->where('target_id', $targetId)
            ->where('status', 'pending')
            ->first();
        if ($pending) {
            return [$pending, false];
        }

        $report = Report::create([
            'reporter_id' => $reporter->id,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'reason' => $data['reason'],
            'details' => $data['details'],
            'status' => 'pending',
        ]);

        return [$report, true];
    }

    /** Mantém a tabela legada video_reports em sincronia, inclusive reabrindo. */
    private function syncLegacyVideoReport(User $reporter, int $videoId, ?int $commentId, string $reason): void
    {
        $legacy = VideoReport::query()
            ->where('user_id', $reporter->id)
            ->when($commentId, fn ($query) => $query->where('comment_id', $commentId))
            ->when(! $commentId, fn ($query) => $query->where('video_id', $videoId)->whereNull('comment_id'))
            ->first();
        if ($legacy) {
            $legacy->update(['reason' => $reason, 'status' => 'pending']);
        } else {
            VideoReport::create([
                'user_id' => $reporter->id,
                'video_id' => $videoId,
                'comment_id' => $commentId,
                'reason' => $reason,
                'status' => 'pending',
            ]);
        }

        $pendingReports = VideoReport::query()
            ->when($commentId, fn ($query) => $query->where('comment_id', $commentId))
            ->when(! $commentId, fn ($query) => $query->where('video_id', $videoId)->whereNull('comment_id'))
            ->where('status', 'pending')
            ->count();
        if ($pendingReports >= 3) {
            VideoReport::query()
                ->when($commentId, fn ($query) => $query->where('comment_id', $commentId))
                ->when(! $commentId, fn ($query) => $query->where('video_id', $videoId)->whereNull('comment_id'))
                ->where('status', 'pending')
                ->update(['status' => 'review']);
        }
    }

    /** Bloquear + denunciar no mesmo fluxo, quando a pessoa pede. */
    private function maybeBlockAuthor(Request $request, int $authorId, array $data): void
    {
        if (! $data['block_author'] || $authorId === (int) $request->user()->id) {
            return;
        }
        DB::transaction(function () use ($request, $authorId): void {
            $request->user()->blockedUsers()->syncWithoutDetaching([$authorId]);
            DB::table('follows')->where(function ($query) use ($request, $authorId): void {
                $query->where('follower_id', $request->user()->id)->where('following_id', $authorId);
            })->orWhere(function ($query) use ($request, $authorId): void {
                $query->where('follower_id', $authorId)->where('following_id', $request->user()->id);
            })->delete();
            DB::table('follow_requests')->where(function ($query) use ($request, $authorId): void {
                $query->where('requester_id', $request->user()->id)->where('requested_id', $authorId);
            })->orWhere(function ($query) use ($request, $authorId): void {
                $query->where('requester_id', $authorId)->where('requested_id', $request->user()->id);
            })->delete();
        });
    }

    /**
     * Denunciar continua possível mesmo depois de bloquear o autor
     * (o bloqueio esconde o vídeo, mas não pode trancar a denúncia).
     */
    private function canReportVideo(Request $request, Video $video): bool
    {
        if ($video->isVisibleTo($request->user())) {
            return true;
        }

        return DB::table('user_blocks')->where(function ($query) use ($request, $video): void {
            $query->where('blocker_id', $request->user()->id)->where('blocked_id', $video->user_id);
        })->orWhere(function ($query) use ($request, $video): void {
            $query->where('blocker_id', $video->user_id)->where('blocked_id', $request->user()->id);
        })->exists();
    }

}
