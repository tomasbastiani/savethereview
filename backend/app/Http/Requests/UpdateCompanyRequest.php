<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCompanyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->user()->company);
    }

    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'low_score_threshold' => ['sometimes', 'required', 'integer', 'between:1,4'],
            'escalation_minutes' => ['sometimes', 'required', 'integer', 'between:5,10080'],
        ];
    }
}
