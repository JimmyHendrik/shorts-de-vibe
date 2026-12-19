<?php

namespace Tests\Feature\Api;

use App\Models\DirectMessage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DirectMessageTest extends TestCase
{
    use RefreshDatabase;

    public function test_conversation_with_more_than_200_messages_shows_the_most_recent_ones(): void
    {
        $viewer = User::factory()->create();
        $other = User::factory()->create();

        for ($i = 1; $i <= 205; $i++) {
            DirectMessage::create([
                'sender_id' => $i % 2 ? $other->id : $viewer->id,
                'receiver_id' => $i % 2 ? $viewer->id : $other->id,
                'body' => "mensagem {$i}",
            ]);
        }

        $response = $this->actingAs($viewer, 'sanctum')
            ->getJson("/api/messages?user_id={$other->id}")
            ->assertOk()
            ->assertJsonCount(200, 'data')
            ->assertJsonPath('meta.has_more', true);

        $bodies = collect($response->json('data'))->pluck('body');
        // As recentes aparecem, em ordem cronológica de exibição.
        $this->assertSame('mensagem 6', $bodies->first());
        $this->assertSame('mensagem 205', $bodies->last());

        // Cursor before_id carrega as mais antigas que ficaram de fora.
        $oldestId = $response->json('meta.oldest_id');
        $older = $this->actingAs($viewer, 'sanctum')
            ->getJson("/api/messages?user_id={$other->id}&before_id={$oldestId}")
            ->assertOk()
            ->assertJsonCount(5, 'data')
            ->assertJsonPath('meta.has_more', false);
        $this->assertSame('mensagem 1', collect($older->json('data'))->pluck('body')->first());
        $this->assertSame('mensagem 5', collect($older->json('data'))->pluck('body')->last());
    }

    public function test_private_account_that_started_the_conversation_can_be_answered(): void
    {
        $private = User::factory()->create(['is_private' => true]);
        $public = User::factory()->create();

        // Conta privada inicia a conversa com conta pública.
        $this->actingAs($private, 'sanctum')
            ->postJson('/api/messages', ['recipient_id' => $public->id, 'body' => 'Oi!'])
            ->assertCreated();

        // Quem recebeu consegue ler e responder mesmo sem seguir a privada.
        $this->actingAs($public, 'sanctum')
            ->getJson("/api/messages?user_id={$private->id}")
            ->assertOk()
            ->assertJsonPath('data.0.body', 'Oi!');
        $this->actingAs($public, 'sanctum')
            ->postJson('/api/messages', ['recipient_id' => $private->id, 'body' => 'Olá!'])
            ->assertCreated();
    }

    public function test_private_account_without_existing_conversation_stays_unavailable(): void
    {
        $private = User::factory()->create(['is_private' => true]);
        $stranger = User::factory()->create();

        $this->actingAs($stranger, 'sanctum')
            ->getJson("/api/messages?user_id={$private->id}")
            ->assertNotFound();
        $this->actingAs($stranger, 'sanctum')
            ->postJson('/api/messages', ['recipient_id' => $private->id, 'body' => 'Oi?'])
            ->assertNotFound();
    }

    public function test_login_response_carries_is_moderator_inside_the_user(): void
    {
        $moderator = User::factory()->create(['is_admin' => true, 'password' => 'senha-teste-123']);
        $moderator->forceFill(['email_verified_at' => now()])->save();

        $this->postJson('/api/auth/login', [
            'email' => $moderator->email,
            'password' => 'senha-teste-123',
        ])->assertOk()
            ->assertJsonPath('is_moderator', true)
            ->assertJsonPath('user.is_moderator', true);
    }
}
