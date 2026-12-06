"""
LangGraph multimodal agent workflow for ThreadCraft AI.

Graph topology:
  retrieve_constraints (pgvector RAG)
        │
        ▼
   plan_actions (multimodal vision LLM: text + garment renders + RAG constraints)
        │
        ▼
  validate_actions (strict 21-tool schema + safe SVG path gate)
        │
        ├──[validation errors & attempts < 2]──▶ plan_actions (self-repair)
        │
        ▼
  persist_session (PostgreSQL JSONB session history)
        │
        ▼
       END
"""

from __future__ import annotations

import json
import re
from typing import Any, TypedDict

import httpx
from langgraph.graph import END, StateGraph

from .config import get_llm_config
from .db import SessionLocal
from .models import DesignSession
from .rag import retrieve_constraints

ALLOWED_ACTION_TYPES = {
    "setGarmentType",
    "setConstruction",
    "addGarmentPart",
    "removeGarmentPart",
    "setGarmentColor",
    "setPanelColor",
    "createColorway",
    "saveColorway",
    "applyColorway",
    "switchView",
    "addText",
    "recolorElement",
    "setFont",
    "setTechnique",
    "moveElement",
    "resizeElement",
    "rotateElement",
    "deleteElement",
    "applyLayout",
    "addPlaceholderGraphic",
    "generateGraphic",
}

_SAFE_SVG_PATH_RE = re.compile(r"^[Mm]\s*[-+.\d\s,MmLlHhVvCcSsQqTtAaZz]+$")


class AgentGraphState(TypedDict, total=False):
    session_id: str | None
    message: str
    design: dict[str, Any]
    design_summary: str
    system_prompt: str
    history: list[dict[str, Any]]
    renders: list[dict[str, str]]
    retrieved_constraints: list[dict[str, Any]]
    reply: str
    actions: list[dict[str, Any]]
    validation_errors: list[str]
    attempts: int


def retrieve_constraints_node(state: AgentGraphState) -> dict[str, Any]:
    """Retrieve the top-K relevant apparel constraints from pgvector."""
    query = f"{state.get('message', '')} {state.get('design_summary', '')}".strip()
    try:
        with SessionLocal() as db:
            constraints = retrieve_constraints(db, query, top_k=4)
    except Exception:
        constraints = []
    return {"retrieved_constraints": constraints}


def plan_actions_node(state: AgentGraphState) -> dict[str, Any]:
    """Invoke the multimodal LLM with garment renders, history, and pgvector RAG constraints."""
    cfg = get_llm_config()
    attempts = int(state.get("attempts", 0)) + 1

    if not cfg:
        return {
            "reply": (
                "No LLM API key configured on the FastAPI backend "
                "(set OPENROUTER_API_KEY or AGENT_API_KEY)."
            ),
            "actions": [],
            "attempts": attempts,
        }

    constraints = state.get("retrieved_constraints") or []
    rag_block = ""
    if constraints:
        lines = [
            f"- [{c['category']}] {c['title']}: {c['content']}"
            for c in constraints
        ]
        rag_block = (
            "\n\n=== RETRIEVED APPAREL DESIGN CONSTRAINTS (pgvector RAG) ===\n"
            + "\n".join(lines)
        )

    retry_note = ""
    prev_errors = state.get("validation_errors") or []
    if prev_errors and attempts > 1:
        retry_note = (
            "\n\nYour previous tool calls had validation errors; fix them and return valid JSON:\n- "
            + "\n- ".join(prev_errors)
        )

    system_prompt = (state.get("system_prompt") or _default_system_prompt()) + rag_block + retry_note

    messages: list[dict[str, Any]] = [{"role": "system", "content": system_prompt}]

    # Forward recent conversation turns (including prior tool calls).
    for turn in (state.get("history") or [])[-10:]:
        role = "assistant" if turn.get("role") == "assistant" else "user"
        text = str(turn.get("text") or "")
        tool_calls = turn.get("toolCalls")
        if role == "assistant" and isinstance(tool_calls, list) and tool_calls:
            text = f"{text}\n[Tool calls: {json.dumps(tool_calls)[:600]}]"
        messages.append({"role": role, "content": text})

    # Build multimodal user turn: text snapshot + rendered garment PNGs.
    design_summary = state.get("design_summary") or json.dumps(state.get("design") or {})
    user_text = f"{design_summary}\n\nUser request: {state.get('message', '')}"
    renders = state.get("renders") or []

    if renders:
        content_parts: list[dict[str, Any]] = [{"type": "text", "text": user_text}]
        for r in renders[:2]:
            data_url = r.get("dataUrl") or r.get("data_url")
            view = r.get("view", "front")
            if isinstance(data_url, str) and data_url.startswith("data:image/"):
                content_parts.append({"type": "text", "text": f"Rendered {view} view:"})
                content_parts.append({"type": "image_url", "image_url": {"url": data_url}})
        messages.append({"role": "user", "content": content_parts})
    else:
        messages.append({"role": "user", "content": user_text})

    headers = {
        "Authorization": f"Bearer {cfg.api_key}",
        "Content-Type": "application/json",
    }
    if cfg.is_openrouter:
        headers["X-Title"] = "ThreadCraft AI"

    resp = httpx.post(
        f"{cfg.base_url}/chat/completions",
        headers=headers,
        json={
            "model": cfg.model,
            "temperature": 0.2,
            "response_format": {"type": "json_object"},
            "messages": messages,
        },
        timeout=45.0,
    )
    resp.raise_for_status()
    raw_content = resp.json()["choices"][0]["message"]["content"]
    parsed = _parse_json_reply(raw_content)

    return {
        "reply": parsed["reply"],
        "actions": parsed["actions"],
        "attempts": attempts,
    }


