<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class TransactionUpdateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'account_id' => ['sometimes', 'integer', 'exists:accounts,id'],
            'entity_id' => ['sometimes', 'integer', 'exists:entities,id'],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'type' => ['sometimes', 'in:income,expense,adjustment'],
            'amount' => ['sometimes', 'numeric', 'gt:0'],
            'transaction_date' => ['sometimes', 'date'],
            'description' => ['nullable', 'string', 'max:255'],
            'reference_no' => ['nullable', 'string', 'max:255'],
        ];
    }
}
