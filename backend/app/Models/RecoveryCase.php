<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RecoveryCase extends Model
{
    use BelongsToCompany, HasFactory;

    public const STATUS_OPEN = 'open';

    public const STATUS_CONTACTED = 'contacted';

    public const STATUS_RESOLVED = 'resolved';

    public const STATUS_UNRESOLVED = 'unresolved';

    public const STATUSES = [self::STATUS_OPEN, self::STATUS_CONTACTED, self::STATUS_RESOLVED, self::STATUS_UNRESOLVED];

    public const CLOSED_STATUSES = [self::STATUS_RESOLVED, self::STATUS_UNRESOLVED];

    protected $fillable = [
        'company_id', 'branch_id', 'rating_id', 'assigned_user_id', 'status',
        'first_response_at', 'resolved_at', 'escalated_at', 'resolution_summary',
    ];

    protected $casts = [
        'branch_id' => 'integer',
        'rating_id' => 'integer',
        'assigned_user_id' => 'integer',
        'first_response_at' => 'datetime',
        'resolved_at' => 'datetime',
        'escalated_at' => 'datetime',
    ];

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function rating(): BelongsTo
    {
        return $this->belongsTo(Rating::class);
    }

    public function assignedUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_user_id');
    }

    public function notes(): HasMany
    {
        return $this->hasMany(CaseNote::class)->orderBy('created_at')->orderBy('id');
    }

    public function statusHistory(): HasMany
    {
        return $this->hasMany(CaseStatusHistory::class)->orderBy('created_at')->orderBy('id');
    }

    public function isClosed(): bool
    {
        return in_array($this->status, self::CLOSED_STATUSES, true);
    }

    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        return $user->isOwner() ? $query : $query->whereIn('branch_id', $user->branchIds());
    }
}
