<?php

namespace Tests\Feature\Api;

use App\Models\DirectMessage;
use App\Models\ModerationAction;
use App\Models\Report;
use App\Models\User;
use App\Models\Video;
use App\Services\CloudinaryVideoUploader;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Mockery;
use RuntimeException;
use Tests\TestCase;

class MinorProtectionModerationTest extends TestCase
{
    use RefreshDatabase;

    private function adult(array $attributes = []): User
    {
        return User::factory()->create(array_merge([
            'birth_date' => now()->subYears(25)->toDateString(),
        ], $attributes));
    }

    private function minor(array $attributes = []): User
    {
        return User::factory()->create(array_merge([
            'birth_date' => now()->subYears(15)->toDateString(),
        ], $attributes));
    }

    private function makeVideo(User $creator, array $attributes = []): Video
    {
        $unique = uniqid();

        return $creator->videos()->create(array_merge([
            'video_url' => "https://res.cloudinary.com/test/video/upload/v1/vibe-shorts/videos/{$unique}/video.mp4",
            'cloudinary_public_id' => "vibe-shorts/videos/{$unique}/video",
            'visibility' => 'public',
            'description' => 'video de teste '.$unique,
        ], $attributes));
    }

    public function test_adult_cannot_start_dm_with_minor_but_can_reply_if_minor_started(): void
    {
        $adult = $this->adult();
        $minor = $this->minor();

        $this->actingAs($adult, 'sanctum')
            ->postJson('/api/messages', ['recipient_id' => $minor->id, 'body' => 'Oi'])
            ->assertForbidden()
            ->assertJsonPath('message', 'Adultos não podem iniciar conversa com contas de menores de idade.');
        $this->assertDatabaseCount('messages', 0);

        // Menor inicia: adulto pode responder naquela conversa.
        $this->actingAs($minor, 'sanctum')
            ->postJson('/api/messages', ['recipient_id' => $adult->id, 'body' => 'Oi, vi seu vídeo'])
            ->assertCreated();
        $this->actingAs($adult, 'sanctum')
            ->postJson('/api/messages', ['recipient_id' => $minor->id, 'body' => 'Obrigado!'])
            ->assertCreated();

        // Mas continua sem poder iniciar com outro menor.
        $otherMinor = $this->minor();
        $this->actingAs($adult, 'sanctum')
            ->postJson('/api/messages', ['recipient_id' => $otherMinor->id, 'body' => 'Oi'])
            ->assertForbidden();
    }

    public function test_minor_to_minor_and_adult_to_adult_dm_still_work(): void
    {
        $minorA = $this->minor();
        $minorB = $this->minor();
        $adultA = $this->adult();
        $adultB = $this->adult();

        $this->actingAs($minorA, 'sanctum')
            ->postJson('/api/messages', ['recipient_id' => $minorB->id, 'body' => 'Oi'])
            ->assertCreated();
        $this->actingAs($adultA, 'sanctum')
            ->postJson('/api/messages', ['recipient_id' => $adultB->id, 'body' => 'Oi'])
            ->assertCreated();
        // Menor pode iniciar com adulto.
        $this->actingAs($minorA, 'sanctum')
            ->postJson('/api/messages', ['recipient_id' => $adultA->id, 'body' => 'Oi'])
            ->assertCreated();
    }

    public function test_adult_cannot_start_dm_with_account_without_birth_date(): void
    {
        $adult = $this->adult();
        $unknown = User::factory()->create(['birth_date' => null]);

        $this->actingAs($adult, 'sanctum')
            ->postJson('/api/messages', ['recipient_id' => $unknown->id, 'body' => 'Oi'])
            ->assertForbidden();
    }

    public function test_age_restricted_video_is_hidden_from_minor_and_anonymous(): void
    {
        $creator = $this->adult();
        $restricted = $this->makeVideo($creator, ['age_restricted' => true, 'description' => 'conteudo restrito unico']);
        $normal = $this->makeVideo($creator, ['description' => 'conteudo normal unico']);
        $minor = $this->minor();
        $adult = $this->adult();

        $feedIds = collect($this->actingAs($minor, 'sanctum')->getJson('/api/videos')->assertOk()->json('data'))->pluck('id');
        $this->assertNotContains($restricted->id, $feedIds);
        $this->assertContains($normal->id, $feedIds);

        $searchIds = collect($this->actingAs($minor, 'sanctum')
            ->getJson('/api/videos?search='.urlencode('conteudo restrito unico'))->assertOk()->json('data'))->pluck('id');
        $this->assertNotContains($restricted->id, $searchIds);

        $this->actingAs($minor, 'sanctum')->getJson("/api/videos/{$restricted->id}")->assertNotFound();
        $this->getJson("/api/videos/{$restricted->id}")->assertNotFound();
        $this->get("/share/videos/{$restricted->id}")->assertNotFound();

        $profileVideoIds = collect($this->actingAs($minor, 'sanctum')
            ->getJson("/api/users/{$creator->id}")->assertOk()->json('videos'))->pluck('id');
        $this->assertNotContains($restricted->id, $profileVideoIds);

        // Adulto com idade conhecida vê normalmente.
        $this->actingAs($adult, 'sanctum')->getJson("/api/videos/{$restricted->id}")->assertOk();
        $adultFeedIds = collect($this->actingAs($adult, 'sanctum')->getJson('/api/videos')->assertOk()->json('data'))->pluck('id');
        $this->assertContains($restricted->id, $adultFeedIds);
    }

