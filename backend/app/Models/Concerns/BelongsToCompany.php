<?php

namespace App\Models\Concerns;

use App\Models\Company;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Auth;

/**
 * Multi-company isolation: every query is limited to the company of the
 * authenticated user. Public (unauthenticated) code paths and console
 * commands have no authenticated user, so they must filter explicitly.
 */
trait BelongsToCompany
{
    public static function bootBelongsToCompany(): void
    {
        static::addGlobalScope('company', function (Builder $builder) {
            // hasUser() does not trigger guard resolution, which avoids
            // recursion while Sanctum is loading the user itself.
            if (Auth::hasUser()) {
                $builder->where($builder->getModel()->qualifyColumn('company_id'), Auth::user()->company_id);
            }
        });

        static::creating(function ($model) {
            if (empty($model->company_id) && Auth::hasUser()) {
                $model->company_id = Auth::user()->company_id;
            }
        });
    }

    public function initializeBelongsToCompany(): void
    {
        $this->mergeCasts(['company_id' => 'integer']);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }
}
