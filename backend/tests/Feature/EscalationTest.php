<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Rating;
use App\Models\RecoveryCase;
use App\Models\UsageEvent;
use App\Notifications\CaseEscalatedNotification;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class EscalationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
    }

    private function caseCreatedMinutesAgo(Branch $branch, int $minutes, array $attrs = []): RecoveryCase
    {
        $rating = Rating::factory()->create(['branch_id' => $branch->id, 'score' => 1, 'is_low' => true]);
        $case = RecoveryCase::factory()->create(array_merge(['rating_id' => $rating->id], $attrs));
        $case->created_at = now()->subMinutes($minutes);
        $case->save();

        return $case;
    }

    public function test_escalates_only_open_unanswered_cases_past_the_limit(): void
    {
        ['owner' => $owner, 'branch' => $branch, 'company' => $company] = $this->makeCompany();
        $company->update(['escalation_minutes' => 60]);
        $manager = $this->makeManager($company, [$branch]);

        $due = $this->caseCreatedMinutesAgo($branch, 61, ['assigned_user_id' => $manager->id]);
        $recent = $this->caseCreatedMinutesAgo($branch, 30);
        $answered = $this->caseCreatedMinutesAgo($branch, 200, ['first_response_at' => now()->subMinutes(150)]);
        $contacted = $this->caseCreatedMinutesAgo($branch, 200, ['status' => 'contacted']);
        $closed = $this->caseCreatedMinutesAgo($branch, 200, ['status' => 'resolved', 'resolution_summary' => 'ok']);

        $this->artisan('cases:escalate')->expectsOutput('Casos escalados: 1')->assertSuccessful();

        $this->assertNotNull($due->fresh()->escalated_at);
        foreach ([$recent, $answered, $contacted, $closed] as $case) {
            $this->assertNull($case->fresh()->escalated_at);
        }

        Notification::assertSentTo($owner, CaseEscalatedNotification::class, fn ($n) => $n->caseId === $due->id);
        Notification::assertNotSentTo($manager, CaseEscalatedNotification::class);
        $this->assertSame(1, UsageEvent::withoutGlobalScopes()->where('type', UsageEvent::CASE_ESCALATED)->count());
    }

    public function test_does_not_escalate_twice(): void
    {
        ['owner' => $owner, 'branch' => $branch] = $this->makeCompany();
        $case = $this->caseCreatedMinutesAgo($branch, 500);

        $this->artisan('cases:escalate')->assertSuccessful();
        $first = $case->fresh()->escalated_at;

        $this->travel(30)->minutes();
        $this->artisan('cases:escalate')->expectsOutput('Casos escalados: 0')->assertSuccessful();

        $this->assertTrue($first->equalTo($case->fresh()->escalated_at));
        Notification::assertSentToTimes($owner, CaseEscalatedNotification::class, 1);
        $this->assertSame(1, UsageEvent::withoutGlobalScopes()->where('type', UsageEvent::CASE_ESCALATED)->count());
    }

    public function test_uses_each_company_escalation_time(): void
    {
        $a = $this->makeCompany('A');
        $b = $this->makeCompany('B');
        $a['company']->update(['escalation_minutes' => 30]);
        $b['company']->update(['escalation_minutes' => 240]);

        $aCase = $this->caseCreatedMinutesAgo($a['branch'], 45);
        $bCase = $this->caseCreatedMinutesAgo($b['branch'], 45);

        $this->artisan('cases:escalate')->assertSuccessful();

        $this->assertNotNull($aCase->fresh()->escalated_at);
        $this->assertNull($bCase->fresh()->escalated_at);
        Notification::assertSentTo($a['owner'], CaseEscalatedNotification::class);
        Notification::assertNotSentTo($b['owner'], CaseEscalatedNotification::class);
    }

    public function test_command_is_scheduled_every_five_minutes(): void
    {
        $event = collect(app(Schedule::class)->events())
            ->first(fn ($e) => str_contains($e->command, 'cases:escalate'));

        $this->assertNotNull($event);
        $this->assertSame('*/5 * * * *', $event->expression);
    }
}
