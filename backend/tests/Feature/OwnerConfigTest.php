<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\FeedbackReason;
use App\Models\Rating;
use App\Models\User;
use Tests\TestCase;

class OwnerConfigTest extends TestCase
{
    public function test_owner_can_view_and_update_company_settings(): void
    {
        ['owner' => $owner] = $this->makeCompany();
        $this->actingAsUser($owner);

        $this->getJson('/api/v1/company')->assertOk()->assertJsonPath('data.low_score_threshold', 3);

        $this->putJson('/api/v1/company', ['name' => 'Nuevo nombre', 'low_score_threshold' => 2, 'escalation_minutes' => 60])
            ->assertOk()
            ->assertJsonPath('data.name', 'Nuevo nombre')
            ->assertJsonPath('data.low_score_threshold', 2)
            ->assertJsonPath('data.escalation_minutes', 60);

        $this->putJson('/api/v1/company', ['low_score_threshold' => 9])->assertStatus(422);
    }

    public function test_owner_branch_crud_and_token_regeneration(): void
    {
        ['owner' => $owner] = $this->makeCompany();
        $this->actingAsUser($owner);

        $created = $this->postJson('/api/v1/branches', [
            'name' => 'Belgrano',
            'code' => 'BEL',
            'google_review_url' => 'https://g.page/r/belgrano/review',
            'low_score_threshold' => 2,
        ])->assertCreated()->json('data');

        $this->assertSame(32, strlen($created['public_token']));
        $this->assertStringEndsWith('/r/'.$created['public_token'], $created['public_url']);
        $this->assertSame(2, $created['effective_threshold']);

        $this->postJson('/api/v1/branches', ['name' => 'Otra', 'code' => 'BEL'])
            ->assertStatus(422)->assertJsonValidationErrors('code');

        $this->putJson("/api/v1/branches/{$created['id']}", ['low_score_threshold' => null])
            ->assertOk()->assertJsonPath('data.effective_threshold', 3);

        $regenerated = $this->postJson("/api/v1/branches/{$created['id']}/regenerate-token")->assertOk()->json('data');
        $this->assertNotSame($created['public_token'], $regenerated['public_token']);
        $this->getJson("/api/v1/public/branches/{$created['public_token']}")->assertNotFound();

        $this->deleteJson("/api/v1/branches/{$created['id']}")->assertNoContent();
    }

    public function test_branch_with_ratings_cannot_be_deleted(): void
    {
        ['owner' => $owner, 'branch' => $branch] = $this->makeCompany();
        Rating::factory()->create(['branch_id' => $branch->id]);

        $this->actingAsUser($owner)->deleteJson("/api/v1/branches/{$branch->id}")->assertStatus(422);
        $this->assertNotNull(Branch::find($branch->id));
    }

    public function test_qr_downloads_in_png_and_svg(): void
    {
        ['owner' => $owner, 'branch' => $branch] = $this->makeCompany();
        $this->actingAsUser($owner);

        $png = $this->get("/api/v1/branches/{$branch->id}/qr?format=png")->assertOk();
        $this->assertSame('image/png', $png->headers->get('Content-Type'));
        $this->assertStringStartsWith("\x89PNG", $png->getContent());

        $svg = $this->get("/api/v1/branches/{$branch->id}/qr?format=svg")->assertOk();
        $this->assertStringContainsString('image/svg+xml', $svg->headers->get('Content-Type'));
        $this->assertStringContainsString('<svg', $svg->getContent());

        $this->getJson("/api/v1/branches/{$branch->id}/qr?format=gif")->assertStatus(422);
    }

    public function test_owner_manages_managers_and_branch_assignments(): void
    {
        ['owner' => $owner, 'branch' => $branch, 'company' => $company] = $this->makeCompany();
        $other = Branch::factory()->create(['company_id' => $company->id]);
        $this->actingAsUser($owner);

        $user = $this->postJson('/api/v1/users', [
            'name' => 'Encargada',
            'email' => 'encargada@test.com',
            'password' => 'password123',
            'branch_ids' => [$branch->id],
        ])->assertCreated()->assertJsonPath('data.role', 'manager')->json('data');

        $this->assertSame([$branch->id], collect($user['branches'])->pluck('id')->all());

        $this->putJson("/api/v1/users/{$user['id']}", ['branch_ids' => [$branch->id, $other->id], 'is_active' => false])
            ->assertOk()
            ->assertJsonPath('data.is_active', false)
            ->assertJsonCount(2, 'data.branches');

        $this->getJson('/api/v1/users')->assertOk()->assertJsonCount(2, 'data');
        $this->deleteJson("/api/v1/users/{$user['id']}")->assertNoContent();
        $this->deleteJson("/api/v1/users/{$owner->id}")->assertForbidden();
    }

