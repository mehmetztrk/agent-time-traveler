"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDebuggerStore } from "@/store/debuggerStore";
import { branchRun } from "@/lib/api";
import { cn } from "@/lib/utils";

export default function BranchModal() {
  const router = useRouter();
  const {
    activeRun,
    branchFromStepIndex,
    overrideFields,
    isBranching,
    closeBranchPanel,
    setOverrideField,
    removeOverrideField,
    setBranching,
    setLastBranch,
  } = useDebuggerStore();

  const [newField, setNewField] = useState("");
  const [newValue, setNewValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const step =
    branchFromStepIndex !== null
      ? activeRun?.steps[branchFromStepIndex]
      : null;

  const checkpointId = step?.checkpoint_id ?? "";

  const stateFields = step
    ? Object.keys(step.state_snapshot).filter((k) => k !== "steps" && k !== "messages")
    : [];

  function addField() {
    if (!newField.trim()) return;
    setOverrideField(newField.trim(), newValue);
    setNewField("");
    setNewValue("");
  }

  async function handleBranch() {
    if (!activeRun || branchFromStepIndex === null) return;

    const overrides: Record<string, unknown> = {};
    for (const { field, value } of overrideFields) {
      try {
        overrides[field] = JSON.parse(value);
      } catch {
        overrides[field] = value;
      }
    }

    setBranching(true);
    setError(null);
    try {
      const result = await branchRun(activeRun.run_id, {
        checkpoint_id: checkpointId,
        step_index: branchFromStepIndex,
        overrides,
      });
      setLastBranch(result);
      closeBranchPanel();
      router.push(`/runs/${result.new_run_id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Branch failed");
    } finally {
      setBranching(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-zinc-900 border border-zinc-700 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">Branch from Step {branchFromStepIndex}</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {step?.node_name} →{" "}
              {step?.tool_call ? step.tool_call.name : "direct"}
            </p>
          </div>
          <button
            onClick={closeBranchPanel}
            className="text-zinc-500 hover:text-zinc-300 text-xl leading-none"
          >
            ×
          </button>
        </div>

        {/* Checkpoint info */}
        <div className="px-6 py-3 bg-zinc-950/50 border-b border-zinc-800">
          <p className="text-[10px] text-zinc-600 font-mono">
            Checkpoint: {checkpointId || "demo (no checkpoint)"}
          </p>
        </div>

        {/* Overrides */}
        <div className="px-6 py-4">
          <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3">
            State Overrides
          </h3>

          {overrideFields.length > 0 && (
            <div className="space-y-2 mb-4">
              {overrideFields.map(({ field, value }) => (
                <div key={field} className="flex items-center gap-2 p-2 rounded-lg bg-zinc-800 border border-zinc-700">
                  <span className="text-xs font-mono text-indigo-400 min-w-[100px]">{field}</span>
                  <span className="text-xs text-zinc-300 flex-1 truncate font-mono">{value}</span>
                  <button
                    onClick={() => removeOverrideField(field)}
                    className="text-zinc-600 hover:text-rose-400 text-sm transition-colors"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Add override field */}
          <div className="flex gap-2">
            <input
              list="state-fields"
              placeholder="field (e.g. last_tool_result)"
              value={newField}
              onChange={(e) => setNewField(e.target.value)}
              className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
            />
            <datalist id="state-fields">
              {stateFields.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
            <input
              placeholder="JSON value"
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
            />
            <button
              onClick={addField}
              className="px-3 py-2 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 text-xs rounded-lg transition-colors"
            >
              Add
            </button>
          </div>

          {/* Quick overrides from current state */}
          {step?.state_snapshot && (
            <div className="mt-3">
              <p className="text-[10px] text-zinc-600 mb-1">Quick override from current state:</p>
              <div className="flex flex-wrap gap-1">
                {stateFields.slice(0, 6).map((f) => (
                  <button
                    key={f}
                    onClick={() => {
                      const val = JSON.stringify(step.state_snapshot[f]);
                      setNewField(f);
                      setNewValue(val);
                    }}
                    className="px-2 py-0.5 rounded text-[10px] bg-zinc-800 text-zinc-500 hover:text-zinc-300 border border-zinc-700 font-mono transition-colors"
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mx-6 mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-xs text-rose-400">
            {error}
          </div>
        )}

        {/* Actions */}
        <div className="px-6 py-4 border-t border-zinc-800 flex items-center justify-between">
          <p className="text-xs text-zinc-600">
            Will create: <code className="font-mono text-zinc-500">
              {activeRun?.run_id}__branch_N
            </code>
          </p>
          <div className="flex gap-2">
            <button
              onClick={closeBranchPanel}
              className="px-4 py-2 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleBranch}
              disabled={isBranching || !checkpointId}
              className={cn(
                "px-5 py-2 rounded-lg text-xs font-semibold transition-colors",
                !checkpointId
                  ? "bg-zinc-700 text-zinc-500 cursor-not-allowed"
                  : "bg-indigo-600 hover:bg-indigo-500 text-white",
                isBranching && "opacity-60 cursor-wait"
              )}
            >
              {isBranching ? "Branching…" : !checkpointId ? "No checkpoint (demo)" : "Create Branch"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
