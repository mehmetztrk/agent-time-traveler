from __future__ import annotations

import json
import logging
import time
from datetime import datetime, timezone
from typing import Any

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_ollama import ChatOllama

from app.agent.prompts import REACT_SYSTEM_PROMPT
from app.agent.state import AgentState, StepMetadata, TokenUsage, ToolCallInfo
from app.agent.tools import ALL_TOOLS, TOOL_MAP
from app.core.config import get_settings

logger = logging.getLogger(__name__)


def _get_llm() -> ChatOllama:
    s = get_settings()
    return ChatOllama(
        base_url=s.ollama_base_url,
        model=s.ollama_model,
        temperature=0,
    ).bind_tools(ALL_TOOLS)


def _serialize_state(state: AgentState) -> dict[str, Any]:
    """Return a clean snapshot of state without the nested steps list."""
    snap: dict[str, Any] = {}
    for k, v in state.items():
        if k == "steps":
            snap[k] = []  # omit accumulated steps from snapshot to avoid recursion
        elif k == "messages":
            snap[k] = [
                {"type": m.__class__.__name__, "content": m.content[:500]}
                for m in (v or [])
            ]
        else:
            snap[k] = v
    return snap


def _extract_token_usage(response: AIMessage) -> TokenUsage:
    usage = getattr(response, "usage_metadata", None) or {}
    meta = getattr(response, "response_metadata", None) or {}
    return TokenUsage(
        prompt_tokens=usage.get("input_tokens") or meta.get("prompt_eval_count", 0),
        completion_tokens=usage.get("output_tokens") or meta.get("eval_count", 0),
        total_tokens=usage.get("total_tokens", 0),
    )


_KNOWN_TOOLS = {"web_search", "calculator", "document_lookup", "final_answer"}

def _parse_content_tool_call(content: str) -> ToolCallInfo | None:
    """
    Robust fallback parser for models that output tool calls as JSON text.

    Strategy:
    1. Strip XML-style <tool_call> tags
    2. Try standard JSON parsing with progressive truncation
    3. Fall back to regex extraction (handles malformed JSON from small models)
    """
    import re as _re

    # Strip <tool_call>...</tool_call> tags if present
    tag_match = _re.search(r"<tool_call>(.*?)</tool_call>", content, _re.DOTALL)
    if tag_match:
        content = tag_match.group(1).strip()

    # --- Strategy 1: try JSON parsing progressively ---
    brace_starts = [i for i, c in enumerate(content) if c == "{"]
    for start in brace_starts:  # outer objects first
        for end in range(len(content), start, -1):
            candidate = content[start:end]
            try:
                obj = json.loads(candidate)
                if not isinstance(obj, dict):
                    continue
                name = obj.get("name") or obj.get("function")
                if name not in _KNOWN_TOOLS:
                    continue
                args = (
                    obj.get("args")
                    or obj.get("arguments")
                    or obj.get("parameters")
                    or {}
                )
                if isinstance(args, list) and args:
                    merged: dict[str, Any] = {}
                    for item in args:
                        if isinstance(item, dict):
                            merged.update(item)
                    args = merged
                if isinstance(args, str):
                    try:
                        args = json.loads(args)
                    except Exception:
                        args = {"raw": args}
                return ToolCallInfo(name=str(name), args=args)
            except (json.JSONDecodeError, ValueError):
                continue

    # --- Strategy 2: regex extraction (handles malformed JSON) ---
    name_match = _re.search(
        r'"name"\s*:\s*"(web_search|calculator|document_lookup|final_answer)"',
        content
    )
    if not name_match:
        return None

    tool_name = name_match.group(1)

    # Extract argument based on tool type
    arg_patterns = {
        "calculator":      r'"expression"\s*:\s*"([^"]+)"',
        "web_search":      r'"query"\s*:\s*"([^"]+)"',
        "document_lookup": r'"doc_id"\s*:\s*"([^"]+)"',
        "final_answer":    r'"answer"\s*:\s*"((?:[^"\\]|\\.)*)"',
    }
    arg_key = {
        "calculator": "expression",
        "web_search": "query",
        "document_lookup": "doc_id",
        "final_answer": "answer",
    }
    pattern = arg_patterns.get(tool_name, "")
    arg_match = _re.search(pattern, content, _re.DOTALL) if pattern else None
    args: dict[str, Any] = {}
    if arg_match and tool_name in arg_key:
        args[arg_key[tool_name]] = arg_match.group(1)

    return ToolCallInfo(name=tool_name, args=args)


