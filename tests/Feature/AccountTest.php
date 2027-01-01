<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Entity;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AccountTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Sanctum::actingAs(User::factory()->create());
    }

    public function test_can_list_accounts(): void
    {
        Account::factory()->count(3)->create();

        $response = $this->getJson('/api/v1/accounts');

        $response->assertStatus(200);
        $response->assertJsonCount(3, 'data');
    }

    public function test_can_create_account(): void
    {
        $entity = Entity::factory()->create();

        $response = $this->postJson('/api/v1/accounts', [
            'name' => 'Main Bank',
            'type' => 'bank',
            'owner_entity_id' => $entity->id,
            'opening_balance' => 1000,
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('accounts', ['name' => 'Main Bank', 'owner_entity_id' => $entity->id]);
    }

    public function test_create_account_requires_valid_type(): void
    {
        $entity = Entity::factory()->create();

        $response = $this->postJson('/api/v1/accounts', [
            'name' => 'Bad Type',
            'type' => 'crypto',
            'owner_entity_id' => $entity->id,
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['type']);
    }

    public function test_create_account_requires_existing_owner_entity(): void
    {
        $response = $this->postJson('/api/v1/accounts', [
            'name' => 'No Owner',
            'type' => 'cash',
            'owner_entity_id' => 9999,
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['owner_entity_id']);
    }

    public function test_account_resource_includes_current_balance(): void
    {
        $account = Account::factory()->create(['opening_balance' => 100]);

        Transaction::factory()->create([
            'account_id' => $account->id,
            'entity_id' => $account->owner_entity_id,
            'type' => 'income',
            'amount' => 50,
        ]);

        Transaction::factory()->create([
            'account_id' => $account->id,
            'entity_id' => $account->owner_entity_id,
            'type' => 'expense',
            'amount' => 20,
        ]);

        $response = $this->getJson("/api/v1/accounts/{$account->id}");

        $response->assertStatus(200);
        $response->assertJsonPath('data.current_balance', '130.00');
    }

    public function test_can_update_account(): void
    {
        $account = Account::factory()->create(['name' => 'Old Name']);

        $response = $this->putJson("/api/v1/accounts/{$account->id}", [
            'name' => 'New Name',
            'type' => $account->type,
            'owner_entity_id' => $account->owner_entity_id,
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('accounts', ['id' => $account->id, 'name' => 'New Name']);
    }

    public function test_can_delete_account(): void
    {
        $account = Account::factory()->create();

        $response = $this->deleteJson("/api/v1/accounts/{$account->id}");

        $response->assertStatus(204);
        $this->assertDatabaseMissing('accounts', ['id' => $account->id]);
    }
}
