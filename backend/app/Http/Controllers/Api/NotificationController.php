<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\NotificationResource;
use App\Models\DirectMessage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request)
    {
        return NotificationResource::collection(
            $request->user()->notifications()->with(['actor', 'video'])->latest()->limit(50)->get(),
        );
    }

    public function readAll(Request $request): JsonResponse
    {
        $request->user()->notifications()->whereNull('read_at')->update(['read_at' => now()]);
        return response()->json(['data' => ['ok' => true]]);
    }

    public function unreadCount(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        $blockedIds = \Illuminate\Support\Facades\DB::table('user_blocks')->where('blocker_id', $userId)->select('blocked_id')
            ->union(\Illuminate\Support\Facades\DB::table('user_blocks')->where('blocked_id', $userId)->select('blocker_id'));
        $count = $request->user()->notifications()->whereNull('read_at')->count()
            + DirectMessage::where('receiver_id', $userId)->whereNull('read_at')->whereNotIn('sender_id', $blockedIds)->count();
        return response()->json(['data' => ['count' => $count]]);
    }

    public function markRead(Request $request, int $notification): JsonResponse
    {
        $item = $request->user()->notifications()->whereKey($notification)->firstOrFail();
        $item->forceFill(['read_at' => now()])->save();
        return response()->json(['data' => ['ok' => true]]);
    }
}
