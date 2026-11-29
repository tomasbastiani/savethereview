<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Rating;
use App\Models\RecoveryCase;
use App\Models\User;
use Carbon\CarbonImmutable;
use Carbon\CarbonPeriod;
use Illuminate\Support\Collection;

/**
 * Metrics for the owner panel. Aggregations run in PHP over the filtered
 * rows to stay portable between MySQL and SQLite (tests); volumes per
 * company and period are small for this MVP.
 */
class DashboardService
{
    public function compute(User $user, CarbonImmutable $from, CarbonImmutable $to, ?int $branchId = null): array
    {
        $start = $from->startOfDay();
        $end = $to->endOfDay();

        $ratings = $this->ratings($user, $branchId)
            ->whereBetween('created_at', [$start, $end])
            ->get(['id', 'branch_id', 'score', 'is_low', 'feedback_reason_id', 'created_at']);

        $cases = $this->cases($user, $branchId)
            ->whereBetween('created_at', [$start, $end])
            ->get(['id', 'branch_id', 'status', 'first_response_at', 'escalated_at', 'created_at']);

        return [
            'period' => ['from' => $start->toDateString(), 'to' => $end->toDateString()],
            'headline' => $this->headline($user, $branchId),
            'ratings' => $this->ratingSummary($ratings),
            'cases' => $this->caseSummary($cases),
            'top_reasons' => $this->topReasons($ratings),
            'ratings_by_day' => $this->ratingsByDay($ratings, $start, $end),
            'branches' => $this->branchComparison($user, $branchId, $ratings, $cases),
        ];
    }

    /** "Este mes: X clientes insatisfechos detectados, Y recuperados." */
    private function headline(User $user, ?int $branchId): array
    {
        $monthStart = CarbonImmutable::now()->startOfMonth();

        $detected = $this->ratings($user, $branchId)
            ->where('is_low', true)
            ->where('created_at', '>=', $monthStart)
            ->count();

        $recovered = $this->cases($user, $branchId)
            ->where('created_at', '>=', $monthStart)
            ->where('status', RecoveryCase::STATUS_RESOLVED)
            ->count();

        return ['label' => 'Este mes', 'detected' => $detected, 'recovered' => $recovered];
    }

    private function ratingSummary(Collection $ratings): array
    {
        $total = $ratings->count();
        $low = $ratings->where('is_low', true)->count();

        return [
            'total' => $total,
            'average' => $total ? round($ratings->avg('score'), 2) : null,
            'low' => $low,
            'low_percentage' => $total ? round($low * 100 / $total, 1) : null,
        ];
    }

    private function caseSummary(Collection $cases): array
    {
        $by = $cases->countBy('status');
        $resolved = $by[RecoveryCase::STATUS_RESOLVED] ?? 0;
        $unresolved = $by[RecoveryCase::STATUS_UNRESOLVED] ?? 0;

        $responseMinutes = $cases
            ->filter(fn ($c) => $c->first_response_at !== null)
            ->map(fn ($c) => $c->created_at->diffInSeconds($c->first_response_at) / 60);

        return [
            'open' => $by[RecoveryCase::STATUS_OPEN] ?? 0,
            'contacted' => $by[RecoveryCase::STATUS_CONTACTED] ?? 0,
            'resolved' => $resolved,
            'unresolved' => $unresolved,
            'escalated' => $cases->whereNotNull('escalated_at')->count(),
            'recovery_rate' => $this->rate($resolved, $unresolved),
            'avg_first_response_minutes' => $responseMinutes->isEmpty() ? null : round($responseMinutes->avg(), 1),
        ];
    }

    private function topReasons(Collection $ratings): array
    {
        $counts = $ratings
            ->where('is_low', true)
            ->whereNotNull('feedback_reason_id')
            ->countBy('feedback_reason_id')
            ->sortDesc()
            ->take(5);

        if ($counts->isEmpty()) {
            return [];
        }

        $labels = \App\Models\FeedbackReason::withoutGlobalScopes()
            ->whereIn('id', $counts->keys())
            ->pluck('label', 'id');

        return $counts->map(fn ($count, $id) => ['label' => $labels[$id] ?? '—', 'count' => $count])->values()->all();
    }

    private function ratingsByDay(Collection $ratings, CarbonImmutable $start, CarbonImmutable $end): array
    {
        $grouped = $ratings->groupBy(fn ($r) => $r->created_at->toDateString());

        return collect(CarbonPeriod::create($start, '1 day', $end->startOfDay()))
            ->map(function ($day) use ($grouped) {
                $items = $grouped->get($day->toDateString(), collect());

                return [
                    'date' => $day->toDateString(),
                    'count' => $items->count(),
                    'average' => $items->isEmpty() ? null : round($items->avg('score'), 2),
                    'low' => $items->where('is_low', true)->count(),
                ];
            })
            ->values()
            ->all();
    }

    private function branchComparison(User $user, ?int $branchId, Collection $ratings, Collection $cases): array
    {
        $branches = Branch::query()
            ->when(! $user->isOwner(), fn ($q) => $q->whereIn('id', $user->branchIds()))
            ->when($branchId, fn ($q) => $q->where('id', $branchId))
            ->orderBy('name')
            ->get(['id', 'name']);

        return $branches->map(function ($branch) use ($ratings, $cases) {
            $r = $ratings->where('branch_id', $branch->id);
            $c = $cases->where('branch_id', $branch->id);
            $resolved = $c->where('status', RecoveryCase::STATUS_RESOLVED)->count();
            $unresolved = $c->where('status', RecoveryCase::STATUS_UNRESOLVED)->count();

            return [
                'id' => $branch->id,
                'name' => $branch->name,
                'total' => $r->count(),
                'average' => $r->isEmpty() ? null : round($r->avg('score'), 2),
                'low' => $r->where('is_low', true)->count(),
                'resolved' => $resolved,
                'unresolved' => $unresolved,
                'recovery_rate' => $this->rate($resolved, $unresolved),
            ];
        })->values()->all();
    }

    /** Recovery rate = resolved / (resolved + unresolved), as a percentage. */
    private function rate(int $resolved, int $unresolved): ?float
    {
        $closed = $resolved + $unresolved;

        return $closed ? round($resolved * 100 / $closed, 1) : null;
    }

    private function ratings(User $user, ?int $branchId)
    {
        return Rating::query()->visibleTo($user)->when($branchId, fn ($q) => $q->where('branch_id', $branchId));
    }

    private function cases(User $user, ?int $branchId)
    {
        return RecoveryCase::query()->visibleTo($user)->when($branchId, fn ($q) => $q->where('branch_id', $branchId));
    }
}
