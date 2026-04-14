"use client";

import { useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import type { RunDetailData } from "@/types/api";
import { useDebuggerStore } from "@/store/debuggerStore";
import { useStreamStore } from "@/store/streamStore";
import { subscribeToRun } from "@/lib/sse";
import GraphCanvas from "./GraphCanvas";
import StepTimeline from "./StepTimeline";
import InspectorPanel from "./InspectorPanel";
import BranchModal from "./BranchModal";
import StreamIndicator from "./StreamIndicator";

interface Props {
  initialRun: RunDetailData;
  isDemo?: boolean;
}

export default function DebuggerShell({ initialRun, isDemo = false }: Props) {
  const router = useRouter();
  const {
    setActiveRun,
    upsertSteps,
    setRunStatus,
    isPlaying,
    setPlaying,
    cursorStepIndex,
    setCursor,
    stepForward,
    activeRun,
    branchPanelOpen,
  } = useDebuggerStore();
  const { startStream, appendStep, setStatus, setError } = useStreamStore();
  const playRef = useRef<NodeJS.Timeout | null>(null);
  const sseRef = useRef<{ close: () => void } | null>(null);

  // Initialize store
  useEffect(() => {
    setActiveRun(initialRun);
  }, [initialRun, setActiveRun]);

  // Subscribe to SSE if run is still running (not demo)
  useEffect(() => {
    if (isDemo || initialRun.status !== "running") return;

    startStream(initialRun.run_id);
    const sub = subscribeToRun(
      initialRun.run_id,
      (event) => {
        if (event.type === "node_end") {
          appendStep(event.step);
          upsertSteps(initialRun.run_id, [event.step]);
        }
        if (event.type === "run_completed" || event.type === "run_failed") {
          setStatus(event.type === "run_completed" ? "done" : "error");
          setRunStatus(
            initialRun.run_id,
            event.type === "run_completed" ? "completed" : "failed",
            event.type === "run_completed" ? event.final_answer : null
          );
        }
      },
      () => setStatus("done"),
      (err) => setError(err.message)
    );
    sseRef.current = sub;
    return () => sub.close();
  }, [initialRun.run_id, initialRun.status, isDemo]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying) {
      if (playRef.current) clearTimeout(playRef.current);
      return;
    }
    const steps = activeRun?.steps ?? [];
    const max = steps.length - 1;
    const current = cursorStepIndex === -1 ? max : cursorStepIndex;
    if (current >= max) {
      setPlaying(false);
      return;
    }
    playRef.current = setTimeout(() => {
      stepForward();
    }, 800);
    return () => {
      if (playRef.current) clearTimeout(playRef.current);
    };
  }, [isPlaying, cursorStepIndex, activeRun?.steps, setPlaying, stepForward]);

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        setPlaying(!isPlaying);
      }
      if (e.code === "ArrowRight") stepForward();
      if (e.code === "ArrowLeft") useDebuggerStore.getState().stepBack();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isPlaying, setPlaying, stepForward]);

  return (
    <div className="h-screen flex flex-col bg-zinc-950 overflow-hidden">
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-800 bg-zinc-950 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push("/")}
            className="text-zinc-500 hover:text-zinc-300 text-sm"
          >
            ← Home
          </button>
          <span className="text-zinc-700">|</span>
          <span className="text-sm font-medium text-zinc-200 truncate max-w-sm">
            {initialRun.question}
          </span>
          {isDemo && (
            <span className="px-2 py-0.5 rounded text-xs bg-amber-500/15 text-amber-400 border border-amber-500/30">
              demo
            </span>
          )}
        </div>
        <StreamIndicator />
      </div>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Graph canvas — left 55% */}
        <div className="flex-1 relative border-r border-zinc-800 overflow-hidden">
          <GraphCanvas />
        </div>

        {/* Inspector panel — right 45% */}
        <div className="w-[440px] flex-shrink-0 flex flex-col overflow-hidden">
          <InspectorPanel />
        </div>
      </div>

      {/* Timeline scrubber — bottom */}
      <div className="flex-shrink-0 border-t border-zinc-800 bg-zinc-900">
        <StepTimeline />
      </div>

      {/* Branch modal */}
      {branchPanelOpen && <BranchModal />}
    </div>
  );
}
