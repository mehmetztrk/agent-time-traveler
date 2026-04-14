import type {
  BranchData,
  BranchPayload,
  CreateRunPayload,
  DemoTrace,
  RunData,
  RunDetailData,
} from "@/types/api";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`API ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

// ── Runs ──────────────────────────────────────────────────────────────────────

export async function createRun(payload: CreateRunPayload): Promise<RunData> {
  return req<RunData>("/api/runs", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function listRuns(): Promise<RunData[]> {
  return req<RunData[]>("/api/runs");
}

export async function getRun(runId: string): Promise<RunDetailData> {
  return req<RunDetailData>(`/api/runs/${runId}`);
}

export async function branchRun(
  runId: string,
  payload: BranchPayload
): Promise<BranchData> {
  return req<BranchData>(`/api/runs/${runId}/branch`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getRunBranches(runId: string): Promise<RunData[]> {
  return req<RunData[]>(`/api/runs/${runId}/branches`);
}

// ── Demos ─────────────────────────────────────────────────────────────────────

export async function listDemos(): Promise<DemoTrace[]> {
  return req<DemoTrace[]>("/api/demos");
}

export async function getDemo(demoId: string): Promise<DemoTrace> {
  return req<DemoTrace>(`/api/demos/${demoId}`);
}
