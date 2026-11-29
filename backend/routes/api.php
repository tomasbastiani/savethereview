<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BranchController;
use App\Http\Controllers\Api\CompanyController;
use App\Http\Controllers\Api\FeedbackReasonController;
use App\Http\Controllers\Api\PublicRatingController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/health', fn () => response()->json(['status' => 'ok', 'app' => config('app.name')]));

    // --- Public (no auth) ---------------------------------------------------
    Route::get('/public/branches/{token}', [PublicRatingController::class, 'show']);
    Route::post('/public/branches/{token}/ratings', [PublicRatingController::class, 'store'])
        ->middleware('throttle:public-ratings');

    // --- Auth -------------------------------------------------------------
    Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
    Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:10,1');

    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::get('/auth/me', [AuthController::class, 'me']);

        // --- Owner and manager (filtered by permissions) ------------------
        Route::get('/feedback-reasons', [FeedbackReasonController::class, 'index']);

        // --- Owner only ---------------------------------------------------
        Route::middleware('role:owner')->group(function () {
            Route::get('/company', [CompanyController::class, 'show']);
            Route::put('/company', [CompanyController::class, 'update']);

            Route::apiResource('branches', BranchController::class);
            Route::post('/branches/{branch}/regenerate-token', [BranchController::class, 'regenerateToken']);
            Route::get('/branches/{branch}/qr', [BranchController::class, 'qr']);

            Route::apiResource('users', UserController::class);

            Route::apiResource('feedback-reasons', FeedbackReasonController::class)->except('index');
        });
    });
});
