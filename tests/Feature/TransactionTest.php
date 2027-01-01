<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Category;
use App\Models\Entity;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TransactionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Sanctum::actingAs(User::factory()->create());
    }

    public function test_can_list_transactions(): void
    {
        Transaction::factory()->count(3)->create();

        $response = $this->getJson('/api/v1/transactions');

        $response->assertStatus(200);
        $response->assertJsonCount(3, 'data');
    }

    public function test_index_filters_by_entity_id(): void
    {
        $entity = Entity::factory()->create();
        Transaction::factory()->create(['entity_id' => $entity->id]);
        Transaction::factory()->create();

        $response = $this->getJson("/api/v1/transactions?entity_id={$entity->id}");

        $response->assertStatus(200);
        $response->assertJsonCount(1, 'data');
    }

    public function test_index_filters_by_account_id(): void
    {
        $account = Account::factory()->create();
        Transaction::factory()->create(['account_id' => $account->id]);
        Transaction::factory()->create();

        $response = $this->getJson("/api/v1/transactions?account_id={$account->id}");

        $response->assertStatus(200);
        $response->assertJsonCount(1, 'data');
    }

    public function test_index_filters_by_type(): void
    {
        Transaction::factory()->create(['type' => 'income']);
        Transaction::factory()->create(['type' => 'expense']);

        $response = $this->getJson('/api/v1/transactions?type=income');

        $response->assertStatus(200);
        $response->assertJsonCount(1, 'data');
        $response->assertJsonPath('data.0.type', 'income');
    }

    public function test_index_filters_by_category_id(): void
    {
        $category = Category::factory()->create();
        Transaction::factory()->create(['category_id' => $category->id]);
        Transaction::factory()->create();

        $response = $this->getJson("/api/v1/transactions?category_id={$category->id}");

        $response->assertStatus(200);
        $response->assertJsonCount(1, 'data');
    }

    public function test_index_filters_by_date_range(): void
    {
        Transaction::factory()->create(['transaction_date' => '2026-01-10']);
        Transaction::factory()->create(['transaction_date' => '2026-06-15']);
        Transaction::factory()->create(['transaction_date' => '2026-12-20']);

        $response = $this->getJson('/api/v1/transactions?from_date=2026-01-01&to_date=2026-07-01');

        $response->assertStatus(200);
        $response->assertJsonCount(2, 'data');
    }

    public function test_index_is_paginated(): void
    {
        Transaction::factory()->count(5)->create();

        $response = $this->getJson('/api/v1/transactions?per_page=2');

        $response->assertStatus(200);
        $response->assertJsonCount(2, 'data');
        $response->assertJsonPath('meta.per_page', 2);
    }

    public function test_can_create_income_transaction(): void
    {
        $account = Account::factory()->create();

        $response = $this->postJson('/api/v1/transactions', [
            'account_id' => $account->id,
            'entity_id' => $account->owner_entity_id,
            'type' => 'income',
            'amount' => 100,
            'transaction_date' => '2026-05-01',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('transactions', [
            'account_id' => $account->id,
            'type' => 'income',
            'amount' => 100,
        ]);
    }

    public function test_can_create_adjustment_transaction(): void
    {
        $account = Account::factory()->create();

        $response = $this->postJson('/api/v1/transactions', [
            'account_id' => $account->id,
            'entity_id' => $account->owner_entity_id,
            'type' => 'adjustment',
            'amount' => 25,
            'transaction_date' => '2026-05-01',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('transactions', ['type' => 'adjustment', 'amount' => 25]);
    }

    public function test_cannot_create_transfer_type_transaction_directly(): void
    {
        $account = Account::factory()->create();

        $response = $this->postJson('/api/v1/transactions', [
            'account_id' => $account->id,
            'entity_id' => $account->owner_entity_id,
            'type' => 'transfer_in',
            'amount' => 25,
            'transaction_date' => '2026-05-01',
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['type']);
    }

    public function test_create_transaction_requires_existing_account(): void
    {
        $entity = Entity::factory()->create();

        $response = $this->postJson('/api/v1/transactions', [
            'account_id' => 9999,
            'entity_id' => $entity->id,
            'type' => 'income',
            'amount' => 25,
            'transaction_date' => '2026-05-01',
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['account_id']);
    }

    public function test_can_update_transaction(): void
    {
        $transaction = Transaction::factory()->create(['description' => 'Old']);

        $response = $this->putJson("/api/v1/transactions/{$transaction->id}", [
            'account_id' => $transaction->account_id,
            'entity_id' => $transaction->entity_id,
            'type' => $transaction->type,
            'amount' => $transaction->amount,
            'transaction_date' => $transaction->transaction_date->toDateString(),
            'description' => 'New',
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('transactions', ['id' => $transaction->id, 'description' => 'New']);
    }

    public function test_can_delete_plain_transaction(): void
    {
        $transaction = Transaction::factory()->create();

        $response = $this->deleteJson("/api/v1/transactions/{$transaction->id}");

        $response->assertStatus(204);
        $this->assertSoftDeleted('transactions', ['id' => $transaction->id]);
    }

    public function test_deleting_transfer_transaction_soft_deletes_both_linked_rows(): void
    {
        $fromAccount = Account::factory()->create();
        $toAccount = Account::factory()->create();

        $transferResponse = $this->postJson('/api/v1/transfers', [
            'from_account_id' => $fromAccount->id,
            'to_account_id' => $toAccount->id,
            'from_entity_id' => $fromAccount->owner_entity_id,
            'to_entity_id' => $toAccount->owner_entity_id,
            'amount' => 50,
            'transaction_date' => '2026-05-01',
        ]);

        $transferOutId = $transferResponse->json('transfer_out.id');
        $transferInId = $transferResponse->json('transfer_in.id');

        $response = $this->deleteJson("/api/v1/transactions/{$transferOutId}");

        $response->assertStatus(204);
        $this->assertSoftDeleted('transactions', ['id' => $transferOutId]);
        $this->assertSoftDeleted('transactions', ['id' => $transferInId]);
    }
}
