<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Company extends Model
{
    use HasFactory;

    protected $fillable = ['name', 'slug', 'timezone', 'low_score_threshold', 'escalation_minutes'];

    protected $casts = [
        'low_score_threshold' => 'integer',
        'escalation_minutes' => 'integer',
    ];

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function owners(): HasMany
    {
        return $this->users()->where('role', User::ROLE_OWNER)->where('is_active', true);
    }

    public function branches(): HasMany
    {
        return $this->hasMany(Branch::class);
    }

    public function feedbackReasons(): HasMany
    {
        return $this->hasMany(FeedbackReason::class);
    }
}
