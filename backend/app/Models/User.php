<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Laravel\Sanctum\HasApiTokens;
use Illuminate\Database\Eloquent\Relations\HasMany as EloquentHasMany;

#[Fillable(['name', 'username', 'email', 'google_id', 'password', 'password_set_at', 'bio', 'avatar_url', 'cover_url', 'is_private', 'show_liked_videos', 'allow_following', 'allow_comments', 'interests', 'onboarding_completed', 'birth_date', 'terms_accepted_at', 'terms_version', 'accepted_ip', 'is_admin', 'allow_downloads', 'comment_policy', 'hidden_words', 'suspended_at'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_private' => 'boolean',
            'show_liked_videos' => 'boolean',
            'allow_following' => 'boolean',
            'allow_comments' => 'boolean',
            'interests' => 'array',
            'onboarding_completed' => 'boolean',
            'birth_date' => 'date',
            'terms_accepted_at' => 'datetime',
            'is_admin' => 'boolean',
            'allow_downloads' => 'boolean',
            'hidden_words' => 'array',
            'suspended_at' => 'datetime',
            'password_set_at' => 'datetime',
        ];
    }

    /** Senha conhecida definida pela pessoa (conta só-Google nasce sem). */
    public function hasKnownPassword(): bool
    {
        return $this->password_set_at !== null;
    }

    /** Idade em anos completos, ou null sem data de nascimento conhecida. */
    public function age(): ?int
    {
        return $this->birth_date?->age;
    }

    public function isAdult(): bool
    {
        return $this->age() !== null && $this->age() >= 18;
    }

    public function isMinor(): bool
    {
        return $this->age() !== null && $this->age() < 18;
    }

    public function videos(): HasMany
    {
        return $this->hasMany(Video::class);
    }

    public function comments(): HasMany
    {
        return $this->hasMany(Comment::class);
    }

    public function videoLikes(): HasMany
    {
        return $this->hasMany(VideoLike::class);
    }

    public function favorites(): HasMany
    {
        return $this->hasMany(Favorite::class);
    }

    public function playlists(): HasMany
    {
        return $this->hasMany(Playlist::class);
    }

    public function following(): BelongsToMany
    {
        return $this->belongsToMany(self::class, 'follows', 'follower_id', 'following_id')
            ->withTimestamps();
    }

    public function followers(): BelongsToMany
    {
        return $this->belongsToMany(self::class, 'follows', 'following_id', 'follower_id')
            ->withTimestamps();
    }

    public function hiddenUsers(): BelongsToMany
    {
        return $this->belongsToMany(self::class, 'hidden_users', 'user_id', 'hidden_user_id')->withTimestamps();
    }

    public function notifications(): EloquentHasMany
    {
        return $this->hasMany(Notification::class);
    }

    public function blockedUsers(): BelongsToMany
    {
        return $this->belongsToMany(self::class, 'user_blocks', 'blocker_id', 'blocked_id')->withTimestamps();
    }

    public function blockedByUsers(): BelongsToMany
    {
        return $this->belongsToMany(self::class, 'user_blocks', 'blocked_id', 'blocker_id')->withTimestamps();
    }
}
