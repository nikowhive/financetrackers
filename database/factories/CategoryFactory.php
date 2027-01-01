<?php

namespace Database\Factories;

use App\Models\Category;
use App\Models\Entity;
use Illuminate\Database\Eloquent\Factories\Factory;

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
            'parent_id' => null,
            'name' => $this->faker->word(),
            'type' => $this->faker->randomElement(['income', 'expense']),
            'is_active' => true,
        ];
    }
}
