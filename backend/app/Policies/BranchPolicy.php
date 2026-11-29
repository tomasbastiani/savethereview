<?php

namespace App\Policies;

use App\Models\Branch;
use App\Models\User;

class BranchPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isOwner();
    }

    public function view(User $user, Branch $branch): bool
    {
        return $user->isOwner() && $user->company_id === $branch->company_id;
    }

    public function create(User $user): bool
    {
        return $user->isOwner();
    }

    public function update(User $user, Branch $branch): bool
    {
        return $this->view($user, $branch);
    }

    public function delete(User $user, Branch $branch): bool
    {
        return $this->view($user, $branch);
    }
}
