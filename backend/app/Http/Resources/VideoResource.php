<?php

namespace App\Http\Resources;

use App\Services\CloudinaryVideoUploader;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Video */
class VideoResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'description' => $this->description,
            'location' => $this->location,
            // Entrega a derivada única de reprodução (H.264/AAC, até 1080p),
            // inclusive para vídeos antigos salvos com a transformação
            // anterior, sem limite de resolução.
            'video_url' => CloudinaryVideoUploader::playbackUrl($this->video_url),
            'thumbnail_url' => $this->thumbnail_url,
            'duration_seconds' => $this->duration_seconds,
            'visibility' => $this->visibility,
            'pinned_at' => $this->pinned_at,
            'allow_comments' => $this->allow_comments,
            'allow_downloads' => (bool) ($this->user?->allow_downloads ?? true),
            'status' => $this->status ?? 'published',
            'scheduled_at' => $this->scheduled_at,
            'allow_reuse' => (bool) $this->allow_reuse,
            'is_ai_generated' => (bool) $this->is_ai_generated,
            'age_restricted' => (bool) $this->age_restricted,
            'high_quality' => (bool) $this->high_quality,
            'view_count' => $this->view_count ?? 0,
            'shares_count' => $this->shares_count ?? 0,
            'likes_count' => $this->likes_count ?? 0,
            'liked_by_current_user' => (bool) ($this->liked_by_current_user ?? false),
            'comments_count' => $this->comments_count ?? 0,
            'favorites_count' => $this->favorites_count ?? 0,
            'favorited_by_current_user' => (bool) ($this->favorited_by_current_user ?? false),
            'author' => [
                'id' => $this->user->id,
                'name' => $this->user->name,
                'username' => $this->user->username,
                'avatar_url' => $this->user->avatar_url,
                'is_following' => $this->followingStatus($request),
            ],
            'created_at' => $this->created_at,
        ];
    }

    private function followingStatus(Request $request): bool
    {
        $viewer = $request->user('sanctum');
        if (! $viewer || $viewer->id === $this->user->id) {
            return false;
        }

        $followingIds = $request->attributes->get('following_user_ids');
        if (is_array($followingIds)) {
            return isset($followingIds[$this->user->id]);
        }

        return $viewer->following()->whereKey($this->user->id)->exists();
    }
}
