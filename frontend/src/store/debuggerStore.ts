import { create } from "zustand";
import { devtools, subscribeWithSelector } from "zustand/middleware";
import type { BranchData, RunDetailData, StepData } from "@/types/api";

interface OverrideField {
  field: string;
  value: string; // JSON string
}

interface DebuggerState {
  // Active run
  activeRunId: string | null;
  activeRun: RunDetailData | null;

  // Branch tree — all runs in the lineage chain (root first)
  branchTree: RunDetailData[];

  // Timeline cursor
  cursorStepIndex: number; // -1 = latest
  isPlaying: boolean;
  playbackSpeed: number; // ms between auto-advance steps

  // Selected node (React Flow)
  selectedNodeId: string | null;

  // Branch panel
  branchPanelOpen: boolean;
  branchFromStepIndex: number | null;
  overrideFields: OverrideField[];
  isBranching: boolean;
  lastBranch: BranchData | null;

  // Compare mode
  compareRunId: string | null;

  // Actions
  setActiveRun: (run: RunDetailData) => void;
  upsertSteps: (runId: string, steps: StepData[]) => void;
  setRunStatus: (runId: string, status: string, finalAnswer?: string | null) => void;
  appendBranchToTree: (run: RunDetailData) => void;

  setCursor: (stepIndex: number) => void;
  setPlaying: (v: boolean) => void;
  stepForward: () => void;
  stepBack: () => void;

  selectNode: (nodeId: string | null) => void;

  openBranchPanel: (stepIndex: number) => void;
  closeBranchPanel: () => void;
  setOverrideField: (field: string, value: string) => void;
  removeOverrideField: (field: string) => void;
  clearOverrides: () => void;
  setBranching: (v: boolean) => void;
  setLastBranch: (b: BranchData) => void;

  setCompareRunId: (id: string | null) => void;

  reset: () => void;
}

const initialState = {
  activeRunId: null,
  activeRun: null,
  branchTree: [],
  cursorStepIndex: -1,
  isPlaying: false,
  playbackSpeed: 800,
  selectedNodeId: null,
  branchPanelOpen: false,
  branchFromStepIndex: null,
  overrideFields: [],
  isBranching: false,
  lastBranch: null,
  compareRunId: null,
};

export const useDebuggerStore = create<DebuggerState>()(
  devtools(
    subscribeWithSelector((set, get) => ({
      ...initialState,

      setActiveRun: (run) =>
        set({
          activeRunId: run.run_id,
          activeRun: run,
          cursorStepIndex: run.steps.length > 0 ? run.steps.length - 1 : -1,
          branchTree: [run],
        }),

      upsertSteps: (runId, steps) =>
        set((state) => {
          if (!state.activeRun || state.activeRun.run_id !== runId) return {};
          const existing = state.activeRun.steps;
          const existingIndices = new Set(existing.map((s) => s.step_index));
          const newSteps = steps.filter((s) => !existingIndices.has(s.step_index));
          const merged = [...existing, ...newSteps].sort(
            (a, b) => a.step_index - b.step_index
          );
          return {
            activeRun: { ...state.activeRun, steps: merged },
            cursorStepIndex: merged.length - 1,
          };
        }),

      setRunStatus: (runId, status, finalAnswer) =>
        set((state) => {
          if (!state.activeRun || state.activeRun.run_id !== runId) return {};
          return {
            activeRun: {
              ...state.activeRun,
              status: status as RunDetailData["status"],
              final_answer: finalAnswer ?? state.activeRun.final_answer,
            },
          };
        }),

      appendBranchToTree: (run) =>
        set((state) => {
          const exists = state.branchTree.some((r) => r.run_id === run.run_id);
          return exists
            ? {}
            : { branchTree: [...state.branchTree, run] };
        }),

      setCursor: (stepIndex) => set({ cursorStepIndex: stepIndex, isPlaying: false }),

      setPlaying: (v) => set({ isPlaying: v }),

      stepForward: () =>
        set((state) => {
          const steps = state.activeRun?.steps ?? [];
          const max = steps.length - 1;
          const next =
            state.cursorStepIndex === -1
              ? 0
              : Math.min(state.cursorStepIndex + 1, max);
          return { cursorStepIndex: next, isPlaying: false };
        }),

      stepBack: () =>
        set((state) => {
          const prev = Math.max(0, (state.cursorStepIndex === -1 ? 0 : state.cursorStepIndex) - 1);
          return { cursorStepIndex: prev, isPlaying: false };
        }),

      selectNode: (nodeId) => set({ selectedNodeId: nodeId }),

      openBranchPanel: (stepIndex) =>
        set({ branchPanelOpen: true, branchFromStepIndex: stepIndex }),

      closeBranchPanel: () =>
        set({ branchPanelOpen: false, overrideFields: [] }),

      setOverrideField: (field, value) =>
        set((state) => {
          const existing = state.overrideFields.filter((f) => f.field !== field);
          return { overrideFields: [...existing, { field, value }] };
        }),

      removeOverrideField: (field) =>
        set((state) => ({
          overrideFields: state.overrideFields.filter((f) => f.field !== field),
        })),

      clearOverrides: () => set({ overrideFields: [] }),

      setBranching: (v) => set({ isBranching: v }),

      setLastBranch: (b) => set({ lastBranch: b }),

      setCompareRunId: (id) => set({ compareRunId: id }),

      reset: () => set(initialState),
    })),
    { name: "debugger-store" }
  )
);

// ── Derived selectors ─────────────────────────────────────────────────────────

export function useCursorStep(): StepData | null {
  return useDebuggerStore((s) => {
    const steps = s.activeRun?.steps ?? [];
    if (steps.length === 0) return null;
    const idx = s.cursorStepIndex === -1 ? steps.length - 1 : s.cursorStepIndex;
    return steps[idx] ?? null;
  });
}
