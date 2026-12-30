<?php

namespace Database\Factories;

use App\Models\Employee;
use App\Models\PayrollPayment;
use App\Models\PayrollRun;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Carbon;

/**
 * @extends Factory<PayrollPayment>
 */
class PayrollPaymentFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'payroll_run_id' => PayrollRun::factory(),
            'employee_id' => Employee::factory(),
            'amount' => $this->faker->randomFloat(2, 1, 5000),
            'paid_date' => $this->faker->date(),
            'updated_at' => Carbon::now(),
            'updated_by_device_id' => null,
        ];
    }
}
