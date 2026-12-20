<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Comment;
use App\Models\DirectMessage;
use App\Models\ModerationAction;
use App\Models\Report;
use App\Models\User;
use App\Models\Video;
use App\Services\CloudinaryVideoUploader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class ModerationController extends Controller
{
    private function ensureModerator(Request $request): void
    {
        $emails = collect(config('services.vibe.moderator_emails', []));
        abort_unless($request->user()->is_admin || $emails->contains(strtolower((string) $request->user()->email)), 403, 'Acesso restrito à moderação.');
    }

    public function index(Request $request): JsonResponse
    {
        $this->ensureModerator($request);
        $reports = Report::with('reporter:id,name,username')
            ->where('status', 'pending')->latest()->limit(100)->get()
            ->map(function (Report $report): array {
                $target = match ($report->target_type) {
                    'video' => Video::with('user:id,name,username')->find($report->target_id),
                    'comment' => Comment::with(['user:id,name,username', 'video:id,description'])->find($report->target_id),
                    'message' => DirectMessage::with('sender:id,name,username')->find($report->target_id),
                    'user' => User::select('id', 'name', 'username')->find($report->target_id),
                    default => null,
                };
                return [
                    'id' => $report->id,
                    'target_type' => $report->target_type,
                    'target_id' => $report->target_id,
                    'reason' => $report->reason,
                    'details' => $report->details,
                    'status' => $report->status,
                    'reporter' => $report->reporter,
                    'video' => $report->target_type === 'video' ? $target : ($report->target_type === 'comment' ? $target?->video : null),
                    'comment' => $report->target_type === 'comment' ? $target : null,
                    'message' => $report->target_type === 'message' ? $target : null,
                    'reported_user' => $report->target_type === 'user'
                        ? $target
                        : ($report->target_type === 'message' ? $target?->sender : ($target?->user ?? null)),
                ];
            });
        return response()->json(['data' => $reports]);
    }

    public function update(Request $request, int $report, CloudinaryVideoUploader $videoUploader): JsonResponse
    {
        $this->ensureModerator($request);
        $data = $request->validate([
            'status' => ['sometimes', 'in:reviewed,dismissed'],
            'action' => ['sometimes', 'in:ignore,remove,suspend'],
        ]);
        $genericReport = Report::find($report);
        abort_unless($genericReport, 404);
        abort_unless(
            $genericReport->status === 'pending',
            422,
            'Esta denúncia já foi encerrada.',
        );

        $action = $data['action'] ?? null;
        $targetUser = $this->targetUser($genericReport);

        if ($action === 'remove') {
            $this->removeTarget($genericReport, $videoUploader);
        } elseif ($action === 'suspend') {
            abort_unless($targetUser, 404, 'Usuário denunciado não encontrado.');
            $targetUser->update(['suspended_at' => now()]);
            $targetUser->tokens()->delete();
        }

        $genericReport->update(['status' => $action === 'ignore' ? 'dismissed' : ($data['status'] ?? 'reviewed')]);

        // Trilha de auditoria mínima: quem fez, o quê, quando.
        ModerationAction::create([
            'moderator_id' => $request->user()->id,
            'report_id' => $genericReport->id,
            'action' => $action ?? ('status_'.$genericReport->status),
            'target_type' => $genericReport->target_type,
            'target_id' => $genericReport->target_id,
            'target_user_id' => $targetUser?->id,
            'details' => [
                'report_status' => $genericReport->status,
                'reason' => $genericReport->reason,
            ],
        ]);

        return response()->json(['data' => ['status' => $genericReport->status]]);
    }

    private function targetUser(Report $report): ?User
    {
        return match ($report->target_type) {
            'user' => User::find($report->target_id),
            'video' => Video::find($report->target_id)?->user,
            'comment' => Comment::find($report->target_id)?->user,
            'message' => DirectMessage::find($report->target_id)?->sender,
            default => null,
        };
    }

    private function removeTarget(Report $report, CloudinaryVideoUploader $videoUploader): void
    {
        if ($report->target_type === 'video') {
            $video = Video::find($report->target_id);
            if ($video?->cloudinary_public_id) {
                try {
                    // Remover apaga também do Cloudinary: sem isso o arquivo
                    // continua acessível na URL já distribuída. Se a
                    // exclusão remota falhar, nada é apagado e a denúncia
                    // continua pendente para tentar de novo.
                    $videoUploader->delete($video->cloudinary_public_id);
                } catch (Throwable $exception) {
                    report($exception);
                    abort(503, 'Não foi possível remover o arquivo do vídeo agora. A denúncia continua pendente.');
                }
            }
            $video?->delete();
            return;
        }

        match ($report->target_type) {
            'comment' => Comment::whereKey($report->target_id)->delete(),
            'message' => DirectMessage::whereKey($report->target_id)->delete(),
            default => abort(422, 'Esta denúncia não pode remover esse tipo de conteúdo.'),
        };
    }
}
