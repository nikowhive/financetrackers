<?php

namespace Database\Factories;

use App\Models\Category;
use App\Models\Entity;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Carbon;

/**
 * @extends Factory<Category>
 */
class CategoryFactory extends Factory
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
            'name' => $this->faker->word(),
            'direction' => $this->faker->randomElement(['in', 'out', 'both']),
            'updated_at' => Carbon::now(),
            'updated_by_device_id' => null,
        ];
    }
}
