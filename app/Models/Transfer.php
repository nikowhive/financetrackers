<?php

namespace App\Models;

use App\Models\Concerns\Syncable;
use Database\Factories\TransferFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['from_entity_id', 'to_entity_id', 'amount', 'txn_date', 'note', 'updated_by_device_id'])]
class Transfer extends Model
{
    /** @use HasFactory<TransferFactory> */
    use HasFactory, Syncable;

    /**
     * @return BelongsTo<Entity, $this>
     */
    public function fromEntity(): BelongsTo
    {
        return $this->belongsTo(Entity::class, 'from_entity_id');
    }

    /**
     * @return BelongsTo<Entity, $this>
     */
    public function toEntity(): BelongsTo
    {
        return $this->belongsTo(Entity::class, 'to_entity_id');
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'txn_date' => 'date',
            'updated_at' => 'datetime',
        ];
    }
}
