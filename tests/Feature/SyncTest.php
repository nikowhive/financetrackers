<?php

namespace Tests\Feature;

use App\Models\Employee;
use App\Models\Entity;
use App\Models\EntityMember;
use App\Models\MonthClose;
use App\Models\PayrollRun;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class SyncTest extends TestCase
{
    use RefreshDatabase;

    private function authenticatedUser(): array
    {
        $user = User::factory()->create([
            'password' => bcrypt('password'),
        ]);

        $response = $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password',
            'device_id' => (string) Str::uuid(),
        ])->assertStatus(200);

        return [$user, $response->json('token')];
    }

    public function test_push_then_pull_round_trip(): void
    {
        [$user, $token] = $this->authenticatedUser();

        $entityId = (string) Str::uuid();
        $accountId = (string) Str::uuid();
        $categoryId = (string) Str::uuid();
        $transactionId = (string) Str::uuid();
        $now = now()->toIso8601String();

        $response = $this->withToken($token)->postJson('/api/sync', [
            'cursor' => null,
            'ops' => [
                [
                    'entity' => 'entities',
                    'uuid' => $entityId,
                    'op' => 'upsert',
                    'data' => ['name' => 'Test Biz', 'owner_user_id' => $user->id, 'is_active' => true],
                    'updated_at' => $now,
                ],
                [
                    'entity' => 'accounts',
                    'uuid' => $accountId,
                    'op' => 'upsert',
                    'data' => ['entity_id' => $entityId, 'name' => 'Main Bank', 'type' => 'bank'],
                    'updated_at' => $now,
                ],
                [
                    'entity' => 'categories',
                    'uuid' => $categoryId,
                    'op' => 'upsert',
                    'data' => ['entity_id' => $entityId, 'name' => 'Sales', 'direction' => 'in'],
                    'updated_at' => $now,
                ],
                [
                    'entity' => 'transactions',
                    'uuid' => $transactionId,
                    'op' => 'upsert',
                    'data' => [
                        'entity_id' => $entityId,
                        'account_id' => $accountId,
                        'category_id' => $categoryId,
                        'direction' => 'in',
                        'amount' => '100.00',
                        'txn_date' => '2026-01-15',
                        'created_by_user_id' => $user->id,
                    ],
                    'updated_at' => $now,
                ],
            ],
        ]);

        $response->assertStatus(200);
        $response->assertJsonPath('rejected', []);
        $newCursor = $response->json('new_cursor');
        $this->assertNotNull($newCursor);

        $pull = $this->withToken($token)->postJson('/api/sync', [
            'cursor' => $newCursor,
            'ops' => [],
        ])->assertStatus(200);

        $pull->assertJsonPath('rejected', []);
        $this->assertSame([], $pull->json('changes.transactions') ?? []);

        $full = $this->withToken($token)->postJson('/api/sync', [
            'cursor' => null,
            'ops' => [],
        ])->assertStatus(200);

        $transactionIds = collect($full->json('changes.transactions'))->pluck('id')->all();
        $this->assertContains($transactionId, $transactionIds);
    }

    public function test_conflict_rejection_on_stale_update(): void
    {
        [$user, $token] = $this->authenticatedUser();

        $entityId = (string) Str::uuid();
        $this->withToken($token)->postJson('/api/sync', [
            'cursor' => null,
            'ops' => [[
                'entity' => 'entities',
                'uuid' => $entityId,
                'op' => 'upsert',
                'data' => ['name' => 'Original', 'owner_user_id' => $user->id],
                'updated_at' => now()->toIso8601String(),
            ]],
        ])->assertStatus(200);

        $stale = $this->withToken($token)->postJson('/api/sync', [
            'cursor' => null,
            'ops' => [[
                'entity' => 'entities',
                'uuid' => $entityId,
                'op' => 'upsert',
                'data' => ['name' => 'Stale Name', 'owner_user_id' => $user->id],
                'updated_at' => now()->subDay()->toIso8601String(),
            ]],
        ])->assertStatus(200);

        $stale->assertJsonCount(1, 'rejected');
        $this->assertSame($entityId, $stale->json('rejected.0.uuid'));
        $this->assertSame('conflict: a newer version is already stored', $stale->json('rejected.0.reason'));
    }

    public function test_transaction_rejected_when_period_closed_then_succeeds_after_reopen(): void
    {
        [$user, $token] = $this->authenticatedUser();

        $entity = Entity::factory()->create(['owner_user_id' => $user->id]);
        EntityMember::factory()->create(['entity_id' => $entity->id, 'user_id' => $user->id, 'role' => 'owner']);

        $monthCloseId = (string) Str::uuid();
        MonthClose::factory()->create([
            'id' => $monthCloseId,
            'entity_id' => $entity->id,
            'period' => '2026-01',
            'closed_at' => now(),
            'reopened_at' => null,
            'closed_by_user_id' => $user->id,
        ]);

        $transactionId = (string) Str::uuid();
        $accountId = (string) Str::uuid();
        $categoryId = (string) Str::uuid();
        $now = now()->toIso8601String();

        $this->withToken($token)->postJson('/api/sync', [
            'cursor' => null,
            'ops' => [
                ['entity' => 'accounts', 'uuid' => $accountId, 'op' => 'upsert', 'data' => ['entity_id' => $entity->id, 'name' => 'Bank', 'type' => 'bank'], 'updated_at' => $now],
                ['entity' => 'categories', 'uuid' => $categoryId, 'op' => 'upsert', 'data' => ['entity_id' => $entity->id, 'name' => 'Sales', 'direction' => 'in'], 'updated_at' => $now],
            ],
        ])->assertStatus(200);

        $closed = $this->withToken($token)->postJson('/api/sync', [
            'cursor' => null,
            'ops' => [[
                'entity' => 'transactions',
                'uuid' => $transactionId,
                'op' => 'upsert',
                'data' => [
                    'entity_id' => $entity->id,
                    'account_id' => $accountId,
                    'category_id' => $categoryId,
                    'direction' => 'in',
                    'amount' => '50.00',
                    'txn_date' => '2026-01-10',
                    'created_by_user_id' => $user->id,
                ],
                'updated_at' => $now,
            ]],
        ])->assertStatus(200);

        $closed->assertJsonCount(1, 'rejected');
        $this->assertSame('rejected: period is closed', $closed->json('rejected.0.reason'));

        $reopenAndRetry = $this->withToken($token)->postJson('/api/sync', [
            'cursor' => null,
            'ops' => [
                [
                    'entity' => 'month_closes',
                    'uuid' => $monthCloseId,
                    'op' => 'upsert',
                    'data' => [
                        'entity_id' => $entity->id,
                        'period' => '2026-01',
                        'closed_at' => now()->toIso8601String(),
                        'reopened_at' => now()->toIso8601String(),
                        'reopen_reason' => 'correcting entry',
                        'closed_by_user_id' => $user->id,
                    ],
                    'updated_at' => now()->addSecond()->toIso8601String(),
                ],
                [
                    'entity' => 'transactions',
                    'uuid' => $transactionId,
                    'op' => 'upsert',
                    'data' => [
                        'entity_id' => $entity->id,
                        'account_id' => $accountId,
                        'category_id' => $categoryId,
                        'direction' => 'in',
                        'amount' => '50.00',
                        'txn_date' => '2026-01-10',
                        'created_by_user_id' => $user->id,
                    ],
                    'updated_at' => now()->addSecond()->toIso8601String(),
                ],
            ],
        ])->assertStatus(200);

        $reopenAndRetry->assertJsonPath('rejected', []);
    }

    public function test_cursor_null_returns_full_restore(): void
    {
        [$user, $token] = $this->authenticatedUser();

        $entityId = (string) Str::uuid();
        $this->withToken($token)->postJson('/api/sync', [
            'cursor' => null,
            'ops' => [[
                'entity' => 'entities',
                'uuid' => $entityId,
                'op' => 'upsert',
                'data' => ['name' => 'Restorable', 'owner_user_id' => $user->id],
                'updated_at' => now()->toIso8601String(),
            ]],
        ])->assertStatus(200);

        $restore = $this->withToken($token)->postJson('/api/sync', [
            'cursor' => null,
            'ops' => [],
        ])->assertStatus(200);

        $entityIds = collect($restore->json('changes.entities'))->pluck('id')->all();
        $this->assertContains($entityId, $entityIds);
    }

    public function test_payroll_payment_rejected_when_duplicate_for_employee_on_run(): void
    {
        [$user, $token] = $this->authenticatedUser();

        $entity = Entity::factory()->create(['owner_user_id' => $user->id]);
        EntityMember::factory()->create(['entity_id' => $entity->id, 'user_id' => $user->id, 'role' => 'owner']);
        $payrollRun = PayrollRun::factory()->create(['entity_id' => $entity->id, 'period' => '2026-02']);
        $employee = Employee::factory()->create(['entity_id' => $entity->id]);

        $firstPaymentId = (string) Str::uuid();
        $this->withToken($token)->postJson('/api/sync', [
            'cursor' => null,
            'ops' => [[
                'entity' => 'payroll_payments',
                'uuid' => $firstPaymentId,
                'op' => 'upsert',
                'data' => [
                    'payroll_run_id' => $payrollRun->id,
                    'employee_id' => $employee->id,
                    'amount' => '500.00',
                    'paid_date' => '2026-02-28',
                ],
                'updated_at' => now()->toIso8601String(),
            ]],
        ])->assertStatus(200)->assertJsonPath('rejected', []);

        $secondPaymentId = (string) Str::uuid();
        $duplicate = $this->withToken($token)->postJson('/api/sync', [
            'cursor' => null,
            'ops' => [[
                'entity' => 'payroll_payments',
                'uuid' => $secondPaymentId,
                'op' => 'upsert',
                'data' => [
                    'payroll_run_id' => $payrollRun->id,
                    'employee_id' => $employee->id,
                    'amount' => '500.00',
                    'paid_date' => '2026-02-28',
                ],
                'updated_at' => now()->toIso8601String(),
            ]],
        ])->assertStatus(200);

        $duplicate->assertJsonCount(1, 'rejected');
        $this->assertSame('rejected: payment already exists for this employee on this run', $duplicate->json('rejected.0.reason'));
    }

    public function test_op_rejected_when_user_not_member_of_entity(): void
    {
        [, $token] = $this->authenticatedUser();

        $otherEntity = Entity::factory()->create();

        $response = $this->withToken($token)->postJson('/api/sync', [
            'cursor' => null,
            'ops' => [[
                'entity' => 'accounts',
                'uuid' => (string) Str::uuid(),
                'op' => 'upsert',
                'data' => ['entity_id' => $otherEntity->id, 'name' => 'Sneaky', 'type' => 'bank'],
                'updated_at' => now()->toIso8601String(),
            ]],
        ])->assertStatus(200);

        $response->assertJsonCount(1, 'rejected');
        $this->assertSame('forbidden: not a member of this entity', $response->json('rejected.0.reason'));
    }
}
