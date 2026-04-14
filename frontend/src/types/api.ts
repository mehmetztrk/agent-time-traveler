export type RunStatus = "running" | "completed" | "failed" | "branched";

export interface TokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface StepData {
  step_index: number;
  node_name: string;
  timestamp: string;
  state_snapshot: Record<string, unknown>;
  llm_prompt: string | null;
  llm_reasoning: string | null;
  tool_call: ToolCall | null;
  tool_result: string | null;
  duration_ms: number | null;
  token_usage: TokenUsage | null;
  checkpoint_id: string;
  next_nodes: string[];
}

export interface RunData {
  run_id: string;
  status: RunStatus;
  question: string;
  created_at: string;
  completed_at: string | null;
  step_count: number;
  parent_run_id: string | null;
  branch_depth: number;
  final_answer: string | null;
}

export interface RunDetailData extends RunData {
  steps: StepData[];
}

export interface BranchData {
  new_run_id: string;
  parent_run_id: string;
  branched_from_checkpoint: string;
  branched_from_step: number;
  status: RunStatus;
}

export interface DemoTrace {
  demo_id: string;
  title: string;
  description: string;
  question: string;
  steps: StepData[];
  created_at: string;
}

// ── API Request shapes ────────────────────────────────────────────────────────

export interface CreateRunPayload {
  question: string;
  thread_id?: string;
}

export interface BranchPayload {
  checkpoint_id: string;
  step_index: number;
  overrides: Record<string, unknown>;
}

// ── SSE event payloads ────────────────────────────────────────────────────────

export type SSEEventType =
  | "run_started"
  | "node_end"
  | "run_completed"
  | "run_failed";

export interface SSERunStarted {
  type: "run_started";
  run_id: string;
  question: string;
  timestamp: string;
}

export interface SSENodeEnd {
  type: "node_end";
  run_id: string;
  step: StepData;
}

export interface SSERunCompleted {
  type: "run_completed";
  run_id: string;
  status: "completed";
  final_answer: string | null;
  total_steps: number;
  timestamp: string;
}

export interface SSERunFailed {
  type: "run_failed";
  run_id: string;
  status: "failed";
  error: string;
  timestamp: string;
}

export type SSEEvent = SSERunStarted | SSENodeEnd | SSERunCompleted | SSERunFailed;
