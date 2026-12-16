<?php

namespace App\Http\Requests\Dashboard;

use Illuminate\Foundation\Http\FormRequest;

/** A finished AI call, sent by the voice service as multipart (the recording is a WAV file). */
class StoreCallRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        // Multipart can't nest arrays cleanly, so the transcript arrives as a JSON string.
        if (is_string($this->transcript)) {
            $this->merge(['transcript' => json_decode($this->transcript, true)]);
        }
    }

    public function rules(): array
    {
        return [
            'started_at' => ['required', 'date'],
            'ended_at' => ['required', 'date', 'after_or_equal:started_at'],
            'outcome' => ['nullable', 'in:confirmed,cancelled,callback,wrong_number,unreachable'],
            'language' => ['nullable', 'in:en,ur'],
            'transcript' => ['present', 'array', 'max:200'],
            'transcript.*.role' => ['required', 'in:agent,customer'],
            'transcript.*.text' => ['required', 'string', 'max:2000'],
            'recording' => ['nullable', 'file', 'mimetypes:audio/wav,audio/x-wav,audio/wave', 'max:51200'], // 50 MB
        ];
    }
}
