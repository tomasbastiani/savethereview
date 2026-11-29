<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\RecoveryCase;
use App\Models\User;

class CaseAssigner
{
    /**
     * Picks the active manager of the branch with the fewest open cases
     * (ties broken by lowest id). Returns null when the branch has none.
     */
    public function pickFor(Branch $branch): ?User
    {
        return User::withoutGlobalScopes()
            ->where('users.company_id', $branch->company_id)
            ->where('users.role', User::ROLE_MANAGER)
            ->where('users.is_active', true)
            ->whereHas('branches', fn ($q) => $q->where('branches.id', $branch->id))
            ->withCount(['assignedCases as open_cases_count' => fn ($q) => $q
                ->withoutGlobalScopes()
                ->whereIn('status', [RecoveryCase::STATUS_OPEN, RecoveryCase::STATUS_CONTACTED])])
            ->orderBy('open_cases_count')
            ->orderBy('users.id')
            ->first();
    }
}
