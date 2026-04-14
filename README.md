<div align="center">

# 🕰️ Agent Time Traveler

**Rewind. Branch. Rescue. Repeat.**

A full-stack time-travel debugger for [LangGraph](https://github.com/langchain-ai/langgraph) agents.
Scrub through any execution, branch from any checkpoint, watch alternative paths succeed — live.

[![Python](https://img.shields.io/badge/Python-3.11-3776AB?style=flat-square&logo=python&logoColor=white)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.109-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![LangGraph](https://img.shields.io/badge/LangGraph-0.2.76-FF6B6B?style=flat-square)](https://github.com/langchain-ai/langgraph)
[![Next.js](https://img.shields.io/badge/Next.js-14-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://typescriptlang.org)
[![React Flow](https://img.shields.io/badge/React_Flow-11-FF0072?style=flat-square)](https://reactflow.dev)
[![Ollama](https://img.shields.io/badge/Ollama-local_LLM-black?style=flat-square)](https://ollama.ai)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)

</div>

---

## ✨ What Is This?

Most agent debuggers show you what happened. **Agent Time Traveler shows you what *could* have happened.**

You run an agent, it makes a bad tool call — instead of rerunning from scratch, you **rewind to that exact checkpoint**, override the decision, and watch the corrected branch execute in parallel. The hero moment:

```
Original run:  step 0 → step 1 → step 2 [WRONG DOC] → step 3 [bad answer] ✗
                                    ↓ branch
Fixed run:     step 2 [CORRECT DOC] → step 3 [good answer]               ✓
```

---

## 🎬 Demo

> **Try the pre-baked traces immediately — no Ollama required.**

| Demo | What it shows |
|------|--------------|
| 🔢 **Calculator Error Recovery** | Agent calls `sqrt(-1)`, gets an error, self-corrects. Branch from step 2 to fix the expression. |
| 🔍 **Iterative Web Search** | Multi-step search refinement before retrieving a document. Branch from step 4 to try a different document. |
| 🚨 **The LinkedIn GIF** | Agent looks up the *wrong* document, gives incomplete answer. Branch with the correct doc ID → full answer rescued. |

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         BROWSER  :3000                              │
│                                                                      │
│  ┌──────────────────────┐  ┌─────────────────┐  ┌───────────────┐  │
│  │   React Flow Graph   │  │  Inspector Panel │  │   Timeline    │  │
│  │  (execution tree)    │  │  State · LLM     │  │   Scrubber    │  │
│  │                      │  │  Tool  · Diff    │  │  ◀ ▶ ⏸ →     │  │
│  └──────────────────────┘  └─────────────────┘  └───────────────┘  │
│         ↕ Zustand store            ↕ SSE stream                     │
└─────────────────────────────────────────────────────────────────────┘
                              ↕ HTTP / SSE
┌─────────────────────────────────────────────────────────────────────┐
│                         FASTAPI  :8001                              │
│                                                                      │
│  POST /api/runs          →  Start agent run (background task)       │
│  GET  /api/runs/{id}/stream  →  SSE: live node events              │
│  POST /api/runs/{id}/branch  →  Branch from checkpoint              │
│  GET  /api/demos         →  Pre-baked trace JSON                    │
│                                                                      │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                    LangGraph Agent                          │   │
│  │                                                             │   │
│  │   START → call_llm → route ──→ run_tool ──┐                │   │
│  │                          ↘                 └──→ call_llm   │   │
│  │                           END                               │   │
│  │                                                             │   │
│  │  Tools: web_search · calculator · document_lookup          │   │
│  │         · final_answer                                      │   │
│  │                                                             │   │
│  │  Checkpointer: AsyncSqliteSaver (every node persisted)     │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                              ↕                                       │
│              Ollama (llama3.2:1b / llama3.1:8b)                    │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 🧠 How Time-Travel Branching Works

```python
# 1. Get state at any checkpoint
snapshot = graph.get_state({
    "configurable": {
        "thread_id": "original-run",
        "checkpoint_id": "step-3-checkpoint"
    }
})

# 2. Apply your override
modified = {**snapshot.values, "last_tool_result": "corrected value"}

# 3. Inject onto a new thread
graph.update_state(
    {"configurable": {"thread_id": "original-run__branch_1"}},
    modified,
    as_node="call_llm"
)

# 4. Resume execution — the magic happens here
await graph.astream(None, {"configurable": {"thread_id": "original-run__branch_1"}})
```

Every branch gets its own `thread_id` (`{parent}__branch_{n}`) and its own checkpoint history, so you can branch from branches too.

---

## 🖥️ UI Deep Dive

### Timeline Scrubber

```
◀  ▶  ⏸  →         Step 3 / 7  |  call_llm → web_search  |  712ms

┌──────────────────────────────────────────────────────────────────┐
│ ████ ████ ████ █░░░ ░░░░ ░░░░ ░░░░ │  ← drag anywhere to scrub  │
└──────────────────────────────────────────────────────────────────┘
  LLM  Tool  LLM                      keyboard: Space ← →
  
  [main]  [branch 1]  [branch 2]       ← switch between runs
```

- **Color-coded segments** — indigo = LLM call, amber = tool call, green = END
- **Click anywhere** to jump; drag to scrub
- **Keyboard**: `Space` play/pause · `←` `→` step
- **Branch tracks** appear below the main timeline

### Inspector Panel (4 tabs)

| Tab | Contents |
|-----|----------|
| **State** | Full `AgentState` JSON at the selected step |
| **LLM** | Prompt sent · model reasoning · token count · latency |
| **Tool** | Tool name · arguments · result (red on error) |
| **Diff** | State diff vs. the previous step (green=added, red=removed) |

### React Flow Execution Graph

Each node shows:
- **Glow effect** on the currently active node
- **Execution count** badge (×3 means the LLM was called 3 times)
- **Duration + token count** beneath the label
- **"Branch from here"** button when a node is selected

---

## 🗂️ Project Structure

```
agent-time-traveler/
├── backend/
│   ├── app/
│   │   ├── main.py                    # FastAPI app + lifespan
│   │   ├── core/
│   │   │   ├── config.py              # Pydantic Settings (env vars)
│   │   │   └── checkpointer.py        # AsyncSqliteSaver / MemorySaver factory
│   │   ├── agent/
│   │   │   ├── state.py               # AgentState TypedDict (Annotated reducers)
│   │   │   ├── tools.py               # 4 deterministic demo tools
│   │   │   ├── nodes.py               # call_llm / run_tool / route_node
│   │   │   └── graph.py               # StateGraph wiring
│   │   ├── api/
│   │   │   ├── runs.py                # POST/GET /api/runs, branch endpoint
│   │   │   ├── stream.py              # SSE streaming
│   │   │   └── demos.py               # Pre-baked trace endpoints
│   │   └── services/
│   │       ├── run_service.py          # StreamRegistry + execution loop
│   │       └── branch_service.py       # Time-travel branching logic
│   ├── data/demo_traces/              # 3 pre-baked JSON traces
│   └── requirements.txt
│
└── frontend/
    └── src/
        ├── app/                        # Next.js App Router pages
        ├── components/debugger/
        │   ├── DebuggerShell.tsx       # Main layout + SSE + keyboard shortcuts
        │   ├── GraphCanvas.tsx         # React Flow execution graph
        │   ├── StepTimeline.tsx        # Scrubber + playback controls
        │   ├── InspectorPanel.tsx      # 4-tab inspector
        │   └── BranchModal.tsx         # Override UI + branch trigger
        ├── store/
        │   ├── debuggerStore.ts        # Zustand: cursor, branch, playback
        │   └── streamStore.ts          # Zustand: live SSE state
        └── types/
            ├── api.ts                  # RunData, StepData, BranchData
            └── flow.ts                 # React Flow node/edge types
```

---

## 🚀 Quick Start

### Prerequisites

- Python 3.11+
- Node.js 20+
- [Ollama](https://ollama.ai) running locally

```bash
# Pull a model (1b is fast, 8b gives better reasoning)
ollama pull llama3.2:1b        # fast, works on any machine
# or
ollama pull llama3.1:8b        # better quality
```

### 1. Backend

```bash
cd backend

# Install dependencies
pip install -r requirements.txt

# Configure
cp .env.example .env
# Edit .env — set OLLAMA_MODEL=llama3.2:1b (or your preferred model)

# Run
uvicorn app.main:app --reload --port 8001
```

```
INFO: Graph compiled with checkpointer: sqlite
INFO: Application startup complete.
INFO: Uvicorn running on http://127.0.0.1:8001
```

### 2. Frontend

```bash
cd frontend

npm install

# Configure
echo "NEXT_PUBLIC_API_URL=http://localhost:8001" > .env.local

npm run dev
```

Open **http://localhost:3000** 🎉

> **No Ollama?** Click a demo trace on the landing page — the full debugger UI works with pre-baked data.

---

## ⚙️ Configuration

### Backend `.env`

| Variable | Default | Description |
|----------|---------|-------------|
| `OLLAMA_MODEL` | `llama3.1:8b` | Any Ollama model name |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama API URL |
| `CHECKPOINTER_DB_PATH` | `./data/checkpoints.db` | SQLite checkpoint storage |
| `MAX_AGENT_ITERATIONS` | `10` | ReAct loop limit |
| `LANGFUSE_ENABLED` | `false` | Set `true` + add keys to enable tracing |
| `CORS_ORIGINS` | `http://localhost:3000` | Allowed frontend origins |

### Frontend `.env.local`

| Variable | Default | Description |
|----------|---------|-------------|
| `NEXT_PUBLIC_API_URL` | `http://localhost:8001` | Backend URL |

---

## 🔌 API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Liveness + LangGraph version + checkpointer type |
| `POST` | `/api/runs` | Start a new agent run (returns immediately, streams via SSE) |
| `GET` | `/api/runs` | List all runs + branches |
| `GET` | `/api/runs/{id}` | Full run with all steps + state snapshots |
| `GET` | `/api/runs/{id}/stream` | **SSE** — live `node_end`, `run_completed` events |
| `POST` | `/api/runs/{id}/branch` | Branch from a checkpoint with state overrides |
| `GET` | `/api/runs/{id}/branches` | List all branches of a run |
| `GET` | `/api/demos` | Pre-baked demo traces |
| `GET` | `/api/demos/{id}` | Single demo trace |

### SSE Event Format

```jsonc
// Emitted after each node completes
event: node_end
data: {
  "run_id": "abc123",
  "step": {
    "step_index": 2,
    "node_name": "call_llm",
    "tool_call": { "name": "web_search", "args": { "query": "python asyncio" } },
    "duration_ms": 847,
    "token_usage": { "prompt_tokens": 412, "completion_tokens": 89, "total_tokens": 501 }
  }
}

// Emitted when agent finishes
event: run_completed
data: { "run_id": "abc123", "final_answer": "...", "total_steps": 5 }
```

### Branch Request

```bash
curl -X POST http://localhost:8001/api/runs/{run_id}/branch \
  -H "Content-Type: application/json" \
  -d '{
    "checkpoint_id": "the-checkpoint-id-from-step",
    "step_index": 3,
    "overrides": {
      "last_tool_result": "corrected document content here"
    }
  }'
```

---

## 🛠️ Tech Stack

### Backend
| Package | Version | Role |
|---------|---------|------|
| [FastAPI](https://fastapi.tiangolo.com) | 0.109 | REST API + SSE |
| [LangGraph](https://github.com/langchain-ai/langgraph) | 0.2.76 | Agent orchestration + checkpointing |
| [langchain-ollama](https://github.com/langchain-ai/langchain) | 0.2 | Ollama LLM client |
| [sse-starlette](https://github.com/sysid/sse-starlette) | 2.4 | Server-Sent Events |
| [aiosqlite](https://github.com/omnilib/aiosqlite) | 0.20 | Async SQLite for checkpoints |
| [pydantic-settings](https://docs.pydantic.dev/latest/concepts/pydantic_settings/) | 2.1 | Config from env vars |

### Frontend
| Package | Version | Role |
|---------|---------|------|
| [Next.js](https://nextjs.org) | 14.2 | React framework (App Router) |
| [React Flow](https://reactflow.dev) | 11 | Execution graph visualization |
| [Zustand](https://zustand-demo.pmnd.rs) | 4.5 | Client state (timeline, branches) |
| [eventsource-parser](https://github.com/rexxars/eventsource-parser) | 1.1 | SSE parsing |
| [Tailwind CSS](https://tailwindcss.com) | 3.4 | Styling |
| [diff](https://github.com/kpdecker/jsdiff) | 5.2 | State diff computation |

---

## 🧪 Running Tests

```bash
cd backend
pip install pytest pytest-asyncio
pytest tests/ -v
```

```
tests/test_tools.py::test_calculator_basic         PASSED
tests/test_tools.py::test_calculator_sqrt          PASSED
tests/test_tools.py::test_calculator_division_by_zero PASSED
tests/test_tools.py::test_web_search_python        PASSED
tests/test_tools.py::test_document_lookup_known    PASSED
tests/test_tools.py::test_document_lookup_unknown  PASSED
```

---

## 🗺️ Roadmap

- [ ] Langfuse integration (tracing + cost tracking)
- [ ] Side-by-side branch comparison view
- [ ] Export/import full traces as JSON
- [ ] Support for custom agent graphs (plug in your own)
- [ ] Token cost estimation per branch
- [ ] Docker Compose for one-command startup

---

## 📄 License

MIT — see [LICENSE](LICENSE)

---

<div align="center">

Built with ❤️ using LangGraph · Ollama · FastAPI · Next.js · React Flow

**[⭐ Star this repo](https://github.com/mehmetztrk/agent-time-traveler)** if it helped you debug a runaway agent!

</div>
