<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * What a customer may see about their own order — no full phone or address.
 *
 * @mixin \App\Models\Order
 */
class StorefrontOrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $local = preg_replace('/^\+92/', '0', $this->phone);

        return [
            'orderNumber' => $this->order_number,
            'firstName' => strtok($this->customer_name, ' '),
            'city' => $this->city,
            'maskedPhone' => substr($local, 0, 4).' ••• '.substr($local, -4),
            'itemCount' => $this->itemCount(),
            'subtotal' => $this->subtotal,
            'shipping' => $this->shipping,
            'total' => $this->total,
            'status' => $this->status->value,
        ];
    }
}
