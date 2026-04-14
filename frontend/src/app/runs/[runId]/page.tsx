"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { getRun } from "@/lib/api";
import type { RunDetailData } from "@/types/api";
import DebuggerShell from "@/components/debugger/DebuggerShell";

export default function RunPage() {
  const { runId } = useParams<{ runId: string }>();
  const router = useRouter();
  const [run, setRun] = useState<RunDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getRun(runId)
      .then(setRun)
      .catch((e) => {
        setError(e.message);
      });
  }, [runId]);

  if (error) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4 text-zinc-400">
        <p className="text-sm">Run not found: {error}</p>
        <button
          onClick={() => router.push("/")}
          className="text-indigo-400 hover:text-indigo-300 text-sm underline"
        >
          Go home
        </button>
      </div>
    );
  }

  if (!run) {
    return (
      <div className="h-screen flex items-center justify-center text-zinc-500 text-sm">
        Loading run…
      </div>
    );
  }

  return <DebuggerShell initialRun={run} />;
}
