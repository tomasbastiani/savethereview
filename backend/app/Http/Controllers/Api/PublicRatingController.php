<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StorePublicRatingRequest;
use App\Models\Branch;
use App\Models\FeedbackReason;
use App\Services\RatingCaptureService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Public, unauthenticated endpoints used by the QR page.
 */
class PublicRatingController extends Controller
{
    public function show(string $token): JsonResponse
    {
        $branch = $this->findActiveBranch($token);
        if (! $branch) {
            return $this->inactive();
        }

        $reasons = FeedbackReason::withoutGlobalScopes()
            ->where('company_id', $branch->company_id)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get(['id', 'label']);

        return response()->json([
            'company' => ['name' => $branch->company->name, 'logo_url' => null],
            'branch' => ['name' => $branch->name],
            'reasons' => $reasons,
        ]);
    }

    public function store(Request $request, string $token, RatingCaptureService $service): JsonResponse
    {
        $branch = $this->findActiveBranch($token);
        if (! $branch) {
            return $this->inactive();
        }

        // Honeypot: bots fill hidden fields. Discard silently with the normal response.
        if (filled($request->input('website'))) {
            return $this->thankYou($branch);
        }

        $request->attributes->set('branch', $branch);
        /** @var StorePublicRatingRequest $validated */
        $validated = app(StorePublicRatingRequest::class);

        $service->capture($branch, $validated->validated(), $request->ip(), $request->userAgent());

        return $this->thankYou($branch);
    }

    /**
     * The one and only public response after rating. It is identical for every
     * score (no review gating, no incentives).
     */
    private function thankYou(Branch $branch): JsonResponse
    {
        return response()->json([
            'message' => config('savethereview.public_thank_you_message'),
            'google_review_url' => $branch->google_review_url,
        ], 201);
    }

    private function findActiveBranch(string $token): ?Branch
    {
        if (! preg_match('/^[A-Za-z0-9]{32}$/', $token)) {
            return null;
        }

        return Branch::withoutGlobalScopes()
            ->with('company')
            ->where('public_token', $token)
            ->where('is_active', true)
            ->first();
    }

    private function inactive(): JsonResponse
    {
        return response()->json(['message' => 'Este código ya no está activo.', 'code' => 'inactive'], 404);
    }
}
