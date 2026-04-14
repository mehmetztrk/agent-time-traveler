from __future__ import annotations

"""
Fake deterministic tools for reproducible demos.
All tools return canned responses based on input keywords.
"""

import math
import re
from typing import Any

from langchain_core.tools import tool


# ── Canned web search responses ───────────────────────────────────────────────

_SEARCH_CORPUS: list[tuple[list[str], str]] = [
    (
        ["python", "async", "asyncio", "await", "coroutine"],
        "Python asyncio allows writing concurrent code using async/await syntax. "
        "Key concepts: coroutines (async def), event loop (asyncio.run()), "
        "tasks (asyncio.create_task()), and awaitable objects.",
    ),
    (
        ["refund", "policy", "return", "money back"],
        "Standard refund policy: Items may be returned within 30 days of purchase "
        "for a full refund. Digital products are non-refundable once downloaded. "
        "Contact support@example.com with order number to initiate a refund.",
    ),
    (
        ["langgraph", "agent", "graph", "workflow"],
        "LangGraph is a library for building stateful, multi-actor applications "
        "with LLMs. It extends LangChain with graph-based orchestration, allowing "
        "cycles, branching, and persistent checkpointing for time-travel debugging.",
    ),
    (
        ["climate", "weather", "temperature", "global warming"],
        "Global average temperature has risen approximately 1.1°C since pre-industrial "
        "times. The Paris Agreement targets limiting warming to 1.5°C above pre-industrial "
        "levels. Current emissions trajectory puts us on track for 2.5-3°C warming.",
    ),
    (
        ["machine learning", "neural network", "deep learning", "ai model"],
        "Modern deep learning uses transformer architectures for most NLP tasks. "
        "Key training techniques: gradient descent, backpropagation, attention mechanisms. "
        "Common frameworks: PyTorch, TensorFlow, JAX.",
    ),
]

_DEFAULT_SEARCH_RESULT = (
    "Search returned 3 results. Top result: General information on this topic "
    "is available across multiple sources. The subject involves several interrelated "
    "concepts that build on foundational principles established in recent literature."
)


def _match_search(query: str) -> str:
    q = query.lower()
    for keywords, result in _SEARCH_CORPUS:
        if any(kw in q for kw in keywords):
            return result
    return _DEFAULT_SEARCH_RESULT


# ── Canned document corpus ────────────────────────────────────────────────────

_DOCUMENT_CORPUS: dict[str, str] = {
    "doc_async_001": (
        "# Python Async Programming Guide\n\n"
        "## Overview\nasyncio is Python's built-in library for asynchronous I/O.\n\n"
        "## Basic Usage\n```python\nimport asyncio\n\nasync def main():\n"
        "    await asyncio.sleep(1)\n    print('Hello')\n\nasyncio.run(main())\n```\n\n"
        "## Key Patterns\n- Use `async with` for async context managers\n"
        "- Use `asyncio.gather()` to run coroutines concurrently\n"
        "- Avoid blocking calls inside async functions"
    ),
    "doc_policy_refund": (
        "# Refund and Returns Policy\n\n"
        "**Effective Date:** January 1, 2024\n\n"
        "## Eligibility\nAll physical products purchased within 30 days qualify.\n\n"
        "## Process\n1. Contact support@example.com\n2. Provide order number\n"
        "3. Ship item back in original packaging\n4. Refund issued within 5 business days\n\n"
        "## Exceptions\n- Digital downloads: non-refundable\n"
        "- Perishable goods: non-refundable\n- Custom orders: case-by-case"
    ),
    "doc_langgraph_001": (
        "# LangGraph Checkpointing\n\n"
        "## Overview\nLangGraph supports persistent checkpoints at each node boundary.\n\n"
        "## SqliteSaver\n```python\nfrom langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver\n"
        "async with AsyncSqliteSaver.from_conn_string('./data/checkpoints.db') as saver:\n"
        "    graph = builder.compile(checkpointer=saver)\n```\n\n"
        "## Time Travel\nUse `graph.get_state_history(config)` to retrieve all checkpoints.\n"
        "Use `graph.update_state(config, values)` to branch from any point."
    ),
}

_DEFAULT_DOC = (
    "Document not found in corpus. "
    "Available documents: doc_async_001, doc_policy_refund, doc_langgraph_001. "
    "Please specify a valid document ID."
)


# ── Tool definitions ──────────────────────────────────────────────────────────


@tool
def web_search(query: str) -> str:
    """Search the web for information about a topic. Returns a summary of top results."""
    return _match_search(query)


@tool
def calculator(expression: str) -> str:
    """
    Evaluate a mathematical expression. Supports arithmetic, sqrt, pow, abs, log.
    Examples: '2 + 2', 'sqrt(16)', 'pow(2, 10)', '2**10', 'abs(-5)', '(3+4)*2'.
    """
    # Allow letters for function names + standard math operators
    safe_expr = re.sub(r"[^0-9a-zA-Z+\-*/().^%,\s_]", "", expression.strip())

    allowed_names: dict[str, Any] = {
        "sqrt": math.sqrt,
        "pow": math.pow,
        "abs": abs,
        "log": math.log,
        "log2": math.log2,
        "log10": math.log10,
        "sin": math.sin,
        "cos": math.cos,
        "tan": math.tan,
        "pi": math.pi,
        "e": math.e,
        "round": round,
        "int": int,
        "float": float,
        "__builtins__": {},
    }

    try:
        result = eval(safe_expr, allowed_names)  # noqa: S307 — controlled input
        if isinstance(result, float) and result == int(result):
            result = int(result)
        return f"Result: {result}"
    except ZeroDivisionError:
        return "Error: Division by zero"
    except ValueError as e:
        return f"Error: {e}"
    except Exception:
        return f"Error: Could not evaluate '{expression}'"


@tool
def document_lookup(doc_id: str) -> str:
    """
    Retrieve a document by its ID from the knowledge base.
    Available IDs: doc_async_001, doc_policy_refund, doc_langgraph_001.
    """
    return _DOCUMENT_CORPUS.get(doc_id.strip(), _DEFAULT_DOC)


@tool
def final_answer(answer: str) -> str:
    """
    Provide the final answer to the user's question. Call this when you have
    enough information to answer completely. This terminates the agent loop.
    """
    return answer


ALL_TOOLS = [web_search, calculator, document_lookup, final_answer]
TOOL_MAP = {t.name: t for t in ALL_TOOLS}
