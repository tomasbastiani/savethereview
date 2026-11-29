<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Rating extends Model
{
    use BelongsToCompany, HasFactory;

    protected $fillable = [
        'company_id', 'branch_id', 'score', 'comment', 'feedback_reason_id',
        'contact_name', 'contact_email', 'contact_phone', 'contact_consent',
        'channel', 'is_low', 'ip_hash', 'user_agent',
    ];

    protected $hidden = ['ip_hash'];

    protected $casts = [
        'branch_id' => 'integer',
        'score' => 'integer',
        'feedback_reason_id' => 'integer',
        'contact_consent' => 'boolean',
        'is_low' => 'boolean',
    ];

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function reason(): BelongsTo
    {
        return $this->belongsTo(FeedbackReason::class, 'feedback_reason_id');
    }

    public function recoveryCase(): HasOne
    {
        return $this->hasOne(RecoveryCase::class);
    }

    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        return $user->isOwner() ? $query : $query->whereIn('branch_id', $user->branchIds());
    }
}
