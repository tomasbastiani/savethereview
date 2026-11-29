<?php

namespace App\Notifications;

use App\Models\RecoveryCase;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class CaseEscalatedNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public int $caseId)
    {
    }

    public function via($notifiable): array
    {
        return ['mail'];
    }

    public function toMail($notifiable): MailMessage
    {
        $case = RecoveryCase::withoutGlobalScopes()
            ->with(['branch' => fn ($q) => $q->withoutGlobalScopes(), 'assignedUser' => fn ($q) => $q->withoutGlobalScopes(), 'rating', 'company'])
            ->findOrFail($this->caseId);

        $assigned = $case->assignedUser?->name ?? 'nadie (sin asignar)';
        $minutes = $case->company->escalation_minutes;

        return (new MailMessage())
            ->subject("Caso sin respuesta en {$case->branch->name}")
            ->greeting("Hola {$notifiable->name}:")
            ->line("Un caso de {$case->branch->name} ({$case->rating->score}/5) lleva más de {$minutes} minutos sin respuesta.")
            ->line("Está asignado a {$assigned}.")
            ->action('Ver el caso', config('savethereview.frontend_url').'/casos/'.$case->id)
            ->line('Respondiendo rápido aumentan las chances de recuperar al cliente.');
    }
}
