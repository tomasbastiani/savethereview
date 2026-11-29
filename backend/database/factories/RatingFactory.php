<?php

namespace Database\Factories;

use App\Models\Branch;
use App\Models\Rating;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Rating>
 */
class RatingFactory extends Factory
{
    public function definition(): array
    {
        $score = $this->faker->numberBetween(1, 5);

        return [
            'branch_id' => Branch::factory(),
            'company_id' => fn (array $attrs) => Branch::withoutGlobalScopes()->find($attrs['branch_id'])->company_id,
            'score' => $score,
            'comment' => $this->faker->optional()->sentence(),
            'channel' => 'qr',
            'is_low' => $score <= 3,
            'contact_consent' => false,
        ];
    }
}
