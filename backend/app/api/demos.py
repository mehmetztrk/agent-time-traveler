from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.api.schemas import DemoTraceOut
from app.services import demo_service

router = APIRouter(prefix="/api/demos", tags=["demos"])


@router.get("", response_model=list[DemoTraceOut])
async def list_demos():
    """Return all pre-baked demo traces."""
    return demo_service.list_demos()


@router.get("/{demo_id}", response_model=DemoTraceOut)
async def get_demo(demo_id: str):
    """Return a single demo trace by ID."""
    demo = demo_service.get_demo(demo_id)
    if not demo:
        raise HTTPException(status_code=404, detail=f"Demo '{demo_id}' not found")
    return demo
