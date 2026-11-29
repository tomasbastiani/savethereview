<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\Paginates;
use App\Http\Controllers\Controller;
use App\Http\Requests\UserRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;

class UserController extends Controller
{
    use Paginates;

    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', User::class);

        $users = User::query()
            ->with('branches')
            ->when($request->query('role'), fn ($q, $role) => $q->where('role', $role))
            ->orderByRaw("case when role = 'owner' then 0 else 1 end")
            ->orderBy('name')
            ->paginate($this->perPage($request, 50));

        return UserResource::collection($users);
    }

    public function store(UserRequest $request): JsonResponse
    {
        $user = DB::transaction(function () use ($request) {
            $user = User::create([
                'name' => $request->input('name'),
                'email' => $request->input('email'),
                'password' => $request->input('password'),
                'role' => User::ROLE_MANAGER,
                'is_active' => $request->boolean('is_active', true),
            ]);
            $user->branches()->sync($request->input('branch_ids', []));

            return $user;
        });

        return (new UserResource($user->load('branches')))->response()->setStatusCode(201);
    }

    public function show(User $user): UserResource
    {
        $this->authorize('view', $user);

        return new UserResource($user->load('branches'));
    }

    public function update(UserRequest $request, User $user): UserResource
    {
        DB::transaction(function () use ($request, $user) {
            $data = $request->safe()->only(['name', 'email', 'is_active']);
            if ($request->filled('password')) {
                $data['password'] = $request->input('password');
            }
            // An owner cannot deactivate themselves (they would lock the company out).
            if ($user->id === $request->user()->id) {
                unset($data['is_active']);
            }
            $user->update($data);

            if ($request->has('branch_ids') && $user->isManager()) {
                $user->branches()->sync($request->input('branch_ids', []));
            }
            if ($user->wasChanged('is_active') && ! $user->is_active) {
                $user->tokens()->delete();
            }
        });

        return new UserResource($user->fresh()->load('branches'));
    }

    public function destroy(User $user): JsonResponse
    {
        $this->authorize('delete', $user);

        $user->tokens()->delete();
        $user->delete();

        return response()->json(null, 204);
    }
}
