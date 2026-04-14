"use client";

import { useRef, useCallback } from "react";
import { useDebuggerStore } from "@/store/debuggerStore";
import { cn, NODE_COLORS, formatDuration, getBranchColor } from "@/lib/utils";
import type { StepData } from "@/types/api";

const NODE_COLOR_MAP: Record<string, string> = {
  call_llm: NODE_COLORS.llm,
  run_tool: NODE_COLORS.tool,
  __start__: NODE_COLORS.start,
  __end__: NODE_COLORS.terminal,
};

function getStepColor(step: StepData, branchDepth: number): string {
  if (branchDepth > 0) return getBranchColor(branchDepth);
  return NODE_COLOR_MAP[step.node_name] ?? "#6b7280";
}

export default function StepTimeline() {
  const {
    activeRun,
    cursorStepIndex,
    setCursor,
    isPlaying,
    setPlaying,
    stepForward,
    stepBack,
    branchTree,
  } = useDebuggerStore();

  const steps = activeRun?.steps ?? [];
  const branchDepth = activeRun?.branch_depth ?? 0;
  const effectiveCursor = cursorStepIndex === -1 ? steps.length - 1 : cursorStepIndex;

  const trackRef = useRef<HTMLDivElement>(null);

  const handleTrackClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!trackRef.current || steps.length === 0) return;
      const rect = trackRef.current.getBoundingClientRect();
      const ratio = (e.clientX - rect.left) / rect.width;
      const idx = Math.max(0, Math.min(steps.length - 1, Math.floor(ratio * steps.length)));
      setCursor(idx);
    },
    [steps.length, setCursor]
  );

  const currentStep = steps[effectiveCursor] ?? null;

  return (
    <div className="px-4 py-3">
      {/* Controls row */}
      <div className="flex items-center gap-3 mb-3">
        <button
          onClick={() => stepBack()}
          className="w-7 h-7 flex items-center justify-center rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs transition-colors"
          title="Step back (←)"
        >
          ←
        </button>
        <button
          onClick={() => setPlaying(!isPlaying)}
          className="w-7 h-7 flex items-center justify-center rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors"
          title="Play/Pause (Space)"
        >
          {isPlaying ? "⏸" : "▶"}
        </button>
        <button
          onClick={() => stepForward()}
          className="w-7 h-7 flex items-center justify-center rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs transition-colors"
          title="Step forward (→)"
        >
          →
        </button>

        <div className="w-px h-4 bg-zinc-800 mx-1" />

        <span className="text-xs text-zinc-500 font-mono">
          {effectiveCursor + 1} / {steps.length}
        </span>

        {currentStep && (
          <>
            <span className="text-xs text-zinc-600">|</span>
            <span
              className="text-xs font-medium"
              style={{ color: getStepColor(currentStep, branchDepth) }}
            >
              {currentStep.node_name}
            </span>
            {currentStep.tool_call && (
              <span className="text-xs text-zinc-500">
                → {currentStep.tool_call.name}
              </span>
            )}
            <span className="text-xs text-zinc-600">
              {formatDuration(currentStep.duration_ms)}
            </span>
          </>
        )}

        {activeRun?.status === "running" && (
          <span className="ml-auto flex items-center gap-1.5 text-xs text-indigo-400">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
            live
          </span>
        )}
      </div>

      {/* Track */}
      <div
        ref={trackRef}
        className="relative h-8 bg-zinc-900 rounded-lg overflow-hidden cursor-pointer border border-zinc-800"
        onClick={handleTrackClick}
        role="slider"
        aria-valuenow={effectiveCursor}
        aria-valuemin={0}
        aria-valuemax={Math.max(0, steps.length - 1)}
      >
        {steps.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-zinc-700">
            No steps yet…
          </div>
        ) : (
          steps.map((step, i) => {
            const width = 100 / steps.length;
            const left = i * width;
            const isActive = i === effectiveCursor;
            const isBefore = i < effectiveCursor;
            const color = getStepColor(step, branchDepth);

            return (
              <div
                key={i}
                className={cn(
                  "absolute top-0 h-full timeline-segment border-r border-zinc-950",
                  isActive && "active"
                )}
                style={{
                  left: `${left}%`,
                  width: `${width}%`,
                  backgroundColor: color,
                  opacity: isBefore ? 0.6 : isActive ? 1 : 0.2,
                  color,
                }}
                title={`Step ${i}: ${step.node_name}${step.tool_call ? ` → ${step.tool_call.name}` : ""}`}
              />
            );
          })
        )}

        {/* Cursor indicator */}
        {steps.length > 0 && (
          <div
            className="absolute top-0 h-full w-0.5 bg-white/80 pointer-events-none"
            style={{ left: `${((effectiveCursor + 0.5) / steps.length) * 100}%` }}
          />
        )}
      </div>

      {/* Branch tree indicators */}
      {branchTree.length > 1 && (
        <div className="flex items-center gap-2 mt-2">
          {branchTree.map((run, i) => (
            <button
              key={run.run_id}
              onClick={() => {
                // Navigate to the branch run
                if (run.run_id !== activeRun?.run_id) {
                  window.location.href = `/runs/${run.run_id}`;
                }
              }}
              className={cn(
                "px-2 py-0.5 rounded text-xs border transition-colors",
                run.run_id === activeRun?.run_id
                  ? "border-white/30 text-white"
                  : "border-zinc-700 text-zinc-500 hover:text-zinc-300"
              )}
              style={{
                borderColor:
                  run.run_id === activeRun?.run_id
                    ? getBranchColor(i)
                    : undefined,
                color: run.run_id === activeRun?.run_id ? getBranchColor(i) : undefined,
              }}
            >
              {i === 0 ? "main" : `branch ${i}`}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
