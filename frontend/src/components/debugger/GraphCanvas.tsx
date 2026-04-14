"use client";

import { useCallback, useMemo } from "react";
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  NodeProps,
  Handle,
  Position,
} from "reactflow";
import "reactflow/dist/style.css";
import { useDebuggerStore } from "@/store/debuggerStore";
import type { AgentFlowNode, AgentFlowEdge, AgentNodeData } from "@/types/flow";
import { makeStaticNodes, makeStaticEdges } from "@/types/flow";
import { cn, NODE_COLORS, formatDuration } from "@/lib/utils";
import type { StepData } from "@/types/api";

// ── Custom node component ─────────────────────────────────────────────────────

function AgentNode({ data, selected }: NodeProps<AgentNodeData>) {
  const color = NODE_COLORS[data.nodeType] ?? "#6b7280";
  const isActive = data.status === "active";
  const isDone = data.status === "completed";
  const isPending = data.status === "pending";

  return (
    <div
      className={cn(
        "relative px-4 py-3 rounded-xl border-2 min-w-[160px] cursor-pointer transition-all",
        isActive && "shadow-lg",
        isPending && "opacity-40",
        selected && "ring-2 ring-white/30"
      )}
      style={{
        borderColor: isDone || isActive ? color : "#3f3f46",
        backgroundColor: isActive ? `${color}20` : "#18181b",
        boxShadow: isActive ? `0 0 16px ${color}40` : undefined,
      }}
    >
      <Handle type="target" position={Position.Top} className="!bg-zinc-600 !border-zinc-500" />

      <div className="flex items-center gap-2 mb-1">
        <div
          className="w-2 h-2 rounded-full flex-shrink-0"
          style={{ backgroundColor: isDone || isActive ? color : "#52525b" }}
        />
        <span
          className="text-xs font-semibold truncate"
          style={{ color: isDone || isActive ? color : "#a1a1aa" }}
        >
          {data.label}
        </span>
        {data.executionCount > 1 && (
          <span className="ml-auto px-1.5 py-0.5 rounded text-xs font-mono bg-zinc-800 text-zinc-400">
            ×{data.executionCount}
          </span>
        )}
      </div>

      {data.toolName && (
        <div className="text-[10px] text-zinc-500 mt-0.5 truncate">
          {data.toolName}
        </div>
      )}

      {isActive && (
        <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-white animate-ping" />
      )}

      <div className="flex items-center gap-2 mt-1.5 text-[10px] text-zinc-600">
        {data.lastDurationMs !== null && (
          <span>{formatDuration(data.lastDurationMs)}</span>
        )}
        {data.lastTokenUsage && (
          <span>{data.lastTokenUsage.total_tokens}tk</span>
        )}
      </div>

      <Handle type="source" position={Position.Bottom} className="!bg-zinc-600 !border-zinc-500" />
    </div>
  );
}

const nodeTypes = { agentNode: AgentNode };

// ── Derived node/edge state from steps ───────────────────────────────────────

