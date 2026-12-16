<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Product */
class ProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->slug,
            'name' => $this->name,
            'category' => $this->category->slug,
            'price' => $this->price,
            'compareAt' => $this->compare_at,
            'image' => $this->image,
            'rating' => $this->rating,
            'reviews' => $this->reviews_count,
            'badge' => $this->badge,
            'description' => $this->description,
            'highlights' => $this->highlights ?? [],
        ];
    }
}
