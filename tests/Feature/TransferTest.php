<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Entity;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TransferTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Sanctum::actingAs(User::factory()->create());
    }

    public function test_can_create_same_entity_transfer(): void
    {
        $entity = Entity::factory()->create();
        $fromAccount = Account::factory()->create(['owner_entity_id' => $entity->id]);
        $toAccount = Account::factory()->create(['owner_entity_id' => $entity->id]);

        $response = $this->postJson('/api/v1/transfers', [
            'from_account_id' => $fromAccount->id,
            'to_account_id' => $toAccount->id,
            'from_entity_id' => $entity->id,
            'to_entity_id' => $entity->id,
            'amount' => 100,
            'transaction_date' => '2026-05-01',
        ]);

        $response->assertStatus(201);
        $response->assertJsonStructure(['transfer_out', 'transfer_in']);
        $response->assertJsonPath('transfer_out.type', 'transfer_out');
        $response->assertJsonPath('transfer_in.type', 'transfer_in');

        $groupId = $response->json('transfer_out.transfer_group_id');
        $this->assertNotNull($groupId);
        $this->assertEquals($groupId, $response->json('transfer_in.transfer_group_id'));

        $this->assertDatabaseHas('transactions', [
            'account_id' => $fromAccount->id,
            'type' => 'transfer_out',
            'amount' => 100,
            'transfer_group_id' => $groupId,
        ]);
        $this->assertDatabaseHas('transactions', [
            'account_id' => $toAccount->id,
            'type' => 'transfer_in',
            'amount' => 100,
            'transfer_group_id' => $groupId,
        ]);
    }

    public function test_can_create_cross_entity_transfer(): void
    {
        $fromEntity = Entity::factory()->create();
        $toEntity = Entity::factory()->create();
        $fromAccount = Account::factory()->create(['owner_entity_id' => $fromEntity->id]);
        $toAccount = Account::factory()->create(['owner_entity_id' => $toEntity->id]);

        $response = $this->postJson('/api/v1/transfers', [
            'from_account_id' => $fromAccount->id,
            'to_account_id' => $toAccount->id,
            'from_entity_id' => $fromEntity->id,
            'to_entity_id' => $toEntity->id,
            'amount' => 250,
            'transaction_date' => '2026-05-01',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('transactions', [
            'account_id' => $fromAccount->id,
            'entity_id' => $fromEntity->id,
            'type' => 'transfer_out',
            'amount' => 250,
        ]);
        $this->assertDatabaseHas('transactions', [
            'account_id' => $toAccount->id,
            'entity_id' => $toEntity->id,
            'type' => 'transfer_in',
            'amount' => 250,
        ]);
    }

    public function test_transfer_requires_different_accounts(): void
    {
        $entity = Entity::factory()->create();
        $account = Account::factory()->create(['owner_entity_id' => $entity->id]);

        $response = $this->postJson('/api/v1/transfers', [
            'from_account_id' => $account->id,
            'to_account_id' => $account->id,
            'from_entity_id' => $entity->id,
            'to_entity_id' => $entity->id,
            'amount' => 100,
            'transaction_date' => '2026-05-01',
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['from_account_id']);
    }

    public function test_transfer_requires_existing_accounts(): void
    {
        $entity = Entity::factory()->create();
        $toAccount = Account::factory()->create(['owner_entity_id' => $entity->id]);

        $response = $this->postJson('/api/v1/transfers', [
            'from_account_id' => 9999,
            'to_account_id' => $toAccount->id,
            'from_entity_id' => $entity->id,
            'to_entity_id' => $entity->id,
            'amount' => 100,
            'transaction_date' => '2026-05-01',
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['from_account_id']);
    }

    public function test_transfer_requires_existing_entities(): void
    {
        $entity = Entity::factory()->create();
        $fromAccount = Account::factory()->create(['owner_entity_id' => $entity->id]);
        $toAccount = Account::factory()->create(['owner_entity_id' => $entity->id]);

        $response = $this->postJson('/api/v1/transfers', [
            'from_account_id' => $fromAccount->id,
            'to_account_id' => $toAccount->id,
            'from_entity_id' => 9999,
            'to_entity_id' => $entity->id,
            'amount' => 100,
            'transaction_date' => '2026-05-01',
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['from_entity_id']);
    }

    public function test_transfer_requires_positive_amount(): void
    {
        $entity = Entity::factory()->create();
        $fromAccount = Account::factory()->create(['owner_entity_id' => $entity->id]);
        $toAccount = Account::factory()->create(['owner_entity_id' => $entity->id]);

        $response = $this->postJson('/api/v1/transfers', [
            'from_account_id' => $fromAccount->id,
            'to_account_id' => $toAccount->id,
            'from_entity_id' => $entity->id,
            'to_entity_id' => $entity->id,
            'amount' => 0,
            'transaction_date' => '2026-05-01',
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['amount']);
    }

    public function test_deleting_either_side_of_transfer_soft_deletes_both_rows(): void
    {
        $entity = Entity::factory()->create();
        $fromAccount = Account::factory()->create(['owner_entity_id' => $entity->id]);
        $toAccount = Account::factory()->create(['owner_entity_id' => $entity->id]);

        $transferResponse = $this->postJson('/api/v1/transfers', [
            'from_account_id' => $fromAccount->id,
            'to_account_id' => $toAccount->id,
            'from_entity_id' => $entity->id,
            'to_entity_id' => $entity->id,
            'amount' => 75,
            'transaction_date' => '2026-05-01',
        ]);

        $transferOutId = $transferResponse->json('transfer_out.id');
        $transferInId = $transferResponse->json('transfer_in.id');

        $response = $this->deleteJson("/api/v1/transactions/{$transferInId}");

        $response->assertStatus(204);
        $this->assertSoftDeleted('transactions', ['id' => $transferOutId]);
        $this->assertSoftDeleted('transactions', ['id' => $transferInId]);
    }
}
