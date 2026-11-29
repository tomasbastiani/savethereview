<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\FeedbackReasonRequest;
use App\Http\Resources\FeedbackReasonResource;
use App\Models\FeedbackReason;
use App\Models\Rating;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\ValidationException;

class FeedbackReasonController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', FeedbackReason::class);

        $reasons = FeedbackReason::query()
            ->when($request->boolean('active_only'), fn ($q) => $q->where('is_active', true))
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        return FeedbackReasonResource::collection($reasons);
    }

    public function store(FeedbackReasonRequest $request): JsonResponse
    {
        $data = $request->validated();
        $data['sort_order'] ??= (int) FeedbackReason::max('sort_order') + 10;

        $reason = FeedbackReason::create($data);

        return (new FeedbackReasonResource($reason))->response()->setStatusCode(201);
    }

    public function show(FeedbackReason $feedbackReason): FeedbackReasonResource
    {
        $this->authorize('viewAny', FeedbackReason::class);

        return new FeedbackReasonResource($feedbackReason);
    }

    public function update(FeedbackReasonRequest $request, FeedbackReason $feedbackReason): FeedbackReasonResource
    {
        $feedbackReason->update($request->validated());

        return new FeedbackReasonResource($feedbackReason->fresh());
    }

    public function destroy(FeedbackReason $feedbackReason): JsonResponse
    {
        $this->authorize('delete', $feedbackReason);

        if (Rating::where('feedback_reason_id', $feedbackReason->id)->exists()) {
            throw ValidationException::withMessages([
                'label' => 'Este motivo ya se usó en calificaciones. Desactivalo para que no aparezca más.',
            ]);
        }

        $feedbackReason->delete();

        return response()->json(null, 204);
    }
}
