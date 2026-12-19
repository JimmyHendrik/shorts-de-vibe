<?php

namespace Tests\Feature\Api;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class LegalComplianceTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_rejects_users_who_have_not_completed_fourteen_years(): void
    {
        $underageBirthDate = now()->subYears(14)->addDay()->toDateString();

        $this->postJson('/api/auth/register', [
            'name' => 'Pessoa Jovem',
            'username' => 'pessoa_jovem',
            'email' => 'young@example.test',
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'birth_date' => $underageBirthDate,
            'terms_accepted' => true,
        ])->assertUnprocessable()
            ->assertJsonPath('message', 'O uso do Vibe é permitido apenas para maiores de 14 anos.');

        $this->assertDatabaseMissing('users', ['email' => 'young@example.test']);
    }

    public function test_registration_records_birth_date_and_required_legal_consent_for_a_fourteen_year_old(): void
    {
        Notification::fake();
        $birthDate = now()->subYears(14)->toDateString();

        $response = $this->postJson('/api/auth/register', [
            'name' => 'Pessoa Elegível',
            'username' => 'pessoa_elegivel',
            'email' => 'eligible@example.test',
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'birth_date' => $birthDate,
            'terms_accepted' => true,
        ])->assertCreated();

        $this->assertDatabaseHas('users', [
            'email' => 'eligible@example.test',
            'terms_version' => '1.0',
            'accepted_ip' => '127.0.0.1',
        ]);
        $user = User::where('email', 'eligible@example.test')->firstOrFail();
        $this->assertSame($birthDate, $user->birth_date->toDateString());
        $this->assertNotNull($user->terms_accepted_at);
        $response->assertJsonPath('user.birth_date', $birthDate.'T00:00:00.000000Z');
    }

    public function test_google_setup_token_completes_the_required_legal_step_once(): void
    {
        $user = User::factory()->create(['birth_date' => null, 'terms_accepted_at' => null]);
        $setupToken = 'google-setup-test-token';
        Cache::put('google-legal-setup:'.hash('sha256', $setupToken), $user->id, now()->addMinutes(15));

        $this->postJson('/api/auth/complete-legal', [
            'setup_token' => $setupToken,
            'birth_date' => now()->subYears(18)->toDateString(),
            'terms_accepted' => true,
        ])->assertOk()->assertJsonStructure(['user', 'token']);

        $this->assertNotNull($user->fresh()->terms_accepted_at);
        $this->postJson('/api/auth/complete-legal', [
            'setup_token' => $setupToken,
            'birth_date' => now()->subYears(18)->toDateString(),
            'terms_accepted' => true,
        ])->assertUnprocessable();
    }
}
