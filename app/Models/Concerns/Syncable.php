<?php

namespace App\Models\Concerns;

use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

/**
 * Shared behavior for syncable entities: client-generated UUID primary
 * keys, soft deletes, and the device that last wrote the row.
 */
trait Syncable
{
    use SoftDeletes;

    public static function bootSyncable(): void
    {
        static::creating(function ($model): void {
            if (empty($model->{$model->getKeyName()})) {
                $model->{$model->getKeyName()} = (string) Str::uuid();
            }
        });
    }

    public function initializeSyncable(): void
    {
        $this->incrementing = false;
        $this->keyType = 'string';
    }

    public function getUpdatedAtColumn(): string
    {
        return 'updated_at';
    }

    public function getCreatedAtColumn(): ?string
    {
        return null;
    }
}
