"""Server configuration for the ThreadCraft AI FastAPI + LangGraph backend."""

from __future__ import annotations

import os
from dataclasses import dataclass

OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"


@dataclass(frozen=True)
class LLMConfig:
    api_key: str
    base_url: str
    model: str
    is_openrouter: bool


def get_database_url() -> str:
    return os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg://threadcraft:threadcraft@localhost:5432/threadcraft",
    )


def get_llm_config() -> LLMConfig | None:
    or_key = os.getenv("OPENROUTER_API_KEY") or os.getenv("OPEN_ROUTER_API_KEY")
    explicit_key = os.getenv("AGENT_API_KEY")
    api_key = explicit_key or or_key
    if not api_key:
        return None

    explicit_base = os.getenv("AGENT_BASE_URL")
    base_url = explicit_base or (
        "https://api.openai.com/v1" if explicit_key else OPENROUTER_BASE_URL
    )
    is_openrouter = "openrouter.ai" in base_url
    default_model = (
        "anthropic/claude-haiku-5.5" if is_openrouter else "gpt-4o-mini"
    )
    model = os.getenv("AGENT_MODEL") or default_model
    return LLMConfig(
        api_key=api_key,
        base_url=base_url.rstrip("/"),
        model=model,
        is_openrouter=is_openrouter,
    )


def get_embedding_config() -> LLMConfig | None:
    api_key = os.getenv("EMBEDDING_API_KEY") or os.getenv("AGENT_API_KEY")
    if not api_key:
        return None
    base_url = (
        os.getenv("EMBEDDING_BASE_URL")
        or os.getenv("AGENT_BASE_URL")
        or "https://api.openai.com/v1"
    )
    model = os.getenv("EMBEDDING_MODEL", "text-embedding-3-small")
    return LLMConfig(
        api_key=api_key,
        base_url=base_url.rstrip("/"),
        model=model,
        is_openrouter="openrouter.ai" in base_url,
    )
