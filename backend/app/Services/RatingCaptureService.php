<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Rating;
use App\Models\RecoveryCase;
use App\Models\UsageEvent;
use App\Models\User;
use App\Notifications\CaseOpenedNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

/**
 * Stores a public rating and, if it is low, opens a recovery case.
 *
 * IMPORTANT (no review gating): nothing returned to the public client may
 * depend on the score. The score only decides whether an internal case opens.
 */
class RatingCaptureService
{
    public function __construct(
        private CaseAssigner $assigner,
        private UsageEventRecorder $events,
    ) {
    }

    public function capture(Branch $branch, array $data, ?string $ip, ?string $userAgent): Rating
    {
        $hasContact = collect(['contact_name', 'contact_email', 'contact_phone'])->contains(fn ($f) => filled($data[$f] ?? null));
        $score = (int) $data['score'];
        $isLow = $score <= $branch->effectiveThreshold();

        [$rating, $case] = DB::transaction(function () use ($branch, $data, $ip, $userAgent, $hasContact, $score, $isLow) {
            $rating = Rating::create([
                'company_id' => $branch->company_id,
                'branch_id' => $branch->id,
                'score' => $score,
                'comment' => $data['comment'] ?? null,
                'feedback_reason_id' => $data['feedback_reason_id'] ?? null,
                'contact_name' => $data['contact_name'] ?? null,
                'contact_email' => $data['contact_email'] ?? null,
                'contact_phone' => $data['contact_phone'] ?? null,
                'contact_consent' => $hasContact,
                'channel' => 'qr',
                'is_low' => $isLow,
                'ip_hash' => $ip ? hash_hmac('sha256', $ip, (string) config('savethereview.ip_hash_salt')) : null,
                'user_agent' => $userAgent ? mb_substr($userAgent, 0, 500) : null,
            ]);

            $this->events->record(UsageEvent::REVIEW_CAPTURED, $branch->company_id, $branch->id, null, [
                'score' => $score,
                'branch_id' => $branch->id,
                'channel' => 'qr',
            ]);

            $case = $isLow ? $this->openCase($branch, $rating) : null;

            return [$rating, $case];
        });

        if ($case) {
            $this->notifyCaseOpened($case);
        }

        return $rating;
    }

    private function openCase(Branch $branch, Rating $rating): RecoveryCase
    {
        $assignee = $this->assigner->pickFor($branch);

        $case = RecoveryCase::create([
            'company_id' => $branch->company_id,
            'branch_id' => $branch->id,
            'rating_id' => $rating->id,
            'assigned_user_id' => $assignee?->id,
            'status' => RecoveryCase::STATUS_OPEN,
        ]);

        $case->statusHistory()->create(['user_id' => null, 'from_status' => null, 'to_status' => RecoveryCase::STATUS_OPEN]);

        $this->events->record(UsageEvent::CASE_OPENED, $branch->company_id, $branch->id, null, [
            'case_id' => $case->id,
            'rating_id' => $rating->id,
            'assigned_user_id' => $assignee?->id,
        ]);

        return $case;
    }

    private function notifyCaseOpened(RecoveryCase $case): void
    {
        $recipients = $case->assigned_user_id
            ? User::withoutGlobalScopes()->whereKey($case->assigned_user_id)->get()
            : User::withoutGlobalScopes()
                ->where('company_id', $case->company_id)
                ->where('role', User::ROLE_OWNER)
                ->where('is_active', true)
                ->get();

        Notification::send($recipients, new CaseOpenedNotification($case->id));
    }
}