function deriveFlowState(
  steps: StepData[],
  cursorIndex: number,
  selectedNodeId: string | null,
  branchDepth: number
): { nodes: AgentFlowNode[]; edges: AgentFlowEdge[] } {
  const staticNodes = makeStaticNodes();
  const staticEdges = makeStaticEdges();

  const effectiveCursor = cursorIndex === -1 ? steps.length - 1 : cursorIndex;
  const visibleSteps = steps.slice(0, effectiveCursor + 1);

  // Build node metadata from visible steps
  const nodeMeta: Record<string, { count: number; indices: number[]; lastDuration: number | null; lastTokens: any; lastTool: string | null; lastToolResult: string | null }> = {};

  for (const step of visibleSteps) {
    const id = step.node_name;
    if (!nodeMeta[id]) {
      nodeMeta[id] = { count: 0, indices: [], lastDuration: null, lastTokens: null, lastTool: null, lastToolResult: null };
    }
    nodeMeta[id].count++;
    nodeMeta[id].indices.push(step.step_index);
    nodeMeta[id].lastDuration = step.duration_ms;
    nodeMeta[id].lastTokens = step.token_usage;
    if (step.tool_call) nodeMeta[id].lastTool = step.tool_call.name;
    if (step.tool_result) nodeMeta[id].lastToolResult = step.tool_result;
  }

  const currentNodeId = visibleSteps[visibleSteps.length - 1]?.node_name ?? null;

  const nodes = staticNodes.map((n) => {
    const meta = nodeMeta[n.id];
    const isActive = n.id === currentNodeId;
    const isCompleted = !!meta && !isActive;

    return {
      ...n,
      selected: n.id === selectedNodeId,
      data: {
        ...n.data,
        status: isActive ? "active" : isCompleted ? "completed" : "pending",
        executionCount: meta?.count ?? 0,
        stepIndices: meta?.indices ?? [],
        lastDurationMs: meta?.lastDuration ?? null,
        lastTokenUsage: meta?.lastTokens ?? null,
        toolName: meta?.lastTool ?? null,
        toolResult: meta?.lastToolResult ?? null,
        branchDepth,
      } as AgentNodeData,
    } as AgentFlowNode;
  });

  // Update edge active state
  const edgeTraversals: Record<string, number> = {};
  for (let i = 0; i < visibleSteps.length - 1; i++) {
    const from = visibleSteps[i].node_name;
    const to = visibleSteps[i + 1].node_name;
    const key = `${from}->${to}`;
    edgeTraversals[key] = (edgeTraversals[key] ?? 0) + 1;
  }

  const edges = staticEdges.map((e) => {
    const key = `${e.source}->${e.target}`;
    const count = edgeTraversals[key] ?? 0;
    return {
      ...e,
      style: {
        ...e.style,
        stroke: count > 0 ? "#6366f1" : "#3f3f46",
        strokeWidth: count > 0 ? 2 : 1,
        opacity: count > 0 ? 1 : 0.4,
      },
      data: { ...e.data, isActive: count > 0, traversalCount: count },
    } as AgentFlowEdge;
  });

  return { nodes, edges };
}

// ── Main component ────────────────────────────────────────────────────────────

export default function GraphCanvas() {
  const { activeRun, cursorStepIndex, selectedNodeId, selectNode, openBranchPanel } =
    useDebuggerStore();

  const steps = activeRun?.steps ?? [];
  const branchDepth = activeRun?.branch_depth ?? 0;

  const { nodes, edges } = useMemo(
    () => deriveFlowState(steps, cursorStepIndex, selectedNodeId, branchDepth),
    [steps, cursorStepIndex, selectedNodeId, branchDepth]
  );

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: AgentFlowNode) => {
      selectNode(node.id);
      // Jump timeline cursor to the last step this node ran
      const meta = node.data as AgentNodeData;
      if (meta.stepIndices.length > 0) {
        const lastIdx = meta.stepIndices[meta.stepIndices.length - 1];
        useDebuggerStore.getState().setCursor(lastIdx);
      }
    },
    [selectNode]
  );

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodeClick={onNodeClick}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable
      fitView
      fitViewOptions={{ padding: 0.3 }}
      proOptions={{ hideAttribution: true }}
    >
      <Background variant={BackgroundVariant.Dots} color="#27272a" gap={20} size={1} />
      <Controls showInteractive={false} className="!bg-zinc-900 !border-zinc-800" />

      {/* Branch from here overlay */}
      {selectedNodeId && selectedNodeId !== "__start__" && selectedNodeId !== "__end__" && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10">
          <button
            onClick={() => {
              const cursor = useDebuggerStore.getState().cursorStepIndex;
              const stepsLen = activeRun?.steps.length ?? 0;
              const idx = cursor === -1 ? stepsLen - 1 : cursor;
              openBranchPanel(idx);
            }}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg shadow-lg border border-indigo-500 transition-colors"
          >
            Branch from here
          </button>
        </div>
      )}
    </ReactFlow>
  );
}
