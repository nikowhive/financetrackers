<?php

namespace Database\Factories;

use App\Models\Account;
use App\Models\Entity;
use Illuminate\Database\Eloquent\Factories\Factory;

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
            'name' => $this->faker->words(2, true),
            'type' => $this->faker->randomElement(['bank', 'wallet', 'cash', 'card']),
            'account_number' => $this->faker->optional()->bankAccountNumber(),
            'owner_entity_id' => Entity::factory(),
            'opening_balance' => $this->faker->randomFloat(2, 0, 10000),
            'is_active' => true,
        ];
    }
}
