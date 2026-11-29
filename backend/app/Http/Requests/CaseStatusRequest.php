<?php

namespace App\Http\Requests;

use App\Models\RecoveryCase;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CaseStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('case'));
    }

    public function rules(): array
    {
        return [
            'status' => ['required', Rule::in(RecoveryCase::STATUSES)],
            'resolution_summary' => [
                Rule::requiredIf(in_array($this->input('status'), RecoveryCase::CLOSED_STATUSES, true)),
                'nullable', 'string', 'max:2000',
            ],
        ];
    }

    public function messages(): array
    {
        return ['resolution_summary.required' => 'Contá brevemente cómo se cerró el caso.'];
    }
}
