<?php

namespace App\Http\Requests\Storefront;

use App\Support\Address;
use App\Support\PakistaniPhone;
use Illuminate\Foundation\Http\FormRequest;

class StoreOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => is_string($this->name) ? trim($this->name) : $this->name,
            'city' => is_string($this->city) ? trim($this->city) : $this->city,
            'address' => is_string($this->address) ? Address::clean($this->address) : $this->address,
            'notes' => is_string($this->notes) ? trim($this->notes) : null,
            // Keep the raw value if it can't be normalised so the regex rule reports it.
            'phone' => PakistaniPhone::normalize($this->phone) ?? $this->phone,
        ]);
    }

    public function rules(): array
    {
        $maxQty = (int) config('orvello.orders.max_quantity_per_item');
        $maxLines = (int) config('orvello.orders.max_lines');

        return [
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'phone' => ['required', 'string', 'regex:/^\+923\d{9}$/'],
            'city' => ['required', 'string', 'max:80'],
            'address' => ['required', 'string', 'min:10', 'max:500'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1', "max:{$maxLines}"],
            'items.*.product_id' => ['required', 'string', 'max:100'],
            'items.*.quantity' => ['required', 'integer', 'min:1', "max:{$maxQty}"],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'Please enter your full name',
            'name.min' => 'Please enter your full name',
            'phone.required' => 'Enter a valid mobile number (03XX XXXXXXX)',
            'phone.regex' => 'Enter a valid mobile number (03XX XXXXXXX)',
            'city.required' => 'Please select your city',
            'address.required' => 'Please enter your complete address (house, street, area)',
            'address.min' => 'Please enter your complete address (house, street, area)',
            'items.required' => 'Your cart is empty',
            'items.min' => 'Your cart is empty',
            'items.*.quantity.max' => 'You can order at most :max of each item',
        ];
    }

    /** @return array{name:string, phone:string, city:string, address:string, notes:?string} */
    public function customer(): array
    {
        return $this->safe()->only(['name', 'phone', 'city', 'address', 'notes']);
    }

    /** @return list<array{product_id:string, quantity:int}> */
    public function lines(): array
    {
        return array_values($this->validated('items'));
    }
}
