<?php

namespace App\Http\Controllers\Api\Concerns;

use Illuminate\Http\Request;

trait Paginates
{
    protected function perPage(Request $request, int $default = 20): int
    {
        return max(1, min(100, (int) $request->query('per_page', $default)));
    }
}
