<?php

namespace Database\Seeders;

use App\Models\Branch;
use App\Models\CaseNote;
use App\Models\CaseStatusHistory;
use App\Models\Company;
use App\Models\FeedbackReason;
use App\Models\Rating;
use App\Models\RecoveryCase;
use App\Models\UsageEvent;
use App\Models\User;
use App\Services\CompanyRegistrar;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

/**
 * Local demo data. Credentials are for local testing only.
 */
class DemoSeeder extends Seeder
{
    private const COMMENTS_LOW = [
        'Tardaron más de 40 minutos en traer la comida.',
        'El mozo fue poco amable.',
        'La carne vino fría.',
        'Muy caro para lo que es.',
        'El baño estaba sucio.',
        'Pedí punto jugoso y vino muy cocido.',
        null,
    ];

    private const COMMENTS_HIGH = [
        '¡Excelente atención!',
        'La mejor parrilla del barrio.',
        'Todo riquísimo, volvemos seguro.',
        'Muy buena relación precio-calidad.',
        null,
        null,
    ];

    private const NAMES = ['Lucía Gómez', 'Martín Pérez', 'Sofía Díaz', 'Juan Rodríguez', 'Valentina López', 'Diego Fernández', 'Camila Romero', 'Nicolás Álvarez'];

    public function run(CompanyRegistrar $registrar): void
    {
        mt_srand(20261129);

        // --- Parrilla Don Tito -------------------------------------------------
        [$tito, $owner] = $registrar->register('Parrilla Don Tito', 'Tito Fernández', 'owner@demo.test', 'password');

        $palermo = Branch::create([
            'company_id' => $tito->id,
            'name' => 'Palermo',
            'code' => 'PAL',
            'address' => 'Av. Santa Fe 4000, CABA',
            'google_review_url' => 'https://g.page/r/ejemplo-parrilla-don-tito-palermo/review',
        ]);
        $centro = Branch::create([
            'company_id' => $tito->id,
            'name' => 'Centro',
            'code' => 'CEN',
            'address' => 'Florida 500, CABA',
        ]);

        $palermoManager = User::create([
            'company_id' => $tito->id, 'name' => 'Paula Encargada', 'email' => 'palermo@demo.test',
            'password' => 'password', 'role' => User::ROLE_MANAGER,
        ]);
        $palermoManager->branches()->attach($palermo->id);

        $centroManager = User::create([
            'company_id' => $tito->id, 'name' => 'Carlos Encargado', 'email' => 'centro@demo.test',
            'password' => 'password', 'role' => User::ROLE_MANAGER,
        ]);
        $centroManager->branches()->attach($centro->id);

        $this->seedRatings($tito, [
            [$palermo, $palermoManager],
            [$centro, $centroManager],
        ], $owner, 120, 60);

        // --- Café Ejemplo (second company, for isolation checks) ---------------
        [$cafe, $cafeOwner] = $registrar->register('Café Ejemplo', 'Ana Cafetera', 'owner@cafe.test', 'password');
        $recoleta = Branch::create([
            'company_id' => $cafe->id,
            'name' => 'Recoleta',
            'code' => 'REC',
            'address' => 'Av. Callao 1800, CABA',
            'google_review_url' => 'https://g.page/r/ejemplo-cafe-recoleta/review',
        ]);
        $cafeManager = User::create([
            'company_id' => $cafe->id, 'name' => 'Rita Encargada', 'email' => 'recoleta@cafe.test',
            'password' => 'password', 'role' => User::ROLE_MANAGER,
        ]);
        $cafeManager->branches()->attach($recoleta->id);

        $this->seedRatings($cafe, [[$recoleta, $cafeManager]], $cafeOwner, 25, 30);
    }

