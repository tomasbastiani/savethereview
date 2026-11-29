<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Rating;
use App\Models\RecoveryCase;
use App\Models\UsageEvent;
use Tests\TestCase;

class CaseManagementTest extends TestCase
{
    private function makeCase(Branch $branch, array $attrs = []): RecoveryCase
    {
        $rating = Rating::factory()->create(['branch_id' => $branch->id, 'score' => 1, 'is_low' => true]);

        return RecoveryCase::factory()->create(array_merge(['rating_id' => $rating->id], $attrs));
    }

    public function test_manager_only_sees_cases_and_ratings_of_their_branches(): void
    {
        ['company' => $company, 'branch' => $mine] = $this->makeCompany();
        $other = Branch::factory()->create(['company_id' => $company->id]);
        $manager = $this->makeManager($company, [$mine]);
        $myCase = $this->makeCase($mine);
        $otherCase = $this->makeCase($other);
        Rating::factory()->create(['branch_id' => $mine->id, 'score' => 5, 'is_low' => false]);

        $this->actingAsUser($manager);

        $this->assertSame([$myCase->id], collect($this->getJson('/api/v1/cases')->assertOk()->json('data'))->pluck('id')->all());
        $ratingBranches = collect($this->getJson('/api/v1/ratings')->assertOk()->json('data'))->pluck('branch.id')->unique()->values()->all();
        $this->assertSame([$mine->id], $ratingBranches);

        $this->getJson("/api/v1/cases/{$myCase->id}")->assertOk();
        $this->getJson("/api/v1/cases/{$otherCase->id}")->assertForbidden();
        $this->postJson("/api/v1/cases/{$otherCase->id}/notes", ['body' => 'x'])->assertForbidden();
        $this->patchJson("/api/v1/cases/{$otherCase->id}/status", ['status' => 'contacted'])->assertForbidden();
        $this->getJson("/api/v1/cases?branch_id={$other->id}")->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_owner_sees_all_cases_of_the_company(): void
    {
        ['company' => $company, 'owner' => $owner, 'branch' => $a] = $this->makeCompany();
        $b = Branch::factory()->create(['company_id' => $company->id]);
        $this->makeCase($a);
        $this->makeCase($b);

        $this->actingAsUser($owner)->getJson('/api/v1/cases')->assertOk()->assertJsonCount(2, 'data');
        $this->getJson("/api/v1/cases?branch_id={$b->id}")->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/cases?status=resolved')->assertJsonCount(0, 'data');
    }

    public function test_user_of_another_company_cannot_read_or_modify_cases_or_ratings(): void
    {
        $a = $this->makeCompany('A');
        $b = $this->makeCompany('B');
        $bCase = $this->makeCase($b['branch']);
        $bManager = $this->makeManager($b['company'], [$b['branch']]);

        $this->actingAsUser($a['owner']);

        $this->getJson("/api/v1/cases/{$bCase->id}")->assertNotFound();
        $this->postJson("/api/v1/cases/{$bCase->id}/notes", ['body' => 'hack'])->assertNotFound();
        $this->patchJson("/api/v1/cases/{$bCase->id}/status", ['status' => 'contacted'])->assertNotFound();
        $this->patchJson("/api/v1/cases/{$bCase->id}/assign", ['user_id' => $bManager->id])->assertNotFound();
        $this->getJson('/api/v1/cases')->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/ratings')->assertJsonCount(0, 'data');
        $this->getJson("/api/v1/ratings?branch_id={$b['branch']->id}")->assertJsonCount(0, 'data');

        $this->assertSame('open', $bCase->fresh()->status);
        $this->assertSame(0, $bCase->notes()->count());
    }

    public function test_case_detail_includes_rating_contact_notes_and_history(): void
    {
        ['owner' => $owner, 'branch' => $branch] = $this->makeCompany();
        $rating = Rating::factory()->create([
            'branch_id' => $branch->id, 'score' => 2, 'is_low' => true,
            'contact_name' => 'Lucía', 'contact_phone' => '+5491155555555', 'contact_consent' => true,
        ]);
        $case = RecoveryCase::factory()->create(['rating_id' => $rating->id]);

        $this->actingAsUser($owner)->postJson("/api/v1/cases/{$case->id}/notes", ['body' => 'La llamé'])->assertCreated();

        $this->getJson("/api/v1/cases/{$case->id}")
            ->assertOk()
            ->assertJsonPath('data.rating.score', 2)
            ->assertJsonPath('data.rating.contact_name', 'Lucía')
            ->assertJsonPath('data.notes.0.body', 'La llamé')
            ->assertJsonPath('data.notes.0.user.id', $owner->id)
            ->assertJsonStructure(['data' => ['history'], 'meta' => ['assignable_users', 'can_reopen', 'transitions']]);
    }

    public function test_valid_and_invalid_status_transitions(): void
    {
        ['company' => $company, 'branch' => $branch] = $this->makeCompany();
        $manager = $this->makeManager($company, [$branch]);
        $case = $this->makeCase($branch, ['assigned_user_id' => $manager->id]);
        $this->actingAsUser($manager);

        $this->patchJson("/api/v1/cases/{$case->id}/status", ['status' => 'open'])->assertStatus(422);
        $this->patchJson("/api/v1/cases/{$case->id}/status", ['status' => 'bogus'])->assertStatus(422);
        $this->patchJson("/api/v1/cases/{$case->id}/status", ['status' => 'contacted'])->assertOk()->assertJsonPath('data.status', 'contacted');
        $this->patchJson("/api/v1/cases/{$case->id}/status", ['status' => 'open'])->assertStatus(422);
        $this->patchJson("/api/v1/cases/{$case->id}/status", ['status' => 'resolved', 'resolution_summary' => 'Lo invitamos a volver y quedó conforme.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'resolved')
            ->assertJsonPath('data.resolution_summary', 'Lo invitamos a volver y quedó conforme.');
        $this->patchJson("/api/v1/cases/{$case->id}/status", ['status' => 'unresolved', 'resolution_summary' => 'x'])->assertStatus(422);

        $case->refresh();
        $this->assertNotNull($case->resolved_at);
        $this->assertSame(
            [['open', 'contacted'], ['contacted', 'resolved']],
            $case->statusHistory()->get()->map(fn ($h) => [$h->from_status, $h->to_status])->all()
        );
        $this->assertSame(1, UsageEvent::withoutGlobalScopes()->where('type', UsageEvent::CASE_RESOLVED)->count());
    }

    public function test_open_can_go_directly_to_unresolved(): void
    {
        ['owner' => $owner, 'branch' => $branch] = $this->makeCompany();
        $case = $this->makeCase($branch);

        $this->actingAsUser($owner)
            ->patchJson("/api/v1/cases/{$case->id}/status", ['status' => 'unresolved', 'resolution_summary' => 'No atendió'])
            ->assertOk()
            ->assertJsonPath('data.status', 'unresolved');
    }

    public function test_summary_is_required_to_close(): void
    {
        ['owner' => $owner, 'branch' => $branch] = $this->makeCompany();
        $case = $this->makeCase($branch);
        $this->actingAsUser($owner);

        $this->patchJson("/api/v1/cases/{$case->id}/status", ['status' => 'resolved'])
            ->assertStatus(422)->assertJsonValidationErrors('resolution_summary');
        $this->patchJson("/api/v1/cases/{$case->id}/status", ['status' => 'unresolved', 'resolution_summary' => '   '])
            ->assertStatus(422)->assertJsonValidationErrors('resolution_summary');
        $this->assertSame('open', $case->fresh()->status);
    }

    public function test_only_owner_can_reopen_a_closed_case(): void
    {
        ['company' => $company, 'owner' => $owner, 'branch' => $branch] = $this->makeCompany();
        $manager = $this->makeManager($company, [$branch]);
        $case = $this->makeCase($branch, ['status' => 'resolved', 'resolved_at' => now(), 'resolution_summary' => 'ok']);

        $this->actingAsUser($manager)
            ->patchJson("/api/v1/cases/{$case->id}/status", ['status' => 'open'])
            ->assertForbidden();
        $this->assertSame('resolved', $case->fresh()->status);

        $this->actingAsUser($owner)
            ->patchJson("/api/v1/cases/{$case->id}/status", ['status' => 'open'])
            ->assertOk()
            ->assertJsonPath('data.status', 'open')
            ->assertJsonPath('data.resolved_at', null)
            ->assertJsonPath('data.resolution_summary', null);
    }

    public function test_first_response_is_set_by_the_first_note(): void
    {
        ['owner' => $owner, 'branch' => $branch] = $this->makeCompany();
        $case = $this->makeCase($branch);
        $this->assertNull($case->first_response_at);

        $this->travelTo(now()->addMinutes(10));
        $this->actingAsUser($owner)->postJson("/api/v1/cases/{$case->id}/notes", ['body' => 'Primera'])->assertCreated();
        $first = $case->fresh()->first_response_at;
        $this->assertNotNull($first);

        $this->travelTo(now()->addMinutes(30));
        $this->postJson("/api/v1/cases/{$case->id}/notes", ['body' => 'Segunda'])->assertCreated();
        $this->assertTrue($first->equalTo($case->fresh()->first_response_at));
    }

    public function test_first_response_is_set_by_the_first_status_change(): void
    {
        ['owner' => $owner, 'branch' => $branch] = $this->makeCompany();
        $case = $this->makeCase($branch);

        $this->actingAsUser($owner)->patchJson("/api/v1/cases/{$case->id}/status", ['status' => 'contacted'])->assertOk();

        $this->assertNotNull($case->fresh()->first_response_at);
    }

    public function test_reassign_only_within_branch(): void
    {
        ['company' => $company, 'owner' => $owner, 'branch' => $branch] = $this->makeCompany();
        $other = Branch::factory()->create(['company_id' => $company->id]);
        $m1 = $this->makeManager($company, [$branch]);
        $m2 = $this->makeManager($company, [$branch]);
        $outsider = $this->makeManager($company, [$other]);
        $inactive = $this->makeManager($company, [$branch], ['is_active' => false]);
        ['owner' => $foreignOwner] = $this->makeCompany('B');
        $case = $this->makeCase($branch, ['assigned_user_id' => $m1->id]);

        $this->actingAsUser($m1)
            ->patchJson("/api/v1/cases/{$case->id}/assign", ['user_id' => $m2->id])
            ->assertOk()
            ->assertJsonPath('data.assigned_user.id', $m2->id);

        $this->patchJson("/api/v1/cases/{$case->id}/assign", ['user_id' => $outsider->id])->assertStatus(422);
        $this->patchJson("/api/v1/cases/{$case->id}/assign", ['user_id' => $inactive->id])->assertStatus(422);
        $this->patchJson("/api/v1/cases/{$case->id}/assign", ['user_id' => $foreignOwner->id])->assertStatus(422);
        $this->patchJson("/api/v1/cases/{$case->id}/assign", ['user_id' => $owner->id])->assertOk();
    }

    public function test_ratings_filters(): void
    {
        ['owner' => $owner, 'branch' => $branch] = $this->makeCompany();
        Rating::factory()->create(['branch_id' => $branch->id, 'score' => 5, 'is_low' => false, 'created_at' => now()->subDays(10)]);
        Rating::factory()->create(['branch_id' => $branch->id, 'score' => 1, 'is_low' => true, 'created_at' => now()]);
        $this->actingAsUser($owner);

        $this->getJson('/api/v1/ratings?score=5')->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/ratings?is_low=1')->assertJsonCount(1, 'data')->assertJsonPath('data.0.score', 1);
        $this->getJson('/api/v1/ratings?from='.now()->subDays(2)->format('Y-m-d'))->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/ratings?per_page=1')->assertJsonPath('meta.per_page', 1)->assertJsonPath('meta.total', 2);
        $this->getJson('/api/v1/ratings?per_page=500')->assertStatus(422);
        $this->getJson('/api/v1/ratings?from=29-11-2026')->assertStatus(422);
    }
}
