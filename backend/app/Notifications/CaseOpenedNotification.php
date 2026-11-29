<?php

namespace App\Notifications;

use App\Models\RecoveryCase;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class CaseOpenedNotification extends Notification implements ShouldQueue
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
        $case = RecoveryCase::withoutGlobalScopes()->with(['branch' => fn ($q) => $q->withoutGlobalScopes(), 'rating.reason'])->findOrFail($this->caseId);
        $rating = $case->rating;
        $stars = str_repeat('★', $rating->score).str_repeat('☆', 5 - $rating->score);

        $mail = (new MailMessage())
            ->subject("Nuevo caso de recuperación en {$case->branch->name} ({$rating->score}/5)")
            ->greeting("Hola {$notifiable->name}:")
            ->line("Un cliente calificó su experiencia en {$case->branch->name} con {$stars}.");

        if ($rating->reason) {
            $mail->line("Motivo: {$rating->reason->label}.");
        }
        if ($rating->comment) {
            $mail->line('Comentario: "'.$rating->comment.'"');
        }

        $mail->line($rating->contact_consent
            ? 'El cliente dejó sus datos y aceptó que lo contacten.'
            : 'El cliente no dejó datos de contacto.');

        return $mail
            ->action('Ver el caso', config('savethereview.frontend_url').'/casos/'.$case->id)
            ->line('Respondé lo antes posible: los casos sin respuesta se escalan a los dueños.');
    }
}
