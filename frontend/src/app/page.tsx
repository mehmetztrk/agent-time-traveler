"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { listDemos, createRun } from "@/lib/api";
import type { DemoTrace } from "@/types/api";
import { formatDuration } from "@/lib/utils";

export default function Home() {
  const router = useRouter();
  const [demos, setDemos] = useState<DemoTrace[]>([]);
  const [question, setQuestion] = useState("");
  const [starting, setStarting] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState<string | null>(null);

  useEffect(() => {
    listDemos().then(setDemos).catch(console.error);
  }, []);

  async function handleStart() {
    if (!question.trim()) return;
    setStarting(true);
    try {
      const run = await createRun({ question: question.trim() });
      router.push(`/runs/${run.run_id}`);
    } catch (e) {
      console.error(e);
      setStarting(false);
    }
  }

  async function handleLoadDemo(demo: DemoTrace) {
    setLoadingDemo(demo.demo_id);
    // Navigate to a virtual demo run page
    router.push(`/demos/${demo.demo_id}`);
  }

  const totalSteps = demos.reduce((s, d) => s + d.steps.length, 0);
  const totalMs = demos.reduce((s, d) => s + d.steps.reduce((a, st) => a + (st.duration_ms ?? 0), 0), 0);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Hero */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-24 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 text-xs font-medium mb-6">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
          LangGraph + Ollama + React Flow
        </div>

        <h1 className="text-5xl font-bold tracking-tight text-white mb-4">
          Agent Time Traveler
        </h1>
        <p className="text-zinc-400 text-lg max-w-xl mb-12">
          Rewind any agent execution. Branch from any checkpoint. Watch
          alternative paths unfold in real time.
        </p>

        {/* Run form */}
        <div className="w-full max-w-2xl bg-zinc-900 rounded-2xl border border-zinc-800 p-6 mb-12 text-left">
          <label className="block text-sm font-medium text-zinc-300 mb-2">
            Ask the agent
          </label>
          <textarea
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500"
            rows={3}
            placeholder="e.g. How do I use asyncio in Python? What is 2^32?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleStart();
            }}
          />
          <div className="flex items-center justify-between mt-4">
            <span className="text-xs text-zinc-500">
              Ctrl+Enter to run
            </span>
            <button
              onClick={handleStart}
              disabled={!question.trim() || starting}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-sm font-medium rounded-lg transition-colors"
            >
              {starting ? "Starting…" : "Run Agent"}
            </button>
          </div>
        </div>

        {/* Demo traces */}
        {demos.length > 0 && (
          <div className="w-full max-w-2xl">
            <h2 className="text-sm font-medium text-zinc-400 mb-4 text-left uppercase tracking-wider">
              Demo Traces
            </h2>
            <div className="grid gap-3">
              {demos.map((demo) => {
                const totalDemoMs = demo.steps.reduce(
                  (s, st) => s + (st.duration_ms ?? 0),
                  0
                );
                const hasError = demo.steps.some(
                  (s) => s.tool_result?.startsWith("Error:")
                );
                return (
                  <button
                    key={demo.demo_id}
                    onClick={() => handleLoadDemo(demo)}
                    disabled={loadingDemo === demo.demo_id}
                    className="flex items-start gap-4 p-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 rounded-xl text-left transition-all group"
                  >
                    <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-zinc-800 group-hover:bg-zinc-700 flex items-center justify-center text-lg">
                      {hasError ? "⚡" : demo.demo_id.includes("search") ? "🔍" : "📄"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-zinc-100 text-sm">{demo.title}</span>
                        {hasError && (
                          <span className="px-1.5 py-0.5 rounded text-xs bg-rose-500/15 text-rose-400 border border-rose-500/30">
                            error rescued
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 line-clamp-2">{demo.description}</p>
                      <div className="flex items-center gap-3 mt-2 text-xs text-zinc-600">
                        <span>{demo.steps.length} steps</span>
                        <span>{formatDuration(totalDemoMs)} total</span>
                      </div>
                    </div>
                    <span className="text-zinc-600 group-hover:text-zinc-400 mt-1 text-sm">→</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <footer className="text-center py-6 text-xs text-zinc-700 border-t border-zinc-900">
        Agent Time Traveler · LangGraph · Ollama · React Flow
      </footer>
    </div>
  );
}
