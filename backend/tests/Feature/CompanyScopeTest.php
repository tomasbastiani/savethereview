<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Rating;
use App\Models\RecoveryCase;
use App\Models\User;
use Tests\TestCase;

class CompanyScopeTest extends TestCase
{
    public function test_global_scope_limits_queries_to_the_logged_in_company(): void
    {
        $a = $this->makeCompany('Empresa A');
        $b = $this->makeCompany('Empresa B');
        Rating::factory()->count(2)->create(['branch_id' => $a['branch']->id]);
        Rating::factory()->count(3)->create(['branch_id' => $b['branch']->id]);
        RecoveryCase::factory()->create(['rating_id' => Rating::factory()->create(['branch_id' => $b['branch']->id])->id]);

        $this->actingAs($a['owner']);

        $this->assertSame([$a['branch']->id], Branch::pluck('id')->all());
        $this->assertSame(2, Rating::count());
        $this->assertSame(0, RecoveryCase::count());
        $this->assertSame([$a['owner']->id], User::pluck('id')->all());
        $this->assertNull(Branch::find($b['branch']->id));
    }

    public function test_new_records_get_the_company_of_the_logged_in_user(): void
    {
        $a = $this->makeCompany('Empresa A');
        $this->actingAs($a['owner']);

        $branch = Branch::create(['name' => 'Nueva', 'code' => 'NEW']);

        $this->assertSame($a['company']->id, $branch->company_id);
        $this->assertSame(32, strlen($branch->public_token));
    }
}
