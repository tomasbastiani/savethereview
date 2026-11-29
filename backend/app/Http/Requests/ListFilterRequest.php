<?php

namespace App\Http\Requests;

use App\Models\RecoveryCase;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Shared validation for list filters (ratings, cases, dashboard). */
class ListFilterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'branch_id' => ['nullable', 'integer'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'score' => ['nullable', 'integer', 'between:1,5'],
            'is_low' => ['nullable', 'boolean'],
            'status' => ['nullable', Rule::in(RecoveryCase::STATUSES)],
            'assigned_user_id' => ['nullable', 'integer'],
            'escalated' => ['nullable', 'boolean'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'between:1,100'],
        ];
    }
}
