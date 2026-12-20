<?php

namespace Tests\Feature\Api;

use App\Models\Comment;
use App\Models\User;
use App\Models\Video;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Fase 3: comentários e migration corretiva de comment_policy.
 */
class CommentPolicyTest extends TestCase
{
    use RefreshDatabase;

    public function test_backfill_migration_closes_comments_for_users_who_had_them_disabled(): void
    {
        $disabled = User::factory()->create(['allow_comments' => false, 'comment_policy' => 'everyone']);
        $explicitFollowers = User::factory()->create(['allow_comments' => false, 'comment_policy' => 'followers']);
        $alreadyNone = User::factory()->create(['allow_comments' => false, 'comment_policy' => 'none']);
        $open = User::factory()->create(['allow_comments' => true, 'comment_policy' => 'everyone']);

        $migration = require database_path('migrations/2026_12_19_000001_backfill_comment_policy_from_allow_comments.php');
        $migration->up();

        $this->assertSame('none', $disabled->fresh()->comment_policy);
        // 'followers' nunca veio de default: é escolha explícita, não tocar.
        $this->assertSame('followers', $explicitFollowers->fresh()->comment_policy);
        $this->assertSame('none', $alreadyNone->fresh()->comment_policy);
        $this->assertSame('everyone', $open->fresh()->comment_policy);

        // down() é propositalmente não destrutivo.
        $migration->down();
        $this->assertSame('none', $disabled->fresh()->comment_policy);
    }

    public function test_hidden_words_are_matched_literally_not_as_like_wildcards(): void
    {
        $creator = User::factory()->create(['hidden_words' => ['%', 'a_b', '!']]);
        $author = User::factory()->create();
        $video = $this->makeVideo($creator);

        $this->makeComment($video, $author, 'desconto de 100% hoje');
        $this->makeComment($video, $author, 'codigo a_b aqui');
        $this->makeComment($video, $author, 'muito bom!');
        $visible = $this->makeComment($video, $author, 'codigo axb aqui');
        $alsoVisible = $this->makeComment($video, $author, 'comentario normal');

        $response = $this->getJson("/api/videos/{$video->id}/comments")->assertOk();

        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertEqualsCanonicalizing([$visible->id, $alsoVisible->id], $ids);
    }

    public function test_replies_respect_comment_policy_none_and_disabled_video_comments(): void
    {
        $creator = User::factory()->create(['comment_policy' => 'none']);
        $author = User::factory()->create();
        $video = $this->makeVideo($creator);
        $parent = $this->makeComment($video, $author, 'comentario pai');
        $this->makeComment($video, $author, 'resposta', $parent);

        $this->getJson("/api/comments/{$parent->id}/replies")->assertForbidden();
        $this->actingAs($creator, 'sanctum')
            ->getJson("/api/comments/{$parent->id}/replies")
            ->assertForbidden();

        $creator->update(['comment_policy' => 'everyone']);
        $video->update(['allow_comments' => false]);
        $this->getJson("/api/comments/{$parent->id}/replies")->assertForbidden();
    }

    public function test_replies_stay_readable_under_followers_policy_like_the_main_list(): void
    {
        $creator = User::factory()->create(['comment_policy' => 'followers']);
        $author = User::factory()->create();
        $video = $this->makeVideo($creator);
        $parent = $this->makeComment($video, $author, 'comentario pai');
        $reply = $this->makeComment($video, $author, 'resposta visivel', $parent);

        $this->getJson("/api/comments/{$parent->id}/replies")
            ->assertOk()
            ->assertJsonFragment(['id' => $reply->id]);
    }

    public function test_creator_can_comment_on_own_video_under_followers_policy(): void
    {
        $creator = User::factory()->create(['comment_policy' => 'followers']);
        $video = $this->makeVideo($creator);
        $stranger = User::factory()->create();
        $follower = User::factory()->create();
        $follower->following()->attach($creator->id);

        $this->actingAs($creator, 'sanctum')
            ->postJson("/api/videos/{$video->id}/comments", ['body' => 'fixando um aviso aqui'])
            ->assertCreated();

        $this->actingAs($stranger, 'sanctum')
            ->postJson("/api/videos/{$video->id}/comments", ['body' => 'quero comentar tambem'])
            ->assertForbidden();

        $this->actingAs($follower, 'sanctum')
            ->postJson("/api/videos/{$video->id}/comments", ['body' => 'sou seguidor, posso'])
            ->assertCreated();
    }

