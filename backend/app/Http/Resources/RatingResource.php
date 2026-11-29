<?php

namespace App\Http\Resources;

use Illuminate\Http\Resources\Json\JsonResource;

class RatingResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id' => $this->id,
            'branch' => $this->whenLoaded('branch', fn () => ['id' => $this->branch->id, 'name' => $this->branch->name]),
            'score' => $this->score,
            'comment' => $this->comment,
            'reason' => $this->whenLoaded('reason', fn () => $this->reason ? ['id' => $this->reason->id, 'label' => $this->reason->label] : null),
            'contact_name' => $this->contact_name,
            'contact_email' => $this->contact_email,
            'contact_phone' => $this->contact_phone,
            'contact_consent' => $this->contact_consent,
            'channel' => $this->channel,
            'is_low' => $this->is_low,
            'case_id' => $this->whenLoaded('recoveryCase', fn () => $this->recoveryCase?->id),
            'created_at' => $this->created_at,
        ];
    }
}
