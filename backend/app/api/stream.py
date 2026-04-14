from __future__ import annotations

import json

from fastapi import APIRouter, HTTPException
from sse_starlette.sse import EventSourceResponse

from app.services import run_service

router = APIRouter(prefix="/api/runs", tags=["stream"])


@router.get("/{run_id}/stream")
async def stream_run(run_id: str):
    """
    SSE endpoint — streams node_start, node_end, run_completed, run_failed events
    for a running (or completed) agent execution.
    """
    # Ensure the run exists
    record = run_service.get_run(run_id)
    # Allow streaming even if record not yet created (race condition on fast starts)

    queue = run_service.get_or_create_stream_queue(run_id)

    async def event_generator():
        # If run already has steps (e.g., page reload), emit historical steps first
        run = run_service.get_run(run_id)
        if run and run.steps:
            from app.services.run_service import _dict_to_step_out
            for step in run.steps:
                step_out = _dict_to_step_out(step)
                yield {
                    "event": "node_end",
                    "data": json.dumps({"run_id": run_id, "step": step_out.model_dump()}),
                }
            if run.status != "running":
                yield {
                    "event": "run_completed" if run.status == "completed" else "run_failed",
                    "data": json.dumps({
                        "run_id": run_id,
                        "status": run.status,
                        "final_answer": run.final_answer,
                        "total_steps": len(run.steps),
                        "timestamp": run.completed_at,
                    }),
                }
                return

        # Stream live events
        while True:
            event = await queue.get()
            if event is None:
                # Sentinel — stream done
                break
            yield {
                "event": event["type"],
                "data": json.dumps(event["payload"]),
            }

    return EventSourceResponse(event_generator())
