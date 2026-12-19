<?php

use Illuminate\Support\Facades\Route;
use App\Models\Video;

Route::get('/', function () {
    return view('welcome');
});

Route::get('/share/videos/{video}', function (Video $video) {
    abort_unless($video->isVisibleTo(null), 404);
    $video->load('user:id,name,username');
    $title = e(($video->user->name ?? 'Vibe').' no Vibe');
    $description = e(mb_substr(trim((string) $video->description) ?: 'Assista a este vídeo no Vibe.', 0, 200));
    $image = e((string) $video->thumbnail_url);
    $frontend = rtrim((string) config('services.vibe.frontend_url', 'http://localhost:5500'), '/');
    $url = e($frontend.'/?v='.$video->id);
    $html = '<!doctype html><html lang="pt-br"><head><meta charset="utf-8">'
        .'<meta name="viewport" content="width=device-width,initial-scale=1">'
        .'<title>'.$title.'</title><meta name="description" content="'.$description.'">'
        .'<meta property="og:type" content="video.other"><meta property="og:title" content="'.$title.'">'
        .'<meta property="og:description" content="'.$description.'"><meta property="og:image" content="'.$image.'">'
        .'<meta property="og:url" content="'.$url.'"><meta name="twitter:card" content="summary_large_image">'
        .'<meta http-equiv="refresh" content="0;url='.$url.'"></head><body><p><a href="'.$url.'">Abrir vídeo no Vibe</a></p></body></html>';

    return response($html)->header('Content-Type', 'text/html; charset=UTF-8');
});
