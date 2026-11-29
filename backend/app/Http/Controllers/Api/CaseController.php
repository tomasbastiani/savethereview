<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\Paginates;
use App\Http\Controllers\Controller;
use App\Http\Requests\CaseAssignRequest;
use App\Http\Requests\CaseNoteRequest;
use App\Http\Requests\CaseStatusRequest;
use App\Http\Requests\ListFilterRequest;
use App\Http\Resources\RecoveryCaseResource;
use App\Models\RecoveryCase;
use App\Models\User;
use App\Services\CaseService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\ValidationException;

class CaseController extends Controller
{
    use Paginates;

    public function __construct(private CaseService $cases)
    {
    }

    public function index(ListFilterRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', RecoveryCase::class);
        $f = $request->validated();

        $cases = RecoveryCase::query()
            ->visibleTo($request->user())
            ->with(['branch', 'assignedUser', 'rating.reason', 'rating.branch'])
            ->when($f['status'] ?? null, fn ($q, $v) => $q->where('status', $v))
            ->when($f['branch_id'] ?? null, fn ($q, $v) => $q->where('branch_id', $v))
            ->when($f['assigned_user_id'] ?? null, fn ($q, $v) => $q->where('assigned_user_id', $v))
            ->when($f['from'] ?? null, fn ($q, $v) => $q->where('created_at', '>=', $v.' 00:00:00'))
            ->when($f['to'] ?? null, fn ($q, $v) => $q->where('created_at', '<=', $v.' 23:59:59'))
            ->when(isset($f['escalated']), fn ($q) => $request->boolean('escalated')
                ? $q->whereNotNull('escalated_at')
                : $q->whereNull('escalated_at'))
            ->orderByRaw("case when status in ('open', 'contacted') then 0 else 1 end")
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($this->perPage($request));

        return RecoveryCaseResource::collection($cases);
    }

    public function show(Request $request, RecoveryCase $case): JsonResponse
    {
        $this->authorize('view', $case);

        return $this->detail($request, $case);
    }

    public function addNote(CaseNoteRequest $request, RecoveryCase $case): JsonResponse
    {
        $this->cases->addNote($case, $request->user(), trim($request->input('body')));

        return $this->detail($request, $case->fresh(), 201);
    }

    public function changeStatus(CaseStatusRequest $request, RecoveryCase $case): JsonResponse
    {
        $this->cases->changeStatus($case, $request->user(), $request->input('status'), $request->input('resolution_summary'));

        return $this->detail($request, $case->fresh());
    }

    public function assign(CaseAssignRequest $request, RecoveryCase $case): JsonResponse
    {
        $assignee = User::find($request->input('user_id'));
        if (! $assignee) {
            throw ValidationException::withMessages(['user_id' => 'El usuario no existe.']);
        }

        $this->cases->assign($case, $assignee);

        return $this->detail($request, $case->fresh());
    }

    private function detail(Request $request, RecoveryCase $case, int $status = 200): JsonResponse
    {
        $case->load(['branch', 'assignedUser', 'rating.reason', 'rating.branch', 'notes.user', 'statusHistory.user']);

        return (new RecoveryCaseResource($case))
            ->additional(['meta' => [
                'assignable_users' => $this->cases->assignableUsers($case)->map->only(['id', 'name', 'role'])->values(),
                'can_reopen' => $request->user()->can('reopen', $case),
                'transitions' => CaseService::TRANSITIONS[$case->status] ?? [],
            ]])
            ->response()
            ->setStatusCode($status);
    }
}
