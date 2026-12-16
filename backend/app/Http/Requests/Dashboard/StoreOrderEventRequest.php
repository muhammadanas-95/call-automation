<?php

namespace App\Http\Requests\Dashboard;

use Illuminate\Foundation\Http\FormRequest;

class StoreOrderEventRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            // Only integrations (e.g. the voice agent) write events; status changes go through /status.
            'type' => ['required', 'string', 'max:40', 'regex:/^(call|whatsapp|sms|note):[a-z_]+$/'],
            'message' => ['required', 'string', 'max:255'],
            'meta' => ['nullable', 'array'],
        ];
    }
}