    public function test_suspended_author_disappears_from_feed_profile_share_and_recommended(): void
    {
        $suspended = $this->adult(['suspended_at' => now()]);
        $video = $this->makeVideo($suspended);
        $viewer = $this->adult();

        $feedIds = collect($this->actingAs($viewer, 'sanctum')->getJson('/api/videos')->assertOk()->json('data'))->pluck('id');
        $this->assertNotContains($video->id, $feedIds);
        $this->actingAs($viewer, 'sanctum')->getJson("/api/videos/{$video->id}")->assertNotFound();
        $this->actingAs($viewer, 'sanctum')->getJson("/api/users/{$suspended->id}")->assertNotFound();
        $this->get("/share/videos/{$video->id}")->assertNotFound();

        $recommendedIds = collect($this->actingAs($viewer, 'sanctum')
            ->getJson('/api/users/recommended')->assertOk()->json('data'))->pluck('id');
        $this->assertNotContains($suspended->id, $recommendedIds);
    }

    public function test_message_can_be_reported_by_participant_and_enters_moderation_queue(): void
    {
        $sender = $this->adult();
        $receiver = $this->adult();
        $thirdParty = $this->adult();
        $moderator = $this->adult(['is_admin' => true]);
        $message = DirectMessage::create([
            'sender_id' => $sender->id,
            'receiver_id' => $receiver->id,
            'body' => 'mensagem ofensiva',
        ]);

        $this->actingAs($thirdParty, 'sanctum')
            ->postJson("/api/messages/{$message->id}/report", ['reason' => 'hate'])
            ->assertNotFound();
        $this->actingAs($sender, 'sanctum')
            ->postJson("/api/messages/{$message->id}/report", ['reason' => 'hate'])
            ->assertUnprocessable();

        $this->actingAs($receiver, 'sanctum')
            ->postJson("/api/messages/{$message->id}/report", ['reason' => 'hate', 'details' => 'me ofendeu'])
            ->assertCreated();
        $this->assertDatabaseHas('reports', [
            'reporter_id' => $receiver->id,
            'target_type' => 'message',
            'target_id' => $message->id,
            'status' => 'pending',
        ]);

        $queue = $this->actingAs($moderator, 'sanctum')->getJson('/api/moderation/reports')->assertOk()->json('data');
        $this->assertSame('message', $queue[0]['target_type']);
        $this->assertSame('mensagem ofensiva', $queue[0]['message']['body']);
        $this->assertSame($sender->id, $queue[0]['reported_user']['id']);
    }

    public function test_moderation_remove_message_deletes_it_and_writes_audit(): void
    {
        $sender = $this->adult();
        $receiver = $this->adult();
        $moderator = $this->adult(['is_admin' => true]);
        $message = DirectMessage::create([
            'sender_id' => $sender->id,
            'receiver_id' => $receiver->id,
            'body' => 'apaga isso',
        ]);
        $report = Report::create([
            'reporter_id' => $receiver->id,
            'target_type' => 'message',
            'target_id' => $message->id,
            'reason' => 'hate',
            'status' => 'pending',
        ]);

        $this->actingAs($moderator, 'sanctum')
            ->patchJson("/api/moderation/reports/{$report->id}", ['action' => 'remove'])
            ->assertOk();

        $this->assertDatabaseMissing('messages', ['id' => $message->id]);
        $this->assertSame('reviewed', $report->fresh()->status);
        $this->assertDatabaseHas('moderation_actions', [
            'moderator_id' => $moderator->id,
            'report_id' => $report->id,
            'action' => 'remove',
            'target_type' => 'message',
            'target_id' => $message->id,
            'target_user_id' => $sender->id,
        ]);
    }

    public function test_moderation_remove_video_also_deletes_from_cloudinary(): void
    {
        $creator = $this->adult();
        $reporter = $this->adult();
        $moderator = $this->adult(['is_admin' => true]);
        $video = $this->makeVideo($creator);
        $report = Report::create([
            'reporter_id' => $reporter->id,
            'target_type' => 'video',
            'target_id' => $video->id,
            'reason' => 'nudity',
            'status' => 'pending',
        ]);

        $this->mock(CloudinaryVideoUploader::class, function (Mockery\MockInterface $mock) use ($video): void {
            $mock->shouldReceive('delete')->once()->with($video->cloudinary_public_id);
        });

        $this->actingAs($moderator, 'sanctum')
            ->patchJson("/api/moderation/reports/{$report->id}", ['action' => 'remove'])
            ->assertOk();

        $this->assertDatabaseMissing('videos', ['id' => $video->id]);
        $this->assertSame(1, ModerationAction::where('action', 'remove')->count());
    }

