<?php

namespace App\Console\Commands;

use App\Models\Video;
use App\Services\CloudinaryVideoUploader;
use Illuminate\Console\Command;
use Throwable;

/**
 * Opcional, rodar uma vez: pré-gera no Cloudinary a derivada leve de
 * reprodução dos vídeos já postados, para a primeira reprodução deles não
 * precisar gerar sob demanda. Sem rodar, cada vídeo antigo gera a derivada
 * na primeira vez que alguém assistir e depois fica em cache.
 *
 * Uso: php artisan videos:pregenerate-playback
 */
class PregenerateVideoPlayback extends Command
{
    protected $signature = 'videos:pregenerate-playback {--limit= : Máximo de vídeos a processar}';

    protected $description = 'Pré-gera a derivada de reprodução (até 1080p) dos vídeos já postados no Cloudinary';

    public function handle(CloudinaryVideoUploader $uploader): int
    {
        $query = Video::query()
            ->whereNotNull('cloudinary_public_id')
            ->where('cloudinary_public_id', '!=', '')
            ->orderBy('id');

        if ($limit = $this->option('limit')) {
            $query->limit((int) $limit);
        }

        $ok = 0;
        $failed = 0;

        foreach ($query->cursor() as $video) {
            try {
                $uploader->pregeneratePlayback($video->cloudinary_public_id);
                $ok++;
            } catch (Throwable $e) {
                $failed++;
                $this->warn("Vídeo {$video->id} ({$video->cloudinary_public_id}): {$e->getMessage()}");
            }
        }

        $this->info("Derivadas solicitadas: {$ok}. Falhas: {$failed}.");

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }
}
