<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\Paginates;
use App\Http\Controllers\Controller;
use App\Http\Requests\BranchRequest;
use App\Http\Resources\BranchResource;
use App\Models\Branch;
use App\Services\QrCodeGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class BranchController extends Controller
{
    use Paginates;

    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Branch::class);

        $branches = Branch::query()
            ->with('managers')
            ->withCount('ratings')
            ->orderBy('name')
            ->paginate($this->perPage($request, 50));

        return BranchResource::collection($branches);
    }

    public function store(BranchRequest $request): JsonResponse
    {
        $branch = Branch::create($request->validated());

        return (new BranchResource($branch->load('managers')))->response()->setStatusCode(201);
    }

    public function show(Branch $branch): BranchResource
    {
        $this->authorize('view', $branch);

        return new BranchResource($branch->load('managers')->loadCount('ratings'));
    }

    public function update(BranchRequest $request, Branch $branch): BranchResource
    {
        $branch->update($request->validated());

        return new BranchResource($branch->fresh()->load('managers'));
    }

    public function destroy(Branch $branch): JsonResponse
    {
        $this->authorize('delete', $branch);

        if ($branch->ratings()->exists()) {
            throw ValidationException::withMessages([
                'branch' => 'La sucursal tiene calificaciones. Desactivala en lugar de borrarla para conservar el historial.',
            ]);
        }

        $branch->delete();

        return response()->json(null, 204);
    }

    public function regenerateToken(Branch $branch): BranchResource
    {
        $this->authorize('update', $branch);

        $branch->update(['public_token' => Branch::generateToken()]);

        return new BranchResource($branch->fresh()->load('managers'));
    }

    public function qr(Request $request, Branch $branch, QrCodeGenerator $generator)
    {
        $this->authorize('view', $branch);
        $request->validate(['format' => ['nullable', 'in:png,svg']]);

        $qr = $generator->forBranch($branch, $request->query('format', 'png'));
        $filename = 'qr-'.Str::slug($branch->name).'.'.$qr['extension'];

        return response($qr['content'], 200, [
            'Content-Type' => $qr['mime'],
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            'Cache-Control' => 'no-store',
        ]);
    }
}
