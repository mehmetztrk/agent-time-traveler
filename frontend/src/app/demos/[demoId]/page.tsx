"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { getDemo } from "@/lib/api";
import type { DemoTrace, RunDetailData } from "@/types/api";
import DebuggerShell from "@/components/debugger/DebuggerShell";

export default function DemoPage() {
  const { demoId } = useParams<{ demoId: string }>();
  const router = useRouter();
  const [run, setRun] = useState<RunDetailData | null>(null);

  useEffect(() => {
    getDemo(demoId)
      .then((demo: DemoTrace) => {
        // Convert demo trace to RunDetailData shape for DebuggerShell
        const fakeRun: RunDetailData = {
          run_id: `demo-${demo.demo_id}`,
          status: "completed",
          question: demo.question,
          created_at: demo.created_at,
          completed_at: demo.created_at,
          step_count: demo.steps.length,
          parent_run_id: null,
          branch_depth: 0,
          final_answer:
            demo.steps[demo.steps.length - 1]?.tool_call?.args?.answer as string ?? null,
          steps: demo.steps,
        };
        setRun(fakeRun);
      })
      .catch(() => router.push("/"));
  }, [demoId, router]);

  if (!run) {
    return (
      <div className="h-screen flex items-center justify-center text-zinc-500 text-sm">
        Loading demo…
      </div>
    );
  }

  return <DebuggerShell initialRun={run} isDemo />;
}
