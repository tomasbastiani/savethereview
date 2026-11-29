<?php

namespace App\Policies;

use App\Models\RecoveryCase;
use App\Models\User;

class RecoveryCasePolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, RecoveryCase $case): bool
    {
        return $user->company_id === $case->company_id && $user->canAccessBranch($case->branch_id);
    }

    public function update(User $user, RecoveryCase $case): bool
    {
        return $this->view($user, $case);
    }

    /** Only owners can reopen a closed case. */
    public function reopen(User $user, RecoveryCase $case): bool
    {
        return $user->isOwner() && $this->view($user, $case);
    }
}
