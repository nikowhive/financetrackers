<?php

namespace Database\Factories;

use App\Models\Entity;
use App\Models\Transfer;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Carbon;

/**
 * @extends Factory<Transfer>
 */
class TransferFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'from_entity_id' => Entity::factory(),
            'to_entity_id' => Entity::factory(),
            'amount' => $this->faker->randomFloat(2, 1, 10000),
            'txn_date' => $this->faker->date(),
            'note' => $this->faker->optional()->sentence(),
            'updated_at' => Carbon::now(),
            'updated_by_device_id' => null,
        ];
    }
}
