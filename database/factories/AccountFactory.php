<?php

namespace Database\Factories;

use App\Models\Account;
use App\Models\Entity;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Carbon;

/**
 * @extends Factory<Account>
 */
class AccountFactory extends Factory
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
            'name' => $this->faker->words(2, true),
            'type' => $this->faker->randomElement(['bank', 'wallet', 'cash']),
            'updated_at' => Carbon::now(),
            'updated_by_device_id' => null,
        ];
    }
}
