<?php

namespace Database\Factories;

use App\Models\Branch;
use App\Models\Company;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Branch>
 */
class BranchFactory extends Factory
{
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'name' => $this->faker->city(),
            'code' => Str::upper(Str::random(6)),
            'address' => $this->faker->streetAddress(),
            'google_review_url' => null,
            'low_score_threshold' => null,
            'is_active' => true,
        ];
    }
}