def validate_actions_node(state: AgentGraphState) -> dict[str, Any]:
    """Validate tool call types and custom SVG path safety before returning to client."""
    valid: list[dict[str, Any]] = []
    errors: list[str] = []

    for idx, action in enumerate(state.get("actions") or []):
        if not isinstance(action, dict):
            errors.append(f"Action #{idx} is not an object.")
            continue
        atype = action.get("type")
        if atype not in ALLOWED_ACTION_TYPES:
            errors.append(f"Action #{idx} has unknown type {atype!r}.")
            continue
        if atype == "addGarmentPart":
            path = action.get("path")
            if not isinstance(path, str) or not _SAFE_SVG_PATH_RE.match(path.strip()):
                errors.append(f"Action #{idx} addGarmentPart has invalid SVG path.")
                continue
        valid.append(action)

    return {"actions": valid, "validation_errors": errors}


def should_retry(state: AgentGraphState) -> str:
    """Retry planning once if validation caught errors and an LLM key is active."""
    if (
        state.get("validation_errors")
        and int(state.get("attempts", 0)) < 2
        and get_llm_config() is not None
    ):
        return "retry"
    return "persist"


def persist_session_node(state: AgentGraphState) -> dict[str, Any]:
    """Persist the latest turn to PostgreSQL if a session_id is attached."""
    session_id = state.get("session_id")
    if not session_id:
        return {}
    try:
        with SessionLocal() as db:
            row = db.get(DesignSession, session_id)
            if row is not None:
                msgs = list(row.messages_json or [])
                msgs.append({"role": "user", "text": state.get("message", "")})
                msgs.append(
                    {
                        "role": "assistant",
                        "text": state.get("reply", ""),
                        "toolCalls": state.get("actions") or [],
                        "constraints": [
                            c["slug"] for c in (state.get("retrieved_constraints") or [])
                        ],
                    }
                )
                row.messages_json = msgs[-100:]
                if state.get("design"):
                    row.design_json = state["design"]
                db.commit()
    except Exception:
        pass
    return {}


def _parse_json_reply(raw: str) -> dict[str, Any]:
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, flags=re.DOTALL)
        if not match:
            return {"reply": text or "Updated the design.", "actions": []}
        data = json.loads(match.group(0))
    reply = str(data.get("reply") or "Updated the design.")
    actions = data.get("actions") if isinstance(data.get("actions"), list) else []
    return {"reply": reply, "actions": actions}


def _default_system_prompt() -> str:
    return (
        "You are ThreadCraft AI, an apparel design agent. Respond with STRICT JSON: "
        '{"reply": "<short sentence>", "actions": [<validated DesignAction>, ...]}.'
    )


def build_agent_graph():
    workflow = StateGraph(AgentGraphState)
    workflow.add_node("retrieve_constraints", retrieve_constraints_node)
    workflow.add_node("plan_actions", plan_actions_node)
    workflow.add_node("validate_actions", validate_actions_node)
    workflow.add_node("persist_session", persist_session_node)

    workflow.set_entry_point("retrieve_constraints")
    workflow.add_edge("retrieve_constraints", "plan_actions")
    workflow.add_edge("plan_actions", "validate_actions")
    workflow.add_conditional_edges(
        "validate_actions",
        should_retry,
        {"retry": "plan_actions", "persist": "persist_session"},
    )
    workflow.add_edge("persist_session", END)
    return workflow.compile()


agent_graph = build_agent_graph()
