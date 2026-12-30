<?php

namespace Database\Factories;

use App\Models\Entity;
use App\Models\MonthClose;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Carbon;

/**
 * @extends Factory<MonthClose>
 */
class MonthCloseFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'entity_id' => Entity::factory(),
            'period' => $this->faker->date('Y-m'),
            'opening_balance' => $this->faker->randomFloat(2, 0, 10000),
            'closing_balance' => $this->faker->randomFloat(2, 0, 10000),
            'total_in' => $this->faker->randomFloat(2, 0, 10000),
            'total_out' => $this->faker->randomFloat(2, 0, 10000),
            'closed_at' => Carbon::now(),
            'closed_by_user_id' => User::factory(),
            'reopened_at' => null,
            'reopen_reason' => null,
            'updated_at' => Carbon::now(),
            'updated_by_device_id' => null,
        ];
    }
}