def _messages_to_prompt(messages: list) -> str:
    """Serialize message list to a human-readable prompt string."""
    lines = []
    for m in messages:
        role = m.__class__.__name__.replace("Message", "")
        content = m.content if isinstance(m.content, str) else json.dumps(m.content)
        lines.append(f"{role}: {content[:1000]}")
    return "\n".join(lines)


async def call_llm_node(state: AgentState) -> dict[str, Any]:
    """
    Calls the LLM with the current message history.
    Detects tool calls and sets pending_tool_call.
    Sets is_done=True if final_answer is called.
    """
    settings = get_settings()
    step_index = len(state.get("steps", []))
    t0 = time.perf_counter()
    ts = datetime.now(timezone.utc).isoformat()

    # Build messages
    messages: list = list(state.get("messages", []))
    if not messages:
        # First iteration — inject system prompt and user question
        system = SystemMessage(
            content=REACT_SYSTEM_PROMPT.format(max_iterations=settings.max_agent_iterations)
        )
        human = HumanMessage(content=state["question"])
        messages = [system, human]

    prompt_str = _messages_to_prompt(messages)

    try:
        llm = _get_llm()
        response: AIMessage = await llm.ainvoke(messages)
    except Exception as exc:
        logger.exception("LLM call failed: %s", exc)
        # Return an error step so the agent can terminate gracefully
        step: StepMetadata = {
            "step_index": step_index,
            "node_name": "call_llm",
            "timestamp": ts,
            "state_snapshot": _serialize_state(state),
            "llm_prompt": prompt_str,
            "llm_reasoning": f"LLM call failed: {exc}",
            "tool_call": None,
            "tool_result": None,
            "duration_ms": (time.perf_counter() - t0) * 1000,
            "token_usage": None,
            "checkpoint_id": "",
            "next_nodes": [],
        }
        return {
            "messages": [SystemMessage(content=f"Error calling LLM: {exc}")],
            "is_done": True,
            "final_answer": "Agent encountered an error and could not complete.",
            "steps": [step],
        }

    duration_ms = (time.perf_counter() - t0) * 1000
    token_usage = _extract_token_usage(response)

    # Extract reasoning from content (some models include <think> blocks)
    raw_content = response.content or ""
    reasoning = None
    if "<think>" in raw_content and "</think>" in raw_content:
        start = raw_content.index("<think>") + 7
        end = raw_content.index("</think>")
        reasoning = raw_content[start:end].strip()

    # Detect tool call
    tool_call_info: ToolCallInfo | None = None
    is_done = False
    final_answer_value: str | None = None

    tool_calls = getattr(response, "tool_calls", None) or []

    # Fallback: some small models (llama3.2:1b) output tool calls as raw JSON
    # in the message content instead of structured tool_calls.
    if not tool_calls and raw_content:
        tool_call_info = _parse_content_tool_call(raw_content)
        if tool_call_info:
            logger.debug("Parsed tool call from content: %s", tool_call_info)

    if tool_calls:
        tc = tool_calls[0]
        tool_name = tc.get("name") or tc.get("function", {}).get("name", "")
        tool_args = tc.get("args") or tc.get("function", {}).get("arguments", {})
        if isinstance(tool_args, str):
            try:
                tool_args = json.loads(tool_args)
            except json.JSONDecodeError:
                tool_args = {"raw": tool_args}

        tool_call_info = ToolCallInfo(name=tool_name, args=tool_args)

    if tool_call_info:
        tool_name = tool_call_info["name"]
        tool_args = tool_call_info["args"]
        if tool_name == "final_answer":
            is_done = True
            final_answer_value = tool_args.get("answer", str(tool_args))

    # Auto-final-answer: if the model returned plain text with no tool call
    # but we already have tool results, treat the content as the final answer.
    if not tool_call_info and raw_content.strip() and state.get("last_tool_result"):
        auto_answer = raw_content.strip()
        tool_call_info = ToolCallInfo(name="final_answer", args={"answer": auto_answer})
        is_done = True
        final_answer_value = auto_answer
        logger.debug("Auto-final-answer from plain text response: %s", auto_answer[:100])

    step: StepMetadata = {
        "step_index": step_index,
        "node_name": "call_llm",
        "timestamp": ts,
        "state_snapshot": _serialize_state(state),
        "llm_prompt": prompt_str,
        "llm_reasoning": reasoning or (raw_content[:500] if not tool_calls else None),
        "tool_call": tool_call_info,
        "tool_result": None,
        "duration_ms": duration_ms,
        "token_usage": token_usage,
        "checkpoint_id": "",
        "next_nodes": [],
    }

    updates: dict[str, Any] = {
        "messages": [response],
        "iteration": (state.get("iteration") or 0) + 1,
        "pending_tool_call": tool_call_info,
        "is_done": is_done,
        "steps": [step],
    }
    if final_answer_value is not None:
        updates["final_answer"] = final_answer_value

    return updates


