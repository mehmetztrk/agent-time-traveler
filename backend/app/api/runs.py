from __future__ import annotations

import asyncio

from fastapi import APIRouter, HTTPException, Request

from app.api.schemas import (
    BranchOut,
    BranchRequest,
    CreateRunRequest,
    RunDetailOut,
    RunOut,
)
from app.services import branch_service, run_service

router = APIRouter(prefix="/api/runs", tags=["runs"])


@router.post("", response_model=RunOut, status_code=202)
async def create_run(body: CreateRunRequest, request: Request):
    """Start a new agent run. Returns immediately; execution streams via SSE."""
    graph = request.app.state.graph
    run_id = await run_service.create_and_start_run(
        graph=graph,
        question=body.question,
        thread_id=body.thread_id,
    )
    # Wait briefly so the record is created before responding
    await asyncio.sleep(0.05)
    record = run_service.get_run(run_id)
    if not record:
        raise HTTPException(status_code=500, detail="Failed to create run")
    return record.to_out()


@router.get("", response_model=list[RunOut])
async def list_runs():
    """List all runs (originals + branches), newest first."""
    return [r.to_out() for r in run_service.list_runs()]


@router.get("/{run_id}", response_model=RunDetailOut)
async def get_run(run_id: str):
    """Get full run details including all steps."""
    record = run_service.get_run(run_id)
    if not record:
        raise HTTPException(status_code=404, detail="Run not found")
    return record.to_detail_out()


@router.get("/{run_id}/steps", response_model=list)
async def get_steps(run_id: str, from_step: int = 0):
    """Get steps for a run, optionally from a specific step index."""
    record = run_service.get_run(run_id)
    if not record:
        raise HTTPException(status_code=404, detail="Run not found")
    steps = record.steps[from_step:]
    from app.services.run_service import _dict_to_step_out
    return [_dict_to_step_out(s).model_dump() for s in steps]


@router.get("/{run_id}/branches", response_model=list[RunOut])
async def get_branches(run_id: str):
    """Get all branch children of a run."""
    branches = [
        r.to_out()
        for r in run_service.list_runs()
        if r.parent_run_id == run_id
    ]
    return branches


@router.post("/{run_id}/branch", response_model=BranchOut, status_code=202)
async def branch_run(run_id: str, body: BranchRequest, request: Request):
    """Branch from a specific checkpoint in a run."""
    record = run_service.get_run(run_id)
    if not record:
        raise HTTPException(status_code=404, detail="Run not found")

    graph = request.app.state.graph
    try:
        new_run_id = await branch_service.create_branch(
            graph=graph,
            parent_run_id=run_id,
            checkpoint_id=body.checkpoint_id,
            step_index=body.step_index,
            overrides=body.overrides,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return BranchOut(
        new_run_id=new_run_id,
        parent_run_id=run_id,
        branched_from_checkpoint=body.checkpoint_id,
        branched_from_step=body.step_index,
        status="running",
    )
