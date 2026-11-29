<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\FeedbackReason;
use App\Models\User;
use Tests\TestCase;

class AuthTest extends TestCase
{
    public function test_register_creates_company_owner_and_default_reasons(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'company_name' => 'La Esquina',
            'name' => 'Ana',
            'email' => 'ana@esquina.test',
            'password' => 'secreto123',
        ]);

        $response->assertCreated()
            ->assertJsonStructure(['token', 'user' => ['id', 'name', 'email', 'role'], 'company' => ['id', 'name', 'low_score_threshold']])
            ->assertJsonPath('user.role', 'owner')
            ->assertJsonPath('company.low_score_threshold', 3)
            ->assertJsonPath('company.escalation_minutes', 120);

        $company = Company::where('name', 'La Esquina')->firstOrFail();
        $this->assertSame(
            ['Demora', 'Atención', 'Calidad del producto', 'Precio', 'Limpieza', 'Otro'],
            FeedbackReason::withoutGlobalScopes()->where('company_id', $company->id)->orderBy('sort_order')->pluck('label')->all()
        );
        $this->assertNotSame('secreto123', User::where('email', 'ana@esquina.test')->value('password'));
    }

    public function test_register_validates_input(): void
    {
        $this->postJson('/api/v1/auth/register', ['email' => 'no-es-mail'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['company_name', 'name', 'email', 'password']);
    }

    public function test_login_returns_token_and_me_works_with_it(): void
    {
        ['owner' => $owner] = $this->makeCompany();

        $token = $this->postJson('/api/v1/auth/login', ['email' => $owner->email, 'password' => 'password'])
            ->assertOk()
            ->json('token');

        $this->withToken($token)->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('user.email', $owner->email)
            ->assertJsonPath('company.id', $owner->company_id);
    }

    public function test_login_fails_with_wrong_password(): void
    {
        ['owner' => $owner] = $this->makeCompany();

        $this->postJson('/api/v1/auth/login', ['email' => $owner->email, 'password' => 'mala'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['email']);
    }

    public function test_inactive_user_cannot_login(): void
    {
        ['company' => $company] = $this->makeCompany();
        $user = $this->makeManager($company, [], ['is_active' => false]);

        $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'password'])
            ->assertStatus(422);
    }

    public function test_access_denied_without_token(): void
    {
        $this->getJson('/api/v1/auth/me')->assertUnauthorized();
        $this->getJson('/api/v1/cases')->assertUnauthorized();
        $this->getJson('/api/v1/ratings')->assertUnauthorized();
        $this->getJson('/api/v1/branches')->assertUnauthorized();
    }

    public function test_logout_revokes_token(): void
    {
        ['owner' => $owner] = $this->makeCompany();
        $token = $owner->createToken('api')->plainTextToken;

        $this->withToken($token)->postJson('/api/v1/auth/logout')->assertOk();
        $this->assertSame(0, $owner->tokens()->count());

        $this->logoutGuards();
        $this->withToken($token)->getJson('/api/v1/auth/me')->assertUnauthorized();
    }
}
