from __future__ import annotations

from langgraph.graph import END, START, StateGraph

from app.agent.nodes import call_llm_node, route_node, run_tool_node
from app.agent.state import AgentState


def build_agent_graph(checkpointer):
    """
    Build and compile the ReAct LangGraph agent.

    Topology:
        START → call_llm → route → run_tool → call_llm (loop)
                                 ↘ END
    """
    builder = StateGraph(AgentState)

    builder.add_node("call_llm", call_llm_node)
    builder.add_node("run_tool", run_tool_node)

    builder.add_edge(START, "call_llm")
    builder.add_edge("run_tool", "call_llm")  # loop back

    builder.add_conditional_edges(
        "call_llm",
        route_node,
        {
            "continue": "run_tool",
            "done": END,
        },
    )

    return builder.compile(checkpointer=checkpointer)
