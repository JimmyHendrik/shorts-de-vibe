<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Laravel\Socialite\Facades\Socialite;
use Carbon\Carbon;

class AuthController extends Controller
{
    private function isModerator(User $user): bool
    {
        return $user->is_admin || collect(config('services.vibe.moderator_emails', []))
            ->contains(strtolower($user->email));
    }

    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'username' => ['required', 'string', 'min:3', 'max:30', 'alpha_dash', Rule::unique('users', 'username')],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique('users', 'email')],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'birth_date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'terms_accepted' => ['required', 'accepted'],
        ], [
            'name.required' => 'O nome é obrigatório.',
            'name.max' => 'O nome não pode ter mais de :max caracteres.',
            'username.required' => 'O usuário é obrigatório.',
            'username.min' => 'O usuário deve ter pelo menos :min caracteres.',
            'username.max' => 'O usuário não pode ter mais de :max caracteres.',
            'username.alpha_dash' => 'O usuário deve conter apenas letras, números, hífen ou sublinhado.',
            'username.unique' => 'Este usuário já está em uso.',
            'email.required' => 'O e-mail é obrigatório.',
            'email.email' => 'Digite um e-mail válido.',
            'email.max' => 'O e-mail não pode ter mais de :max caracteres.',
            'email.unique' => 'Este e-mail já está cadastrado.',
            'password.required' => 'A senha é obrigatória.',
            'password.min' => 'A senha deve ter pelo menos :min caracteres.',
            'password.confirmed' => 'A confirmação da senha não confere.',
            'birth_date.required' => 'A data de nascimento é obrigatória.',
            'birth_date.date_format' => 'Informe uma data de nascimento válida.',
            'terms_accepted.accepted' => 'É necessário aceitar os documentos legais para criar a conta.',
        ]);

        $this->ensureMinimumAge($data['birth_date']);

        $user = User::create([
            'name' => $data['name'],
            'username' => $data['username'],
            'email' => $data['email'],
            'password' => Hash::make($data['password']),
            'password_set_at' => now(),
            'birth_date' => $data['birth_date'],
            'terms_accepted_at' => now(),
            'terms_version' => '1.0',
            'accepted_ip' => $request->ip(),
        ]);

        $user->sendEmailVerificationNotification();
        $user->setAttribute('is_moderator', $this->isModerator($user));
        $user->setAttribute('has_password', $user->hasKnownPassword());

        return response()->json([
            'user' => $user,
            'token' => $user->createToken('vibe-web')->plainTextToken,
            'email_verification_required' => true,
            'is_moderator' => $this->isModerator($user),
        ], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ], [
            'email.required' => 'O e-mail é obrigatório.',
            'email.email' => 'Digite um e-mail válido.',
            'password.required' => 'A senha é obrigatória.',
        ]);

        $user = User::where('email', $data['email'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            return response()->json([
                'message' => 'E-mail ou senha inválidos.',
            ], 422);
        }
        abort_if($user->suspended_at, 403, 'Esta conta está suspensa.');
        if ($user->birth_date && ! $this->hasMinimumAge($user->birth_date)) {
            return response()->json(['message' => 'O uso do Vibe é permitido apenas para maiores de 14 anos.'], 403);
        }

        if (! $user->hasVerifiedEmail()) {
            return response()->json([
                'message' => 'Confirme seu e-mail antes de entrar.',
                'email_verification_required' => true,
            ], 403);
        }

        // Revoga tokens antigos para reduzir o tempo de exposição de sessões
        // que possam ter sido copiadas do navegador.
        $user->tokens()->delete();
        $user->setAttribute('is_moderator', $this->isModerator($user));
        $user->setAttribute('has_password', $user->hasKnownPassword());

        return response()->json([
            'user' => $user,
            'token' => $user->createToken('vibe-web')->plainTextToken,
            'legal_setup_required' => ! $user->birth_date || ! $user->terms_accepted_at,
            'email_verified' => $user->hasVerifiedEmail(),
            'email_verification_required' => ! $user->hasVerifiedEmail(),
            'is_moderator' => $this->isModerator($user),
        ]);
    }

    public function completeLegalSetup(Request $request): JsonResponse
    {
        $data = $request->validate([
            'birth_date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'terms_accepted' => ['required', 'accepted'],
            'setup_token' => ['nullable', 'string'],
        ], [
            'birth_date.required' => 'A data de nascimento é obrigatória.',
            'terms_accepted.accepted' => 'É necessário aceitar os documentos legais para continuar.',
        ]);
        $this->ensureMinimumAge($data['birth_date']);

        $user = $request->user('sanctum');
        if ($request->filled('setup_token')) {
            $cacheKey = 'google-legal-setup:'.hash('sha256', $data['setup_token']);
            $userId = Cache::pull($cacheKey);
            abort_unless($userId, 422, 'Esta etapa de cadastro expirou. Inicie o login com Google novamente.');
            $user = User::findOrFail($userId);
        }
        abort_unless($user, 401);
        abort_if($user->suspended_at, 403, 'Esta conta está suspensa.');

        if (! $user->birth_date) {
            $user->birth_date = $data['birth_date'];
        } elseif (! $this->hasMinimumAge($user->birth_date)) {
            abort(403, 'O uso do Vibe é permitido apenas para maiores de 14 anos.');
        }
        if (! $user->terms_accepted_at) {
            $user->terms_accepted_at = now();
            $user->terms_version = '1.0';
            $user->accepted_ip = $request->ip();
        }
        $user->save();
        $user->tokens()->delete();
        $user->setAttribute('is_moderator', $this->isModerator($user));
        $user->setAttribute('has_password', $user->hasKnownPassword());

        return response()->json([
            'user' => $user,
            'token' => $user->createToken('vibe-web')->plainTextToken,
            'is_moderator' => $this->isModerator($user),
        ]);
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
        ], [
            'email.required' => 'O e-mail é obrigatório.',
            'email.email' => 'Digite um e-mail válido.',
        ]);

        Password::sendResetLink($data);

        return response()->json([
            'message' => 'Se o e-mail estiver cadastrado, enviaremos um link para redefinir sua senha.',
        ]);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ], [
            'token.required' => 'O código de redefinição é obrigatório.',
            'email.required' => 'O e-mail é obrigatório.',
            'email.email' => 'Digite um e-mail válido.',
            'password.required' => 'A senha é obrigatória.',
            'password.min' => 'A senha deve ter pelo menos :min caracteres.',
            'password.confirmed' => 'A confirmação da senha não confere.',
        ]);

        $status = Password::reset($data, function (User $user, string $password): void {
            $user->forceFill([
                'password' => Hash::make($password),
                'password_set_at' => now(),
                'remember_token' => Str::random(60),
            ])->save();
            $user->tokens()->delete();
        });

        if ($status !== Password::PASSWORD_RESET) {
            return response()->json(['message' => 'O link de redefinição é inválido ou expirou.'], 422);
        }

        return response()->json(['message' => 'Senha redefinida com sucesso.']);
    }

    public function showResetForm(Request $request, string $token)
    {
        $frontend = rtrim((string) config('services.vibe.frontend_url'), '/');
        $query = http_build_query(['reset_token' => $token, 'reset_email' => $request->query('email')]);

        return redirect()->away($frontend . '/?' . $query);
    }

    public function sendVerification(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user->hasVerifiedEmail()) {
            $user->sendEmailVerificationNotification();
        }

        return response()->json(['message' => 'Enviamos um novo link de confirmação para seu e-mail.']);
    }

    /**
     * Reenvio de confirmação sem token: quem cadastrou e perdeu o link
     * não consegue logar (login de não verificado não entrega token),
     * então a prova é e-mail + senha. A resposta é sempre a mesma,
     * exista a conta ou não, esteja verificada ou não, para não virar
     * oráculo de enumeração de e-mails.
     */
    public function resendVerification(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ], [
            'email.required' => 'O e-mail é obrigatório.',
            'email.email' => 'Digite um e-mail válido.',
            'password.required' => 'A senha é obrigatória.',
        ]);

        $user = User::where('email', $data['email'])->first();
        if ($user && ! $user->hasVerifiedEmail() && Hash::check($data['password'], $user->password)) {
            $user->sendEmailVerificationNotification();
        }

        return response()->json([
            'message' => 'Se houver uma conta aguardando confirmação para este e-mail, enviaremos um novo link.',
        ]);
    }

    public function verifyEmail(Request $request, int $id, string $hash)
    {
        $frontend = rtrim((string) config('services.vibe.frontend_url', 'http://localhost:5500'), '/');
        $user = User::find($id);
        $valid = $request->hasValidSignature()
            && $user
            && hash_equals(sha1($user->getEmailForVerification()), $hash);

        if (! $valid) {
            if ($request->expectsJson()) {
                return response()->json(['message' => 'Link de confirmação inválido ou expirado.'], 403);
            }

            return redirect()->away($frontend.'/?email_verification=invalid');
        }

        if (! $user->hasVerifiedEmail()) {
            $user->markEmailAsVerified();
        }

        if ($request->expectsJson()) {
            return response()->json(['message' => 'E-mail confirmado com sucesso.']);
        }

        return redirect()->away($frontend.'/?email_verification=confirmed');
    }

    public function me(Request $request): User
    {
        $user = $request->user();
        abort_if($user->suspended_at, 403, 'Esta conta está suspensa.');
        $user->setAttribute('is_moderator', $this->isModerator($user));
        $user->setAttribute('has_password', $user->hasKnownPassword());

        return $user;
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json(status: 204);
    }

    public function redirectToGoogle()
    {
        return Socialite::driver('google')->stateless()->redirect();
    }

    public function handleGoogleCallback()
    {
        try {
            $googleUser = Socialite::driver('google')->stateless()->user();
        } catch (\Throwable $e) {
            report($e);
            $frontend = rtrim((string) config('services.vibe.frontend_url', 'http://localhost:5500'), '/');
            return redirect()->away($frontend . '/?auth_error=' . urlencode('Falha ao autenticar com o Google.'));
        }

        $user = User::where('google_id', $googleUser->getId())
            ->orWhere('email', $googleUser->getEmail())
            ->first();

        if (! $user) {
            $baseUsername = Str::slug(explode('@', $googleUser->getEmail())[0], '_');
            if (empty($baseUsername) || strlen($baseUsername) < 3) {
                $baseUsername = 'user';
            }
            $baseUsername = substr($baseUsername, 0, 20);
            $username = $baseUsername;
            $counter = 1;
            while (User::where('username', $username)->exists()) {
                $username = $baseUsername . '_' . rand(100, 9999);
                if ($counter++ > 10) {
                    $username = 'vibe_' . Str::random(8);
                    break;
                }
            }

            $user = User::create([
                'name' => $googleUser->getName() ?: ($googleUser->getNickname() ?: 'Usuário Vibe'),
                'username' => $username,
                'email' => $googleUser->getEmail(),
                'google_id' => $googleUser->getId(),
                'avatar_url' => $googleUser->getAvatar(),
                'password' => Hash::make(Str::random(32)),
            ]);
        } else {
            if (! $user->google_id) {
                $user->update(['google_id' => $googleUser->getId()]);
            }
            if (! $user->avatar_url && $googleUser->getAvatar()) {
                $user->update(['avatar_url' => $googleUser->getAvatar()]);
            }
        }

        if (! $user->hasVerifiedEmail()) {
            $user->markEmailAsVerified();
        }

        $frontend = rtrim((string) config('services.vibe.frontend_url', 'http://localhost:5500'), '/');
        if ($user->suspended_at) {
            return redirect()->away($frontend . '/?auth_error=' . urlencode('Esta conta está suspensa.'));
        }
        if ($user->birth_date && ! $this->hasMinimumAge($user->birth_date)) {
            return redirect()->away($frontend . '/?auth_error=' . urlencode('O uso do Vibe é permitido apenas para maiores de 14 anos.'));
        }
        if (! $user->birth_date || ! $user->terms_accepted_at) {
            $setupToken = Str::random(64);
            Cache::put('google-legal-setup:'.hash('sha256', $setupToken), $user->id, now()->addMinutes(15));
            return redirect()->away($frontend . '/?google_setup_token=' . urlencode($setupToken));
        }

        $user->tokens()->delete();
        $token = $user->createToken('vibe-web')->plainTextToken;

        return redirect()->away($frontend . '/?google_token=' . $token);
    }

    private function ensureMinimumAge(string $birthDate): void
    {
        abort_unless($this->hasMinimumAge($birthDate), 422, 'O uso do Vibe é permitido apenas para maiores de 14 anos.');
    }

    private function hasMinimumAge(mixed $birthDate): bool
    {
        return $birthDate !== null && Carbon::parse($birthDate)->startOfDay()->lte(now()->startOfDay()->subYears(14));
    }
}
