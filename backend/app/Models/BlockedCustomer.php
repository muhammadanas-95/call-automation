<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BlockedCustomer extends Model
{
    protected $fillable = ['phone', 'reason'];
}