    /**
     * @param  array<int, array{0: Branch, 1: User}>  $branches
     */
    private function seedRatings(Company $company, array $branches, User $owner, int $count, int $days): void
    {
        $reasons = FeedbackReason::withoutGlobalScopes()->where('company_id', $company->id)->get();
        $now = Carbon::now();

        for ($i = 0; $i < $count; $i++) {
            [$branch, $manager] = $branches[$i % count($branches)];
            $createdAt = $now->copy()->subMinutes(mt_rand(30, $days * 24 * 60));
            if ($i < 3) {
                // A few very recent ones so there are fresh open cases.
                $createdAt = $now->copy()->subMinutes(mt_rand(10, 90));
            }

            $score = $this->weightedScore();
            $isLow = $score <= $branch->effectiveThreshold();
            $withContact = $isLow ? mt_rand(1, 100) <= 75 : mt_rand(1, 100) <= 15;
            $name = self::NAMES[array_rand(self::NAMES)];

            $rating = new Rating([
                'company_id' => $company->id,
                'branch_id' => $branch->id,
                'score' => $score,
                'comment' => $isLow ? self::COMMENTS_LOW[array_rand(self::COMMENTS_LOW)] : self::COMMENTS_HIGH[array_rand(self::COMMENTS_HIGH)],
                'feedback_reason_id' => $isLow || mt_rand(1, 100) <= 20 ? $reasons->random()->id : null,
                'contact_name' => $withContact ? $name : null,
                'contact_email' => $withContact ? strtolower(str_replace([' ', 'í', 'á', 'é', 'ó', 'ú'], ['.', 'i', 'a', 'e', 'o', 'u'], $name)).'@example.com' : null,
                'contact_phone' => $withContact && mt_rand(0, 1) ? '+54911'.mt_rand(40000000, 69999999) : null,
                'contact_consent' => $withContact,
                'channel' => 'qr',
                'is_low' => $isLow,
                'ip_hash' => hash_hmac('sha256', '10.0.0.'.mt_rand(1, 250), (string) config('savethereview.ip_hash_salt')),
                'user_agent' => 'Mozilla/5.0 (demo seeder)',
            ]);
            $rating->created_at = $createdAt;
            $rating->updated_at = $createdAt;
            $rating->save();

            $this->event($company, $branch, null, UsageEvent::REVIEW_CAPTURED, ['score' => $score, 'branch_id' => $branch->id, 'channel' => 'qr'], $createdAt);

            if ($isLow) {
                $this->seedCase($company, $branch, $manager, $owner, $rating, $createdAt);
            }
        }
    }

