<?php

namespace App\Models;

use App\Models\Concerns\Syncable;
use Database\Factories\MonthCloseFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'entity_id',
    'period',
    'opening_balance',
    'closing_balance',
    'total_in',
    'total_out',
    'closed_at',
    'closed_by_user_id',
    'reopened_at',
    'reopen_reason',
    'updated_by_device_id',
])]
class MonthClose extends Model
{
    /** @use HasFactory<MonthCloseFactory> */
    use HasFactory, Syncable;

    /**
     * @return BelongsTo<Entity, $this>
     */
    public function entity(): BelongsTo
    {
        return $this->belongsTo(Entity::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function closedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closed_by_user_id');
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'opening_balance' => 'decimal:2',
            'closing_balance' => 'decimal:2',
            'total_in' => 'decimal:2',
            'total_out' => 'decimal:2',
            'closed_at' => 'datetime',
            'reopened_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }
}
