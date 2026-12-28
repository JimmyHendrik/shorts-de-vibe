<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CommentController;
use App\Http\Controllers\Api\VideoLikeController;
use App\Http\Controllers\Api\VideoUploadController;
use App\Http\Controllers\Api\VideoController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\FavoriteController;
use App\Http\Controllers\Api\FollowController;
use App\Http\Controllers\Api\PlaylistController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\FeedSafetyController;
use App\Http\Controllers\Api\ModerationController;
use App\Http\Controllers\Api\AccountController;
use App\Http\Controllers\Api\DirectMessageController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->group(function () {
    Route::get('/google/redirect', [AuthController::class, 'redirectToGoogle']);
    Route::get('/google/callback', [AuthController::class, 'handleGoogleCallback']);
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:auth-register');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:auth-login');
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:auth-password-reset');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:auth-password-reset');
    Route::post('/complete-legal', [AuthController::class, 'completeLegalSetup'])->middleware('throttle:auth-register');
    Route::get('/reset-password/{token}', [AuthController::class, 'showResetForm'])->name('password.reset');
    // Sem o middleware 'signed': a assinatura é conferida no controller
    // para link inválido/expirado cair na tela do front com caminho de
    // reenvio, em vez de uma página de erro crua.
    Route::get('/verify-email/{id}/{hash}', [AuthController::class, 'verifyEmail'])
        ->name('verification.verify');
    Route::post('/email/resend-verification', [AuthController::class, 'resendVerification'])
        ->middleware('throttle:auth-verification-public');
    // Canal de direitos sem login (exportar/excluir com código por e-mail).
    Route::post('/account/rights-code', [AccountController::class, 'requestRightsCode'])
        ->middleware('throttle:account-rights-code');
    Route::post('/account/rights/export', [AccountController::class, 'exportWithRightsCode'])
        ->middleware('throttle:account-rights-use');
    Route::delete('/account/rights', [AccountController::class, 'destroyWithRightsCode'])
        ->middleware('throttle:account-rights-use');
    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::post('/email/verification-notification', [AuthController::class, 'sendVerification'])->middleware('throttle:auth-verification');
        // Direitos do titular (exportar/excluir) ficam fora do gate
        // verified/legal.completed: conta incompleta, não verificada ou
        // suspensa também precisa conseguir exportar e excluir os dados.
        Route::get('/account/export', [AccountController::class, 'export'])->middleware('throttle:account-sensitive');
        Route::post('/account/deletion-code', [AccountController::class, 'requestDeletionCode'])->middleware('throttle:account-sensitive');
        Route::delete('/account', [AccountController::class, 'destroy'])->middleware('throttle:account-sensitive');
        Route::middleware(['verified', 'legal.completed'])->group(function () {
            Route::get('/profile', [ProfileController::class, 'show']);
            Route::patch('/profile', [ProfileController::class, 'update']);
            Route::post('/profile/image', [ProfileController::class, 'uploadImage'])->middleware('throttle:uploads');
            Route::patch('/account/credentials', [AccountController::class, 'updateCredentials'])->middleware('throttle:account-sensitive');
            Route::post('/account/credentials-code', [AccountController::class, 'requestCredentialsCode'])->middleware('throttle:account-sensitive');
            Route::get('/account/blocked-users', [AccountController::class, 'blockedUsers']);
            Route::get('/account/follow-requests', [AccountController::class, 'followRequests']);
            Route::post('/account/follow-requests/{followRequest}', [AccountController::class, 'decideFollowRequest']);
        });
    });
});

Route::middleware('throttle:public-api')->group(function (): void {
    Route::get('/legal/contact', fn () => response()->json([
        'privacy_contact' => config('services.vibe.privacy_contact'),
    ]));
    Route::get('/videos', [VideoController::class, 'index']);
    Route::get('/videos/{video}', [VideoController::class, 'show']);
    Route::post('/videos/{video}/view', [VideoController::class, 'registerView'])->middleware('throttle:metrics');
    Route::post('/videos/{video}/share', [VideoController::class, 'registerShare'])->middleware('throttle:metrics');
    Route::get('/videos/{video}/comments', [CommentController::class, 'index']);
    Route::get('/comments/{comment}/replies', [CommentController::class, 'replies']);
    Route::get('/users/recommended', [ProfileController::class, 'recommended']);
    Route::get('/users/{user}', [ProfileController::class, 'showUser']);
    Route::get('/users/{user}/followers', [FollowController::class, 'indexFollowers']);
    Route::get('/users/{user}/following', [FollowController::class, 'indexFollowing']);
});

