<?php

namespace App\Http\Resources;

use Illuminate\Http\Resources\Json\JsonResource;

class BranchResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'code' => $this->code,
            'address' => $this->address,
            'public_token' => $this->public_token,
            'public_url' => $this->publicUrl(),
            'google_review_url' => $this->google_review_url,
            'low_score_threshold' => $this->low_score_threshold,
            'effective_threshold' => $this->effectiveThreshold(),
            'is_active' => $this->is_active,
            'managers' => $this->whenLoaded('managers', fn () => $this->managers->map(fn ($u) => ['id' => $u->id, 'name' => $u->name])->values()),
            'ratings_count' => $this->whenCounted('ratings'),
            'created_at' => $this->created_at,
        ];
    }
}
