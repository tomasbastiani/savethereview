<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Branch extends Model
{
    use BelongsToCompany, HasFactory;

    protected $fillable = [
        'company_id', 'name', 'code', 'address', 'public_token',
        'google_review_url', 'low_score_threshold', 'is_active',
    ];

    protected $hidden = [];

    protected $casts = [
        'is_active' => 'boolean',
        'low_score_threshold' => 'integer',
    ];

    protected static function booted(): void
    {
        static::creating(function (Branch $branch) {
            if (empty($branch->public_token)) {
                $branch->public_token = static::generateToken();
            }
        });
    }

    public static function generateToken(): string
    {
        do {
            $token = Str::random(32);
        } while (static::withoutGlobalScopes()->where('public_token', $token)->exists());

        return $token;
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class)->withTimestamps();
    }

    public function managers(): BelongsToMany
    {
        return $this->users()->where('role', User::ROLE_MANAGER)->where('is_active', true);
    }

    public function ratings(): HasMany
    {
        return $this->hasMany(Rating::class);
    }

    public function effectiveThreshold(): int
    {
        return $this->low_score_threshold
            ?? $this->company?->low_score_threshold
            ?? (int) config('savethereview.defaults.low_score_threshold');
    }

    public function publicUrl(): string
    {
        return config('savethereview.frontend_url').'/r/'.$this->public_token;
    }
}
