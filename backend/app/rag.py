"""pgvector RAG store for apparel design constraints and construction recipes."""

from __future__ import annotations

import hashlib
import math
import re
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_embedding_config
from .models import EMBEDDING_DIM, DesignConstraint
from .seed_constraints import SEED_CONSTRAINTS

_TOKEN_RE = re.compile(r"[a-z0-9]+")


def _local_hash_embedding(text: str, dim: int = EMBEDDING_DIM) -> list[float]:
    """
    Deterministic L2-normalized bag-of-ngrams hash embedding (384-d).
    Guarantees pgvector cosine search works reliably even offline without an
    external embedding key.
    """
    vec = [0.0] * dim
    tokens = _TOKEN_RE.findall(text.lower())
    features: list[str] = list(tokens)
    for i in range(len(tokens) - 1):
        features.append(f"{tokens[i]}_{tokens[i + 1]}")
    for tok in tokens:
        if len(tok) >= 4:
            for j in range(len(tok) - 2):
                features.append(f"g:{tok[j:j + 3]}")

    for feat in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        idx = int.from_bytes(digest[:4], "little") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign

    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


def embed_text(text: str) -> list[float]:
    """Compute a 384-dim embedding using an OpenAI-compatible API if configured, else deterministic local."""
    cfg = get_embedding_config()
    if cfg:
        try:
            resp = httpx.post(
                f"{cfg.base_url}/embeddings",
                headers={
                    "Authorization": f"Bearer {cfg.api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": cfg.model,
                    "input": text[:4000],
                    "dimensions": EMBEDDING_DIM,
                },
                timeout=10.0,
            )
            if resp.is_success:
                data = resp.json()
                emb = data["data"][0]["embedding"]
                if isinstance(emb, list) and len(emb) == EMBEDDING_DIM:
                    return [float(x) for x in emb]
        except Exception:
            pass
    return _local_hash_embedding(text)


def seed_constraints(db: Session) -> int:
    """Idempotently seed the pgvector design_constraints table."""
    existing = set(db.scalars(select(DesignConstraint.slug)).all())
    added = 0
    for doc in SEED_CONSTRAINTS:
        if doc.slug in existing:
            continue
        vec = embed_text(f"{doc.category} {doc.title} {doc.content}")
        db.add(
            DesignConstraint(
                slug=doc.slug,
                category=doc.category,
                title=doc.title,
                content=doc.content,
                embedding=vec,
            )
        )
        added += 1
    if added:
        db.commit()
    return added


def retrieve_constraints(
    db: Session,
    query: str,
    top_k: int = 4,
    category: str | None = None,
) -> list[dict[str, Any]]:
    """Retrieve the top-K apparel design constraints by pgvector cosine distance."""
    q_vec = embed_text(query)
    distance = DesignConstraint.embedding.cosine_distance(q_vec)
    stmt = select(DesignConstraint, distance.label("distance"))
    if category:
        stmt = stmt.where(DesignConstraint.category == category)
    stmt = stmt.order_by(distance.asc()).limit(top_k)

    rows = db.execute(stmt).all()
    return [
        {
            "slug": row.DesignConstraint.slug,
            "category": row.DesignConstraint.category,
            "title": row.DesignConstraint.title,
            "content": row.DesignConstraint.content,
            "score": round(1.0 - float(row.distance), 4),
        }
        for row in rows
    ]
