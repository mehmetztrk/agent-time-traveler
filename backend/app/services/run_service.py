from __future__ import annotations

"""
Run service — manages the lifecycle of agent runs.

Key responsibilities:
- In-memory run registry (RunRegistry)
- SSE stream queues (StreamRegistry)
- Starting agent runs as background coroutines
- Backfilling checkpoint_id and next_nodes into step metadata
"""

import asyncio
import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from app.api.schemas import RunDetailOut, RunOut, StepOut, TokenUsageOut, ToolCallOut

logger = logging.getLogger(__name__)

RunStatus = str  # "running" | "completed" | "failed" | "branched"


class RunRecord:
    """In-memory record of a single agent run."""

    def __init__(
        self,
        run_id: str,
        question: str,
        parent_run_id: Optional[str] = None,
        branch_depth: int = 0,
    ) -> None:
        self.run_id = run_id
        self.question = question
        self.parent_run_id = parent_run_id
        self.branch_depth = branch_depth
        self.status: RunStatus = "running"
        self.created_at: str = datetime.now(timezone.utc).isoformat()
        self.completed_at: Optional[str] = None
        self.steps: list[dict[str, Any]] = []
        self.final_answer: Optional[str] = None

    def to_out(self) -> RunOut:
        return RunOut(
            run_id=self.run_id,
            status=self.status,
            question=self.question,
            created_at=self.created_at,
            completed_at=self.completed_at,
            step_count=len(self.steps),
            parent_run_id=self.parent_run_id,
            branch_depth=self.branch_depth,
            final_answer=self.final_answer,
        )

    def to_detail_out(self) -> RunDetailOut:
        return RunDetailOut(
            run_id=self.run_id,
            status=self.status,
            question=self.question,
            created_at=self.created_at,
            completed_at=self.completed_at,
            step_count=len(self.steps),
            parent_run_id=self.parent_run_id,
            branch_depth=self.branch_depth,
            final_answer=self.final_answer,
            steps=[_dict_to_step_out(s) for s in self.steps],
        )


def _dict_to_step_out(s: dict[str, Any]) -> StepOut:
    tc = s.get("tool_call")
    tu = s.get("token_usage")
    return StepOut(
        step_index=s.get("step_index", 0),
        node_name=s.get("node_name", ""),
        timestamp=s.get("timestamp", ""),
        state_snapshot=s.get("state_snapshot", {}),
        llm_prompt=s.get("llm_prompt"),
        llm_reasoning=s.get("llm_reasoning"),
        tool_call=ToolCallOut(**tc) if tc else None,
        tool_result=s.get("tool_result"),
        duration_ms=s.get("duration_ms"),
        token_usage=TokenUsageOut(**tu) if tu else None,
        checkpoint_id=s.get("checkpoint_id", ""),
        next_nodes=s.get("next_nodes", []),
    )


# ── Registries ────────────────────────────────────────────────────────────────

# run_id → RunRecord
_run_registry: dict[str, RunRecord] = {}

# run_id → asyncio.Queue[dict | None]  (None = sentinel = stream done)
_stream_registry: dict[str, asyncio.Queue] = {}


def get_run(run_id: str) -> Optional[RunRecord]:
    return _run_registry.get(run_id)


def list_runs() -> list[RunRecord]:
    return sorted(_run_registry.values(), key=lambda r: r.created_at, reverse=True)


def get_or_create_stream_queue(run_id: str) -> asyncio.Queue:
    if run_id not in _stream_registry:
        _stream_registry[run_id] = asyncio.Queue()
    return _stream_registry[run_id]


def _push_event(run_id: str, event_type: str, payload: dict) -> None:
    q = _stream_registry.get(run_id)
    if q:
        try:
            q.put_nowait({"type": event_type, "payload": payload})
        except asyncio.QueueFull:
            pass


def _push_sentinel(run_id: str) -> None:
    q = _stream_registry.get(run_id)
    if q:
        try:
            q.put_nowait(None)
        except asyncio.QueueFull:
            pass


# ── Checkpoint backfill ───────────────────────────────────────────────────────

