from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Optional

from app.api.schemas import DemoTraceOut, StepOut, ToolCallOut, TokenUsageOut

logger = logging.getLogger(__name__)

_DEMO_DIR = Path(__file__).parent.parent.parent / "data" / "demo_traces"

_cache: dict[str, DemoTraceOut] | None = None


def _load_step(raw: dict) -> StepOut:
    tc = raw.get("tool_call")
    tu = raw.get("token_usage")
    return StepOut(
        step_index=raw["step_index"],
        node_name=raw["node_name"],
        timestamp=raw["timestamp"],
        state_snapshot=raw.get("state_snapshot", {}),
        llm_prompt=raw.get("llm_prompt"),
        llm_reasoning=raw.get("llm_reasoning"),
        tool_call=ToolCallOut(**tc) if tc else None,
        tool_result=raw.get("tool_result"),
        duration_ms=raw.get("duration_ms"),
        token_usage=TokenUsageOut(**tu) if tu else None,
        checkpoint_id=raw.get("checkpoint_id", ""),
        next_nodes=raw.get("next_nodes", []),
    )


def _load_demos() -> dict[str, DemoTraceOut]:
    global _cache
    if _cache is not None:
        return _cache

    demos: dict[str, DemoTraceOut] = {}
    for path in sorted(_DEMO_DIR.glob("*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            demo = DemoTraceOut(
                demo_id=data["demo_id"],
                title=data["title"],
                description=data["description"],
                question=data["question"],
                created_at=data["created_at"],
                steps=[_load_step(s) for s in data.get("steps", [])],
            )
            demos[demo.demo_id] = demo
        except Exception as exc:
            logger.warning("Failed to load demo trace %s: %s", path.name, exc)

    _cache = demos
    return demos


def list_demos() -> list[DemoTraceOut]:
    return list(_load_demos().values())


def get_demo(demo_id: str) -> Optional[DemoTraceOut]:
    return _load_demos().get(demo_id)
