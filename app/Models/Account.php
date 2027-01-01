<?php

namespace App\Models;

use Database\Factories\AccountFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Account extends Model
{
    /** @use HasFactory<AccountFactory> */
    use HasFactory;

    protected $fillable = [
        'name',
        'type',
        'account_number',
        'owner_entity_id',
        'opening_balance',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'opening_balance' => 'decimal:2',
            'is_active' => 'boolean',
        ];
    }

    /**
     * @return BelongsTo<Entity, $this>
     */
    public function ownerEntity(): BelongsTo
    {
        return $this->belongsTo(Entity::class, 'owner_entity_id');
    }

    /**
     * @return HasMany<Transaction, $this>
     */
    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class);
    }

    public function currentBalance(): string
    {
        $inflow = $this->transactions()
            ->whereIn('type', ['income', 'transfer_in'])
            ->sum('amount');

        $outflow = $this->transactions()
            ->whereIn('type', ['expense', 'transfer_out'])
            ->sum('amount');

        return bcadd(bcadd((string) $this->opening_balance, (string) $inflow, 2), bcmul((string) $outflow, '-1', 2), 2);
    }
}
