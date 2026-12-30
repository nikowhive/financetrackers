<?php

namespace App\Http\Controllers;

use App\Http\Requests\SyncRequest;
use App\Models\Account;
use App\Models\Category;
use App\Models\Employee;
use App\Models\Entity;
use App\Models\EntityMember;
use App\Models\MonthClose;
use App\Models\PayrollPayment;
use App\Models\PayrollRun;
use App\Models\Transaction;
use App\Models\Transfer;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class SyncController extends Controller
{
    /**
     * Entity name (as sent by the client) to Eloquent model class.
     *
     * @var array<string, class-string<Model>>
     */
    private const ENTITY_MODELS = [
        'entities' => Entity::class,
        'entity_members' => EntityMember::class,
        'accounts' => Account::class,
        'categories' => Category::class,
        'employees' => Employee::class,
        'transactions' => Transaction::class,
        'transfers' => Transfer::class,
        'payroll_runs' => PayrollRun::class,
        'payroll_payments' => PayrollPayment::class,
        'month_closes' => MonthClose::class,
    ];

    /**
     * Handle a sync push/pull request.
     *
     * The whole request is applied inside a single DB transaction: every
     * incoming op is validated for membership/conflicts/business rules and
     * either applied or rejected, then every table is queried for rows
     * changed since the given cursor (scoped to the user's entities) and
     * returned alongside a new cursor.
     */
    public function sync(SyncRequest $request): JsonResponse
    {
        $user = $request->user();
        $deviceId = $this->resolveDeviceId($request);

        $memberEntityIds = EntityMember::query()
            ->where('user_id', $user->id)
            ->whereNull('deleted_at')
            ->pluck('entity_id')
            ->all();

        $ops = $this->reorderOps($request->validated('ops', []));

        $rejected = DB::transaction(function () use ($ops, $user, $deviceId, &$memberEntityIds) {
            $rejected = [];

            foreach ($ops as $op) {
                $reason = $this->applyOp($op, $user, $deviceId, $memberEntityIds);

                if ($reason !== null) {
                    $rejected[] = ['uuid' => $op['uuid'], 'reason' => $reason];

                    continue;
                }

                if ($op['entity'] === 'entity_members' || ($op['entity'] === 'entities' && $op['op'] === 'upsert')) {
                    $memberEntityIds = EntityMember::query()
                        ->where('user_id', $user->id)
                        ->whereNull('deleted_at')
                        ->pluck('entity_id')
                        ->all();
                }
            }

            return $rejected;
        });

        $cursor = $request->validated('cursor');
        [$changes, $newCursor] = $this->pullChanges($memberEntityIds, $cursor);

        return response()->json([
            'new_cursor' => $newCursor,
            'changes' => $changes,
            'rejected' => $rejected,
        ]);
    }

    /**
     * Resolve the numeric `devices.id` encoded into the current access
     * token's name (created as "device:{id}" during login).
     */
    private function resolveDeviceId(SyncRequest $request): ?int
    {
        $token = $request->user()->currentAccessToken();
        $name = $token?->name;

        if ($name === null || ! str_starts_with($name, 'device:')) {
            return null;
        }

        return (int) Str::after($name, 'device:');
    }

    /**
     * Reorder ops so `month_closes` ops (which may reopen a period) are
     * applied before `transactions` and `payroll_payments` ops, so the
     * closed-period check below sees the up-to-date close/reopen state.
     *
     * @param  array<int, array<string, mixed>>  $ops
     * @return array<int, array<string, mixed>>
     */
    private function reorderOps(array $ops): array
    {
        $priority = fn (array $op): int => $op['entity'] === 'month_closes' ? 0 : 1;

        usort($ops, fn (array $a, array $b): int => $priority($a) <=> $priority($b));

        return $ops;
    }

    /**
     * Apply a single op. Returns null on success, or a rejection reason.
     *
     * @param  array<string, mixed>  $op
     * @param  array<int, string>  $memberEntityIds
     */
    private function applyOp(array $op, User $user, ?int $deviceId, array $memberEntityIds): ?string
    {
        $entityName = $op['entity'];
        $data = $op['data'] ?? [];
        $modelClass = self::ENTITY_MODELS[$entityName];

        if (! $this->isAuthorized($entityName, $op['uuid'], $data, $user, $memberEntityIds)) {
            return 'forbidden: not a member of this entity';
        }

        if (in_array($entityName, ['transactions', 'payroll_payments'], true)) {
            $closedReason = $this->rejectIfPeriodClosed($entityName, $data);

            if ($closedReason !== null) {
                return $closedReason;
            }
        }

        if ($entityName === 'payroll_payments' && $op['op'] === 'upsert') {
            $capReason = $this->rejectIfPayrollCapExceeded($op['uuid'], $data);

            if ($capReason !== null) {
                return $capReason;
            }
        }

        /** @var Model $existing */
        $existing = $modelClass::withTrashed()->find($op['uuid']);
        $incomingUpdatedAt = Carbon::parse($op['updated_at']);

        if ($existing !== null) {
            if ($incomingUpdatedAt->lt($existing->updated_at)) {
                return 'conflict: a newer version is already stored';
            }

            if ($incomingUpdatedAt->eq($existing->updated_at)) {
                return null;
            }
        }

        if ($op['op'] === 'delete') {
            if ($existing === null) {
                $existing = new $modelClass;
                $existing->id = $op['uuid'];
            }

            $existing->updated_by_device_id = $deviceId;
            $existing->updated_at = $incomingUpdatedAt;
            $existing->save();
            $existing->delete();

            return null;
        }

        $model = $existing;

        if ($model === null) {
            $model = new $modelClass;
            $model->id = $op['uuid'];
        }

        $model->fill($data);
        $model->updated_by_device_id = $deviceId;
        $model->updated_at = $incomingUpdatedAt;

        if ($existing !== null && $existing->trashed()) {
            $model->restore();
        }

        $model->save();

        if ($entityName === 'entities' && $existing === null) {
            EntityMember::query()->firstOrCreate(
                ['entity_id' => $model->id, 'user_id' => $data['owner_user_id'] ?? $user->id],
                ['role' => 'owner'],
            );
        }

        return null;
    }

    /**
     * Check entity membership for an op's data, per-entity rules.
     *
     * @param  array<string, mixed>  $data
     * @param  array<int, string>  $memberEntityIds
     */
    private function isAuthorized(string $entityName, string $uuid, array $data, User $user, array $memberEntityIds): bool
    {
        return match ($entityName) {
            'entities' => in_array($uuid, $memberEntityIds, true)
                || ($data['owner_user_id'] ?? null) === $user->id,
            'entity_members' => in_array($data['entity_id'] ?? null, $memberEntityIds, true),
            'accounts' => empty($data['entity_id']) || in_array($data['entity_id'], $memberEntityIds, true),
            'categories', 'employees', 'transactions', 'payroll_runs', 'month_closes' => in_array(
                $data['entity_id'] ?? null,
                $memberEntityIds,
                true,
            ),
            'transfers' => in_array($data['from_entity_id'] ?? null, $memberEntityIds, true)
                && in_array($data['to_entity_id'] ?? null, $memberEntityIds, true),
            'payroll_payments' => in_array(
                PayrollRun::withTrashed()->find($data['payroll_run_id'] ?? null)?->entity_id,
                $memberEntityIds,
                true,
            ),
            default => false,
        };
    }

    /**
     * Reject writes into a closed month, unless the period has since been
     * reopened (month_closes ops are applied before this check runs).
     *
     * @param  array<string, mixed>  $data
     */
    private function rejectIfPeriodClosed(string $entityName, array $data): ?string
    {
        if ($entityName === 'transactions') {
            $entityId = $data['entity_id'] ?? null;
            $period = isset($data['txn_date']) ? substr((string) $data['txn_date'], 0, 7) : null;
        } else {
            $payrollRun = PayrollRun::withTrashed()->find($data['payroll_run_id'] ?? null);
            $entityId = $payrollRun?->entity_id;
            $period = $payrollRun?->period;
        }

        if ($entityId === null || $period === null) {
            return null;
        }

        $isClosed = MonthClose::query()
            ->where('entity_id', $entityId)
            ->where('period', $period)
            ->whereNull('deleted_at')
            ->whereNotNull('closed_at')
            ->whereNull('reopened_at')
            ->exists();

        return $isClosed ? 'rejected: period is closed' : null;
    }

    /**
     * An employee may have at most one non-deleted payment per payroll run.
     *
     * @param  array<string, mixed>  $data
     */
    private function rejectIfPayrollCapExceeded(string $uuid, array $data): ?string
    {
        $exceeds = PayrollPayment::query()
            ->where('payroll_run_id', $data['payroll_run_id'] ?? null)
            ->where('employee_id', $data['employee_id'] ?? null)
            ->where('id', '!=', $uuid)
            ->whereNull('deleted_at')
            ->exists();

        return $exceeds ? 'rejected: payment already exists for this employee on this run' : null;
    }

    /**
     * Pull every row changed since the cursor, scoped to the user's
     * entities, grouped by table name, and compute the new cursor.
     *
     * @param  array<int, string>  $memberEntityIds
     * @return array{0: array<string, array<int, array<string, mixed>>>, 1: string}
     */
    private function pullChanges(array $memberEntityIds, ?string $cursor): array
    {
        $changes = [];
        $latest = $cursor;

        foreach (self::ENTITY_MODELS as $entityName => $modelClass) {
            $query = $this->scopeToMembership($modelClass::withTrashed(), $modelClass, $entityName, $memberEntityIds);

            if ($cursor !== null) {
                $query->where('updated_at', '>', $cursor);
            }

            $rows = $query->orderByDesc('updated_at')->limit(500)->get();

            $changes[$entityName] = $rows->map(fn ($row) => $row->toArray())->all();

            foreach ($rows as $row) {
                if ($latest === null || $row->updated_at > $latest) {
                    $latest = (string) $row->updated_at;
                }
            }
        }

        return [$changes, $latest ?? (string) now()];
    }

    /**
     * @param  class-string<Model>  $modelClass
     * @param  array<int, string>  $memberEntityIds
     */
    private function scopeToMembership(Builder $query, string $modelClass, string $entityName, array $memberEntityIds): Builder
    {
        return match ($entityName) {
            'entities' => $query->whereIn('id', $memberEntityIds),
            'entity_members' => $query->whereIn('entity_id', $memberEntityIds),
            'accounts' => $query->where(function (Builder $q) use ($memberEntityIds): void {
                $q->whereNull('entity_id')->orWhereIn('entity_id', $memberEntityIds);
            }),
            'categories', 'employees', 'transactions', 'payroll_runs', 'month_closes' => $query->whereIn(
                'entity_id',
                $memberEntityIds,
            ),
            'transfers' => $query->where(function (Builder $q) use ($memberEntityIds): void {
                $q->whereIn('from_entity_id', $memberEntityIds)->orWhereIn('to_entity_id', $memberEntityIds);
            }),
            'payroll_payments' => $query->whereHas(
                'payrollRun',
                fn (Builder $q) => $q->whereIn('entity_id', $memberEntityIds),
            ),
            default => $query,
        };
    }
}
