<?php

namespace Database\Factories;

use App\Models\Account;
use App\Models\Category;
use App\Models\Entity;
use App\Models\Transaction;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Transaction>
 */
class TransactionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'account_id' => Account::factory(),
            'entity_id' => Entity::factory(),
            'category_id' => Category::factory(),
            'type' => $this->faker->randomElement(['income', 'expense']),
            'amount' => $this->faker->randomFloat(2, 1, 10000),
            'transfer_group_id' => null,
            'transaction_date' => $this->faker->date(),
            'description' => $this->faker->optional()->sentence(),
            'reference_no' => $this->faker->optional()->bothify('REF-####'),
        ];
    }
}
