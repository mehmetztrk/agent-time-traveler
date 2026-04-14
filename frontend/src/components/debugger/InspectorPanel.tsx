"use client";

import { useState, useMemo } from "react";
import { useDebuggerStore, useCursorStep } from "@/store/debuggerStore";
import { cn, formatDuration, formatTokens, NODE_COLORS } from "@/lib/utils";
import type { StepData } from "@/types/api";
import { diffJson } from "diff";

type Tab = "state" | "llm" | "tool" | "diff";

// ── JSON viewer ───────────────────────────────────────────────────────────────

function JsonView({ data }: { data: unknown }) {
  const str = JSON.stringify(data, null, 2);
  return (
    <pre className="text-xs font-mono text-zinc-300 whitespace-pre-wrap break-words leading-relaxed">
      {str}
    </pre>
  );
}

// ── Diff viewer ───────────────────────────────────────────────────────────────

function DiffView({ prev, curr }: { prev: unknown; curr: unknown }) {
  const parts = diffJson(
    prev as Record<string, unknown>,
    curr as Record<string, unknown>
  );
  return (
    <pre className="text-xs font-mono whitespace-pre-wrap break-words leading-relaxed">
      {parts.map((part, i) => (
        <span
          key={i}
          className={
            part.added
              ? "bg-emerald-500/15 text-emerald-400"
              : part.removed
              ? "bg-rose-500/15 text-rose-400"
              : "text-zinc-500"
          }
        >
          {part.value}
        </span>
      ))}
    </pre>
  );
}

// ── Tab content ───────────────────────────────────────────────────────────────

function StateTab({ step }: { step: StepData }) {
  return <JsonView data={step.state_snapshot} />;
}

function LlmTab({ step }: { step: StepData }) {
  if (!step.llm_prompt && !step.llm_reasoning) {
    return (
      <p className="text-xs text-zinc-600 italic mt-4">
        No LLM call for this node type.
      </p>
    );
  }
  return (
    <div className="space-y-4">
      {step.token_usage && (
        <div className="flex gap-4 p-3 rounded-lg bg-zinc-900 border border-zinc-800">
          <div className="text-center">
            <div className="text-lg font-bold text-zinc-100">
              {formatTokens(step.token_usage.prompt_tokens)}
            </div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-wide">prompt</div>
          </div>
          <div className="w-px bg-zinc-800" />
          <div className="text-center">
            <div className="text-lg font-bold text-zinc-100">
              {formatTokens(step.token_usage.completion_tokens)}
            </div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-wide">completion</div>
          </div>
          <div className="w-px bg-zinc-800" />
          <div className="text-center">
            <div className="text-lg font-bold text-zinc-100">
              {formatTokens(step.token_usage.total_tokens)}
            </div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-wide">total</div>
          </div>
          <div className="ml-auto text-center">
            <div className="text-lg font-bold text-zinc-100">
              {formatDuration(step.duration_ms)}
            </div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-wide">latency</div>
          </div>
        </div>
      )}

      {step.llm_reasoning && (
        <div>
          <h4 className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-2">
            Reasoning
          </h4>
          <div className="p-3 rounded-lg bg-indigo-500/5 border border-indigo-500/20 text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
            {step.llm_reasoning}
          </div>
        </div>
      )}

      {step.llm_prompt && (
        <div>
          <h4 className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-2">
            Prompt
          </h4>
          <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-400 leading-relaxed whitespace-pre-wrap max-h-64 overflow-y-auto">
            {step.llm_prompt}
          </div>
        </div>
      )}
    </div>
  );
}

