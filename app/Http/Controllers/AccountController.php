<?php

namespace App\Http\Controllers;

use App\Http\Requests\AccountStoreRequest;
use App\Http\Requests\AccountUpdateRequest;
use App\Http\Resources\AccountResource;
use App\Models\Account;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

class AccountController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return AccountResource::collection(Account::all());
    }

    public function store(AccountStoreRequest $request): AccountResource
    {
        $account = Account::create($request->validated());

        return new AccountResource($account);
    }

    public function show(Account $account): AccountResource
    {
        return new AccountResource($account);
    }

    public function update(AccountUpdateRequest $request, Account $account): AccountResource
    {
        $account->update($request->validated());

        return new AccountResource($account);
    }

    public function destroy(Account $account): Response
    {
        $account->delete();

        return response()->noContent();
    }
}
