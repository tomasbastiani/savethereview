<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StorePublicRatingRequest extends FormRequest
{
    public const CONTACT_FIELDS = ['contact_name', 'contact_email', 'contact_phone'];

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $clean = [];
        foreach (array_merge(self::CONTACT_FIELDS, ['comment']) as $field) {
            if (is_string($this->input($field))) {
                $value = trim($this->input($field));
                $clean[$field] = $value === '' ? null : $value;
            }
        }
        $this->merge($clean);
    }

    public function rules(): array
    {
        /** @var \App\Models\Branch $branch */
        $branch = $this->attributes->get('branch');

        return [
            'score' => ['required', 'integer', 'between:1,5'],
            'comment' => ['nullable', 'string', 'max:1000'],
            'feedback_reason_id' => [
                'nullable', 'integer',
                Rule::exists('feedback_reasons', 'id')
                    ->where('company_id', $branch->company_id)
                    ->where('is_active', true),
            ],
            'contact_name' => ['nullable', 'string', 'max:120'],
            'contact_email' => ['nullable', 'email', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:40', 'regex:/^[0-9+()\s.-]{6,40}$/'],
            'contact_consent' => ['nullable', 'boolean'],
            'website' => ['nullable'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {
            if ($this->hasContactData() && ! $this->boolean('contact_consent')) {
                $v->errors()->add('contact_consent', 'Para que te contactemos tenés que aceptar el consentimiento.');
            }
        });
    }

    public function messages(): array
    {
        return [
            'contact_phone.regex' => 'El teléfono solo puede tener números, espacios, guiones y el signo +.',
            'score.required' => 'Elegí una calificación de 1 a 5 estrellas.',
        ];
    }

    public function hasContactData(): bool
    {
        foreach (self::CONTACT_FIELDS as $field) {
            if (filled($this->input($field))) {
                return true;
            }
        }

        return false;
    }
}
