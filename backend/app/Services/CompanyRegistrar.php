<?php

namespace App\Services;

use App\Models\Company;
use App\Models\FeedbackReason;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class CompanyRegistrar
{
    /**
     * Creates a company with its owner user and the default feedback reasons.
     *
     * @return array{0: Company, 1: User}
     */
    public function register(string $companyName, string $ownerName, string $email, string $password): array
    {
        return DB::transaction(function () use ($companyName, $ownerName, $email, $password) {
            $company = Company::create([
                'name' => $companyName,
                'slug' => $this->uniqueSlug($companyName),
                'timezone' => config('savethereview.defaults.timezone'),
                'low_score_threshold' => config('savethereview.defaults.low_score_threshold'),
                'escalation_minutes' => config('savethereview.defaults.escalation_minutes'),
            ]);

            $owner = User::create([
                'company_id' => $company->id,
                'name' => $ownerName,
                'email' => $email,
                'password' => $password,
                'role' => User::ROLE_OWNER,
                'is_active' => true,
            ]);

            $this->seedDefaultReasons($company);

            return [$company, $owner];
        });
    }

    public function seedDefaultReasons(Company $company): void
    {
        foreach (config('savethereview.defaults.feedback_reasons') as $i => $label) {
            FeedbackReason::create([
                'company_id' => $company->id,
                'label' => $label,
                'sort_order' => ($i + 1) * 10,
                'is_active' => true,
            ]);
        }
    }

    private function uniqueSlug(string $name): string
    {
        $base = Str::slug($name) ?: 'empresa';
        $slug = $base;
        $i = 2;
        while (Company::where('slug', $slug)->exists()) {
            $slug = $base.'-'.$i++;
        }

        return $slug;
    }
}
