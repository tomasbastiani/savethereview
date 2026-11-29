<?php

namespace App\Services;

use App\Models\CaseNote;
use App\Models\RecoveryCase;
use App\Models\UsageEvent;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CaseService
{
    /** Allowed transitions. Closed → open (reopen) is owner-only, checked separately. */
    public const TRANSITIONS = [
        RecoveryCase::STATUS_OPEN => [RecoveryCase::STATUS_CONTACTED, RecoveryCase::STATUS_RESOLVED, RecoveryCase::STATUS_UNRESOLVED],
        RecoveryCase::STATUS_CONTACTED => [RecoveryCase::STATUS_RESOLVED, RecoveryCase::STATUS_UNRESOLVED],
        RecoveryCase::STATUS_RESOLVED => [RecoveryCase::STATUS_OPEN],
        RecoveryCase::STATUS_UNRESOLVED => [RecoveryCase::STATUS_OPEN],
    ];

    public function __construct(private UsageEventRecorder $events)
    {
    }

    public function addNote(RecoveryCase $case, User $user, string $body): CaseNote
    {
        return DB::transaction(function () use ($case, $user, $body) {
            $note = $case->notes()->create(['user_id' => $user->id, 'body' => $body]);
            $this->markFirstResponse($case);

            return $note;
        });
    }

    public function changeStatus(RecoveryCase $case, User $user, string $to, ?string $summary): RecoveryCase
    {
        $from = $case->status;

        if (! in_array($to, self::TRANSITIONS[$from] ?? [], true)) {
            throw ValidationException::withMessages([
                'status' => "No se puede pasar de \"{$this->label($from)}\" a \"{$this->label($to)}\".",
            ]);
        }

        $isReopen = $case->isClosed() && $to === RecoveryCase::STATUS_OPEN;
        if ($isReopen && ! $user->can('reopen', $case)) {
            throw new AuthorizationException('Solo el dueño puede reabrir un caso cerrado.');
        }

        $closing = in_array($to, RecoveryCase::CLOSED_STATUSES, true);
        if ($closing && blank($summary)) {
            throw ValidationException::withMessages([
                'resolution_summary' => 'Contá brevemente cómo se cerró el caso.',
            ]);
        }

        return DB::transaction(function () use ($case, $user, $from, $to, $summary, $closing, $isReopen) {
            $case->status = $to;
            if ($closing) {
                $case->resolved_at = now();
                $case->resolution_summary = trim($summary);
            }
            if ($isReopen) {
                $case->resolved_at = null;
                $case->resolution_summary = null;
            }
            $case->save();

            $case->statusHistory()->create(['user_id' => $user->id, 'from_status' => $from, 'to_status' => $to]);
            $this->markFirstResponse($case);

            $type = match (true) {
                $to === RecoveryCase::STATUS_RESOLVED => UsageEvent::CASE_RESOLVED,
                $to === RecoveryCase::STATUS_UNRESOLVED => UsageEvent::CASE_UNRESOLVED,
                $isReopen => UsageEvent::CASE_REOPENED,
                default => null,
            };
            if ($type) {
                $this->events->record($type, $case->company_id, $case->branch_id, $user->id, ['case_id' => $case->id]);
            }

            return $case;
        });
    }

    public function assign(RecoveryCase $case, User $assignee): RecoveryCase
    {
        if (! $this->assignableUsers($case)->contains('id', $assignee->id)) {
            throw ValidationException::withMessages([
                'user_id' => 'Solo se puede asignar a un usuario activo de esta sucursal.',
            ]);
        }

        $case->update(['assigned_user_id' => $assignee->id]);

        return $case;
    }

    /** Active managers of the case branch plus the company owners. */
    public function assignableUsers(RecoveryCase $case)
    {
        return User::withoutGlobalScopes()
            ->where('company_id', $case->company_id)
            ->where('is_active', true)
            ->where(function ($q) use ($case) {
                $q->where('role', User::ROLE_OWNER)
                    ->orWhereHas('branches', fn ($b) => $b->where('branches.id', $case->branch_id));
            })
            ->orderByRaw("case when role = 'manager' then 0 else 1 end")
            ->orderBy('name')
            ->get(['id', 'name', 'role']);
    }

    private function markFirstResponse(RecoveryCase $case): void
    {
        if ($case->first_response_at === null) {
            $case->first_response_at = now();
            $case->save();
        }
    }

    private function label(string $status): string
    {
        return [
            RecoveryCase::STATUS_OPEN => 'Abierto',
            RecoveryCase::STATUS_CONTACTED => 'Contactado',
            RecoveryCase::STATUS_RESOLVED => 'Resuelto',
            RecoveryCase::STATUS_UNRESOLVED => 'No resuelto',
        ][$status] ?? $status;
    }
}
