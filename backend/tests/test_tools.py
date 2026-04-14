"""Smoke tests for deterministic tools — no LLM calls, no network."""

import pytest
from app.agent.tools import calculator, document_lookup, web_search


@pytest.mark.asyncio
async def test_calculator_basic():
    result = await calculator.ainvoke({"expression": "2 + 2"})
    assert "4" in result


@pytest.mark.asyncio
async def test_calculator_sqrt():
    result = await calculator.ainvoke({"expression": "sqrt(16)"})
    assert "4" in result


@pytest.mark.asyncio
async def test_calculator_division_by_zero():
    result = await calculator.ainvoke({"expression": "1 / 0"})
    assert "Error" in result


@pytest.mark.asyncio
async def test_web_search_python():
    result = await web_search.ainvoke({"query": "python asyncio tutorial"})
    assert "asyncio" in result.lower()


@pytest.mark.asyncio
async def test_document_lookup_known():
    result = await document_lookup.ainvoke({"doc_id": "doc_async_001"})
    assert "asyncio" in result.lower()


@pytest.mark.asyncio
async def test_document_lookup_unknown():
    result = await document_lookup.ainvoke({"doc_id": "nonexistent_doc"})
    assert "not found" in result.lower()
