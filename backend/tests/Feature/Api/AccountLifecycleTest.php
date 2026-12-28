<?php

namespace Tests\Feature\Api;

use App\Models\User;
use App\Notifications\AccountAccessCode;
use App\Notifications\EmailChangedNotice;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class AccountLifecycleTest extends TestCase
{
    use RefreshDatabase;

    private function captureAccessCode(User $user, string $purpose): string
    {
        $code = null;
        Notification::assertSentTo($user, AccountAccessCode::class,
            function (AccountAccessCode $notification) use (&$code, $purpose): bool {
                if ($notification->purpose === $purpose) {
                    $code = $notification->code;
                }

                return true;
            });
        $this->assertMatchesRegularExpression('/^\d{6}$/', (string) $code);

        return (string) $code;
    }

    public function test_resend_verification_without_token_requires_the_password_and_never_enumerates(): void
    {
        Notification::fake();
        $unverified = User::factory()->create(['email_verified_at' => null]);
        $verified = User::factory()->create();
        $generic = 'Se houver uma conta aguardando confirmação para este e-mail, enviaremos um novo link.';

        // Senha errada, conta verificada e e-mail inexistente: mesma resposta, nenhum envio.
        foreach ([
            ['email' => $unverified->email, 'password' => 'senha-errada'],
            ['email' => $verified->email, 'password' => 'password'],
            ['email' => 'ninguem@example.com', 'password' => 'password'],
        ] as $payload) {
            $this->postJson('/api/auth/email/resend-verification', $payload)
                ->assertOk()
                ->assertJsonPath('message', $generic);
        }
        Notification::assertNothingSent();

        $this->postJson('/api/auth/email/resend-verification', [
            'email' => $unverified->email,
            'password' => 'password',
        ])->assertOk()->assertJsonPath('message', $generic);
        Notification::assertSentTo($unverified, VerifyEmail::class);
    }

    public function test_verify_email_redirects_to_the_frontend_confirmed_or_invalid(): void
    {
        $user = User::factory()->create(['email_verified_at' => null]);
        $url = URL::temporarySignedRoute('verification.verify', now()->addMinutes(60), [
            'id' => $user->id,
            'hash' => sha1($user->email),
        ]);

        $this->get($url)->assertRedirect('http://localhost:5500/?email_verification=confirmed');
        $this->assertNotNull($user->fresh()->email_verified_at);

        $expired = URL::temporarySignedRoute('verification.verify', now()->subMinute(), [
            'id' => $user->id,
            'hash' => sha1($user->email),
        ]);
        $this->get($expired)->assertRedirect('http://localhost:5500/?email_verification=invalid');
        $this->getJson($expired)->assertForbidden();
    }

    public function test_google_account_without_password_can_set_one_with_email_code(): void
    {
        Notification::fake();
        $user = User::factory()->create([
            'google_id' => 'google-sem-senha',
            'password' => Hash::make('aleatoria-desconhecida'),
            'password_set_at' => null,
        ]);

        // Sem código não define; com código errado também não.
        $this->actingAs($user, 'sanctum')
            ->patchJson('/api/auth/account/credentials', [
                'password' => 'nova-senha-123',
                'password_confirmation' => 'nova-senha-123',
            ])->assertUnprocessable();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/auth/account/credentials-code')
            ->assertOk();
        $code = $this->captureAccessCode($user, 'credentials');
        $wrong = $code === '000000' ? '111111' : '000000';
        $this->actingAs($user, 'sanctum')
            ->patchJson('/api/auth/account/credentials', [
                'confirmation_code' => $wrong,
                'password' => 'nova-senha-123',
                'password_confirmation' => 'nova-senha-123',
            ])->assertUnprocessable();

        $this->actingAs($user, 'sanctum')
            ->patchJson('/api/auth/account/credentials', [
                'confirmation_code' => $code,
                'password' => 'nova-senha-123',
                'password_confirmation' => 'nova-senha-123',
            ])->assertOk()->assertJsonPath('has_password', true);
        $this->assertNotNull($user->fresh()->password_set_at);

        // Agora entra com e-mail e senha, e o código não serve de novo.
        $this->travel(61)->seconds();
        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'nova-senha-123',
        ])->assertOk();
        $this->actingAs($user->fresh(), 'sanctum')
            ->postJson('/api/auth/account/credentials-code')
            ->assertUnprocessable();
        $this->actingAs($user->fresh(), 'sanctum')
            ->patchJson('/api/auth/account/credentials', [
                'confirmation_code' => $code,
                'password' => 'outra-senha-123',
                'password_confirmation' => 'outra-senha-123',
            ])->assertUnprocessable();
    }

    public function test_email_change_notifies_the_old_address_masked_and_verifies_the_new_one(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'antigo@example.com']);

        $this->actingAs($user, 'sanctum')
            ->patchJson('/api/auth/account/credentials', [
                'current_password' => 'password',
                'email' => 'novo.endereco@example.com',
            ])->assertOk();

        $this->assertSame('novo.endereco@example.com', $user->fresh()->email);
        $this->assertNull($user->fresh()->email_verified_at);
        Notification::assertSentTo($user->fresh(), VerifyEmail::class);
        Notification::assertSentOnDemand(EmailChangedNotice::class,
            function (EmailChangedNotice $notification, array $channels, AnonymousNotifiable $notifiable): bool {
                $mail = $notification->toMail($notifiable);
                $lines = implode(' ', $mail->introLines);

                return $notifiable->routes['mail'] === 'antigo@example.com'
                    && str_contains($lines, 'n***@example.com')
                    && ! str_contains($lines, 'novo.endereco@example.com');
            });
    }

    public function test_suspended_unverified_user_exports_data_with_rights_code_without_login(): void
    {
        Notification::fake();
        $user = User::factory()->create([
            'email_verified_at' => null,
            'suspended_at' => now(),
        ]);

        $this->postJson('/api/auth/account/rights-code', [
            'email' => $user->email,
            'action' => 'export',
        ])->assertOk();
        $code = $this->captureAccessCode($user, 'rights-export');
        $wrong = $code === '000000' ? '111111' : '000000';

        $this->postJson('/api/auth/account/rights/export', [
            'email' => $user->email,
            'code' => $wrong,
        ])->assertUnprocessable()->assertJsonPath('message', 'Código inválido ou expirado.');

        $response = $this->postJson('/api/auth/account/rights/export', [
            'email' => $user->email,
            'code' => $code,
        ])->assertOk();
        $this->assertStringContainsString($user->email, $response->streamedContent());

        // Uso único: o mesmo código não exporta de novo.
        $this->postJson('/api/auth/account/rights/export', [
            'email' => $user->email,
            'code' => $code,
        ])->assertUnprocessable();
    }

    public function test_rights_code_is_bound_to_the_action_and_deletes_without_login(): void
    {
        Notification::fake();
        $user = User::factory()->create(['suspended_at' => now()]);

        $this->postJson('/api/auth/account/rights-code', [
            'email' => $user->email,
            'action' => 'export',
        ])->assertOk();
        $exportCode = $this->captureAccessCode($user, 'rights-export');

        // Código de exportar não exclui a conta.
        $this->deleteJson('/api/auth/account/rights', [
            'email' => $user->email,
            'code' => $exportCode,
        ])->assertUnprocessable();
        $this->assertDatabaseHas('users', ['id' => $user->id]);

        $this->postJson('/api/auth/account/rights-code', [
            'email' => $user->email,
            'action' => 'delete',
        ])->assertOk();
        $deleteCode = $this->captureAccessCode($user, 'rights-delete');

        $this->deleteJson('/api/auth/account/rights', [
            'email' => $user->email,
            'code' => $deleteCode,
        ])->assertNoContent();
        $this->assertDatabaseMissing('users', ['id' => $user->id]);
    }

    public function test_rights_code_request_never_enumerates_and_is_throttled(): void
    {
        Notification::fake();
        $generic = 'Se houver uma conta para este e-mail, enviaremos um código de confirmação.';

        $this->postJson('/api/auth/account/rights-code', [
            'email' => 'ninguem@example.com',
            'action' => 'export',
        ])->assertOk()->assertJsonPath('message', $generic);
        Notification::assertNothingSent();

        $user = User::factory()->create();
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/account/rights-code', [
                'email' => $user->email,
                'action' => 'export',
            ])->assertOk();
        }
        $this->postJson('/api/auth/account/rights-code', [
            'email' => $user->email,
            'action' => 'export',
        ])->assertTooManyRequests();
    }

    public function test_rights_code_expires_and_locks_after_five_wrong_attempts(): void
    {
        Notification::fake();
        $user = User::factory()->create();

        $this->postJson('/api/auth/account/rights-code', [
            'email' => $user->email,
            'action' => 'export',
        ])->assertOk();
        $code = $this->captureAccessCode($user, 'rights-export');
        $wrong = $code === '000000' ? '111111' : '000000';
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/account/rights/export', [
                'email' => $user->email,
                'code' => $wrong,
            ])->assertUnprocessable();
        }
        $this->postJson('/api/auth/account/rights/export', [
            'email' => $user->email,
            'code' => $code,
        ])->assertUnprocessable();

        $this->postJson('/api/auth/account/rights-code', [
            'email' => $user->email,
            'action' => 'export',
        ])->assertOk();
        $code = $this->captureAccessCode($user, 'rights-export');
        $this->travel(16)->minutes();
        $this->postJson('/api/auth/account/rights/export', [
            'email' => $user->email,
            'code' => $code,
        ])->assertUnprocessable();
    }

    public function test_password_reset_marks_password_as_known_for_google_account(): void
    {
        config(['app.key' => 'base64:'.base64_encode(str_repeat('k', 32))]);
        $user = User::factory()->create([
            'google_id' => 'google-reset',
            'password_set_at' => null,
        ]);
        $token = Password::createToken($user);

        $this->postJson('/api/auth/reset-password', [
            'token' => $token,
            'email' => $user->email,
            'password' => 'senha-redefinida-1',
            'password_confirmation' => 'senha-redefinida-1',
        ])->assertOk();

        $this->assertNotNull($user->fresh()->password_set_at);
        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'senha-redefinida-1',
        ])->assertOk();
    }
}
