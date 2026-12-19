<?php

namespace Tests\Feature\Api;

use App\Models\User;
use App\Notifications\AccountDeletionCode;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class AccountSecurityTest extends TestCase
{
    use RefreshDatabase;

    public function test_local_account_deletion_requires_the_current_password(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user, 'sanctum')
            ->deleteJson('/api/auth/account', ['password' => 'senha-errada'])
            ->assertUnprocessable();
        $this->assertDatabaseHas('users', ['id' => $user->id]);

        $this->actingAs($user, 'sanctum')
            ->deleteJson('/api/auth/account', ['password' => 'password'])
            ->assertNoContent();
        $this->assertDatabaseMissing('users', ['id' => $user->id]);
    }

    public function test_google_account_can_no_longer_be_deleted_with_the_public_username(): void
    {
        $user = User::factory()->create(['google_id' => 'google-123']);

        $this->actingAs($user, 'sanctum')
            ->deleteJson('/api/auth/account', ['username_confirmation' => $user->username])
            ->assertUnprocessable();

        $this->assertDatabaseHas('users', ['id' => $user->id]);
    }

    public function test_google_account_deletion_with_email_code(): void
    {
        Notification::fake();
        $user = User::factory()->create(['google_id' => 'google-456']);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/auth/account/deletion-code')
            ->assertOk();

        $code = null;
        Notification::assertSentTo($user, AccountDeletionCode::class, function (AccountDeletionCode $notification) use (&$code): bool {
            $code = $notification->code;

            return true;
        });
        $this->assertMatchesRegularExpression('/^\d{6}$/', (string) $code);

        $wrongCode = $code === '000000' ? '111111' : '000000';
        $this->actingAs($user, 'sanctum')
            ->deleteJson('/api/auth/account', ['deletion_code' => $wrongCode])
            ->assertUnprocessable();
        $this->assertDatabaseHas('users', ['id' => $user->id]);

        $this->actingAs($user, 'sanctum')
            ->deleteJson('/api/auth/account', ['deletion_code' => $code])
            ->assertNoContent();
        $this->assertDatabaseMissing('users', ['id' => $user->id]);
    }

    public function test_deletion_code_is_rejected_after_too_many_attempts(): void
    {
        $user = User::factory()->create(['google_id' => 'google-789']);
        Cache::put('account-deletion-code:'.$user->id, [
            'hash' => hash_hmac('sha256', '123456', (string) config('app.key')),
            'attempts' => 5,
            'expires_at' => now()->addMinutes(15)->timestamp,
        ], now()->addMinutes(15));

        $this->actingAs($user, 'sanctum')
            ->deleteJson('/api/auth/account', ['deletion_code' => '123456'])
            ->assertUnprocessable();

        $this->assertDatabaseHas('users', ['id' => $user->id]);
    }

    public function test_deletion_code_is_only_for_google_accounts(): void
    {
        Notification::fake();
        $user = User::factory()->create();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/auth/account/deletion-code')
            ->assertUnprocessable();

        Notification::assertNothingSent();
    }

    public function test_export_and_deletion_work_outside_the_legal_and_verified_gate(): void
    {
        $incomplete = User::factory()->create(['birth_date' => null, 'terms_accepted_at' => null]);
        $unverified = User::factory()->unverified()->create();
        $suspended = User::factory()->create(['suspended_at' => now()]);

        foreach ([$incomplete, $unverified, $suspended] as $user) {
            $response = $this->actingAs($user, 'sanctum')
                ->get('/api/auth/account/export')
                ->assertOk();
            $this->assertStringContainsString($user->email, $response->streamedContent());
        }

        foreach ([$incomplete, $unverified, $suspended] as $user) {
            $this->actingAs($user, 'sanctum')
                ->deleteJson('/api/auth/account', ['password' => 'password'])
                ->assertNoContent();
            $this->assertDatabaseMissing('users', ['id' => $user->id]);
        }
    }

    public function test_credentials_change_stays_behind_the_gate(): void
    {
        $incomplete = User::factory()->create(['birth_date' => null, 'terms_accepted_at' => null]);

        $this->actingAs($incomplete, 'sanctum')
            ->patchJson('/api/auth/account/credentials', [
                'current_password' => 'password',
                'email' => 'novo@example.test',
            ])
            ->assertForbidden();
    }

    public function test_sensitive_account_routes_are_throttled(): void
    {
        $user = User::factory()->create();

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->actingAs($user, 'sanctum')
                ->get('/api/auth/account/export')
                ->assertOk();
        }

        $this->actingAs($user, 'sanctum')
            ->get('/api/auth/account/export')
            ->assertTooManyRequests();
    }
}
