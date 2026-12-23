<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Report;
use App\Models\User;
use App\Notifications\AccountAccessCode;
use App\Notifications\AccountDeletionCode;
use App\Notifications\EmailChangedNotice;
use App\Services\CloudinaryImageUploader;
use App\Services\CloudinaryVideoUploader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class AccountController extends Controller
{
    private const DELETION_CODE_TTL_MINUTES = 15;

    private const DELETION_CODE_MAX_ATTEMPTS = 5;

    public function export(Request $request): StreamedResponse
    {
        return $this->exportResponse($request->user());
    }

    private function exportResponse(User $user): StreamedResponse
    {
        $user->load([
            'videos' => fn ($query) => $query->withCount(['likes', 'comments', 'favorites']),
            'comments.video:id,description',
        ]);
        $data = [
            'exported_at' => now()->toIso8601String(),
            'account' => $user->only([
                'id', 'name', 'username', 'email', 'bio', 'birth_date',
                'terms_accepted_at', 'terms_version', 'accepted_ip', 'created_at',
            ]),
            'videos' => $user->videos->map(fn ($video) => [
                'id' => $video->id,
                'description' => $video->description,
                'location' => $video->location,
                'video_url' => $video->video_url,
                'visibility' => $video->visibility,
                'status' => $video->status,
                'view_count' => $video->view_count,
                'likes_count' => $video->likes_count,
                'comments_count' => $video->comments_count,
                'favorites_count' => $video->favorites_count,
                'created_at' => $video->created_at,
            ])->values(),
            'comments' => $user->comments->map(fn ($comment) => [
                'body' => $comment->body,
                'video_id' => $comment->video_id,
                'video_description' => $comment->video?->description,
                'created_at' => $comment->created_at,
            ])->values(),
            'statistics' => [
                'likes_received' => $user->videos()->withCount('likes')->get()->sum('likes_count'),
                'comments_received' => $user->videos()->withCount('comments')->get()->sum('comments_count'),
                'views' => (int) $user->videos()->sum('view_count'),
            ],
        ];

        return response()->streamDownload(
            static function () use ($data): void {
                echo json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
            },
            'meus-dados-vibe.json',
            ['Content-Type' => 'application/json; charset=utf-8'],
        );
    }

    /**
     * Código para definir senha em conta Google que ainda não tem senha
     * conhecida. Com senha já definida, a troca exige a senha atual e
     * este código não é emitido.
     */
    public function requestCredentialsCode(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless(
            $user->google_id && ! $user->hasKnownPassword(),
            422,
            'Sua conta já tem senha: confirme a senha atual para alterar os dados de acesso.',
        );

        $this->issueAccountCode($user, 'credentials');

        return response()->json([
            'message' => 'Enviamos um código de confirmação para o e-mail da sua conta.',
        ]);
    }

    public function updateCredentials(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'current_password' => ['nullable', 'string'],
            'confirmation_code' => ['nullable', 'string', 'digits:6'],
            'email' => ['sometimes', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user)],
            'password' => ['sometimes', 'string', 'min:8', 'confirmed'],
        ]);
        abort_unless(isset($data['email']) || isset($data['password']), 422, 'Informe um novo e-mail ou uma nova senha.');

        $passwordConfirmed = filled($data['current_password'] ?? null)
            && Hash::check($data['current_password'], $user->password);
        // Conta Google sem senha conhecida confirma com código por e-mail;
        // quem já tem senha conhecida não pode trocar só com o código.
        $codeConfirmed = $user->google_id
            && ! $user->hasKnownPassword()
            && filled($data['confirmation_code'] ?? null)
            && $this->accountCodeMatches($user, 'credentials', $data['confirmation_code']);
        abort_unless(
            $passwordConfirmed || $codeConfirmed,
            422,
            $user->google_id && ! $user->hasKnownPassword()
                ? 'Informe o código de confirmação enviado ao seu e-mail para definir sua senha.'
                : 'A senha atual não confere.',
        );

        $oldEmail = $user->email;
        $emailChanged = isset($data['email']) && $data['email'] !== $user->email;
        if ($emailChanged) {
            $user->email = $data['email'];
            $user->email_verified_at = null;
        }
        if (isset($data['password'])) {
            $user->password = Hash::make($data['password']);
            $user->password_set_at = now();
            $user->tokens()->delete();
        } elseif ($passwordConfirmed && ! $user->hasKnownPassword()) {
            // Provou conhecer a senha atual: registra para os próximos fluxos.
            $user->password_set_at = now();
        }
        $user->save();
        if ($codeConfirmed) {
            Cache::forget($this->accountCodeCacheKey($user, 'credentials'));
        }
        if ($emailChanged) {
            Notification::route('mail', $oldEmail)
                ->notify(new EmailChangedNotice($user->username, $user->email));
        }
        if (! $user->hasVerifiedEmail()) {
            $user->sendEmailVerificationNotification();
        }

        return response()->json([
            'message' => 'Dados de acesso atualizados. Confirme o novo e-mail, se aplicável.',
            'has_password' => $user->hasKnownPassword(),
            ... (isset($data['password']) ? ['token' => $user->createToken('vibe-web')->plainTextToken] : []),
        ]);
    }

    /**
     * Envia um código de confirmação por e-mail para contas Google, que
     * podem não ter uma senha conhecida. O código é de uso único, expira
     * em poucos minutos e fica guardado apenas como hash.
     */
    public function requestDeletionCode(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->google_id, 422, 'Contas com senha confirmam a exclusão informando a senha atual.');

        $this->issueAccountCode($user, 'deletion');

        return response()->json([
            'message' => 'Enviamos um código de confirmação para o e-mail da sua conta.',
        ]);
    }

    /**
     * Canal de direitos sem login: quem não consegue entrar (suspenso,
     * não verificado, sem token válido) pede um código ao e-mail da
     * conta para exportar ou excluir os dados. Resposta sempre igual,
     * exista a conta ou não, e o código só serve para a ação pedida.
     */
    public function requestRightsCode(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'action' => ['required', Rule::in(['export', 'delete'])],
        ]);

        $user = User::where('email', $data['email'])->first();
        if ($user) {
            $this->issueAccountCode($user, 'rights-'.$data['action']);
        }

        return response()->json([
            'message' => 'Se houver uma conta para este e-mail, enviaremos um código de confirmação.',
        ]);
    }

    public function exportWithRightsCode(Request $request): StreamedResponse|JsonResponse
    {
        $user = $this->userFromRightsCode($request, 'export');
        if (! $user) {
            return response()->json(['message' => 'Código inválido ou expirado.'], 422);
        }
        Cache::forget($this->accountCodeCacheKey($user, 'rights-export'));

        return $this->exportResponse($user);
    }

    public function destroyWithRightsCode(
        Request $request,
        CloudinaryImageUploader $imageUploader,
        CloudinaryVideoUploader $videoUploader,
    ): JsonResponse {
        $user = $this->userFromRightsCode($request, 'delete');
        if (! $user) {
            return response()->json(['message' => 'Código inválido ou expirado.'], 422);
        }

        return $this->deleteAccount($user, $imageUploader, $videoUploader);
    }

    private function userFromRightsCode(Request $request, string $action): ?User
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'code' => ['required', 'string', 'digits:6'],
        ]);

        $user = User::where('email', $data['email'])->first();
        if (! $user || ! $this->accountCodeMatches($user, 'rights-'.$action, $data['code'])) {
            return null;
        }

        return $user;
    }

    public function destroy(
        Request $request,
        CloudinaryImageUploader $imageUploader,
        CloudinaryVideoUploader $videoUploader,
    ): JsonResponse {
        $user = $request->user();
        $data = $request->validate([
            'password' => ['nullable', 'string'],
            'deletion_code' => ['nullable', 'string', 'digits:6'],
        ]);
        $passwordConfirmed = filled($data['password'] ?? null) && Hash::check($data['password'], $user->password);
        $codeConfirmed = $user->google_id
            && filled($data['deletion_code'] ?? null)
            && $this->accountCodeMatches($user, 'deletion', $data['deletion_code']);
        abort_unless(
            $passwordConfirmed || $codeConfirmed,
            422,
            $user->google_id
                ? 'Confirme sua senha ou informe o código de confirmação enviado ao seu e-mail para excluir a conta.'
                : 'Confirme sua senha para excluir a conta.',
        );

        return $this->deleteAccount($user, $imageUploader, $videoUploader);
    }

    private function deleteAccount(
        User $user,
        CloudinaryImageUploader $imageUploader,
        CloudinaryVideoUploader $videoUploader,
    ): JsonResponse {
        try {
            foreach ($user->videos()->get() as $video) {
                if ($video->cloudinary_public_id) {
                    $videoUploader->delete($video->cloudinary_public_id);
                }
                $thumbnailId = $this->cloudinaryPublicId($video->thumbnail_url, "vibe-shorts/videos/{$user->id}/thumbnails/");
                if ($thumbnailId) {
                    $imageUploader->delete($thumbnailId);
                }
            }
            foreach ([$user->avatar_url, $user->cover_url] as $profileImage) {
                $imageId = $this->cloudinaryPublicId($profileImage, "vibe-shorts/profiles/{$user->id}/");
                if ($imageId) {
                    $imageUploader->delete($imageId);
                }
            }
        } catch (Throwable $exception) {
            report($exception);
            return response()->json(['message' => 'Não foi possível remover todos os arquivos da conta. Nenhum dado cadastral foi excluído; tente novamente mais tarde.'], 503);
        }

        DB::transaction(function () use ($user): void {
            DB::table('sessions')->where('user_id', $user->id)->delete();
            DB::table('password_reset_tokens')->where('email', $user->email)->delete();
            Report::where('target_type', 'user')->where('target_id', $user->id)->delete();
            Cache::forget($this->accountCodeCacheKey($user, 'deletion'));
            Cache::forget($this->accountCodeCacheKey($user, 'credentials'));
            Cache::forget($this->accountCodeCacheKey($user, 'rights-export'));
            Cache::forget($this->accountCodeCacheKey($user, 'rights-delete'));
            $user->tokens()->delete();
            $user->delete();
        });

        return response()->json(status: 204);
    }

    public function blockedUsers(Request $request): JsonResponse
    {
        return response()->json([
            'data' => $request->user()->blockedUsers()->select('users.id', 'users.name', 'users.username', 'users.avatar_url')->get(),
        ]);
    }

    public function block(Request $request, User $user): JsonResponse
    {
        abort_if($user->is($request->user()), 422, 'Você não pode bloquear a própria conta.');
        DB::transaction(function () use ($request, $user): void {
            $request->user()->blockedUsers()->syncWithoutDetaching([$user->id]);
            DB::table('follows')->where(function ($query) use ($request, $user): void {
                $query->where('follower_id', $request->user()->id)->where('following_id', $user->id);
            })->orWhere(function ($query) use ($request, $user): void {
                $query->where('follower_id', $user->id)->where('following_id', $request->user()->id);
            })->delete();
            DB::table('follow_requests')->where(function ($query) use ($request, $user): void {
                $query->where('requester_id', $request->user()->id)->where('requested_id', $user->id);
            })->orWhere(function ($query) use ($request, $user): void {
                $query->where('requester_id', $user->id)->where('requested_id', $request->user()->id);
            })->delete();
        });

        return response()->json(['message' => 'Usuário bloqueado.']);
    }

    public function unblock(Request $request, User $user): JsonResponse
    {
        $request->user()->blockedUsers()->detach($user->id);
        return response()->json(['message' => 'Usuário desbloqueado.']);
    }

    public function followRequests(Request $request): JsonResponse
    {
        $requests = DB::table('follow_requests')
            ->join('users', 'users.id', '=', 'follow_requests.requester_id')
            ->where('follow_requests.requested_id', $request->user()->id)
            ->where('follow_requests.status', 'pending')
            ->select('follow_requests.id', 'users.id as user_id', 'users.name', 'users.username', 'users.avatar_url')
            ->orderByDesc('follow_requests.created_at')->get();
        return response()->json(['data' => $requests]);
    }

    public function decideFollowRequest(Request $request, int $followRequest): JsonResponse
    {
        $data = $request->validate(['accept' => ['required', 'boolean']]);
        $record = DB::table('follow_requests')
            ->where('id', $followRequest)
            ->where('requested_id', $request->user()->id)
            ->where('status', 'pending')
            ->first();
        abort_unless($record, 404);

        DB::transaction(function () use ($request, $record, $data): void {
            DB::table('follow_requests')->where('id', $record->id)->update([
                'status' => $data['accept'] ? 'accepted' : 'rejected',
                'updated_at' => now(),
            ]);
            if ($data['accept']) {
                DB::table('follows')->insertOrIgnore([
                    'follower_id' => $record->requester_id,
                    'following_id' => $record->requested_id,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        });

        return response()->json(['message' => $data['accept'] ? 'Solicitação aceita.' : 'Solicitação recusada.']);
    }

    private function issueAccountCode(User $user, string $purpose): void
    {
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        Cache::put($this->accountCodeCacheKey($user, $purpose), [
            'hash' => $this->hashAccountCode($user, $purpose, $code),
            'attempts' => 0,
            'expires_at' => now()->addMinutes(self::DELETION_CODE_TTL_MINUTES)->timestamp,
        ], now()->addMinutes(self::DELETION_CODE_TTL_MINUTES));

        $user->notify($purpose === 'deletion'
            ? new AccountDeletionCode($code, self::DELETION_CODE_TTL_MINUTES)
            : new AccountAccessCode($code, $purpose, self::DELETION_CODE_TTL_MINUTES));
    }

    private function accountCodeCacheKey(User $user, string $purpose): string
    {
        // A chave da exclusão logada é a mesma desde a Fase 1.
        return $purpose === 'deletion'
            ? 'account-deletion-code:'.$user->id
            : 'account-code:'.$purpose.':'.$user->id;
    }

    private function hashAccountCode(User $user, string $purpose, string $code): string
    {
        // Vincula o hash à conta e à finalidade: código de uma ação não
        // serve para outra, nem para outra conta. A exclusão logada
        // mantém o formato da Fase 1 para não invalidar códigos em voo.
        $material = $purpose === 'deletion' ? $code : $purpose.':'.$user->id.':'.$code;

        return hash_hmac('sha256', $material, (string) config('app.key'));
    }

    private function accountCodeMatches(User $user, string $purpose, string $code): bool
    {
        $cacheKey = $this->accountCodeCacheKey($user, $purpose);
        $stored = Cache::get($cacheKey);
        if (! is_array($stored) || ! isset($stored['hash'], $stored['attempts'], $stored['expires_at'])) {
            return false;
        }
        if ((int) $stored['attempts'] >= self::DELETION_CODE_MAX_ATTEMPTS) {
            Cache::forget($cacheKey);

            return false;
        }
        if (hash_equals((string) $stored['hash'], $this->hashAccountCode($user, $purpose, $code))) {
            return true;
        }

        $stored['attempts'] = (int) $stored['attempts'] + 1;
        $secondsLeft = (int) $stored['expires_at'] - now()->timestamp;
        if ($stored['attempts'] >= self::DELETION_CODE_MAX_ATTEMPTS || $secondsLeft <= 0) {
            Cache::forget($cacheKey);
        } else {
            Cache::put($cacheKey, $stored, now()->addSeconds($secondsLeft));
        }

        return false;
    }

    private function cloudinaryPublicId(?string $url, string $ownerPrefix): ?string
    {
        if (! $url || ! str_starts_with($url, 'https://res.cloudinary.com/')) {
            return null;
        }
        $path = (string) parse_url($url, PHP_URL_PATH);
        if (! preg_match('~/(?:image|video)/upload/(?:[^/]+/)*v\d+/(.+)$~', $path, $matches)) {
            return null;
        }
        $publicId = preg_replace('~\.[^./]+$~', '', $matches[1]);
        return is_string($publicId) && str_starts_with($publicId, $ownerPrefix) ? $publicId : null;
    }
}
