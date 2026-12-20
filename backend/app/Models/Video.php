<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

#[Fillable([
    'description',
    'location',
    'video_url',
    'thumbnail_url',
    'cloudinary_public_id',
    'duration_seconds',
    'visibility',
    'allow_comments',
    'scheduled_at',
    'allow_reuse',
    'is_ai_generated',
    'age_restricted',
    'high_quality',
    'shares_count',
    'pinned_at',
    'status',
])]
class Video extends Model
{
    protected function casts(): array
    {
        return [
            'allow_comments' => 'boolean',
            'duration_seconds' => 'integer',
            'view_count' => 'integer',
            'shares_count' => 'integer',
            'pinned_at' => 'datetime',
            'scheduled_at' => 'datetime',
            'allow_reuse' => 'boolean',
            'is_ai_generated' => 'boolean',
            'age_restricted' => 'boolean',
            'high_quality' => 'boolean',
        ];
    }

    public function scopeVisibleTo(Builder $query, ?User $viewer): Builder
    {
        return $query->where('videos.status', 'published')->where(function (Builder $query) use ($viewer): void {
            $query->where(function (Builder $query) use ($viewer): void {
                $query->whereHas('user', function (Builder $users) use ($viewer): void {
                    $users->where('is_private', false);
                    if ($viewer) {
                        $users->orWhere(function (Builder $private) use ($viewer): void {
                            $private->where('is_private', true)
                                ->whereIn('users.id', $viewer->following()->select('users.id'));
                        });
                    }
                })
                    ->where(function (Builder $query) use ($viewer): void {
                        $query->where('videos.visibility', 'public');

                        if ($viewer) {
                            $query->orWhere(function (Builder $query) use ($viewer): void {
                                $query->where('videos.visibility', 'followers')
                                    ->whereIn('videos.user_id', $viewer->following()->select('users.id'));
                            });
                        }
                    });
            });

            if ($viewer) {
                $query->orWhere('videos.user_id', $viewer->id);
            }
        })->where(function (Builder $query) use ($viewer): void {
            $query->whereNull('videos.scheduled_at')
                ->orWhere('videos.scheduled_at', '<=', now());

            if ($viewer) {
                $query->orWhere('videos.user_id', $viewer->id);
            }
        })->where(function (Builder $query) use ($viewer): void {
            // Autor suspenso some para todo mundo, exceto para si mesmo.
            $query->whereHas('user', fn (Builder $users) => $users->whereNull('users.suspended_at'));
            if ($viewer) {
                $query->orWhere('videos.user_id', $viewer->id);
            }
        })->where(function (Builder $query) use ($viewer): void {
            // Vídeo restrito por idade só para adulto com idade conhecida
            // (anônimo, menor e conta sem nascimento ficam de fora),
            // exceto o próprio dono.
            $query->where('videos.age_restricted', false);
            if ($viewer?->isAdult()) {
                $query->orWhere('videos.age_restricted', true);
            }
            if ($viewer) {
                $query->orWhere('videos.user_id', $viewer->id);
            }
        })->when($viewer, function (Builder $query) use ($viewer): void {
            $query->whereNotIn('videos.user_id', function ($blocked) use ($viewer): void {
                $blocked->select('blocked_id')->from('user_blocks')->where('blocker_id', $viewer->id)
                    ->union(DB::table('user_blocks')->select('blocker_id')->where('blocked_id', $viewer->id));
            });
        });
    }

    public function isVisibleTo(?User $viewer): bool
    {
        if ($viewer && (int) $this->user_id === (int) $viewer->id) {
            return true;
        }
        if ($viewer && DB::table('user_blocks')->where(function ($query) use ($viewer): void {
            $query->where('blocker_id', $viewer->id)->where('blocked_id', $this->user_id);
        })->orWhere(function ($query) use ($viewer): void {
            $query->where('blocker_id', $this->user_id)->where('blocked_id', $viewer->id);
        })->exists()) {
            return false;
        }

        if ($this->user?->suspended_at) {
            return false;
        }

        if ($this->age_restricted && ! $viewer?->isAdult()) {
            return false;
        }

        if ($this->user?->is_private && (! $viewer || ! $viewer->following()->whereKey($this->user_id)->exists())) {
            return false;
        }

        if (($this->status ?? 'published') !== 'published' || $this->scheduled_at?->isFuture()) {
            return false;
        }

        if ($this->visibility === 'public') {
            return true;
        }

        if (! $viewer || $this->visibility !== 'followers') {
            return false;
        }

        return $viewer->following()->whereKey($this->user_id)->exists();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function comments(): HasMany
    {
        return $this->hasMany(Comment::class);
    }

    public function likes(): HasMany
    {
        return $this->hasMany(VideoLike::class);
    }

    public function favorites(): HasMany
    {
        return $this->hasMany(Favorite::class);
    }
}
