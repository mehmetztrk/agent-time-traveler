from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from importlib.metadata import version as pkg_version

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import demos, runs, stream
from app.api.schemas import HealthOut
from app.core.checkpointer import get_checkpointer
from app.core.config import get_settings

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s — %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    logger.info("Starting Agent Time Traveler — model: %s", settings.ollama_model)

    async with get_checkpointer(settings.checkpointer_db_path) as (saver, saver_type):
        from app.agent.graph import build_agent_graph

        app.state.graph = build_agent_graph(saver)
        app.state.checkpointer_type = saver_type
        logger.info("Graph compiled with checkpointer: %s", saver_type)
        yield

    logger.info("Shutdown complete")


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="Agent Time Traveler",
        description="Time-travel debugger for LangGraph agents",
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(runs.router)
    app.include_router(stream.router)
    app.include_router(demos.router)

    @app.get("/health", response_model=HealthOut, tags=["health"])
    async def health():
        return HealthOut(
            langgraph_version=pkg_version("langgraph"),
            checkpointer=getattr(app.state, "checkpointer_type", "unknown"),
        )

    return app


app = create_app()
