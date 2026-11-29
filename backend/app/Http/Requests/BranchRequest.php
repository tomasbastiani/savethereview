<?php

namespace App\Http\Requests;

use App\Models\Branch;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class BranchRequest extends FormRequest
{
    public function authorize(): bool
    {
        $branch = $this->route('branch');

        return $branch
            ? $this->user()->can('update', $branch)
            : $this->user()->can('create', Branch::class);
    }

    public function rules(): array
    {
        $branch = $this->route('branch');
        $required = $branch ? 'sometimes' : 'required';

        return [
            'name' => [$required, 'string', 'max:120'],
            'code' => [
                $required, 'string', 'max:50', 'regex:/^[A-Za-z0-9_-]+$/',
                Rule::unique('branches', 'code')
                    ->where('company_id', $this->user()->company_id)
                    ->ignore($branch?->id),
            ],
            'address' => ['nullable', 'string', 'max:255'],
            'google_review_url' => ['nullable', 'url', 'max:500', 'regex:/^https:\/\//i'],
            'low_score_threshold' => ['nullable', 'integer', 'between:1,4'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'google_review_url.regex' => 'El link de Google debe empezar con https://.',
            'code.regex' => 'El código solo puede tener letras, números, guiones y guiones bajos.',
        ];
    }
}
