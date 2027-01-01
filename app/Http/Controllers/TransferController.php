<?php

namespace App\Http\Controllers;

use App\Http\Requests\TransferStoreRequest;
use App\Http\Resources\TransactionResource;
use App\Services\TransferService;
use Illuminate\Http\JsonResponse;

class TransferController extends Controller
{
    public function __construct(private readonly TransferService $transferService) {}

    public function store(TransferStoreRequest $request): JsonResponse
    {
        $transfer = $this->transferService->create($request->validated());

        return response()->json([
            'transfer_out' => new TransactionResource($transfer['transfer_out']),
            'transfer_in' => new TransactionResource($transfer['transfer_in']),
        ], 201);
    }
}
