<?php

namespace App\Services;

use App\Models\Transaction;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TransferService
{
    /**
     * Create a linked pair of transfer_out/transfer_in transactions atomically.
     *
     * @return array<string, Transaction>
     */
    public function create(array $data): array
    {
        return DB::transaction(function () use ($data) {
            $transferGroupId = (string) Str::uuid();

            $transferOut = Transaction::create([
                'account_id' => $data['from_account_id'],
                'entity_id' => $data['from_entity_id'],
                'category_id' => $data['category_id'] ?? null,
                'type' => 'transfer_out',
                'amount' => $data['amount'],
                'transfer_group_id' => $transferGroupId,
                'transaction_date' => $data['transaction_date'],
                'description' => $data['description'] ?? null,
                'reference_no' => $data['reference_no'] ?? null,
            ]);

            $transferIn = Transaction::create([
                'account_id' => $data['to_account_id'],
                'entity_id' => $data['to_entity_id'],
                'category_id' => $data['category_id'] ?? null,
                'type' => 'transfer_in',
                'amount' => $data['amount'],
                'transfer_group_id' => $transferGroupId,
                'transaction_date' => $data['transaction_date'],
                'description' => $data['description'] ?? null,
                'reference_no' => $data['reference_no'] ?? null,
            ]);

            return [
                'transfer_out' => $transferOut,
                'transfer_in' => $transferIn,
            ];
        });
    }

    /**
     * Soft-delete both linked transactions sharing the given transfer group id.
     */
    public function delete(string $transferGroupId): void
    {
        DB::transaction(function () use ($transferGroupId) {
            Transaction::where('transfer_group_id', $transferGroupId)->delete();
        });
    }
}
