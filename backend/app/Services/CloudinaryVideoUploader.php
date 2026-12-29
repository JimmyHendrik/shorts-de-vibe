<?php

namespace App\Services;

use Cloudinary\Cloudinary;
use Illuminate\Http\UploadedFile;
use RuntimeException;

class CloudinaryVideoUploader
{
    /**
     * Única transformação de reprodução do Vibe, usada no upload (eager) e
     * na entrega (VideoResource). Precisa ser idêntica nos dois lugares:
     * strings diferentes geram derivadas diferentes no Cloudinary.
     *
     * c_limit,w_1920,h_1920 limita sem distorcer e sem ampliar vídeo menor:
     * vertical 4K (2160x3840) vira 1080x1920 e horizontal 4K (3840x2160)
     * vira 1920x1080. Sem esse limite, vídeo de iPhone em 4K virava H.264
     * 4K e o Chrome no Windows congelava a imagem (só o áudio rodava).
     */
    public const PLAYBACK_TRANSFORMATION = 'c_limit,w_1920,h_1920,f_mp4,vc_h264,ac_aac,q_auto';

    /** @return array<string, mixed> */
    public static function uploadOptions(int $userId): array
    {
        return [
            'resource_type' => 'video',
            'folder' => "vibe-shorts/videos/{$userId}",
            'use_filename' => true,
            'unique_filename' => true,
            // Gera a versão leve logo no upload, em segundo plano, para ela
            // já existir quando alguém assistir (sem eager, a derivada só
            // era gerada sob demanda na primeira reprodução).
            'eager' => self::PLAYBACK_TRANSFORMATION,
            'eager_async' => true,
        ];
    }

    /**
     * URL de reprodução de qualquer vídeo do Cloudinary, inclusive os já
     * postados com a transformação antiga (sem limite de resolução) salva
     * no banco: remove os segmentos de transformação existentes e aplica
     * a transformação única atual. O original continua preservado.
     */
    public static function playbackUrl(?string $url): ?string
    {
        if (! $url || ! str_contains($url, 'res.cloudinary.com') || ! str_contains($url, '/video/upload/')) {
            return $url;
        }

        [$prefix, $rest] = explode('/video/upload/', $url, 2);
        $segments = explode('/', $rest);

        while ($segments !== [] && self::isTransformationSegment($segments[0])) {
            array_shift($segments);
        }

        if ($segments === []) {
            return $url;
        }

        return $prefix.'/video/upload/'.self::PLAYBACK_TRANSFORMATION.'/'.implode('/', $segments);
    }

    private static function isTransformationSegment(string $segment): bool
    {
        if (str_contains($segment, ',')) {
            return true;
        }

        // Parâmetro solto de transformação (w_640, so_0, f_mp4...). Segmentos
        // de versão (v123456) e pastas do public_id não casam com isto.
        return (bool) preg_match('/^(c|w|h|f|vc|ac|q|so|eo|du|br|fps|g|ar|dpr|fl|e|o|r|t|l|u|x|y|z|b|co|dn|pg|sp|vs|ki)_/', $segment);
    }

    /** @return array{video_url: string, thumbnail_url: string, cloudinary_public_id: string, duration_seconds: int|null} */
    public function upload(UploadedFile $file, int $userId): array
    {
        $result = $this->cloudinary()->uploadApi()->upload(
            $file->getRealPath(),
            self::uploadOptions($userId),
        );

        $playbackUrl = self::playbackUrl($result['secure_url']);

        // O Cloudinary gera a primeira imagem do vídeo sob demanda. Isso
        // evita que o feed precise carregar o arquivo inteiro só para exibir
        // uma prévia.
        $thumbnailUrl = preg_replace(
            '~(/video/upload/)([^?]+)$~',
            '/video/upload/so_0,f_jpg,q_auto,w_640/$2',
            $result['secure_url'],
        );
        $thumbnailUrl = is_string($thumbnailUrl)
            ? preg_replace('~\.[^./?]+$~', '.jpg', $thumbnailUrl)
            : null;

        return [
            'video_url' => $playbackUrl,
            'thumbnail_url' => $thumbnailUrl ?: $playbackUrl,
            'cloudinary_public_id' => $result['public_id'],
            'duration_seconds' => isset($result['duration']) ? max(1, (int) round($result['duration'])) : null,
        ];
    }

    /**
     * Pré-gera a derivada de reprodução de um vídeo já postado, a partir do
     * original preservado no Cloudinary (sem re-upload).
     */
    public function pregeneratePlayback(string $publicId): void
    {
        $this->cloudinary()->uploadApi()->explicit($publicId, [
            'type' => 'upload',
            'resource_type' => 'video',
            'eager' => self::PLAYBACK_TRANSFORMATION,
            'eager_async' => true,
        ]);
    }

    public function delete(string $publicId): void
    {
        $this->cloudinary()->uploadApi()->destroy($publicId, [
            'resource_type' => 'video',
            'invalidate' => true,
        ]);
    }

    private function cloudinary(): Cloudinary
    {
        $config = config('services.cloudinary');

        if (! $config['cloud_name'] || ! $config['api_key'] || ! $config['api_secret']) {
            throw new RuntimeException('Cloudinary is not configured.');
        }

        return new Cloudinary([
            'cloud' => [
                'cloud_name' => $config['cloud_name'],
                'api_key' => $config['api_key'],
                'api_secret' => $config['api_secret'],
            ],
        ]);
    }
}
