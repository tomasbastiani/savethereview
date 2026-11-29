<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Resources\CompanyResource;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\CompanyRegistrar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function register(RegisterRequest $request, CompanyRegistrar $registrar): JsonResponse
    {
        [, $user] = $registrar->register(
            $request->input('company_name'),
            $request->input('name'),
            $request->input('email'),
            $request->input('password'),
        );

        return response()->json($this->sessionPayload($user), 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $user = User::where('email', $request->input('email'))->first();

        if (! $user || ! Hash::check($request->input('password'), $user->password)) {
            throw ValidationException::withMessages(['email' => 'El mail o la contraseña no son correctos.']);
        }

        if (! $user->is_active) {
            throw ValidationException::withMessages(['email' => 'Tu usuario está desactivado. Consultá con el dueño de la empresa.']);
        }

        return response()->json($this->sessionPayload($user));
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json(['message' => 'Sesión cerrada.']);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json($this->profile($request->user()));
    }

    private function sessionPayload(User $user): array
    {
        return array_merge(
            ['token' => $user->createToken('api')->plainTextToken],
            $this->profile($user),
        );
    }

    private function profile(User $user): array
    {
        $user->load(['company', 'branches']);

        return [
            'user' => new UserResource($user),
            'company' => new CompanyResource($user->company),
        ];
    }
}
