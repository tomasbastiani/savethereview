<?php

namespace App\Services;

use App\Models\Branch;
use Endroid\QrCode\Builder\Builder;
use Endroid\QrCode\Encoding\Encoding;
use Endroid\QrCode\ErrorCorrectionLevel\ErrorCorrectionLevelMedium;
use Endroid\QrCode\Writer\PngWriter;
use Endroid\QrCode\Writer\SvgWriter;

class QrCodeGenerator
{
    /**
     * @return array{content: string, mime: string, extension: string}
     */
    public function forBranch(Branch $branch, string $format = 'png'): array
    {
        $isSvg = $format === 'svg';

        $result = Builder::create()
            ->writer($isSvg ? new SvgWriter() : new PngWriter())
            ->data($branch->publicUrl())
            ->encoding(new Encoding('UTF-8'))
            ->errorCorrectionLevel(new ErrorCorrectionLevelMedium())
            ->size(600)
            ->margin(20)
            ->build();

        return [
            'content' => $result->getString(),
            'mime' => $result->getMimeType(),
            'extension' => $isSvg ? 'svg' : 'png',
        ];
    }
}
