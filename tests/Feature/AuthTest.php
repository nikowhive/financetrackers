<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_register_with_email(): void
    {
        $response = $this->postJson('/api/auth/register', [
            'name' => 'Jane Doe',
            'email' => 'jane@example.com',
            'password' => 'password123',
            'device_id' => (string) Str::uuid(),
        ]);

        $response->assertStatus(201);
        $response->assertJsonStructure(['token', 'user' => ['id', 'name', 'email', 'phone'], 'device_id']);
        $this->assertDatabaseHas('users', ['email' => 'jane@example.com', 'name' => 'Jane Doe']);
    }

    public function test_user_can_register_with_phone(): void
    {
        $response = $this->postJson('/api/auth/register', [
            'name' => 'John Doe',
            'phone' => '+15551234567',
            'password' => 'password123',
            'device_id' => (string) Str::uuid(),
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('users', ['phone' => '+15551234567', 'name' => 'John Doe']);
    }

    public function test_register_requires_email_or_phone(): void
    {
        $response = $this->postJson('/api/auth/register', [
            'name' => 'No Contact',
            'password' => 'password123',
            'device_id' => (string) Str::uuid(),
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['email', 'phone']);
    }

    public function test_register_rejects_duplicate_email(): void
    {
        User::factory()->create(['email' => 'taken@example.com']);

        $response = $this->postJson('/api/auth/register', [
            'name' => 'Duplicate',
            'email' => 'taken@example.com',
            'password' => 'password123',
            'device_id' => (string) Str::uuid(),
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['email']);
    }

    public function test_register_rejects_duplicate_phone(): void
    {
        User::factory()->create(['phone' => '+15551234567']);

        $response = $this->postJson('/api/auth/register', [
            'name' => 'Duplicate',
            'phone' => '+15551234567',
            'password' => 'password123',
            'device_id' => (string) Str::uuid(),
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['phone']);
    }

    public function test_register_requires_password_of_minimum_length(): void
    {
        $response = $this->postJson('/api/auth/register', [
            'name' => 'Short Pass',
            'email' => 'short@example.com',
            'password' => 'short',
            'device_id' => (string) Str::uuid(),
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['password']);
    }

    public function test_register_creates_a_device_bound_token(): void
    {
        $deviceId = (string) Str::uuid();

        $response = $this->postJson('/api/auth/register', [
            'name' => 'Device User',
            'email' => 'device@example.com',
            'password' => 'password123',
            'device_id' => $deviceId,
        ]);

        $response->assertStatus(201);
        $user = User::where('email', 'device@example.com')->firstOrFail();
        $this->assertDatabaseHas('devices', ['user_id' => $user->id, 'device_name' => $deviceId]);
    }

    public function test_user_can_login_with_email(): void
    {
        $user = User::factory()->create(['password' => bcrypt('password123')]);

        $response = $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password123',
            'device_id' => (string) Str::uuid(),
        ]);

        $response->assertStatus(200);
        $response->assertJsonStructure(['token', 'user' => ['id', 'name', 'email', 'phone'], 'device_id']);
    }

    public function test_user_can_login_with_phone(): void
    {
        $user = User::factory()->create([
            'email' => null,
            'phone' => '+15551234567',
            'password' => bcrypt('password123'),
        ]);

        $response = $this->postJson('/api/auth/login', [
            'phone' => $user->phone,
            'password' => 'password123',
            'device_id' => (string) Str::uuid(),
        ]);

        $response->assertStatus(200);
    }

    public function test_login_fails_with_incorrect_password(): void
    {
        $user = User::factory()->create(['password' => bcrypt('password123')]);

        $response = $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'wrong-password',
            'device_id' => (string) Str::uuid(),
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['email']);
    }

    public function test_login_fails_for_unknown_user(): void
    {
        $response = $this->postJson('/api/auth/login', [
            'email' => 'nobody@example.com',
            'password' => 'password123',
            'device_id' => (string) Str::uuid(),
        ]);

        $response->assertStatus(422);
    }

    public function test_login_reuses_existing_device_record(): void
    {
        $user = User::factory()->create(['password' => bcrypt('password123')]);
        $deviceId = (string) Str::uuid();

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password123',
            'device_id' => $deviceId,
        ])->assertStatus(200);

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password123',
            'device_id' => $deviceId,
        ])->assertStatus(200);

        $this->assertDatabaseCount('devices', 1);
    }

    public function test_authenticated_user_can_logout(): void
    {
        $user = User::factory()->create(['password' => bcrypt('password123')]);

        $login = $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password123',
            'device_id' => (string) Str::uuid(),
        ])->assertStatus(200);

        $token = $login->json('token');

        $this->withToken($token)->postJson('/api/auth/logout')
            ->assertStatus(200);
    }
}
