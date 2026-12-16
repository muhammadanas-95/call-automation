<?php

namespace App\Http\Requests\Dashboard;

use App\Enums\OrderStatus;
use App\Support\Address;
use App\Support\PakistaniPhone;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateOrderStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'status' => ['required', Rule::enum(OrderStatus::class)],
            'reason' => ['nullable', 'string', 'max:160'],
            // e.g. the customer gave a new delivery address on the confirmation call
            'address' => ['nullable', 'string', 'min:10', 'max:500'],
            // …or a new contact number (normalised to +923XXXXXXXXX before validation)
            'phone' => ['nullable', 'string', 'regex:/^\+923\d{9}$/'],
        ];
    }

    public function messages(): array
    {
        return ['phone.regex' => 'Enter a valid Pakistani mobile number, like 0300 1234567.'];
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->address)) {
            $this->merge(['address' => Address::clean($this->address)]);
        }
        if ($this->filled('phone')) {
            $this->merge(['phone' => PakistaniPhone::normalize($this->input('phone')) ?? $this->input('phone')]);
        }
    }

    public function status(): OrderStatus
    {
        return OrderStatus::from($this->validated('status'));
    }
}
