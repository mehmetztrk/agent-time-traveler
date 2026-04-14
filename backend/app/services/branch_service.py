from __future__ import annotations

"""
Branch service — time-travel branching using LangGraph's checkpoint API.

Flow:
1. Load state at target checkpoint from the original thread
2. Apply user overrides
3. Write the modified state onto a new thread using update_state
4. Execute the new thread from that point using ainvoke(None, ...)
"""

import asyncio
import logging
import uuid
from typing import Any, Optional

from app.services import run_service

logger = logging.getLogger(__name__)


def _derive_branch_thread_id(parent_run_id: str) -> str:
    """Generate a deterministic branch thread ID."""
    # Count existing branches from this parent
    existing_branches = [
        r for r in run_service.list_runs()
        if r.parent_run_id == parent_run_id
    ]
    n = len(existing_branches) + 1
    return f"{parent_run_id}__branch_{n}"


async def create_branch(
    graph,
    parent_run_id: str,
    checkpoint_id: str,
    step_index: int,
    overrides: dict[str, Any],
) -> str:
    """
    Branch from a checkpoint in parent_run_id.
    Returns the new branch run_id.
    """
    new_run_id = _derive_branch_thread_id(parent_run_id)

    # Determine the branch depth
    parent_record = run_service.get_run(parent_run_id)
    parent_depth = parent_record.branch_depth if parent_record else 0
    branch_depth = parent_depth + 1

    # Get the state at the target checkpoint
    parent_config = {
        "configurable": {
            "thread_id": parent_run_id,
            "checkpoint_id": checkpoint_id,
        }
    }

    try:
        snapshot = graph.get_state(parent_config)
    except Exception as exc:
        logger.exception("Failed to get state at checkpoint %s: %s", checkpoint_id, exc)
        raise ValueError(f"Checkpoint '{checkpoint_id}' not found or inaccessible") from exc

    # Apply overrides to the snapshot values
    base_values: dict[str, Any] = dict(snapshot.values)
    base_values.update(overrides)

    # Reset step metadata on the branched state so we get a clean branch trace
    base_values["steps"] = []
    base_values["is_done"] = False
    base_values["final_answer"] = None
    base_values["pending_tool_call"] = None

    # Determine which node to inject the state as
    # We look at which node just ran (from the branched step's node_name)
    parent_run = run_service.get_run(parent_run_id)
    branch_node = "call_llm"  # default
    if parent_run and step_index < len(parent_run.steps):
        step_node = parent_run.steps[step_index].get("node_name", "call_llm")
        branch_node = step_node

    # Set up the new thread with modified state
    new_config = {"configurable": {"thread_id": new_run_id}}
    try:
        graph.update_state(new_config, base_values, as_node=branch_node)
    except Exception as exc:
        logger.exception("Failed to update state for branch %s: %s", new_run_id, exc)
        raise ValueError(f"Failed to set up branch state: {exc}") from exc

    # Start branch execution as a background task
    # resume_from_checkpoint=True so astream receives None and LangGraph
    # picks up the state we just injected via update_state.
    question = parent_record.question if parent_record else base_values.get("question", "")
    asyncio.create_task(
        run_service.execute_run(
            graph=graph,
            run_id=new_run_id,
            question=question,
            parent_run_id=parent_run_id,
            branch_depth=branch_depth,
            resume_from_checkpoint=True,
        )
    )

    logger.info(
        "Branch %s created from %s at checkpoint %s (step %d)",
        new_run_id, parent_run_id, checkpoint_id, step_index,
    )
    return new_run_id
