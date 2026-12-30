<?php

namespace Database\Factories;

use App\Models\Employee;
use App\Models\Entity;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Carbon;

/**
 * @extends Factory<Employee>
 */
class EmployeeFactory extends Factory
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
            'name' => $this->faker->name(),
            'is_active' => true,
            'updated_at' => Carbon::now(),
            'updated_by_device_id' => null,
        ];
    }
}
