"""
Model Context Protocol (MCP) server exposing ThreadCraft AI garment design tools.

Any MCP-compatible agent client (OpenCode, Claude Desktop, Cursor, Antigravity)
can connect via stdio (`python -m app.mcp_server`) to inspect and mutate
PostgreSQL-backed garment sessions and query the pgvector design-constraints RAG.
"""

from __future__ import annotations

import re
import uuid
from typing import Any

from mcp.server.fastmcp import FastMCP
from sqlalchemy import desc, select

from .db import SessionLocal, init_db
from .models import DesignSession
from .rag import retrieve_constraints, seed_constraints

mcp = FastMCP("threadcraft-ai")

_SAFE_SVG_PATH_RE = re.compile(r"^[Mm]\s*[-+.\d\s,MmLlHhVvCcSsQqTtAaZz]+$")


def _ensure_ready() -> None:
    init_db()
    with SessionLocal() as db:
        seed_constraints(db)


@mcp.tool()
def list_sessions(limit: int = 20) -> list[dict[str, Any]]:
    """List saved garment design sessions stored in PostgreSQL."""
    with SessionLocal() as db:
        rows = db.scalars(
            select(DesignSession).order_by(desc(DesignSession.updated_at)).limit(limit)
        ).all()
        return [
            {
                "id": r.id,
                "title": r.title,
                "garment": (r.design_json or {}).get("garment", "hoodie"),
                "updatedAt": r.updated_at.isoformat(),
            }
            for r in rows
        ]


@mcp.tool()
def get_session(session_id: str) -> dict[str, Any]:
    """Fetch the full DesignState JSON and chat history for a session."""
    with SessionLocal() as db:
        row = db.get(DesignSession, session_id)
        if not row:
            return {"error": f"Session {session_id!r} not found"}
        return {
            "id": row.id,
            "title": row.title,
            "design": row.design_json,
            "messages": row.messages_json or [],
        }


@mcp.tool()
def create_session(
    title: str = "New Garment",
    garment: str = "hoodie",
    body_color: str = "#111111",
) -> dict[str, Any]:
    """Create a new persisted garment design session in PostgreSQL."""
    sid = f"sess_{uuid.uuid4().hex[:12]}"
    design = {
        "garment": garment,
        "view": "front",
        "garmentColor": body_color,
        "panelColors": {},
        "colorways": [],
        "elements": [],
    }
    with SessionLocal() as db:
        row = DesignSession(id=sid, title=title, design_json=design, messages_json=[])
        db.add(row)
        db.commit()
    return {"id": sid, "title": title, "design": design}


@mcp.tool()
def set_garment_construction(
    session_id: str,
    fit: str | None = None,
    sleeves: str | None = None,
    sleeve_cut: str | None = None,
    collar: str | None = None,
    closure: str | None = None,
    pocket: str | None = None,
    hem: str | None = None,
    cuffs: str | None = None,
    yoke: str | None = None,
    stitching_style: str | None = None,
    stitching_color: str | None = None,
    trim_style: str | None = None,
    trim_color: str | None = None,
    hardware_color: str | None = None,
) -> dict[str, Any]:
    """Update parametric construction fields on a persisted garment session."""
    with SessionLocal() as db:
        row = db.get(DesignSession, session_id)
        if not row:
            return {"error": f"Session {session_id!r} not found"}
        design = dict(row.design_json or {})
        construction = dict(design.get("construction") or {})

        updates = {
            "fit": fit,
            "sleeves": sleeves,
            "sleeveCut": sleeve_cut,
            "collar": collar,
            "closure": closure,
            "pocket": pocket,
            "hem": hem,
            "cuffs": cuffs,
            "yoke": yoke,
            "hardwareColor": hardware_color,
        }
        for key, val in updates.items():
            if val is not None:
                construction[key] = val

        if stitching_style or stitching_color:
            st = dict(construction.get("stitching") or {})
            if stitching_style:
                st["style"] = stitching_style
            if stitching_color:
                st["color"] = stitching_color
            construction["stitching"] = st

        if trim_style or trim_color:
            tr = dict(construction.get("trim") or {})
            if trim_style:
                tr["style"] = trim_style
            if trim_color:
                tr["color"] = trim_color
            construction["trim"] = tr

        design["construction"] = construction
        row.design_json = design
        db.commit()
        return {"id": row.id, "construction": construction}