function ToolTab({ step }: { step: StepData }) {
  if (!step.tool_call) {
    return (
      <p className="text-xs text-zinc-600 italic mt-4">
        No tool call for this step.
      </p>
    );
  }
  const isError = step.tool_result?.startsWith("Error:");
  return (
    <div className="space-y-4">
      <div>
        <h4 className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-2">
          Tool
        </h4>
        <span
          className="px-2 py-1 rounded text-xs font-medium"
          style={{
            backgroundColor: `${NODE_COLORS.tool}20`,
            color: NODE_COLORS.tool,
            border: `1px solid ${NODE_COLORS.tool}40`,
          }}
        >
          {step.tool_call.name}
        </span>
      </div>

      <div>
        <h4 className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-2">
          Arguments
        </h4>
        <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
          <JsonView data={step.tool_call.args} />
        </div>
      </div>

      {step.tool_result && (
        <div>
          <h4 className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-2">
            Result
          </h4>
          <div
            className={cn(
              "p-3 rounded-lg border text-xs leading-relaxed whitespace-pre-wrap max-h-64 overflow-y-auto",
              isError
                ? "bg-rose-500/5 border-rose-500/20 text-rose-300"
                : "bg-emerald-500/5 border-emerald-500/20 text-emerald-300"
            )}
          >
            {step.tool_result}
          </div>
        </div>
      )}

      {step.duration_ms !== null && (
        <p className="text-xs text-zinc-600">
          Executed in {formatDuration(step.duration_ms)}
        </p>
      )}
    </div>
  );
}

// ── Main inspector ────────────────────────────────────────────────────────────

export default function InspectorPanel() {
  const [activeTab, setActiveTab] = useState<Tab>("state");
  const { activeRun, cursorStepIndex, openBranchPanel } = useDebuggerStore();
  const currentStep = useCursorStep();

  const steps = activeRun?.steps ?? [];
  const effectiveCursor =
    cursorStepIndex === -1 ? steps.length - 1 : cursorStepIndex;
  const prevStep = effectiveCursor > 0 ? steps[effectiveCursor - 1] : null;

  const tabs: { id: Tab; label: string }[] = [
    { id: "state", label: "State" },
    { id: "llm", label: "LLM" },
    { id: "tool", label: "Tool" },
    { id: "diff", label: "Diff" },
  ];

  if (!currentStep) {
    return (
      <div className="flex-1 flex items-center justify-center text-zinc-600 text-sm">
        {steps.length === 0 ? "Waiting for agent…" : "Select a step"}
      </div>
    );
  }

  const nodeColor =
    currentStep.node_name === "call_llm"
      ? NODE_COLORS.llm
      : currentStep.node_name === "run_tool"
      ? NODE_COLORS.tool
      : "#6b7280";

  return (
    <div className="flex flex-col h-full">
      {/* Step header */}
      <div className="px-4 py-3 border-b border-zinc-800 bg-zinc-900 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: nodeColor }}
            />
            <span
              className="text-sm font-semibold"
              style={{ color: nodeColor }}
            >
              {currentStep.node_name}
            </span>
            <span className="text-xs text-zinc-600 font-mono">
              #{currentStep.step_index}
            </span>
          </div>
          <button
            onClick={() => openBranchPanel(currentStep.step_index)}
            className="px-3 py-1 text-xs font-medium bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-400 border border-indigo-600/30 rounded-lg transition-colors"
          >
            Branch from here
          </button>
        </div>
        <div className="flex items-center gap-3 mt-1.5 text-[10px] text-zinc-600">
          <span>{new Date(currentStep.timestamp).toLocaleTimeString()}</span>
          {currentStep.duration_ms !== null && (
            <span>{formatDuration(currentStep.duration_ms)}</span>
          )}
          {currentStep.token_usage && (
            <span>{currentStep.token_usage.total_tokens} tokens</span>
          )}
          {currentStep.checkpoint_id && (
            <span className="font-mono truncate max-w-[120px]">
              {currentStep.checkpoint_id.slice(0, 8)}…
            </span>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-zinc-800 bg-zinc-900 flex-shrink-0">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "px-4 py-2 text-xs font-medium transition-colors",
              activeTab === tab.id
                ? "text-zinc-100 border-b-2 border-indigo-500"
                : "text-zinc-500 hover:text-zinc-300"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === "state" && <StateTab step={currentStep} />}
        {activeTab === "llm" && <LlmTab step={currentStep} />}
        {activeTab === "tool" && <ToolTab step={currentStep} />}
        {activeTab === "diff" && prevStep && (
          <DiffView
            prev={prevStep.state_snapshot}
            curr={currentStep.state_snapshot}
          />
        )}
        {activeTab === "diff" && !prevStep && (
          <p className="text-xs text-zinc-600 italic mt-4">
            No previous step to compare against.
          </p>
        )}
      </div>
    </div>
  );
}
