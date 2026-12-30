<?php

namespace Database\Factories;

use App\Models\Entity;
use App\Models\EntityMember;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Carbon;

/**
 * @extends Factory<EntityMember>
 */
class EntityMemberFactory extends Factory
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
            'user_id' => User::factory(),
            'role' => 'owner',
            'updated_at' => Carbon::now(),
        ];
    }
}