async def _backfill_checkpoints(graph, run_id: str) -> None:
    """
    After execution, read the checkpoint history and backfill
    checkpoint_id + next_nodes into each step in the RunRecord.
    """
    record = _run_registry.get(run_id)
    if not record:
        return

    config = {"configurable": {"thread_id": run_id}}
    try:
        history = list(graph.get_state_history(config))
        # history[0] is the most recent; history[-1] is the oldest
        # Each StateSnapshot has: .values, .config, .next, .created_at
        # We match by step_index (which we stored in steps metadata)
        for snapshot in history:
            checkpoint_id = snapshot.config.get("configurable", {}).get("checkpoint_id", "")
            next_nodes = list(snapshot.next)
            # Find matching step(s) by matching the step count in state
            state_steps = snapshot.values.get("steps") or []
            if state_steps:
                latest_step_index = len(state_steps) - 1
                for step in record.steps:
                    if step.get("step_index") == latest_step_index and not step.get("checkpoint_id"):
                        step["checkpoint_id"] = checkpoint_id
                        step["next_nodes"] = next_nodes
                        break
    except Exception as exc:
        logger.warning("Checkpoint backfill failed: %s", exc)


# ── Run execution ─────────────────────────────────────────────────────────────

async def execute_run(
    graph,
    run_id: str,
    question: str,
    parent_run_id: Optional[str] = None,
    branch_depth: int = 0,
    resume_from_checkpoint: bool = False,
) -> None:
    """
    Execute the agent graph for a run. This runs as a background coroutine.
    Pushes SSE events and updates the RunRecord in place.

    When resume_from_checkpoint=True the graph resumes from the thread's latest
    checkpoint (set via update_state before calling this). Pass None to astream.
    """
    record = RunRecord(
        run_id=run_id,
        question=question,
        parent_run_id=parent_run_id,
        branch_depth=branch_depth,
    )
    _run_registry[run_id] = record
    get_or_create_stream_queue(run_id)  # ensure queue exists

    config = {"configurable": {"thread_id": run_id}}
    # For branches: state already set via update_state → pass None to resume.
    # For fresh runs: pass the initial state dict.
    state_input: Optional[dict[str, Any]] = (
        None if resume_from_checkpoint
        else {"question": question, "steps": [], "iteration": 0, "is_done": False}
    )

    _push_event(run_id, "run_started", {
        "run_id": run_id,
        "question": question,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })

    step_counter = [0]

    try:
        async for chunk in graph.astream(state_input, config, stream_mode="updates"):
            for node_name, state_delta in chunk.items():
                if node_name == "__end__":
                    continue

                new_steps = state_delta.get("steps", [])
                for step_meta in new_steps:
                    step_meta["step_index"] = step_counter[0]
                    step_counter[0] += 1
                    record.steps.append(step_meta)
                    step_out = _dict_to_step_out(step_meta)
                    _push_event(run_id, "node_end", {
                        "run_id": run_id,
                        "step": step_out.model_dump(),
                    })

                if state_delta.get("final_answer"):
                    record.final_answer = state_delta["final_answer"]

    except Exception as exc:
        logger.exception("Agent execution failed for run %s: %s", run_id, exc)
        record.status = "failed"
        record.completed_at = datetime.now(timezone.utc).isoformat()
        _push_event(run_id, "run_failed", {
            "run_id": run_id,
            "status": "failed",
            "error": str(exc),
            "timestamp": record.completed_at,
        })
        _push_sentinel(run_id)
        return

    record.status = "completed"
    record.completed_at = datetime.now(timezone.utc).isoformat()

    _push_event(run_id, "run_completed", {
        "run_id": run_id,
        "status": "completed",
        "final_answer": record.final_answer,
        "total_steps": len(record.steps),
        "timestamp": record.completed_at,
    })
    _push_sentinel(run_id)

    # Backfill checkpoint IDs in the background
    await _backfill_checkpoints(graph, run_id)


async def create_and_start_run(
    graph,
    question: str,
    thread_id: Optional[str] = None,
) -> str:
    """Creates a run record and starts execution as a background task. Returns run_id."""
    run_id = thread_id or str(uuid.uuid4())
    asyncio.create_task(execute_run(graph, run_id, question, resume_from_checkpoint=False))
    return run_id
