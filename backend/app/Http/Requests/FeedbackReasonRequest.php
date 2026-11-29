<?php

namespace App\Http\Requests;

use App\Models\FeedbackReason;
use Illuminate\Foundation\Http\FormRequest;

class FeedbackReasonRequest extends FormRequest
{
    public function authorize(): bool
    {
        $reason = $this->route('feedback_reason');

        return $reason
            ? $this->user()->can('update', $reason)
            : $this->user()->can('create', FeedbackReason::class);
    }

    public function rules(): array
    {
        $required = $this->route('feedback_reason') ? 'sometimes' : 'required';

        return [
            'label' => [$required, 'string', 'max:100'],
            'sort_order' => ['sometimes', 'integer', 'between:0,100000'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