    public function test_cannot_assign_branches_of_another_company(): void
    {
        ['owner' => $owner] = $this->makeCompany('A');
        ['branch' => $foreign] = $this->makeCompany('B');

        $this->actingAsUser($owner)->postJson('/api/v1/users', [
            'name' => 'X', 'email' => 'x@test.com', 'password' => 'password123', 'branch_ids' => [$foreign->id],
        ])->assertStatus(422)->assertJsonValidationErrors('branch_ids.0');
    }

    public function test_feedback_reason_crud(): void
    {
        ['owner' => $owner] = $this->makeCompany();
        $this->actingAsUser($owner);

        $this->getJson('/api/v1/feedback-reasons')->assertOk()->assertJsonCount(6, 'data');

        $id = $this->postJson('/api/v1/feedback-reasons', ['label' => 'Ruido'])->assertCreated()->json('data.id');
        $this->putJson("/api/v1/feedback-reasons/{$id}", ['is_active' => false])->assertOk()->assertJsonPath('data.is_active', false);
        $this->getJson('/api/v1/feedback-reasons?active_only=1')->assertJsonCount(6, 'data');
        $this->deleteJson("/api/v1/feedback-reasons/{$id}")->assertNoContent();
    }

    public function test_used_feedback_reason_cannot_be_deleted(): void
    {
        ['owner' => $owner, 'branch' => $branch] = $this->makeCompany();
        $reason = FeedbackReason::withoutGlobalScopes()->where('company_id', $owner->company_id)->first();
        Rating::factory()->create(['branch_id' => $branch->id, 'feedback_reason_id' => $reason->id]);

        $this->actingAsUser($owner)->deleteJson("/api/v1/feedback-reasons/{$reason->id}")->assertStatus(422);
    }

    public function test_manager_cannot_use_owner_endpoints(): void
    {
        ['company' => $company, 'branch' => $branch] = $this->makeCompany();
        $manager = $this->makeManager($company, [$branch]);
        $this->actingAsUser($manager);

        $this->getJson('/api/v1/company')->assertForbidden();
        $this->putJson('/api/v1/company', ['name' => 'x'])->assertForbidden();
        $this->getJson('/api/v1/branches')->assertForbidden();
        $this->postJson('/api/v1/branches', ['name' => 'x', 'code' => 'x'])->assertForbidden();
        $this->getJson('/api/v1/users')->assertForbidden();
        $this->postJson('/api/v1/feedback-reasons', ['label' => 'x'])->assertForbidden();
        $this->getJson("/api/v1/branches/{$branch->id}/qr")->assertForbidden();
        // Managers can read the reasons list (used for filters).
        $this->getJson('/api/v1/feedback-reasons')->assertOk();
    }

    public function test_owner_cannot_touch_resources_of_another_company(): void
    {
        $a = $this->makeCompany('A');
        $b = $this->makeCompany('B');
        $bManager = $this->makeManager($b['company'], [$b['branch']]);
        $bReason = FeedbackReason::withoutGlobalScopes()->where('company_id', $b['company']->id)->first();
        $this->actingAsUser($a['owner']);

        $this->getJson("/api/v1/branches/{$b['branch']->id}")->assertNotFound();
        $this->putJson("/api/v1/branches/{$b['branch']->id}", ['name' => 'hack'])->assertNotFound();
        $this->deleteJson("/api/v1/branches/{$b['branch']->id}")->assertNotFound();
        $this->postJson("/api/v1/branches/{$b['branch']->id}/regenerate-token")->assertNotFound();
        $this->get("/api/v1/branches/{$b['branch']->id}/qr")->assertNotFound();
        $this->getJson("/api/v1/users/{$bManager->id}")->assertNotFound();
        $this->putJson("/api/v1/users/{$bManager->id}", ['name' => 'hack'])->assertNotFound();
        $this->deleteJson("/api/v1/users/{$bManager->id}")->assertNotFound();
        $this->putJson("/api/v1/feedback-reasons/{$bReason->id}", ['label' => 'hack'])->assertNotFound();

        $listed = collect($this->getJson('/api/v1/branches')->json('data'))->pluck('id');
        $this->assertFalse($listed->contains($b['branch']->id));

        $this->assertSame($b['branch']->name, Branch::withoutGlobalScopes()->find($b['branch']->id)->name);
        $this->assertNotSame('hack', User::withoutGlobalScopes()->find($bManager->id)->name);
    }
}
