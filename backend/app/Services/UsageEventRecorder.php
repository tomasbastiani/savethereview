<?php

namespace App\Services;

use App\Models\UsageEvent;

class UsageEventRecorder
{
    public function record(string $type, int $companyId, ?int $branchId = null, ?int $userId = null, array $payload = []): UsageEvent
    {
        return UsageEvent::create([
            'company_id' => $companyId,
            'branch_id' => $branchId,
            'user_id' => $userId,
            'type' => $type,
            'payload' => $payload,
        ]);
    }
}
