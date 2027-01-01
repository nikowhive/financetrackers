<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Entity;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Sanctum::actingAs(User::factory()->create());
    }

    public function test_dashboard_returns_expected_structure(): void
    {
        $entity = Entity::factory()->create();
        Account::factory()->create(['owner_entity_id' => $entity->id]);

        $response = $this->getJson('/api/v1/dashboard');

        $response->assertStatus(200);
        $response->assertJsonStructure([
            'total_net_worth',
            'account_balances',
            'entity_balances',
            'settlements',
        ]);
    }

    public function test_total_net_worth_and_account_balances_are_calculated_correctly(): void
    {
        $entity = Entity::factory()->create();
        $account = Account::factory()->create([
            'owner_entity_id' => $entity->id,
            'opening_balance' => 100,
        ]);

        Transaction::factory()->create([
            'account_id' => $account->id,
            'entity_id' => $entity->id,
            'type' => 'income',
            'amount' => 50,
        ]);

        Transaction::factory()->create([
            'account_id' => $account->id,
            'entity_id' => $entity->id,
            'type' => 'expense',
            'amount' => 20,
        ]);

        $response = $this->getJson('/api/v1/dashboard');

        $response->assertStatus(200);
        $response->assertJson(['total_net_worth' => '130.00']);
        $this->assertCount(1, $response->json('account_balances'));
        $this->assertEquals('130.00', $response->json('account_balances.0.current_balance'));
    }

    public function test_entity_balances_sum_income_and_expense_per_entity(): void
    {
        $entity = Entity::factory()->create();
        $account = Account::factory()->create(['owner_entity_id' => $entity->id]);

        Transaction::factory()->create([
            'account_id' => $account->id,
            'entity_id' => $entity->id,
            'type' => 'income',
            'amount' => 200,
        ]);

        Transaction::factory()->create([
            'account_id' => $account->id,
            'entity_id' => $entity->id,
            'type' => 'expense',
            'amount' => 75,
        ]);

        $response = $this->getJson('/api/v1/dashboard');

        $response->assertStatus(200);
        $entityBalances = collect($response->json('entity_balances'));
        $balance = $entityBalances->firstWhere('entity_id', $entity->id);

        $this->assertNotNull($balance);
        $this->assertEquals('125.00', $balance['net_balance']);
    }

    public function test_dashboard_filters_by_entity_id(): void
    {
        $entityOne = Entity::factory()->create();
        $entityTwo = Entity::factory()->create();
        Account::factory()->create(['owner_entity_id' => $entityOne->id]);
        Account::factory()->create(['owner_entity_id' => $entityTwo->id]);

        $response = $this->getJson("/api/v1/dashboard?entity_id={$entityOne->id}");

        $response->assertStatus(200);
        $this->assertCount(1, $response->json('account_balances'));
        $this->assertCount(1, $response->json('entity_balances'));
        $this->assertEquals($entityOne->id, $response->json('entity_balances.0.entity_id'));
    }

    public function test_settlements_detect_cross_entity_expense(): void
    {
        $entityA = Entity::factory()->create();
        $entityB = Entity::factory()->create();
        $accountOwnedByA = Account::factory()->create(['owner_entity_id' => $entityA->id]);

        Transaction::factory()->create([
            'account_id' => $accountOwnedByA->id,
            'entity_id' => $entityB->id,
            'type' => 'expense',
            'amount' => 60,
        ]);

        $response = $this->getJson('/api/v1/dashboard');

        $response->assertStatus(200);
        $settlements = collect($response->json('settlements'));

        $settlement = $settlements->first(fn ($s) => $s['from_entity_id'] === $entityB->id && $s['to_entity_id'] === $entityA->id
        );

        $this->assertNotNull($settlement);
        $this->assertEquals('60.00', $settlement['amount']);
    }

    public function test_settlements_net_out_opposing_cross_entity_transactions(): void
    {
        $entityA = Entity::factory()->create();
        $entityB = Entity::factory()->create();
        $accountOwnedByA = Account::factory()->create(['owner_entity_id' => $entityA->id]);
        $accountOwnedByB = Account::factory()->create(['owner_entity_id' => $entityB->id]);

        Transaction::factory()->create([
            'account_id' => $accountOwnedByA->id,
            'entity_id' => $entityB->id,
            'type' => 'expense',
            'amount' => 60,
        ]);

        Transaction::factory()->create([
            'account_id' => $accountOwnedByB->id,
            'entity_id' => $entityA->id,
            'type' => 'expense',
            'amount' => 25,
        ]);

        $response = $this->getJson('/api/v1/dashboard');

        $response->assertStatus(200);
        $settlements = collect($response->json('settlements'));

        $this->assertCount(1, $settlements);
        $settlement = $settlements->first();

        $this->assertEquals($entityB->id, $settlement['from_entity_id']);
        $this->assertEquals($entityA->id, $settlement['to_entity_id']);
        $this->assertEquals('35.00', $settlement['amount']);
    }
}
