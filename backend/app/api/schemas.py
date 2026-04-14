from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


# ── Shared sub-models ─────────────────────────────────────────────────────────

class TokenUsageOut(BaseModel):
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int


class ToolCallOut(BaseModel):
    name: str
    args: dict[str, Any]


class StepOut(BaseModel):
    step_index: int
    node_name: str
    timestamp: str
    state_snapshot: dict[str, Any]
    llm_prompt: Optional[str] = None
    llm_reasoning: Optional[str] = None
    tool_call: Optional[ToolCallOut] = None
    tool_result: Optional[str] = None
    duration_ms: Optional[float] = None
    token_usage: Optional[TokenUsageOut] = None
    checkpoint_id: str = ""
    next_nodes: list[str] = Field(default_factory=list)


# ── Run models ────────────────────────────────────────────────────────────────

RunStatus = Literal["running", "completed", "failed", "branched"]


class RunOut(BaseModel):
    run_id: str
    status: RunStatus
    question: str
    created_at: str
    completed_at: Optional[str] = None
    step_count: int = 0
    parent_run_id: Optional[str] = None
    branch_depth: int = 0
    final_answer: Optional[str] = None


class RunDetailOut(RunOut):
    steps: list[StepOut] = Field(default_factory=list)


# ── Request models ────────────────────────────────────────────────────────────

class CreateRunRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    thread_id: Optional[str] = Field(default=None)


class BranchRequest(BaseModel):
    checkpoint_id: str
    step_index: int
    overrides: dict[str, Any] = Field(default_factory=dict)


# ── Branch response ───────────────────────────────────────────────────────────

class BranchOut(BaseModel):
    new_run_id: str
    parent_run_id: str
    branched_from_checkpoint: str
    branched_from_step: int
    status: RunStatus


# ── Demo traces ───────────────────────────────────────────────────────────────

class DemoTraceOut(BaseModel):
    demo_id: str
    title: str
    description: str
    question: str
    steps: list[StepOut]
    created_at: str


# ── Health ────────────────────────────────────────────────────────────────────

class HealthOut(BaseModel):
    status: str = "ok"
    service: str = "agent-time-traveler"
    langgraph_version: str
    checkpointer: str
