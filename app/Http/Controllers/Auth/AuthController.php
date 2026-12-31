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
     * Register a new user and issue a Sanctum token bound to the given device.
     *
     * Entity/workspace creation is handled client-side via the `/sync`
     * protocol's `entities` upsert op, so registration only creates the User.
     */
    public function register(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'name' => ['required', 'string'],
            'email' => ['nullable', 'string', 'required_without:phone', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'required_without:email', 'unique:users,phone'],
            'password' => ['required', 'string', 'min:8'],
            'device_id' => ['required', 'string'],
        ]);

        $user = User::create([
            'name' => $credentials['name'],
            'email' => $credentials['email'] ?? null,
            'phone' => $credentials['phone'] ?? null,
            'password' => Hash::make($credentials['password']),
        ]);

        $device = $user->devices()->firstOrCreate(
            ['device_name' => $credentials['device_id']],
        );

        $device->forceFill(['last_synced_at' => now()])->save();

        $token = $user->createToken("device:{$device->id}");

        return response()->json([
            'token' => $token->plainTextToken,
            'user' => $user->only(['id', 'name', 'email', 'phone']),
            'device_id' => $device->id,
        ], 201);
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
