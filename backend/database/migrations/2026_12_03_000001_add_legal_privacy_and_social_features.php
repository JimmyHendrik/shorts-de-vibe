<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->date('birth_date')->nullable();
            $table->dateTime('terms_accepted_at')->nullable();
            $table->string('terms_version', 20)->nullable();
            $table->string('accepted_ip', 45)->nullable();
            $table->boolean('is_admin')->default(false);
            $table->boolean('allow_downloads')->default(true);
            $table->enum('comment_policy', ['everyone', 'followers', 'none'])->default('everyone');
            $table->json('hidden_words')->nullable();
            $table->timestamp('suspended_at')->nullable();
        });

        Schema::table('videos', function (Blueprint $table): void {
            $table->enum('status', ['published', 'draft'])->default('published')->index();
        });

        Schema::create('user_blocks', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('blocker_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('blocked_id')->constrained('users')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['blocker_id', 'blocked_id']);
            $table->index(['blocked_id', 'blocker_id']);
        });

        Schema::create('follow_requests', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('requester_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('requested_id')->constrained('users')->cascadeOnDelete();
            $table->enum('status', ['pending', 'accepted', 'rejected'])->default('pending');
            $table->timestamps();
            $table->unique(['requester_id', 'requested_id']);
            $table->index(['requested_id', 'status']);
        });

        Schema::create('messages', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('receiver_id')->constrained('users')->cascadeOnDelete();
            $table->text('body');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
            $table->index(['receiver_id', 'read_at', 'created_at']);
            $table->index(['sender_id', 'receiver_id', 'created_at']);
        });

        Schema::create('reports', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('reporter_id')->constrained('users')->cascadeOnDelete();
            $table->enum('target_type', ['video', 'comment', 'user']);
            $table->unsignedBigInteger('target_id');
            $table->string('reason', 40);
            $table->text('details')->nullable();
            $table->enum('status', ['pending', 'reviewed', 'dismissed'])->default('pending');
            $table->timestamps();
            $table->unique(['reporter_id', 'target_type', 'target_id']);
            $table->index(['status', 'created_at']);
            $table->index(['target_type', 'target_id']);
        });

        DB::table('video_reports')->orderBy('id')->chunk(500, function ($legacyReports): void {
            $rows = $legacyReports->map(fn ($report): array => [
                'reporter_id' => $report->user_id,
                'target_type' => $report->comment_id ? 'comment' : 'video',
                'target_id' => $report->comment_id ?: $report->video_id,
                'reason' => in_array($report->reason, ['spam', 'hate', 'nudity', 'violence', 'copyright', 'minor', 'other'], true)
                    ? $report->reason
                    : 'other',
                'details' => null,
                'status' => in_array($report->status, ['pending', 'review'], true)
                    ? 'pending'
                    : ($report->status === 'dismissed' ? 'dismissed' : 'reviewed'),
                'created_at' => $report->created_at,
                'updated_at' => $report->updated_at,
            ])->all();
            DB::table('reports')->insertOrIgnore($rows);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reports');
        Schema::dropIfExists('messages');
        Schema::dropIfExists('follow_requests');
        Schema::dropIfExists('user_blocks');

        Schema::table('videos', function (Blueprint $table): void {
            $table->dropIndex(['status']);
            $table->dropColumn('status');
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn([
                'birth_date',
                'terms_accepted_at',
                'terms_version',
                'accepted_ip',
                'is_admin',
                'allow_downloads',
                'comment_policy',
                'hidden_words',
                'suspended_at',
            ]);
        });
    }
};
