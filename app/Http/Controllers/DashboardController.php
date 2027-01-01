<?php

namespace App\Http\Controllers;

use App\Http\Resources\AccountResource;
use App\Models\Account;
use App\Models\Entity;
use App\Models\Transaction;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $entityId = $request->filled('entity_id') ? $request->integer('entity_id') : null;

        $accounts = Account::query()
            ->when($entityId, fn ($query) => $query->where('owner_entity_id', $entityId))
            ->get();

        $accountBalances = $accounts->map(fn (Account $account) => new AccountResource($account))->all();

        $totalNetWorth = array_reduce(
            $accounts->all(),
            fn (string $carry, Account $account) => bcadd($carry, $account->currentBalance(), 2),
            '0'
        );

        $entities = Entity::query()
            ->when($entityId, fn ($query) => $query->where('id', $entityId))
            ->get();

        $entityBalances = $entities->map(function (Entity $entity) {
            $inflow = Transaction::query()->where('entity_id', $entity->id)->whereIn('type', ['income', 'transfer_in'])->sum('amount');
            $outflow = Transaction::query()->where('entity_id', $entity->id)->whereIn('type', ['expense', 'transfer_out'])->sum('amount');

            return [
                'entity_id' => $entity->id,
                'name' => $entity->name,
                'net_balance' => bcsub((string) $inflow, (string) $outflow, 2),
            ];
        })->all();

        $settlements = $this->buildSettlements($entityId);

        return response()->json([
            'total_net_worth' => $totalNetWorth,
            'account_balances' => $accountBalances,
            'entity_balances' => $entityBalances,
            'settlements' => $settlements,
        ]);
    }

    /**
     * @return array<int, array{from_entity_id: int, to_entity_id: int, amount: string}>
     */
    private function buildSettlements(?int $entityId): array
    {
        $crossEntityTransactions = Transaction::query()
            ->join('accounts', 'transactions.account_id', '=', 'accounts.id')
            ->whereColumn('transactions.entity_id', '!=', 'accounts.owner_entity_id')
            ->when(
                $entityId,
                fn ($query) => $query->where(function ($q) use ($entityId) {
                    $q->where('transactions.entity_id', $entityId)
                        ->orWhere('accounts.owner_entity_id', $entityId);
                })
            )
            ->select('transactions.entity_id as acting_entity_id', 'accounts.owner_entity_id as owner_entity_id', 'transactions.type', 'transactions.amount')
            ->get();

        $debts = [];

        foreach ($crossEntityTransactions as $row) {
            $acting = (int) $row->acting_entity_id;
            $owner = (int) $row->owner_entity_id;
            $amount = (string) $row->amount;

            if (in_array($row->type, ['income', 'transfer_in'], true)) {
                $debts[$owner][$acting] = bcadd($debts[$owner][$acting] ?? '0', $amount, 2);
            } elseif (in_array($row->type, ['expense', 'transfer_out'], true)) {
                $debts[$acting][$owner] = bcadd($debts[$acting][$owner] ?? '0', $amount, 2);
            }
        }

        $entityIds = array_unique(array_merge(array_keys($debts), ...array_map('array_keys', $debts)));

        $settlements = [];
        $processedPairs = [];

        foreach ($entityIds as $a) {
            foreach ($entityIds as $b) {
                if ($a === $b) {
                    continue;
                }

                $pairKey = min($a, $b).'-'.max($a, $b);

                if (isset($processedPairs[$pairKey])) {
                    continue;
                }

                $processedPairs[$pairKey] = true;

                $aOwesB = $debts[$a][$b] ?? '0';
                $bOwesA = $debts[$b][$a] ?? '0';

                $net = bcsub($aOwesB, $bOwesA, 2);

                if (bccomp($net, '0', 2) > 0) {
                    $settlements[] = ['from_entity_id' => $a, 'to_entity_id' => $b, 'amount' => $net];
                } elseif (bccomp($net, '0', 2) < 0) {
                    $settlements[] = ['from_entity_id' => $b, 'to_entity_id' => $a, 'amount' => bcmul($net, '-1', 2)];
                }
            }
        }

        return $settlements;
    }
}
