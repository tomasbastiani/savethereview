<?php

namespace App\Policies;

use App\Models\User;

class UserPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isOwner();
    }

    public function view(User $user, User $target): bool
    {
        return $user->isOwner() && $user->company_id === $target->company_id;
    }

    public function create(User $user): bool
    {
        return $user->isOwner();
    }

    /** Owners manage managers; an owner account can only be edited by itself. */
    public function update(User $user, User $target): bool
    {
        return $this->view($user, $target) && ($target->isManager() || $target->id === $user->id);
    }

    public function delete(User $user, User $target): bool
    {
        return $this->view($user, $target) && $target->isManager();
    }
}