    public function test_moderation_remove_video_keeps_report_pending_when_cloudinary_fails(): void
    {
        $creator = $this->adult();
        $reporter = $this->adult();
        $moderator = $this->adult(['is_admin' => true]);
        $video = $this->makeVideo($creator);
        $report = Report::create([
            'reporter_id' => $reporter->id,
            'target_type' => 'video',
            'target_id' => $video->id,
            'reason' => 'nudity',
            'status' => 'pending',
        ]);

        $this->mock(CloudinaryVideoUploader::class, function (Mockery\MockInterface $mock): void {
            $mock->shouldReceive('delete')->once()->andThrow(new RuntimeException('cloudinary fora do ar'));
        });

        $this->actingAs($moderator, 'sanctum')
            ->patchJson("/api/moderation/reports/{$report->id}", ['action' => 'remove'])
            ->assertStatus(503);

        $this->assertDatabaseHas('videos', ['id' => $video->id]);
        $this->assertSame('pending', $report->fresh()->status);
        $this->assertSame(0, ModerationAction::count());
    }

    public function test_report_can_be_made_again_after_dismissal_without_duplicating_pending(): void
    {
        $creator = $this->adult();
        $reporter = $this->adult();
        $moderator = $this->adult(['is_admin' => true]);
        $video = $this->makeVideo($creator);

        $this->actingAs($reporter, 'sanctum')
            ->postJson("/api/videos/{$video->id}/report", ['reason' => 'spam'])
            ->assertCreated();
        // Repetir com pendente aberta não duplica.
        $this->actingAs($reporter, 'sanctum')
            ->postJson("/api/videos/{$video->id}/report", ['reason' => 'spam'])
            ->assertOk();
        $this->assertSame(1, Report::where('target_type', 'video')->where('target_id', $video->id)->count());

        $report = Report::first();
        $this->actingAs($moderator, 'sanctum')
            ->patchJson("/api/moderation/reports/{$report->id}", ['action' => 'ignore'])
            ->assertOk();
        $this->assertSame('dismissed', $report->fresh()->status);

        // Depois do descarte, denunciar de novo volta para a fila.
        $this->actingAs($reporter, 'sanctum')
            ->postJson("/api/videos/{$video->id}/report", ['reason' => 'hate'])
            ->assertCreated();
        $this->assertSame(1, Report::where('target_type', 'video')->where('target_id', $video->id)->where('status', 'pending')->count());
        $this->assertSame('hate', Report::where('status', 'pending')->first()->reason);
    }

    public function test_block_and_report_in_the_same_flow_and_report_after_blocking(): void
    {
        $reporter = $this->adult();
        $target = $this->adult();
        $creator = $this->adult();
        $video = $this->makeVideo($creator);

        // Denunciar + bloquear no mesmo fluxo.
        $this->actingAs($reporter, 'sanctum')
            ->postJson("/api/users/{$target->id}/report", ['reason' => 'hate', 'block_author' => true])
            ->assertCreated();
        $this->assertDatabaseHas('user_blocks', ['blocker_id' => $reporter->id, 'blocked_id' => $target->id]);

        // Já bloqueado continua podendo ser denunciado.
        $this->actingAs($reporter, 'sanctum')->postJson("/api/users/{$creator->id}/block")->assertOk();
        $this->actingAs($reporter, 'sanctum')
            ->postJson("/api/videos/{$video->id}/report", ['reason' => 'spam'])
            ->assertCreated();
        $this->actingAs($reporter, 'sanctum')
            ->postJson("/api/users/{$creator->id}/report", ['reason' => 'spam'])
            ->assertCreated();
    }

    public function test_suspend_via_report_hides_account_and_closed_report_cannot_be_acted_on_again(): void
    {
        $target = $this->adult();
        $reporter = $this->adult();
        $moderator = $this->adult(['is_admin' => true]);
        $report = Report::create([
            'reporter_id' => $reporter->id,
            'target_type' => 'user',
            'target_id' => $target->id,
            'reason' => 'minor',
            'status' => 'pending',
        ]);

        $this->actingAs($moderator, 'sanctum')
            ->patchJson("/api/moderation/reports/{$report->id}", ['action' => 'suspend'])
            ->assertOk();
        $this->assertNotNull($target->fresh()->suspended_at);
        $this->assertDatabaseHas('moderation_actions', [
            'moderator_id' => $moderator->id,
            'action' => 'suspend',
            'target_user_id' => $target->id,
        ]);

        $this->actingAs($moderator, 'sanctum')
            ->patchJson("/api/moderation/reports/{$report->id}", ['action' => 'ignore'])
            ->assertUnprocessable();
    }
}
