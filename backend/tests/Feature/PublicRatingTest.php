<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\FeedbackReason;
use App\Models\Rating;
use App\Models\RecoveryCase;
use App\Models\UsageEvent;
use App\Notifications\CaseOpenedNotification;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class PublicRatingTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
    }

    private function url(Branch $branch): string
    {
        return "/api/v1/public/branches/{$branch->public_token}/ratings";
    }

    public function test_public_branch_info_lists_only_active_reasons(): void
    {
        ['company' => $company, 'branch' => $branch] = $this->makeCompany('Parrilla');
        FeedbackReason::withoutGlobalScopes()->where('company_id', $company->id)->where('label', 'Precio')->update(['is_active' => false]);

        $this->getJson("/api/v1/public/branches/{$branch->public_token}")
            ->assertOk()
            ->assertJsonPath('company.name', 'Parrilla')
            ->assertJsonPath('branch.name', $branch->name)
            ->assertJsonCount(5, 'reasons')
            ->assertJsonMissing(['label' => 'Precio']);
    }

    /** 9.2 — mandatory anti review gating test. */
    public function test_public_response_is_identical_for_low_and_high_scores(): void
    {
        ['branch' => $branch] = $this->makeCompany('A', ['google_review_url' => 'https://g.page/r/ejemplo/review']);

        $low = $this->postJson($this->url($branch), ['score' => 1, 'comment' => 'Malísimo'])->assertCreated();
        $high = $this->postJson($this->url($branch), ['score' => 5, 'comment' => 'Excelente'])->assertCreated();

        $this->assertSame($low->json(), $high->json());
        $this->assertSame(['message', 'google_review_url'], array_keys($low->json()));
        $this->assertSame('https://g.page/r/ejemplo/review', $low->json('google_review_url'));
        $this->assertSame($low->getStatusCode(), $high->getStatusCode());

        // The text never mentions prizes, discounts or conditions.
        foreach (['premio', 'descuento', 'regalo', 'cupón', 'cupon', 'beneficio'] as $word) {
            $this->assertStringNotContainsStringIgnoringCase($word, $low->getContent());
        }

        // Only the internal side changes: the low one opened a case.
        $this->assertSame(1, RecoveryCase::withoutGlobalScopes()->count());
    }

    public function test_public_response_is_identical_for_every_score(): void
    {
        ['branch' => $branch] = $this->makeCompany('A', ['google_review_url' => 'https://g.page/r/x/review']);

        $bodies = collect(range(1, 5))->map(fn ($s) => $this->postJson($this->url($branch), ['score' => $s])->assertCreated()->json());

        $this->assertCount(1, $bodies->unique(fn ($b) => json_encode($b)));
    }

    public function test_low_rating_opens_case_assigned_to_least_busy_manager_and_notifies(): void
    {
        ['company' => $company, 'branch' => $branch] = $this->makeCompany();
        $busy = $this->makeManager($company, [$branch]);
        $free = $this->makeManager($company, [$branch]);
        $this->makeManager($company, [$branch], ['is_active' => false]);
        RecoveryCase::factory()->create([
            'rating_id' => Rating::factory()->create(['branch_id' => $branch->id, 'score' => 1, 'is_low' => true])->id,
            'assigned_user_id' => $busy->id,
        ]);

        $this->postJson($this->url($branch), [
            'score' => 2,
            'comment' => 'Tardaron mucho',
            'contact_name' => 'Lucía',
            'contact_email' => 'lucia@example.com',
            'contact_consent' => true,
        ])->assertCreated();

        $rating = Rating::withoutGlobalScopes()->latest('id')->first();
        $this->assertTrue($rating->is_low);
        $this->assertTrue($rating->contact_consent);

        $case = RecoveryCase::withoutGlobalScopes()->where('rating_id', $rating->id)->firstOrFail();
        $this->assertSame(RecoveryCase::STATUS_OPEN, $case->status);
        $this->assertSame($free->id, $case->assigned_user_id);
        $this->assertSame(1, $case->statusHistory()->count());

        Notification::assertSentTo($free, CaseOpenedNotification::class, fn ($n) => $n->caseId === $case->id);
        Notification::assertNotSentTo($busy, CaseOpenedNotification::class);
        $this->assertInstanceOf(ShouldQueue::class, new CaseOpenedNotification($case->id));

        $types = UsageEvent::withoutGlobalScopes()->pluck('type')->all();
        $this->assertContains(UsageEvent::REVIEW_CAPTURED, $types);
        $this->assertContains(UsageEvent::CASE_OPENED, $types);
    }

    public function test_ties_go_to_the_manager_with_lowest_id(): void
    {
        ['company' => $company, 'branch' => $branch] = $this->makeCompany();
        $first = $this->makeManager($company, [$branch]);
        $this->makeManager($company, [$branch]);

        $this->postJson($this->url($branch), ['score' => 1])->assertCreated();

        $this->assertSame($first->id, RecoveryCase::withoutGlobalScopes()->first()->assigned_user_id);
    }

    public function test_low_rating_without_manager_stays_unassigned_and_notifies_owners(): void
    {
        ['owner' => $owner, 'branch' => $branch] = $this->makeCompany();

        $this->postJson($this->url($branch), ['score' => 1])->assertCreated();

        $case = RecoveryCase::withoutGlobalScopes()->firstOrFail();
        $this->assertNull($case->assigned_user_id);
        Notification::assertSentTo($owner, CaseOpenedNotification::class);
    }

    public function test_high_rating_does_not_open_a_case(): void
    {
        ['company' => $company, 'branch' => $branch] = $this->makeCompany();
        $this->makeManager($company, [$branch]);

        $this->postJson($this->url($branch), ['score' => 4])->assertCreated();

        $this->assertSame(1, Rating::withoutGlobalScopes()->count());
        $this->assertFalse(Rating::withoutGlobalScopes()->first()->is_low);
        $this->assertSame(0, RecoveryCase::withoutGlobalScopes()->count());
        Notification::assertNothingSent();
    }

    public function test_company_threshold_is_used_by_default(): void
    {
        ['company' => $company, 'branch' => $branch] = $this->makeCompany();
        $company->update(['low_score_threshold' => 2]);

        $this->postJson($this->url($branch), ['score' => 3])->assertCreated();
        $this->postJson($this->url($branch), ['score' => 2])->assertCreated();

        $this->assertSame([false, true], Rating::withoutGlobalScopes()->orderBy('id')->pluck('is_low')->all());
        $this->assertSame(1, RecoveryCase::withoutGlobalScopes()->count());
    }

    public function test_branch_threshold_overrides_company_threshold(): void
    {
        ['branch' => $branch] = $this->makeCompany('A', ['low_score_threshold' => 4]);

        $this->postJson($this->url($branch), ['score' => 4])->assertCreated();

        $this->assertTrue(Rating::withoutGlobalScopes()->first()->is_low);
        $this->assertSame(1, RecoveryCase::withoutGlobalScopes()->count());
    }

    public function test_contact_data_requires_consent(): void
    {
        ['branch' => $branch] = $this->makeCompany();

        $this->postJson($this->url($branch), ['score' => 2, 'contact_phone' => '+54 11 5555-5555'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('contact_consent');

        $this->assertSame(0, Rating::withoutGlobalScopes()->count());
    }

    public function test_strict_validation(): void
    {
        config(['savethereview.public_ratings_per_hour' => 100]);
        ['branch' => $branch] = $this->makeCompany();
        ['company' => $other] = $this->makeCompany('B');
        $foreignReason = FeedbackReason::withoutGlobalScopes()->where('company_id', $other->id)->first();

        $this->postJson($this->url($branch), [])->assertStatus(422)->assertJsonValidationErrors('score');
        $this->postJson($this->url($branch), ['score' => 6])->assertStatus(422);
        $this->postJson($this->url($branch), ['score' => 0])->assertStatus(422);
        $this->postJson($this->url($branch), ['score' => 3, 'comment' => str_repeat('a', 1001)])->assertStatus(422);
        $this->postJson($this->url($branch), ['score' => 3, 'feedback_reason_id' => $foreignReason->id])
            ->assertStatus(422)->assertJsonValidationErrors('feedback_reason_id');
        $this->postJson($this->url($branch), ['score' => 3, 'contact_email' => 'no-mail', 'contact_consent' => true])
            ->assertStatus(422)->assertJsonValidationErrors('contact_email');

        $this->assertSame(0, Rating::withoutGlobalScopes()->count());
    }

    public function test_honeypot_discards_silently_with_the_same_response(): void
    {
        ['branch' => $branch] = $this->makeCompany('A', ['google_review_url' => 'https://g.page/r/x/review']);

        $bot = $this->postJson($this->url($branch), ['score' => 1, 'website' => 'http://spam.example'])->assertCreated();
        $human = $this->postJson($this->url($branch), ['score' => 1])->assertCreated();

        $this->assertSame($human->json(), $bot->json());
        $this->assertSame(1, Rating::withoutGlobalScopes()->count());
    }

    public function test_throttle_limits_to_five_per_hour_per_ip_and_branch(): void
    {
        ['company' => $company, 'branch' => $branch] = $this->makeCompany();
        $otherBranch = Branch::factory()->create(['company_id' => $company->id]);

        for ($i = 0; $i < 5; $i++) {
            $this->postJson($this->url($branch), ['score' => 5])->assertCreated();
        }
        $this->postJson($this->url($branch), ['score' => 5])
            ->assertStatus(429)
            ->assertJsonPath('code', 'rate_limited');

        // Another branch has its own counter.
        $this->postJson($this->url($otherBranch), ['score' => 5])->assertCreated();
        // Another IP has its own counter.
        $this->withServerVariables(['REMOTE_ADDR' => '10.1.1.1'])->postJson($this->url($branch), ['score' => 5])->assertCreated();

        $this->assertSame(7, Rating::withoutGlobalScopes()->count());
    }

    public function test_unknown_token_or_inactive_branch_saves_nothing(): void
    {
        ['branch' => $branch] = $this->makeCompany('A', ['is_active' => false]);

        $this->getJson("/api/v1/public/branches/{$branch->public_token}")->assertNotFound()->assertJsonPath('code', 'inactive');
        $this->postJson($this->url($branch), ['score' => 1])->assertNotFound();
        $this->getJson('/api/v1/public/branches/'.str_repeat('x', 32))->assertNotFound();
        $this->postJson('/api/v1/public/branches/'.str_repeat('x', 32).'/ratings', ['score' => 1])->assertNotFound();
        $this->postJson('/api/v1/public/branches/1/ratings', ['score' => 1])->assertNotFound();

        $this->assertSame(0, Rating::withoutGlobalScopes()->count());
        $this->assertSame(0, RecoveryCase::withoutGlobalScopes()->count());
    }

    public function test_ip_is_never_stored_in_clear(): void
    {
        ['branch' => $branch] = $this->makeCompany();

        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.7'])->postJson($this->url($branch), ['score' => 5])->assertCreated();

        $rating = Rating::withoutGlobalScopes()->first();
        $this->assertSame(64, strlen($rating->ip_hash));
        $this->assertStringNotContainsString('203.0.113.7', json_encode($rating->getAttributes()));
    }
}
