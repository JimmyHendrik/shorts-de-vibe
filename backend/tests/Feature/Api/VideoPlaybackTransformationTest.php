<?php

namespace Tests\Feature\Api;

use App\Models\User;
use App\Services\CloudinaryVideoUploader;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Mockery;
use Tests\TestCase;

class VideoPlaybackTransformationTest extends TestCase
{
    use RefreshDatabase;

    private const TRANSFORMATION = 'c_limit,w_1920,h_1920,f_mp4,vc_h264,ac_aac,q_auto';

    public function test_playback_transformation_is_the_single_limited_1080p_string(): void
    {
        $this->assertSame(self::TRANSFORMATION, CloudinaryVideoUploader::PLAYBACK_TRANSFORMATION);
    }

    public function test_upload_requests_the_eager_derivative_with_the_exact_delivery_string(): void
    {
        $options = CloudinaryVideoUploader::uploadOptions(7);

        $this->assertSame('video', $options['resource_type']);
        $this->assertSame('vibe-shorts/videos/7', $options['folder']);
        $this->assertSame(CloudinaryVideoUploader::PLAYBACK_TRANSFORMATION, $options['eager']);
        $this->assertTrue($options['eager_async']);
    }

    public function test_playback_url_adds_the_transformation_to_a_raw_cloudinary_url(): void
    {
        $this->assertSame(
            'https://res.cloudinary.com/test/video/upload/'.self::TRANSFORMATION.'/v123/vibe-shorts/videos/7/clipe.mov',
            CloudinaryVideoUploader::playbackUrl('https://res.cloudinary.com/test/video/upload/v123/vibe-shorts/videos/7/clipe.mov'),
        );
    }

    public function test_playback_url_replaces_the_old_unlimited_transformation_of_already_posted_videos(): void
    {
        // Formato salvo no banco pelos uploads antigos (sem limite, q_auto:eco).
        $this->assertSame(
            'https://res.cloudinary.com/test/video/upload/'.self::TRANSFORMATION.'/v123/vibe-shorts/videos/7/clipe.mov',
            CloudinaryVideoUploader::playbackUrl('https://res.cloudinary.com/test/video/upload/f_mp4,vc_h264,ac_aac,q_auto:eco/v123/vibe-shorts/videos/7/clipe.mov'),
        );

        // Formato que a entrega antiga injetava (q_auto, também sem limite).
        $this->assertSame(
            'https://res.cloudinary.com/test/video/upload/'.self::TRANSFORMATION.'/v123/vibe-shorts/videos/7/clipe.webm',
            CloudinaryVideoUploader::playbackUrl('https://res.cloudinary.com/test/video/upload/f_mp4,vc_h264,ac_aac,q_auto/v123/vibe-shorts/videos/7/clipe.webm'),
        );
    }

    public function test_playback_url_is_idempotent_and_leaves_other_urls_untouched(): void
    {
        $already = 'https://res.cloudinary.com/test/video/upload/'.self::TRANSFORMATION.'/v123/vibe-shorts/videos/7/clipe.mov';
        $this->assertSame($already, CloudinaryVideoUploader::playbackUrl($already));

        $this->assertSame('https://example.com/video.mp4', CloudinaryVideoUploader::playbackUrl('https://example.com/video.mp4'));
        $this->assertNull(CloudinaryVideoUploader::playbackUrl(null));
    }

    public function test_feed_delivers_the_limited_url_for_a_video_posted_with_the_old_transformation(): void
    {
        $owner = User::factory()->create();
        $video = $owner->videos()->create([
            'video_url' => 'https://res.cloudinary.com/test/video/upload/f_mp4,vc_h264,ac_aac,q_auto:eco/v123/vibe-shorts/videos/'.$owner->id.'/iphone.mov',
            'cloudinary_public_id' => 'vibe-shorts/videos/'.$owner->id.'/iphone',
            'visibility' => 'public',
        ]);

        $this->getJson('/api/videos')
            ->assertOk()
            ->assertJsonFragment([
                'id' => $video->id,
                'video_url' => 'https://res.cloudinary.com/test/video/upload/'.self::TRANSFORMATION.'/v123/vibe-shorts/videos/'.$owner->id.'/iphone.mov',
            ]);
    }

    public function test_pregenerate_command_requests_the_derivative_for_existing_videos_only(): void
    {
        $owner = User::factory()->create();
        $owner->videos()->create([
            'video_url' => 'https://res.cloudinary.com/test/video/upload/v1/vibe-shorts/videos/'.$owner->id.'/a.mov',
            'cloudinary_public_id' => 'vibe-shorts/videos/'.$owner->id.'/a',
            'visibility' => 'public',
        ]);
        $owner->videos()->create([
            'video_url' => 'https://res.cloudinary.com/test/video/upload/v1/vibe-shorts/videos/'.$owner->id.'/b.mov',
            'cloudinary_public_id' => null,
            'visibility' => 'public',
        ]);

        $this->mock(CloudinaryVideoUploader::class, function (Mockery\MockInterface $mock) use ($owner): void {
            $mock->shouldReceive('pregeneratePlayback')
                ->once()
                ->with('vibe-shorts/videos/'.$owner->id.'/a');
        });

        $this->artisan('videos:pregenerate-playback')
            ->expectsOutputToContain('Derivadas solicitadas: 1. Falhas: 0.')
            ->assertSuccessful();
    }
}
