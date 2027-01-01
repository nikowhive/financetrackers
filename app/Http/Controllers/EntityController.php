<?php

namespace App\Http\Controllers;

use App\Http\Requests\EntityStoreRequest;
use App\Http\Requests\EntityUpdateRequest;
use App\Http\Resources\EntityResource;
use App\Models\Entity;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

class EntityController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return EntityResource::collection(Entity::all());
    }

    public function store(EntityStoreRequest $request): EntityResource
    {
        $data = $request->validated();
        $data['slug'] = $this->uniqueSlug($data['slug'] ?? null, $data['name']);
        $data['currency'] ??= 'NPR';

        $entity = Entity::create($data);

        return new EntityResource($entity);
    }

    private function uniqueSlug(?string $slug, string $name): string
    {
        $base = Str::slug($slug ?: $name) ?: 'entity';
        $candidate = $base;
        $counter = 2;

        while (Entity::where('slug', $candidate)->exists()) {
            $candidate = "{$base}-{$counter}";
            $counter++;
        }

        return $candidate;
    }

    public function show(Entity $entity): EntityResource
    {
        return new EntityResource($entity);
    }

    public function update(EntityUpdateRequest $request, Entity $entity): EntityResource
    {
        $entity->update($request->validated());

        return new EntityResource($entity);
    }

    public function destroy(Entity $entity): Response
    {
        $entity->delete();

        return response()->noContent();
    }
}
