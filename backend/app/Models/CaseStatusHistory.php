<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CaseStatusHistory extends Model
{
    protected $table = 'case_status_history';

    protected $fillable = ['recovery_case_id', 'user_id', 'from_status', 'to_status'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
