import type { Node, Edge } from "reactflow";
import type { TokenUsage } from "./api";

export type AgentNodeType = "llm" | "tool" | "router" | "terminal" | "start";
export type AgentNodeStatus = "pending" | "active" | "completed" | "skipped";

export interface AgentNodeData {
  label: string;
  nodeType: AgentNodeType;
  status: AgentNodeStatus;
  executionCount: number;
  stepIndices: number[];
  lastDurationMs: number | null;
  lastTokenUsage: TokenUsage | null;
  toolName: string | null;
  toolResult: string | null;
  branchDepth: number;
}

export type AgentFlowNode = Node<AgentNodeData>;

export interface AgentEdgeData {
  label?: string;
  isActive: boolean;
  traversalCount: number;
}

export type AgentFlowEdge = Edge<AgentEdgeData>;

// ── Static graph topology (ReAct agent) ─────────────────────────────────────

export const makeStaticNodes = (): AgentFlowNode[] => [
  {
    id: "__start__",
    type: "agentNode",
    position: { x: 240, y: 0 },
    data: {
      label: "START",
      nodeType: "start",
      status: "pending",
      executionCount: 0,
      stepIndices: [],
      lastDurationMs: null,
      lastTokenUsage: null,
      toolName: null,
      toolResult: null,
      branchDepth: 0,
    },
  },
  {
    id: "call_llm",
    type: "agentNode",
    position: { x: 240, y: 100 },
    data: {
      label: "Call LLM",
      nodeType: "llm",
      status: "pending",
      executionCount: 0,
      stepIndices: [],
      lastDurationMs: null,
      lastTokenUsage: null,
      toolName: null,
      toolResult: null,
      branchDepth: 0,
    },
  },
  {
    id: "run_tool",
    type: "agentNode",
    position: { x: 240, y: 220 },
    data: {
      label: "Run Tool",
      nodeType: "tool",
      status: "pending",
      executionCount: 0,
      stepIndices: [],
      lastDurationMs: null,
      lastTokenUsage: null,
      toolName: null,
      toolResult: null,
      branchDepth: 0,
    },
  },
  {
    id: "__end__",
    type: "agentNode",
    position: { x: 240, y: 340 },
    data: {
      label: "END",
      nodeType: "terminal",
      status: "pending",
      executionCount: 0,
      stepIndices: [],
      lastDurationMs: null,
      lastTokenUsage: null,
      toolName: null,
      toolResult: null,
      branchDepth: 0,
    },
  },
];

export const makeStaticEdges = (): AgentFlowEdge[] => [
  {
    id: "e-start-llm",
    source: "__start__",
    target: "call_llm",
    data: { isActive: false, traversalCount: 0 },
  },
  {
    id: "e-llm-tool",
    source: "call_llm",
    target: "run_tool",
    label: "use tool",
    data: { label: "use tool", isActive: false, traversalCount: 0 },
  },
  {
    id: "e-llm-end",
    source: "call_llm",
    target: "__end__",
    label: "done",
    data: { label: "done", isActive: false, traversalCount: 0 },
  },
  {
    id: "e-tool-llm",
    source: "run_tool",
    target: "call_llm",
    animated: true,
    label: "loop",
    data: { label: "loop", isActive: false, traversalCount: 0 },
  },
];