    public function test_creator_cannot_comment_when_policy_is_none(): void
    {
        // Decisão: 'none' fecha leitura e escrita para todos, inclusive o
        // dono — senão o comentário dele nasceria invisível.
        $creator = User::factory()->create(['comment_policy' => 'none']);
        $video = $this->makeVideo($creator);

        $this->actingAs($creator, 'sanctum')
            ->postJson("/api/videos/{$video->id}/comments", ['body' => 'aviso do dono'])
            ->assertForbidden();
    }

    public function test_hidden_word_comment_does_not_notify_creator_or_mentions(): void
    {
        $creator = User::factory()->create(['hidden_words' => ['spam']]);
        $mentioned = User::factory()->create(['username' => 'mencionado']);
        $author = User::factory()->create();
        $video = $this->makeVideo($creator);

        $this->actingAs($author, 'sanctum')
            ->postJson("/api/videos/{$video->id}/comments", ['body' => 'spam puro @mencionado'])
            ->assertCreated();
        $this->assertSame(0, DB::table('notifications')->count());

        // Controle: comentário normal continua notificando.
        $this->actingAs($author, 'sanctum')
            ->postJson("/api/videos/{$video->id}/comments", ['body' => 'video muito bom @mencionado'])
            ->assertCreated();
        $this->assertDatabaseHas('notifications', ['user_id' => $creator->id, 'type' => 'comment']);
        $this->assertDatabaseHas('notifications', ['user_id' => $mentioned->id, 'type' => 'mention']);
    }

    public function test_replies_count_excludes_hidden_word_replies(): void
    {
        $creator = User::factory()->create(['hidden_words' => ['spam']]);
        $author = User::factory()->create();
        $video = $this->makeVideo($creator);
        $parent = $this->makeComment($video, $author, 'comentario pai');
        $this->makeComment($video, $author, 'spam na resposta', $parent);
        $this->makeComment($video, $author, 'resposta boa', $parent);

        $this->getJson("/api/videos/{$video->id}/comments")
            ->assertOk()
            ->assertJsonPath('data.0.replies_count', 1);
    }

    public function test_video_search_treats_percent_and_underscore_literally(): void
    {
        $creator = User::factory()->create();
        $percent = $this->makeVideo($creator, ['description' => '100% vibe garantida']);
        $thousand = $this->makeVideo($creator, ['description' => '1000 vibes garantidas']);

        $response = $this->getJson('/api/videos?search='.urlencode('100%'))->assertOk();
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($percent->id, $ids);
        $this->assertNotContains($thousand->id, $ids);
    }

    public function test_profile_update_keeps_allow_comments_and_comment_policy_in_sync(): void
    {
        $user = User::factory()->create(['allow_comments' => true, 'comment_policy' => 'everyone']);

        // Combinação contraditória que o front pode enviar: o desligamento vence.
        $this->actingAs($user, 'sanctum')
            ->patchJson('/api/auth/profile', ['allow_comments' => false, 'comment_policy' => 'everyone'])
            ->assertOk();
        $this->assertSame('none', $user->fresh()->comment_policy);
        $this->assertFalse((bool) $user->fresh()->allow_comments);

        $this->actingAs($user, 'sanctum')
            ->patchJson('/api/auth/profile', ['comment_policy' => 'followers'])
            ->assertOk();
        $this->assertSame('followers', $user->fresh()->comment_policy);
        $this->assertTrue((bool) $user->fresh()->allow_comments);
    }

    private function makeVideo(User $creator, array $attributes = []): Video
    {
        $unique = uniqid();

        return $creator->videos()->create(array_merge([
            'video_url' => "https://res.cloudinary.com/test/video/upload/v1/vibe-shorts/videos/{$unique}/video.mp4",
            'cloudinary_public_id' => "vibe-shorts/videos/{$unique}/video",
            'visibility' => 'public',
            'description' => 'video de teste',
        ], $attributes));
    }

    private function makeComment(Video $video, User $author, string $body, ?Comment $parent = null): Comment
    {
        $comment = new Comment(['body' => $body, 'parent_id' => $parent?->id]);
        $comment->user()->associate($author);
        $video->comments()->save($comment);

        return $comment;
    }
}
