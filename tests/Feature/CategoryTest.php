<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Entity;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CategoryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Sanctum::actingAs(User::factory()->create());
    }

    public function test_can_list_categories(): void
    {
        Category::factory()->count(3)->create();

        $response = $this->getJson('/api/v1/categories');

        $response->assertStatus(200);
        $response->assertJsonCount(3, 'data');
    }

    public function test_index_filters_by_entity_id_including_global_categories(): void
    {
        $entity = Entity::factory()->create();
        $otherEntity = Entity::factory()->create();

        $entityCategory = Category::factory()->create(['entity_id' => $entity->id]);
        $globalCategory = Category::factory()->create(['entity_id' => null]);
        Category::factory()->create(['entity_id' => $otherEntity->id]);

        $response = $this->getJson("/api/v1/categories?entity_id={$entity->id}");

        $response->assertStatus(200);
        $response->assertJsonCount(2, 'data');
        $ids = collect($response->json('data'))->pluck('id');
        $this->assertTrue($ids->contains($entityCategory->id));
        $this->assertTrue($ids->contains($globalCategory->id));
    }

    public function test_index_filters_by_type(): void
    {
        Category::factory()->create(['type' => 'income']);
        Category::factory()->create(['type' => 'expense']);

        $response = $this->getJson('/api/v1/categories?type=income');

        $response->assertStatus(200);
        $response->assertJsonCount(1, 'data');
        $response->assertJsonPath('data.0.type', 'income');
    }

    public function test_can_create_category(): void
    {
        $entity = Entity::factory()->create();

        $response = $this->postJson('/api/v1/categories', [
            'entity_id' => $entity->id,
            'name' => 'Groceries',
            'type' => 'expense',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('categories', ['name' => 'Groceries', 'entity_id' => $entity->id]);
    }

    public function test_can_create_global_category_with_null_entity_id(): void
    {
        $response = $this->postJson('/api/v1/categories', [
            'entity_id' => null,
            'name' => 'Salary',
            'type' => 'income',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('categories', ['name' => 'Salary', 'entity_id' => null]);
    }

    public function test_create_category_requires_valid_type(): void
    {
        $response = $this->postJson('/api/v1/categories', [
            'name' => 'Bad Type',
            'type' => 'savings',
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['type']);
    }

    public function test_can_update_category(): void
    {
        $category = Category::factory()->create(['name' => 'Old Name']);

        $response = $this->putJson("/api/v1/categories/{$category->id}", [
            'entity_id' => $category->entity_id,
            'name' => 'New Name',
            'type' => $category->type,
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('categories', ['id' => $category->id, 'name' => 'New Name']);
    }

    public function test_can_delete_category(): void
    {
        $category = Category::factory()->create();

        $response = $this->deleteJson("/api/v1/categories/{$category->id}");

        $response->assertStatus(204);
        $this->assertDatabaseMissing('categories', ['id' => $category->id]);
    }
}
