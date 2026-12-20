<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Correção da migration 2026_12_03_000001, que criou comment_policy com
 * default 'everyone' para todos sem aproveitar o allow_comments antigo:
 * quem tinha comentários desativados (allow_comments=false) voltou a
 * recebê-los, porque o controller prefere a policy nova.
 *
 * Backfill: allow_comments=false + comment_policy='everyone' vira 'none'.
 *
 * Limitação conhecida: não há como distinguir um 'everyone' que veio do
 * default de um 'everyone' escolhido explicitamente depois da migration
 * original sem também desligar o allow_comments (o front envia os dois
 * campos juntos, então essa combinação é contraditória). Na dúvida,
 * respeitamos o allow_comments=false, que é a escolha mais restritiva e
 * segura. Quem escolheu 'followers' explicitamente não é tocado, pois
 * esse valor nunca veio de default.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('users', 'comment_policy') || ! Schema::hasColumn('users', 'allow_comments')) {
            return;
        }

        DB::table('users')
            ->where('allow_comments', false)
            ->where('comment_policy', 'everyone')
            ->update(['comment_policy' => 'none']);
    }

    public function down(): void
    {
        // Sem reversão: não dá para saber quais linhas estavam em
        // 'everyone' antes do backfill e quais já eram 'none' por escolha
        // do usuário. Reverter reabriria comentários de quem os desativou,
        // que é justamente o bug que esta migration corrige.
    }
};
