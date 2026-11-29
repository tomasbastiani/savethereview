<?php

return [
    'frontend_url' => rtrim(env('FRONTEND_URL', 'http://localhost:4200'), '/'),
    'ip_hash_salt' => env('IP_HASH_SALT', env('APP_KEY')),
    'public_ratings_per_hour' => (int) env('PUBLIC_RATINGS_PER_HOUR', 5),
    'defaults' => [
        'low_score_threshold' => (int) env('DEFAULT_LOW_SCORE_THRESHOLD', 3),
        'escalation_minutes' => (int) env('DEFAULT_ESCALATION_MINUTES', 120),
        'timezone' => env('DEFAULT_COMPANY_TIMEZONE', 'America/Argentina/Buenos_Aires'),
        'feedback_reasons' => ['Demora', 'Atención', 'Calidad del producto', 'Precio', 'Limpieza', 'Otro'],
    ],
    'escalation_schedule_cron' => env('ESCALATION_CRON', '*/5 * * * *'),
    'public_thank_you_message' => '¡Gracias por tu opinión! Nos ayuda a mejorar.',
];