    private function seedCase(Company $company, Branch $branch, User $manager, User $owner, Rating $rating, Carbon $createdAt): void
    {
        $ageMinutes = $createdAt->diffInMinutes(Carbon::now());
        $roll = mt_rand(1, 100);

        if ($ageMinutes < 60 * 24) {
            $status = $roll <= 60 ? RecoveryCase::STATUS_OPEN : RecoveryCase::STATUS_CONTACTED;
        } else {
            $status = match (true) {
                $roll <= 68 => RecoveryCase::STATUS_RESOLVED,
                $roll <= 85 => RecoveryCase::STATUS_UNRESOLVED,
                $roll <= 93 => RecoveryCase::STATUS_CONTACTED,
                default => RecoveryCase::STATUS_OPEN,
            };
        }

        $case = new RecoveryCase([
            'company_id' => $company->id,
            'branch_id' => $branch->id,
            'rating_id' => $rating->id,
            'assigned_user_id' => $manager->id,
            'status' => $status,
        ]);
        $case->created_at = $createdAt;
        $case->updated_at = $createdAt;

        $escalationMinutes = $company->escalation_minutes;
        $responseAt = $createdAt->copy()->addMinutes(mt_rand(10, 170));
        $hasResponse = $status !== RecoveryCase::STATUS_OPEN || mt_rand(1, 100) <= 30;

        if ($hasResponse && $responseAt->isPast()) {
            $case->first_response_at = $responseAt;
        }
        if (! $case->first_response_at && $ageMinutes > $escalationMinutes) {
            $case->escalated_at = $createdAt->copy()->addMinutes($escalationMinutes + 3);
        } elseif ($case->first_response_at && $responseAt->diffInMinutes($createdAt) > $escalationMinutes) {
            $case->escalated_at = $createdAt->copy()->addMinutes($escalationMinutes + 3);
        }
        if (in_array($status, RecoveryCase::CLOSED_STATUSES, true)) {
            $case->resolved_at = $responseAt->copy()->addHours(mt_rand(1, 48))->min(Carbon::now());
            $case->resolution_summary = $status === RecoveryCase::STATUS_RESOLVED
                ? 'Se llamó al cliente, se disculpó la demora y se lo invitó a volver. Quedó conforme.'
                : 'No se pudo contactar al cliente después de tres intentos.';
        }
        $case->save();

        $this->event($company, $branch, null, UsageEvent::CASE_OPENED, ['case_id' => $case->id, 'rating_id' => $rating->id], $createdAt);
        $this->history($case, null, null, RecoveryCase::STATUS_OPEN, $createdAt);

        if ($case->escalated_at) {
            $this->event($company, $branch, null, UsageEvent::CASE_ESCALATED, ['case_id' => $case->id], $case->escalated_at);
        }

        if ($case->first_response_at) {
            $this->note($case, $manager, 'Le escribí al cliente para pedirle disculpas y entender qué pasó.', $case->first_response_at);
        }
        if (in_array($status, [RecoveryCase::STATUS_CONTACTED, RecoveryCase::STATUS_RESOLVED, RecoveryCase::STATUS_UNRESOLVED], true)) {
            $contactedAt = $case->first_response_at ?? $createdAt;
            if ($status === RecoveryCase::STATUS_CONTACTED || mt_rand(0, 1)) {
                $this->history($case, $manager, RecoveryCase::STATUS_OPEN, RecoveryCase::STATUS_CONTACTED, $contactedAt);
                $from = RecoveryCase::STATUS_CONTACTED;
            } else {
                $from = RecoveryCase::STATUS_OPEN;
            }
            if ($case->resolved_at) {
                $this->history($case, mt_rand(0, 4) ? $manager : $owner, $from, $status, $case->resolved_at);
                $this->event($company, $branch, $manager, $status === RecoveryCase::STATUS_RESOLVED ? UsageEvent::CASE_RESOLVED : UsageEvent::CASE_UNRESOLVED, ['case_id' => $case->id], $case->resolved_at);
            }
        }
    }

    private function weightedScore(): int
    {
        $roll = mt_rand(1, 100);

        return match (true) {
            $roll <= 12 => 1,
            $roll <= 24 => 2,
            $roll <= 38 => 3,
            $roll <= 62 => 4,
            default => 5,
        };
    }

    private function history(RecoveryCase $case, ?User $user, ?string $from, string $to, Carbon $at): void
    {
        $h = new CaseStatusHistory(['recovery_case_id' => $case->id, 'user_id' => $user?->id, 'from_status' => $from, 'to_status' => $to]);
        $h->created_at = $at;
        $h->updated_at = $at;
        $h->save();
    }

    private function note(RecoveryCase $case, User $user, string $body, Carbon $at): void
    {
        $n = new CaseNote(['recovery_case_id' => $case->id, 'user_id' => $user->id, 'body' => $body]);
        $n->created_at = $at;
        $n->updated_at = $at;
        $n->save();
    }

    private function event(Company $company, Branch $branch, ?User $user, string $type, array $payload, Carbon $at): void
    {
        $e = new UsageEvent(['company_id' => $company->id, 'branch_id' => $branch->id, 'user_id' => $user?->id, 'type' => $type, 'payload' => $payload]);
        $e->created_at = $at;
        $e->updated_at = $at;
        $e->save();
    }
}
