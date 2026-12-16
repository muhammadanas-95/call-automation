<?php

namespace App\Http\Controllers\Api\Storefront;

use App\Http\Controllers\Controller;
use App\Http\Resources\CategoryResource;
use App\Http\Resources\ProductResource;
use App\Models\Category;
use App\Models\Product;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class CatalogController extends Controller
{
    public function categories(): AnonymousResourceCollection
    {
        $categories = Category::query()
            ->withCount(['products' => fn ($q) => $q->active()])
            ->orderBy('sort_order')
            ->get();

        return CategoryResource::collection($categories);
    }

    public function products(): AnonymousResourceCollection
    {
        $products = Product::active()->with('category')->orderBy('sort_order')->get();

        return ProductResource::collection($products);
    }

    public function product(string $slug): ProductResource
    {
        $product = Product::active()->with('category')->where('slug', $slug)->firstOrFail();

        return new ProductResource($product);
    }
}
