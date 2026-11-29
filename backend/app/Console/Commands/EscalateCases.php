<?php

namespace App\Console\Commands;

use App\Services\CaseEscalator;
use Illuminate\Console\Command;

class EscalateCases extends Command
{
    protected $signature = 'cases:escalate';

    protected $description = 'Escala a los dueños los casos abiertos sin respuesta que superaron el tiempo configurado';

    public function handle(CaseEscalator $escalator): int
    {
        $count = $escalator->run();
        $this->info("Casos escalados: {$count}");

        return self::SUCCESS;
    }
}
