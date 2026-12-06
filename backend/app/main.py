"""FastAPI application for ThreadCraft AI: LangGraph agent, pgvector RAG, and PostgreSQL sessions."""

from __future__ import annotations

import uuid
from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from .db import SessionLocal, get_db, init_db
from .graph import agent_graph
from .models import DesignSession
from .rag import retrieve_constraints, seed_constraints


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with SessionLocal() as db:
        seed_constraints(db)
    yield


app = FastAPI(
    title="ThreadCraft AI Backend",
    description="Multimodal apparel design agent powered by LangGraph, PostgreSQL, pgvector RAG, and MCP.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- Schemas -----------------------------------------------------------------


class AgentTurnRequest(BaseModel):
    message: str
    design: dict[str, Any]
    designSummary: str | None = None
    systemPrompt: str | None = None
    history: list[dict[str, Any]] = Field(default_factory=list)
    renders: list[dict[str, str]] = Field(default_factory=list)
    sessionId: str | None = None


class AgentTurnResponse(BaseModel):
    reply: str
    actions: list[dict[str, Any]]
    constraintsUsed: list[dict[str, Any]] = Field(default_factory=list)
    validationErrors: list[str] = Field(default_factory=list)


class SessionCreateRequest(BaseModel):
    id: str | None = None
    title: str = "Untitled Garment"
    design: dict[str, Any]
    messages: list[dict[str, Any]] = Field(default_factory=list)


class SessionUpdateRequest(BaseModel):
    title: str | None = None
    design: dict[str, Any] | None = None
    messages: list[dict[str, Any]] | None = None


class SessionOut(BaseModel):
    id: str
    title: str
    design: dict[str, Any]
    messages: list[dict[str, Any]]
    createdAt: str
    updatedAt: str


def _serialize_session(row: DesignSession) -> SessionOut:
    return SessionOut(
        id=row.id,
        title=row.title,
        design=row.design_json,
        messages=row.messages_json or [],
        createdAt=row.created_at.isoformat(),
        updatedAt=row.updated_at.isoformat(),
    )


# --- Routes ------------------------------------------------------------------


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "threadcraft-backend"}


@app.post("/api/agent/turn", response_model=AgentTurnResponse)
def run_agent_turn(req: AgentTurnRequest) -> AgentTurnResponse:
    result = agent_graph.invoke(
        {
            "session_id": req.sessionId,
            "message": req.message,
            "design": req.design,
            "design_summary": req.designSummary or "",
            "system_prompt": req.systemPrompt or "",
            "history": req.history,
            "renders": req.renders,
            "attempts": 0,
        }
    )
    return AgentTurnResponse(
        reply=result.get("reply", "Updated the design."),
        actions=result.get("actions", []),
        constraintsUsed=result.get("retrieved_constraints", []),
        validationErrors=result.get("validation_errors", []),
    )


@app.get("/api/rag/search")
def rag_search(
    q: str = Query(..., min_length=1),
    k: int = Query(4, ge=1, le=12),
    category: str | None = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return {"query": q, "results": retrieve_constraints(db, q, top_k=k, category=category)}


@app.get("/api/sessions", response_model=list[SessionOut])
def list_sessions(db: Session = Depends(get_db)) -> list[SessionOut]:
    rows = db.scalars(
        select(DesignSession).order_by(desc(DesignSession.updated_at)).limit(50)
    ).all()
    return [_serialize_session(r) for r in rows]


@app.post("/api/sessions", response_model=SessionOut)
def create_session(req: SessionCreateRequest, db: Session = Depends(get_db)) -> SessionOut:
    sid = req.id or f"sess_{uuid.uuid4().hex[:12]}"
    existing = db.get(DesignSession, sid)
    if existing:
        existing.title = req.title
        existing.design_json = req.design
        existing.messages_json = req.messages
        db.commit()
        db.refresh(existing)
        return _serialize_session(existing)

    row = DesignSession(
        id=sid,
        title=req.title,
        design_json=req.design,
        messages_json=req.messages,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_session(row)


@app.get("/api/sessions/{session_id}", response_model=SessionOut)
def get_session(session_id: str, db: Session = Depends(get_db)) -> SessionOut:
    row = db.get(DesignSession, session_id)
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")
    return _serialize_session(row)


@app.put("/api/sessions/{session_id}", response_model=SessionOut)
def update_session(
    session_id: str, req: SessionUpdateRequest, db: Session = Depends(get_db)
) -> SessionOut:
    row = db.get(DesignSession, session_id)
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")
    if req.title is not None:
        row.title = req.title
    if req.design is not None:
        row.design_json = req.design
    if req.messages is not None:
        row.messages_json = req.messages
    db.commit()
    db.refresh(row)
    return _serialize_session(row)


@app.delete("/api/sessions/{session_id}")
def delete_session(session_id: str, db: Session = Depends(get_db)) -> dict[str, bool]:
    row = db.get(DesignSession, session_id)
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")
    db.delete(row)
    db.commit()
    return {"deleted": True}
