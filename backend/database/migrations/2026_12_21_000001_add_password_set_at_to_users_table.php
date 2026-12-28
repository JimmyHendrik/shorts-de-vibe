<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Marca quando a pessoa definiu uma senha conhecida (cadastro,
     * redefinição ou credenciais). Contas criadas só com Google nascem
     * com senha aleatória desconhecida e ficam com null até definirem
     * uma senha — é o que permite oferecer "definir senha" com código
     * por e-mail sem abrir brecha para trocar a senha de quem já tem uma.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->timestamp('password_set_at')->nullable()->after('password');
        });

        // Quem não tem Google se cadastrou com senha: conhecida desde a criação.
        DB::table('users')
            ->whereNull('google_id')
            ->update(['password_set_at' => DB::raw('created_at')]);
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn('password_set_at');
        });
    }
};
