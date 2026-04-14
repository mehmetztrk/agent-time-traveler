import { create } from "zustand";
import { devtools } from "zustand/middleware";
import type { StepData } from "@/types/api";

type StreamStatus = "idle" | "connecting" | "streaming" | "done" | "error";

interface StreamState {
  status: StreamStatus;
  runId: string | null;
  liveSteps: StepData[];
  currentNodeName: string | null;
  errorMessage: string | null;

  startStream: (runId: string) => void;
  appendStep: (step: StepData) => void;
  setCurrentNode: (name: string | null) => void;
  setStatus: (s: StreamStatus) => void;
  setError: (msg: string) => void;
  reset: () => void;
}

export const useStreamStore = create<StreamState>()(
  devtools(
    (set) => ({
      status: "idle",
      runId: null,
      liveSteps: [],
      currentNodeName: null,
      errorMessage: null,

      startStream: (runId) =>
        set({ runId, status: "connecting", liveSteps: [], errorMessage: null }),

      appendStep: (step) =>
        set((state) => ({
          liveSteps: [...state.liveSteps, step],
          status: "streaming",
          currentNodeName: step.node_name,
        })),

      setCurrentNode: (name) => set({ currentNodeName: name }),

      setStatus: (s) => set({ status: s }),

      setError: (msg) => set({ status: "error", errorMessage: msg }),

      reset: () =>
        set({
          status: "idle",
          runId: null,
          liveSteps: [],
          currentNodeName: null,
          errorMessage: null,
        }),
    }),
    { name: "stream-store" }
  )
);
