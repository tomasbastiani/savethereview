<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;

class UsageEvent extends Model
{
    use BelongsToCompany;

    public const REVIEW_CAPTURED = 'REVIEW_CAPTURED';

    public const CASE_OPENED = 'CASE_OPENED';

    public const CASE_RESOLVED = 'CASE_RESOLVED';

    public const CASE_UNRESOLVED = 'CASE_UNRESOLVED';

    public const CASE_REOPENED = 'CASE_REOPENED';

    public const CASE_ESCALATED = 'CASE_ESCALATED';

    protected $fillable = ['company_id', 'branch_id', 'user_id', 'type', 'payload'];

    protected $casts = ['payload' => 'array'];
}
