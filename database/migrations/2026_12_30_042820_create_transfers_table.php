<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('transfers', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('from_entity_id')->constrained('entities')->cascadeOnDelete();
            $table->foreignUuid('to_entity_id')->constrained('entities')->cascadeOnDelete();
            $table->decimal('amount', 14, 2);
            $table->date('txn_date');
            $table->text('note')->nullable();
            $table->softDeletes();
            $table->timestamp('updated_at')->nullable();
            $table->foreignId('updated_by_device_id')->nullable()->constrained('devices')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('transfers');
    }
};
