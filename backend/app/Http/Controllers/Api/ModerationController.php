<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Report;
use App\Models\Video;
use App\Models\Comment;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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
                    'reported_user' => $report->target_type === 'user' ? $target : ($target?->user ?? null),
                ];
            });
        return response()->json(['data' => $reports]);
    }

    public function update(Request $request, int $report): JsonResponse
    {
        $this->ensureModerator($request);
        $data = $request->validate([
            'status' => ['sometimes', 'in:reviewed,dismissed'],
            'action' => ['sometimes', 'in:ignore,remove,suspend'],
        ]);
        $genericReport = Report::find($report);
        abort_unless($genericReport, 404);
        if (($data['action'] ?? null) === 'remove') {
            match ($genericReport->target_type) {
                'video' => Video::whereKey($genericReport->target_id)->delete(),
                'comment' => Comment::whereKey($genericReport->target_id)->delete(),
                default => abort(422, 'Esta denúncia não pode remover esse tipo de conteúdo.'),
            };
        } elseif (($data['action'] ?? null) === 'suspend') {
            $targetUser = $genericReport->target_type === 'user'
                ? User::find($genericReport->target_id)
                : ($genericReport->target_type === 'video'
                    ? Video::find($genericReport->target_id)?->user
                    : Comment::find($genericReport->target_id)?->user);
            abort_unless($targetUser, 404, 'Usuário denunciado não encontrado.');
            $targetUser->update(['suspended_at' => now()]);
            $targetUser->tokens()->delete();
        }
        $genericReport->update(['status' => ($data['action'] ?? null) === 'ignore' ? 'dismissed' : ($data['status'] ?? 'reviewed')]);
        return response()->json(['data' => ['status' => $genericReport->status]]);
    }
}
