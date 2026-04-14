from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from typing import AsyncGenerator

logger = logging.getLogger(__name__)


@asynccontextmanager
async def get_checkpointer(db_path: str) -> AsyncGenerator:
    """
    Yields an AsyncSqliteSaver if langgraph-checkpoint-sqlite is installed,
    otherwise falls back to MemorySaver with a warning.
    """
    try:
        from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver

        # Ensure the directory exists
        os.makedirs(os.path.dirname(os.path.abspath(db_path)), exist_ok=True)

        async with AsyncSqliteSaver.from_conn_string(db_path) as saver:
            logger.info("Using AsyncSqliteSaver at %s", db_path)
            yield saver, "sqlite"

    except ImportError:
        logger.warning(
            "langgraph-checkpoint-sqlite not installed — using MemorySaver "
            "(checkpoints will not persist across restarts)"
        )
        from langgraph.checkpoint.memory import MemorySaver

        yield MemorySaver(), "memory"