@mcp.tool()
def set_panel_color(session_id: str, panel: str, color: str) -> dict[str, Any]:
    """Recolor a garment panel (body, sleeves, cuffs, hood, collar, yoke, placket, waistband, pocket, drawstrings)."""
    with SessionLocal() as db:
        row = db.get(DesignSession, session_id)
        if not row:
            return {"error": f"Session {session_id!r} not found"}
        design = dict(row.design_json or {})
        if panel == "body":
            design["garmentColor"] = color
        else:
            panels = dict(design.get("panelColors") or {})
            if color.lower() in {"body", "reset", "none"}:
                panels.pop(panel, None)
            else:
                panels[panel] = color
            design["panelColors"] = panels
        row.design_json = design
        db.commit()
        return {"id": row.id, "garmentColor": design.get("garmentColor"), "panelColors": design.get("panelColors")}


@mcp.tool()
def create_colorway(
    session_id: str,
    name: str,
    body: str,
    panels: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Define, save, and apply a complete named colorway on a session."""
    with SessionLocal() as db:
        row = db.get(DesignSession, session_id)
        if not row:
            return {"error": f"Session {session_id!r} not found"}
        design = dict(row.design_json or {})
        panel_map = dict(panels or {})
        cw = {
            "id": f"cw_{uuid.uuid4().hex[:8]}",
            "name": name,
            "garmentColor": body,
            "panelColors": panel_map,
        }
        colorways = [c for c in (design.get("colorways") or []) if c.get("name", "").lower() != name.lower()]
        colorways.append(cw)
        design["garmentColor"] = body
        design["panelColors"] = panel_map
        design["colorways"] = colorways
        row.design_json = design
        db.commit()
        return {"id": row.id, "colorway": cw}


@mcp.tool()
def add_garment_part(
    session_id: str,
    name: str,
    kind: str,
    path: str,
    color: str = "#e5e5e5",
    view: str = "front",
    clip_to: str = "torso",
    stroke_width: float | None = None,
    dashed: bool = False,
) -> dict[str, Any]:
    """Add a custom clipped SVG cut-and-sew panel, trim, or stitch path ('garment code') to a session."""
    if kind not in {"panel", "stitch", "trim"}:
        return {"error": "kind must be 'panel', 'stitch', or 'trim'"}
    if not _SAFE_SVG_PATH_RE.match(path.strip()):
        return {"error": "Invalid SVG path string (must start with M and contain only path commands/numbers)"}

    with SessionLocal() as db:
        row = db.get(DesignSession, session_id)
        if not row:
            return {"error": f"Session {session_id!r} not found"}
        design = dict(row.design_json or {})
        construction = dict(design.get("construction") or {})
        parts = list(construction.get("customParts") or [])
        part: dict[str, Any] = {
            "id": f"part_{uuid.uuid4().hex[:8]}",
            "name": name,
            "kind": kind,
            "view": view,
            "clipTo": clip_to,
            "path": path.strip(),
            "color": color,
            "dashed": dashed,
        }
        if stroke_width is not None:
            part["strokeWidth"] = max(1.0, min(16.0, float(stroke_width)))
        parts.append(part)
        construction["customParts"] = parts
        design["construction"] = construction
        row.design_json = design
        db.commit()
        return {"id": row.id, "part": part}


@mcp.tool()
def search_design_constraints(
    query: str,
    top_k: int = 4,
    category: str | None = None,
) -> list[dict[str, Any]]:
    """Query the pgvector RAG knowledge base for apparel design rules and construction recipes."""
    with SessionLocal() as db:
        return retrieve_constraints(db, query, top_k=top_k, category=category)


if __name__ == "__main__":
    _ensure_ready()
    mcp.run()