Route::middleware(['auth:sanctum', 'verified', 'legal.completed', 'throttle:verified-actions'])->group(function () {
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::post('/notifications/read-all', [NotificationController::class, 'readAll']);
    Route::post('/notifications/{notification}/read', [NotificationController::class, 'markRead']);
    Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
    Route::get('/messages/conversations', [DirectMessageController::class, 'conversations']);
    Route::get('/messages', [DirectMessageController::class, 'index']);
    Route::post('/messages', [DirectMessageController::class, 'store'])->middleware('throttle:comments');
    Route::post('/users/{user}/block', [AccountController::class, 'block']);
    Route::delete('/users/{user}/block', [AccountController::class, 'unblock']);
    Route::post('/users/{user}/report', [FeedSafetyController::class, 'reportUser'])->middleware('throttle:reports');
    Route::get('/history/videos', [VideoController::class, 'history']);
    Route::get('/moderation/reports', [ModerationController::class, 'index']);
    Route::patch('/moderation/reports/{report}', [ModerationController::class, 'update']);
    Route::post('/videos/{video}/hide', [FeedSafetyController::class, 'hideVideo']);
    Route::post('/users/{user}/hide', [FeedSafetyController::class, 'hideUser']);
    Route::delete('/users/{user}/hide', [FeedSafetyController::class, 'unhideUser']);
    Route::get('/hidden-users', [FeedSafetyController::class, 'hiddenUsers']);
    Route::post('/videos/{video}/report', [FeedSafetyController::class, 'reportVideo'])->middleware('throttle:reports');
    Route::put('/videos/{video}/like', [VideoLikeController::class, 'store'])->middleware('idempotency');
    Route::delete('/videos/{video}/like', [VideoLikeController::class, 'destroy'])->middleware('idempotency');
    Route::post('/videos/{video}/comments', [CommentController::class, 'store'])->middleware('throttle:comments');
    Route::patch('/comments/{comment}/pin', [CommentController::class, 'togglePin']);
    Route::post('/comments/{comment}/report', [FeedSafetyController::class, 'reportComment'])->middleware('throttle:reports');
    Route::post('/messages/{message}/report', [FeedSafetyController::class, 'reportMessage'])->middleware('throttle:reports');
    Route::patch('/comments/{comment}', [CommentController::class, 'update']);
    Route::delete('/comments/{comment}', [CommentController::class, 'destroy']);
    Route::post('/videos/upload', [VideoUploadController::class, 'store'])->middleware('throttle:uploads');
    Route::delete('/videos/upload', [VideoUploadController::class, 'destroy'])->middleware('throttle:upload-cleanup');
    Route::post('/videos', [VideoController::class, 'store']);
    Route::patch('/videos/{video}', [VideoController::class, 'update']);
    Route::delete('/videos/{video}', [VideoController::class, 'destroy']);
    Route::patch('/videos/{video}/pin', [VideoController::class, 'togglePin']);
    Route::put('/videos/{video}/favorite', [FavoriteController::class, 'store'])->middleware('idempotency');
    Route::delete('/videos/{video}/favorite', [FavoriteController::class, 'destroy'])->middleware('idempotency');
    Route::put('/users/{user}/follow', [FollowController::class, 'store'])->middleware('idempotency');
    Route::delete('/users/{user}/follow', [FollowController::class, 'destroy'])->middleware('idempotency');
    Route::get('/playlists', [PlaylistController::class, 'index']);
    Route::get('/playlists/{playlist}', [PlaylistController::class, 'show']);
    Route::post('/playlists', [PlaylistController::class, 'store']);
    Route::delete('/playlists/{playlist}', [PlaylistController::class, 'destroy']);
    Route::put('/playlists/{playlist}/videos/{video}', [PlaylistController::class, 'addVideo']);
    Route::delete('/playlists/{playlist}/videos/{video}', [PlaylistController::class, 'removeVideo']);
});
