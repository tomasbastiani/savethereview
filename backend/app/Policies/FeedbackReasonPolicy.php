<?php

namespace App\Policies;

use App\Models\FeedbackReason;
use App\Models\User;

class FeedbackReasonPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return $user->isOwner();
    }

    public function update(User $user, FeedbackReason $reason): bool
    {
        return $user->isOwner() && $user->company_id === $reason->company_id;
    }

    public function delete(User $user, FeedbackReason $reason): bool
    {
        return $this->update($user, $reason);
    }
}
