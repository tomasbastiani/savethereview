<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\Paginates;
use App\Http\Controllers\Controller;
use App\Http\Requests\ListFilterRequest;
use App\Http\Resources\RatingResource;
use App\Models\Rating;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class RatingController extends Controller
{
    use Paginates;

    public function index(ListFilterRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Rating::class);
        $f = $request->validated();

        $ratings = Rating::query()
            ->visibleTo($request->user())
            ->with(['branch', 'reason', 'recoveryCase:id,rating_id'])
            ->when($f['branch_id'] ?? null, fn ($q, $v) => $q->where('branch_id', $v))
            ->when($f['from'] ?? null, fn ($q, $v) => $q->where('created_at', '>=', $v.' 00:00:00'))
            ->when($f['to'] ?? null, fn ($q, $v) => $q->where('created_at', '<=', $v.' 23:59:59'))
            ->when($f['score'] ?? null, fn ($q, $v) => $q->where('score', $v))
            ->when(isset($f['is_low']), fn ($q) => $q->where('is_low', $request->boolean('is_low')))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($this->perPage($request));

        return RatingResource::collection($ratings);
    }
}
