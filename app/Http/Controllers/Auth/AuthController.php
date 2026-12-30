<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /**
     * Authenticate a user and issue a Sanctum token bound to the given device.
     *
     * The client-supplied `device_id` is stored in `devices.device_name`
     * (the schema has no dedicated device-identifier column), and the
     * resulting `devices.id` is encoded into the token's name so the
     * current device can be resolved from the token during `/sync` calls.
     */
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['nullable', 'string', 'required_without:phone'],
            'phone' => ['nullable', 'string', 'required_without:email'],
            'password' => ['required', 'string'],
            'device_id' => ['required', 'string'],
        ]);

        $user = User::query()
            ->when($credentials['email'] ?? null, fn ($query, $email) => $query->where('email', $email))
            ->when($credentials['phone'] ?? null, fn ($query, $phone) => $query->where('phone', $phone))
            ->first();

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        $device = $user->devices()->firstOrCreate(
            ['device_name' => $credentials['device_id']],
        );

        $device->forceFill(['last_synced_at' => now()])->save();

        $token = $user->createToken("device:{$device->id}");

        return response()->json([
            'token' => $token->plainTextToken,
            'user' => $user->only(['id', 'name', 'email', 'phone']),
            'device_id' => $device->id,
        ]);
    }

    /**
     * Revoke the current access token.
     */
    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json(['message' => 'Logged out.']);
    }
}
