<?php

namespace Database\Factories;

use App\Models\Rating;
use App\Models\RecoveryCase;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<RecoveryCase>
 */
class RecoveryCaseFactory extends Factory
{
    public function definition(): array
    {
        return [
            'rating_id' => Rating::factory()->state(['score' => 1, 'is_low' => true]),
            'branch_id' => fn (array $attrs) => Rating::withoutGlobalScopes()->find($attrs['rating_id'])->branch_id,
            'company_id' => fn (array $attrs) => Rating::withoutGlobalScopes()->find($attrs['rating_id'])->company_id,
            'status' => RecoveryCase::STATUS_OPEN,
        ];
    }
}
