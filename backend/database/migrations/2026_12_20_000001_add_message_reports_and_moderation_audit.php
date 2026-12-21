<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Denunciar mensagem da DM: target_type passa a aceitar 'message'
        // (string em vez de enum, para não precisar de nova migration a
        // cada tipo de alvo). A unique antiga fazia a denúncia ser "uma
        // por alvo, para sempre": descartada pela moderação, nunca mais
        // entrava na fila. Sem a unique, quem controla duplicidade é o
        // código (uma pendente por denunciante/alvo; encerrada pode
        // denunciar de novo).
        Schema::table('reports', function (Blueprint $table): void {
            $table->string('target_type', 20)->change();
            $table->dropUnique(['reporter_id', 'target_type', 'target_id']);
            $table->index(['reporter_id', 'target_type', 'target_id', 'status']);
        });

        // Trilha de auditoria mínima da moderação: quem fez, o quê, quando.
        Schema::create('moderation_actions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('moderator_id')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedBigInteger('report_id')->nullable()->index();
            $table->string('action', 40);
            $table->string('target_type', 20)->nullable();
            $table->unsignedBigInteger('target_id')->nullable();
            $table->foreignId('target_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->json('details')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('moderation_actions');

        Schema::table('reports', function (Blueprint $table): void {
            $table->dropIndex(['reporter_id', 'target_type', 'target_id', 'status']);
        });
        // Denúncias de mensagem não cabem no enum antigo.
        DB::table('reports')->where('target_type', 'message')->delete();
        Schema::table('reports', function (Blueprint $table): void {
            $table->enum('target_type', ['video', 'comment', 'user'])->change();
            $table->unique(['reporter_id', 'target_type', 'target_id']);
        });
    }
};
