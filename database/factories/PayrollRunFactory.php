<?php

namespace Database\Factories;

use App\Models\Entity;
use App\Models\PayrollRun;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Carbon;

/**
 * @extends Factory<PayrollRun>
 */
class PayrollRunFactory extends Factory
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
            'status' => 'open',
            'updated_at' => Carbon::now(),
            'updated_by_device_id' => null,
        ];
    }
}
