<?php

namespace Tests;

use App\Models\Branch;
use App\Models\Company;
use App\Models\User;
use App\Services\CompanyRegistrar;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\Sanctum;

abstract class TestCase extends BaseTestCase
{
    use CreatesApplication, RefreshDatabase;

    /**
     * Creates a company (with default reasons), its owner and one branch.
     *
     * @return array{company: Company, owner: User, branch: Branch}
     */
    protected function makeCompany(string $name = 'Empresa A', array $branchAttrs = []): array
    {
        [$company, $owner] = app(CompanyRegistrar::class)->register($name, 'Dueño '.$name, uniqid('owner').'@test.com', 'password');
        $branch = Branch::factory()->create(array_merge(['company_id' => $company->id], $branchAttrs));

        return ['company' => $company, 'owner' => $owner, 'branch' => $branch];
    }

    protected function makeManager(Company $company, array $branches = [], array $attrs = []): User
    {
        $user = User::factory()->manager()->create(array_merge(['company_id' => $company->id], $attrs));
        $user->branches()->attach(collect($branches)->pluck('id')->all());

        return $user;
    }

    protected function actingAsUser(User $user): static
    {
        Sanctum::actingAs($user);

        return $this;
    }

    /** Forget the authenticated user so the next request resolves auth afresh. */
    protected function logoutGuards(): void
    {
        Auth::forgetGuards();
    }
}
