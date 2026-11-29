<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\FeedbackReason;
use App\Models\Rating;
use App\Models\RecoveryCase;
use Carbon\Carbon;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    private function rating(Branch $branch, int $score, Carbon $at, ?int $reasonId = null): Rating
    {
        $r = Rating::factory()->create([
            'branch_id' => $branch->id,
            'score' => $score,
            'is_low' => $score <= 3,
            'feedback_reason_id' => $reasonId,
            'comment' => null,
        ]);
        $r->created_at = $at;
        $r->save();

        return $r;
    }

    private function caseFor(Rating $rating, string $status, ?int $responseMinutes = null, bool $escalated = false): RecoveryCase
    {
        $c = RecoveryCase::factory()->create([
            'rating_id' => $rating->id,
            'status' => $status,
            'first_response_at' => $responseMinutes !== null ? $rating->created_at->copy()->addMinutes($responseMinutes) : null,
            'escalated_at' => $escalated ? $rating->created_at->copy()->addMinutes(130) : null,
            'resolution_summary' => in_array($status, ['resolved', 'unresolved']) ? 'ok' : null,
        ]);
        $c->created_at = $rating->created_at;
        $c->save();

        return $c;
    }

    public function test_metrics_are_calculated_correctly(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-11-20 12:00:00'));
        ['owner' => $owner, 'company' => $company, 'branch' => $palermo] = $this->makeCompany('Parrilla', ['name' => 'Palermo']);
        $centro = Branch::factory()->create(['company_id' => $company->id, 'name' => 'Centro']);
        $reasons = FeedbackReason::withoutGlobalScopes()->where('company_id', $company->id)->pluck('id', 'label');

        $day1 = Carbon::parse('2026-11-18 10:00');
        $day2 = Carbon::parse('2026-11-19 15:00');

        // Palermo: 5, 4, 1(Demora), 2(Demora)   Centro: 3(Precio), 5
        $this->rating($palermo, 5, $day1);
        $this->rating($palermo, 4, $day1);
        $r1 = $this->rating($palermo, 1, $day1, $reasons['Demora']);
        $r2 = $this->rating($palermo, 2, $day2, $reasons['Demora']);
        $r3 = $this->rating($centro, 3, $day2, $reasons['Precio']);
        $this->rating($centro, 5, $day2);
        // Outside of the period: ignored.
        $this->rating($palermo, 1, Carbon::parse('2026-10-01 10:00'));

        $this->caseFor($r1, 'resolved', 30);
        $this->caseFor($r2, 'unresolved', 90, true);
        $this->caseFor($r3, 'open');

        $data = $this->actingAsUser($owner)
            ->getJson('/api/v1/dashboard?from=2026-11-18&to=2026-11-20')
            ->assertOk()
            ->json();

        $this->assertSame(6, $data['ratings']['total']);
        $this->assertEquals(3.33, $data['ratings']['average']);
        $this->assertSame(3, $data['ratings']['low']);
        $this->assertEquals(50.0, $data['ratings']['low_percentage']);

        $this->assertSame(1, $data['cases']['open']);
        $this->assertSame(1, $data['cases']['resolved']);
        $this->assertSame(1, $data['cases']['unresolved']);
        $this->assertSame(1, $data['cases']['escalated']);
        $this->assertEquals(50.0, $data['cases']['recovery_rate']);
        $this->assertEquals(60.0, $data['cases']['avg_first_response_minutes']);

        $this->assertSame([['label' => 'Demora', 'count' => 2], ['label' => 'Precio', 'count' => 1]], $data['top_reasons']);

        $this->assertCount(3, $data['ratings_by_day']);
        $this->assertSame(['date' => '2026-11-18', 'count' => 3, 'average' => 3.33, 'low' => 1], $data['ratings_by_day'][0]);
        $this->assertSame(3, $data['ratings_by_day'][1]['count']);
        $this->assertSame(0, $data['ratings_by_day'][2]['count']);
        $this->assertNull($data['ratings_by_day'][2]['average']);

        $branches = collect($data['branches'])->keyBy('name');
        $this->assertSame(4, $branches['Palermo']['total']);
        $this->assertEquals(50.0, $branches['Palermo']['recovery_rate']);
        $this->assertSame(2, $branches['Centro']['total']);
        $this->assertNull($branches['Centro']['recovery_rate']);

        // Headline is for the current month (November): 3 low in period + the 1 low from Oct is excluded.
        $this->assertSame(['label' => 'Este mes', 'detected' => 3, 'recovered' => 1], $data['headline']);

        Carbon::setTestNow();
    }

    public function test_branch_filter_and_default_period(): void
    {
        ['owner' => $owner, 'company' => $company, 'branch' => $a] = $this->makeCompany();
        $b = Branch::factory()->create(['company_id' => $company->id]);
        $this->rating($a, 5, now()->subDays(2));
        $this->rating($b, 1, now()->subDays(2));
        $this->rating($a, 5, now()->subDays(40));

        $this->actingAsUser($owner);

        $all = $this->getJson('/api/v1/dashboard')->assertOk()->json();
        $this->assertSame(2, $all['ratings']['total']);
        $this->assertSame(now()->subDays(29)->toDateString(), $all['period']['from']);
        $this->assertCount(30, $all['ratings_by_day']);

        $onlyA = $this->getJson("/api/v1/dashboard?branch_id={$a->id}")->assertOk()->json();
        $this->assertSame(1, $onlyA['ratings']['total']);
        $this->assertCount(1, $onlyA['branches']);
    }

    public function test_empty_period_returns_nulls_not_errors(): void
    {
        ['owner' => $owner] = $this->makeCompany();

        $this->actingAsUser($owner)->getJson('/api/v1/dashboard')
            ->assertOk()
            ->assertJsonPath('ratings.total', 0)
            ->assertJsonPath('ratings.average', null)
            ->assertJsonPath('cases.recovery_rate', null)
            ->assertJsonPath('cases.avg_first_response_minutes', null)
            ->assertJsonPath('top_reasons', []);
    }

    public function test_manager_dashboard_is_limited_to_their_branches(): void
    {
        ['company' => $company, 'branch' => $mine] = $this->makeCompany();
        $other = Branch::factory()->create(['company_id' => $company->id]);
        $manager = $this->makeManager($company, [$mine]);
        $this->rating($mine, 4, now()->subDay());
        $this->rating($other, 1, now()->subDay());

        $this->actingAsUser($manager);
        $data = $this->getJson('/api/v1/dashboard')->assertOk()->json();
        $this->assertSame(1, $data['ratings']['total']);
        $this->assertSame([$mine->id], collect($data['branches'])->pluck('id')->all());

        $this->getJson("/api/v1/dashboard?branch_id={$other->id}")->assertForbidden();
    }

    public function test_dashboard_isolated_between_companies_and_validates_filters(): void
    {
        $a = $this->makeCompany('A');
        $b = $this->makeCompany('B');
        $this->rating($b['branch'], 1, now()->subDay());

        $this->actingAsUser($a['owner']);
        $this->getJson('/api/v1/dashboard')->assertOk()->assertJsonPath('ratings.total', 0);
        $this->getJson("/api/v1/dashboard?branch_id={$b['branch']->id}")->assertStatus(422);
        $this->getJson('/api/v1/dashboard?from=2026-12-01&to=2026-11-01')->assertStatus(422);
        $this->getJson('/api/v1/dashboard?from=2024-01-01&to=2026-11-01')->assertStatus(422);
    }
}
