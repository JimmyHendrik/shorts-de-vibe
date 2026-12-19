<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureLegalProfileComplete
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if ($user && (! $user->birth_date || ! $user->terms_accepted_at)) {
            return response()->json([
                'message' => 'Informe sua data de nascimento e aceite os termos para continuar.',
                'legal_setup_required' => true,
            ], 403);
        }

        if ($user?->suspended_at) {
            return response()->json(['message' => 'Esta conta está suspensa.'], 403);
        }

        return $next($request);
    }
}
