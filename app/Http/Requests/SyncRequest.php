<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class SyncRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     *
     * Per-op, per-entity authorization against entity_members happens
     * inside SyncController, since it depends on each op's own data.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'cursor' => ['nullable', 'string'],
            'ops' => ['present', 'array'],
            'ops.*.entity' => [
                'required',
                'string',
                'in:entities,entity_members,accounts,categories,employees,transactions,transfers,payroll_runs,payroll_payments,month_closes',
            ],
            'ops.*.uuid' => ['required', 'string', 'uuid'],
            'ops.*.op' => ['required', 'string', 'in:upsert,delete'],
            'ops.*.data' => ['sometimes', 'array'],
            'ops.*.updated_at' => ['required', 'date'],
        ];
    }
}
