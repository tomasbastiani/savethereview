<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\DashboardRequest;
use App\Services\DashboardService;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;

class DashboardController extends Controller
{
    public function __invoke(DashboardRequest $request, DashboardService $dashboard): JsonResponse
    {
        $to = $request->filled('to') ? CarbonImmutable::parse($request->input('to')) : CarbonImmutable::today();
        $from = $request->filled('from') ? CarbonImmutable::parse($request->input('from')) : $to->subDays(29);

        return response()->json(
            $dashboard->compute($request->user(), $from, $to, $request->integer('branch_id') ?: null)
        );
    }
}
