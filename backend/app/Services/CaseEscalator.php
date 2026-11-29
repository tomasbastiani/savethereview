<?php

namespace App\Services;

use App\Models\RecoveryCase;
use App\Models\UsageEvent;
use App\Models\User;
use App\Notifications\CaseEscalatedNotification;
use Illuminate\Support\Facades\Notification;

/**
 * Escalates open cases nobody has answered within the company's
 * escalation_minutes. Each case is escalated at most once.
 */
class CaseEscalator
{
    public function __construct(private UsageEventRecorder $events)
    {
    }

    /** @return int number of escalated cases */
    public function run(): int
    {
        $now = now();
        $escalated = 0;

        RecoveryCase::withoutGlobalScopes()
            ->with('company')
            ->where('status', RecoveryCase::STATUS_OPEN)
            ->whereNull('first_response_at')
            ->whereNull('escalated_at')
            ->orderBy('id')
            ->chunkById(200, function ($cases) use ($now, &$escalated) {
                foreach ($cases as $case) {
                    $minutes = $case->company->escalation_minutes ?? (int) config('savethereview.defaults.escalation_minutes');
                    if ($case->created_at->copy()->addMinutes($minutes)->greaterThan($now)) {
                        continue;
                    }

                    // Atomic guard: only the process that flips escalated_at notifies.
                    $updated = RecoveryCase::withoutGlobalScopes()
                        ->whereKey($case->id)
                        ->whereNull('escalated_at')
                        ->whereNull('first_response_at')
                        ->update(['escalated_at' => $now]);
                    if (! $updated) {
                        continue;
                    }

                    $owners = User::withoutGlobalScopes()
                        ->where('company_id', $case->company_id)
                        ->where('role', User::ROLE_OWNER)
                        ->where('is_active', true)
                        ->get();
                    Notification::send($owners, new CaseEscalatedNotification($case->id));

                    $this->events->record(UsageEvent::CASE_ESCALATED, $case->company_id, $case->branch_id, null, [
                        'case_id' => $case->id,
                        'minutes_without_response' => $case->created_at->diffInMinutes($now),
                    ]);
                    $escalated++;
                }
            });

        return $escalated;
    }
}