async def run_tool_node(state: AgentState) -> dict[str, Any]:
    """
    Executes the pending tool call from call_llm_node.
    Appends the result as a ToolMessage.
    """
    step_index = len(state.get("steps", []))
    t0 = time.perf_counter()
    ts = datetime.now(timezone.utc).isoformat()

    pending = state.get("pending_tool_call")
    if not pending:
        logger.warning("run_tool_node called with no pending_tool_call")
        step: StepMetadata = {
            "step_index": step_index,
            "node_name": "run_tool",
            "timestamp": ts,
            "state_snapshot": _serialize_state(state),
            "llm_prompt": None,
            "llm_reasoning": None,
            "tool_call": None,
            "tool_result": "No tool call pending",
            "duration_ms": 0.0,
            "token_usage": None,
            "checkpoint_id": "",
            "next_nodes": [],
        }
        return {
            "last_tool_name": None,
            "last_tool_result": "No tool call pending",
            "pending_tool_call": None,
            "steps": [step],
        }

    tool_name = pending["name"]
    tool_args = pending["args"]

    tool_fn = TOOL_MAP.get(tool_name)
    if tool_fn is None:
        result_str = f"Error: unknown tool '{tool_name}'"
    else:
        try:
            raw_result = await tool_fn.ainvoke(tool_args)
            result_str = str(raw_result)
        except Exception as exc:
            result_str = f"Tool error: {exc}"

    duration_ms = (time.perf_counter() - t0) * 1000

    # Build ToolMessage for the LLM's next turn
    tool_message = ToolMessage(
        content=result_str,
        tool_call_id=tool_name,
        name=tool_name,
    )

    step: StepMetadata = {
        "step_index": step_index,
        "node_name": "run_tool",
        "timestamp": ts,
        "state_snapshot": _serialize_state(state),
        "llm_prompt": None,
        "llm_reasoning": None,
        "tool_call": pending,
        "tool_result": result_str[:2000],
        "duration_ms": duration_ms,
        "token_usage": None,
        "checkpoint_id": "",
        "next_nodes": [],
    }

    return {
        "messages": [tool_message],
        "last_tool_name": tool_name,
        "last_tool_result": result_str,
        "pending_tool_call": None,
        "steps": [step],
    }


def route_node(state: AgentState) -> str:
    """
    Conditional edge function (not a graph node).
    Returns 'done' if agent is finished, 'continue' to loop back to call_llm.
    Also enforces max_iterations guard.
    """
    if state.get("is_done"):
        return "done"

    settings = get_settings()
    iteration = state.get("iteration") or 0
    if iteration >= settings.max_agent_iterations:
        logger.warning("Max iterations (%d) reached — forcing done", settings.max_agent_iterations)
        return "done"

    # If call_llm set no tool call (empty response), also stop
    if not state.get("pending_tool_call"):
        return "done"

    return "continue"
