from __future__ import annotations

import operator
from typing import Annotated, Any, Optional, TypedDict

from langchain_core.messages import BaseMessage


class TokenUsage(TypedDict, total=False):
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int


class ToolCallInfo(TypedDict):
    name: str
    args: dict[str, Any]


class StepMetadata(TypedDict, total=False):
    """
    Per-node execution metadata accumulated in AgentState.steps.
    One entry is appended per node execution.
    checkpoint_id and next_nodes are backfilled by run_service after execution.
    """
    step_index: int
    node_name: str
    timestamp: str                        # ISO-8601
    state_snapshot: dict[str, Any]        # clean copy of state (no nested steps)
    llm_prompt: Optional[str]
    llm_reasoning: Optional[str]
    tool_call: Optional[ToolCallInfo]
    tool_result: Optional[str]
    duration_ms: Optional[float]
    token_usage: Optional[TokenUsage]
    checkpoint_id: str
    next_nodes: list[str]


def _add_messages(left: list, right: list) -> list:
    """LangChain-style message accumulation — right-append only."""
    return left + right


class AgentState(TypedDict, total=False):
    """
    Full state carried through the LangGraph ReAct loop.

    Uses Annotated reducers so LangGraph accumulates (rather than overwrites)
    list fields across node executions.
    """
    question: str
    messages: Annotated[list[BaseMessage], _add_messages]
    iteration: int

    # Tool interaction (cleared each iteration, set by run_tool node)
    pending_tool_call: Optional[ToolCallInfo]
    last_tool_name: Optional[str]
    last_tool_result: Optional[str]

    # Termination
    final_answer: Optional[str]
    is_done: bool

    # Accumulated metadata — each node appends one StepMetadata dict
    steps: Annotated[list[StepMetadata], operator.add]
