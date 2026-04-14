import { create } from "zustand";
import { devtools } from "zustand/middleware";
import type { RunData } from "@/types/api";

interface RunState {
  runs: RunData[];
  isLoading: boolean;
  error: string | null;

  setRuns: (runs: RunData[]) => void;
  upsertRun: (run: RunData) => void;
  setLoading: (v: boolean) => void;
  setError: (e: string | null) => void;
}

export const useRunStore = create<RunState>()(
  devtools(
    (set) => ({
      runs: [],
      isLoading: false,
      error: null,

      setRuns: (runs) => set({ runs }),
      upsertRun: (run) =>
        set((state) => {
          const idx = state.runs.findIndex((r) => r.run_id === run.run_id);
          if (idx === -1) return { runs: [run, ...state.runs] };
          const next = [...state.runs];
          next[idx] = run;
          return { runs: next };
        }),
      setLoading: (v) => set({ isLoading: v }),
      setError: (e) => set({ error: e }),
    }),
    { name: "run-store" }
  )
);
