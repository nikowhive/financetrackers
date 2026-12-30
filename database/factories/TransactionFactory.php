<?php

namespace Database\Factories;

use App\Models\Account;
use App\Models\Category;
use App\Models\Entity;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Carbon;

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
            'entity_id' => Entity::factory(),
            'account_id' => Account::factory(),
            'category_id' => Category::factory(),
            'direction' => $this->faker->randomElement(['in', 'out']),
            'amount' => $this->faker->randomFloat(2, 1, 10000),
            'txn_date' => $this->faker->date(),
            'note' => $this->faker->optional()->sentence(),
            'employee_id' => null,
            'created_by_user_id' => User::factory(),
            'updated_at' => Carbon::now(),
            'updated_by_device_id' => null,
        ];
    }
}
