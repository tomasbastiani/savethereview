<?php

namespace App\Http\Resources;

use Illuminate\Http\Resources\Json\JsonResource;

class RecoveryCaseResource extends JsonResource
{
    public function toArray($request): array
    {
        $ref = fn ($u) => $u ? ['id' => $u->id, 'name' => $u->name] : null;

        return [
            'id' => $this->id,
            'status' => $this->status,
            'branch' => $this->whenLoaded('branch', fn () => ['id' => $this->branch->id, 'name' => $this->branch->name]),
            'assigned_user' => $this->whenLoaded('assignedUser', fn () => $ref($this->assignedUser)),
            'rating' => $this->whenLoaded('rating', fn () => new RatingResource($this->rating)),
            'first_response_at' => $this->first_response_at,
            'resolved_at' => $this->resolved_at,
            'escalated_at' => $this->escalated_at,
            'resolution_summary' => $this->resolution_summary,
            'created_at' => $this->created_at,
            'notes' => $this->whenLoaded('notes', fn () => $this->notes->map(fn ($n) => [
                'id' => $n->id,
                'body' => $n->body,
                'user' => $ref($n->user),
                'created_at' => $n->created_at,
            ])->values()),
            'history' => $this->whenLoaded('statusHistory', fn () => $this->statusHistory->map(fn ($h) => [
                'id' => $h->id,
                'from_status' => $h->from_status,
                'to_status' => $h->to_status,
                'user' => $ref($h->user),
                'created_at' => $h->created_at,
            ])->values()),
        ];
    }
}
