<?php

namespace Tests\Feature;

use App\Models\Entity;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EntityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Sanctum::actingAs(User::factory()->create());
    }

    public function test_can_list_entities(): void
    {
        Entity::factory()->count(3)->create();

        $response = $this->getJson('/api/v1/entities');

        $response->assertStatus(200);
        $response->assertJsonCount(3, 'data');
    }

    public function test_can_create_entity(): void
    {
        $response = $this->postJson('/api/v1/entities', [
            'name' => 'Acme Corp',
            'slug' => 'acme-corp',
            'type' => 'business',
            'currency' => 'USD',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('entities', ['slug' => 'acme-corp', 'name' => 'Acme Corp']);
    }

    public function test_create_entity_requires_name_and_type(): void
    {
        $response = $this->postJson('/api/v1/entities', []);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['name', 'type']);
    }

    public function test_create_entity_auto_generates_slug_and_defaults_currency_when_omitted(): void
    {
        $response = $this->postJson('/api/v1/entities', [
            'name' => 'Acme Corp',
            'type' => 'business',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('entities', [
            'name' => 'Acme Corp',
            'slug' => 'acme-corp',
            'currency' => 'NPR',
        ]);
    }

    public function test_create_entity_dedupes_auto_generated_slug(): void
    {
        Entity::factory()->create(['slug' => 'acme-corp']);

        $response = $this->postJson('/api/v1/entities', [
            'name' => 'Acme Corp',
            'type' => 'business',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('entities', ['name' => 'Acme Corp', 'slug' => 'acme-corp-2']);
    }

    public function test_create_entity_rejects_duplicate_slug(): void
    {
        Entity::factory()->create(['slug' => 'taken-slug']);

        $response = $this->postJson('/api/v1/entities', [
            'name' => 'Another',
            'slug' => 'taken-slug',
            'type' => 'personal',
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['slug']);
    }

    public function test_can_show_entity(): void
    {
        $entity = Entity::factory()->create();

        $response = $this->getJson("/api/v1/entities/{$entity->id}");

        $response->assertStatus(200);
        $response->assertJsonPath('data.id', $entity->id);
    }

    public function test_can_update_entity(): void
    {
        $entity = Entity::factory()->create(['name' => 'Old Name']);

        $response = $this->putJson("/api/v1/entities/{$entity->id}", [
            'name' => 'New Name',
            'slug' => $entity->slug,
            'type' => $entity->type,
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('entities', ['id' => $entity->id, 'name' => 'New Name']);
    }

    public function test_can_delete_entity(): void
    {
        $entity = Entity::factory()->create();

        $response = $this->deleteJson("/api/v1/entities/{$entity->id}");

        $response->assertStatus(204);
        $this->assertDatabaseMissing('entities', ['id' => $entity->id]);
    }
}
