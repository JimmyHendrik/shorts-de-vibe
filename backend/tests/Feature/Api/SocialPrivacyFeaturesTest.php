<?php

namespace Tests\Feature\Api;

use App\Models\DirectMessage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SocialPrivacyFeaturesTest extends TestCase
{
    use RefreshDatabase;

    public function test_blocking_removes_mutual_follows_and_hides_the_blocked_profile_and_feed(): void
    {
        $viewer = User::factory()->create();
        $blocked = User::factory()->create();
        $viewer->following()->attach($blocked->id);
        $blocked->following()->attach($viewer->id);
        $video = $blocked->videos()->create([
            'video_url' => 'https://res.cloudinary.com/test/video/upload/v1/vibe-shorts/videos/2/video.mp4',
            'cloudinary_public_id' => 'vibe-shorts/videos/2/video',
            'visibility' => 'public',
        ]);

        $this->actingAs($viewer, 'sanctum')
            ->postJson("/api/users/{$blocked->id}/block")
            ->assertOk();

        $this->assertDatabaseMissing('follows', ['follower_id' => $viewer->id, 'following_id' => $blocked->id]);
        $this->assertDatabaseMissing('follows', ['follower_id' => $blocked->id, 'following_id' => $viewer->id]);
        $this->getJson('/api/videos')->assertJsonMissing(['id' => $video->id]);
        $this->getJson("/api/users/{$blocked->id}")->assertNotFound();
    }

    public function test_private_account_follow_requests_need_approval_before_videos_are_visible(): void
    {
        $owner = User::factory()->create(['is_private' => true]);
        $follower = User::factory()->create();
        $video = $owner->videos()->create([
            'video_url' => 'https://res.cloudinary.com/test/video/upload/v1/vibe-shorts/videos/1/private.mp4',
            'cloudinary_public_id' => 'vibe-shorts/videos/1/private',
            'visibility' => 'public',
        ]);

        $this->actingAs($follower, 'sanctum')
            ->putJson("/api/users/{$owner->id}/follow")
            ->assertOk()
            ->assertJsonPath('data.requested', true);
        $this->getJson('/api/videos')->assertJsonMissing(['id' => $video->id]);

        $followRequestId = \Illuminate\Support\Facades\DB::table('follow_requests')
            ->where('requester_id', $follower->id)->where('requested_id', $owner->id)->value('id');
        $this->actingAs($owner, 'sanctum')
            ->postJson("/api/auth/account/follow-requests/{$followRequestId}", ['accept' => true])
            ->assertOk();

        $this->actingAs($follower, 'sanctum')
            ->getJson('/api/videos')
            ->assertJsonFragment(['id' => $video->id]);
    }

    public function test_direct_messages_are_saved_and_marked_read_when_the_conversation_opens(): void
    {
        $sender = User::factory()->create();
        $receiver = User::factory()->create();

        $this->actingAs($sender, 'sanctum')
            ->postJson('/api/messages', ['recipient_id' => $receiver->id, 'body' => 'Olá!'])
            ->assertCreated()
            ->assertJsonPath('data.message.body', 'Olá!');
        $message = DirectMessage::firstOrFail();
        $this->assertNull($message->read_at);

        $this->actingAs($receiver, 'sanctum')
            ->getJson("/api/messages?user_id={$sender->id}")
            ->assertOk()
            ->assertJsonPath('data.0.body', 'Olá!');

        $this->assertNotNull($message->fresh()->read_at);
    }
}
