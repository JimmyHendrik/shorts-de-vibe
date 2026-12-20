<?php

namespace App\Support;

/**
 * Monta padrões LIKE tratando o texto do usuário como literal.
 *
 * Sem escapar, "%" e "_" vindos do usuário viram curingas: uma palavra
 * oculta "%" esconderia todos os comentários e uma busca por "100%"
 * casaria com "1000". O caractere de escape é "!" (e não "\") porque
 * funciona igual em MySQL, SQLite e PostgreSQL com ESCAPE '!', sem
 * depender das regras de escape de string de cada banco.
 *
 * Uso: $query->whereRaw("body not like ? escape '!'", [LikePattern::contains($word)]);
 */
final class LikePattern
{
    public const ESCAPE = '!';

    /** Padrão "contém $text" com %, _ e ! escapados como literais. */
    public static function contains(string $text): string
    {
        return '%'.strtr($text, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
    }
}
