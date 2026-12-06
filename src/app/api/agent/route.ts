import { NextResponse } from "next/server";

import type { DesignState } from "@/lib/types";
import { buildSystemPrompt, describeDesign } from "@/lib/agent/prompt";
import { agentConfig } from "@/lib/server/providerConfig";
import { chatJson, UpstreamError, type ChatMessage } from "@/lib/server/llm";
import { renderParts, sanitizeRenders } from "@/lib/server/renders";

/**
 * Server-side AI endpoint.
 *
 * Provider-agnostic: it calls any OpenAI-compatible chat-completions API
 * (OpenAI, Qwen/DashScope, OpenRouter, Together, local Ollama, ...). Swap
 * providers purely via env vars — no code change:
 *
 *   AGENT_API_KEY      enables the route (or set OPENROUTER_API_KEY alone)
 *   AGENT_BASE_URL     defaults to OpenAI, or OpenRouter with an OpenRouter key
 *   AGENT_MODEL        defaults to gpt-4o-mini / anthropic/claude-haiku-5.5
 *
 * The API key never reaches the browser.
 */
export async function POST(req: Request) {
  let body: {
    message?: string;
    design?: DesignState;
    history?: unknown;
    renders?: unknown;
    sessionId?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { message, design } = body;
  if (!message || !design) {
    return NextResponse.json(
      { error: "message and design are required." },
      { status: 400 },
    );
  }

  const renders = sanitizeRenders(body.renders);

  // When the FastAPI + LangGraph + pgvector backend is configured, route the
  // turn through the LangGraph state graph (RAG constraint retrieval, validation
  // self-repair, and PostgreSQL session persistence).
  const backendUrl = process.env.BACKEND_URL?.replace(/\/+$/, "");
  if (backendUrl) {
    try {
      const upstream = await fetch(`${backendUrl}/api/agent/turn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          design,
          designSummary: describeDesign(design),
          systemPrompt: buildSystemPrompt(),
          history: Array.isArray(body.history) ? body.history : [],
          renders,
          sessionId: body.sessionId ?? null,
        }),
      });
      if (upstream.ok) {
        return NextResponse.json(await upstream.json());
      }
    } catch {
      // Fall through to the direct Next.js LLM route if backend is offline.
    }
  }

  const cfg = agentConfig();
  if (!cfg) {
    return NextResponse.json(
      { error: "No AGENT_API_KEY or OPENROUTER_API_KEY configured." },
      { status: 501 },
    );
  }
  const messages: ChatMessage[] = [
    { role: "system", content: buildSystemPrompt() },
    // Recent conversation, so follow-ups like "make it bigger" resolve.
    ...sanitizeHistory(body.history),
    // The CURRENT design snapshot always comes last (it reflects all prior
    // actions) followed by the new user message.
    {
      role: "user",
      content: renders.length
        ? [
            {
              type: "text",
              text:
                `${describeDesign(design)}\n` +
                `Rendered images of the design follow (${renders.map((r) => r.view).join(", ")} view): ` +
                "this is what it currently looks like.",
            },
            ...renderParts(renders),
          ]
        : describeDesign(design),
    },
    { role: "user", content: message },
  ];

  try {
    const result = await chatJson(cfg, messages);
    return NextResponse.json(
      result ?? {
        reply: "Sorry, I garbled that response. Could you try asking again?",
        actions: [],
      },
    );
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: err instanceof UpstreamError ? 502 : 500 },
    );
  }
}

/**
 * Client-supplied history is untrusted input: keep only well-formed user /
 * assistant turns, cap the count (token cost) and per-turn length (abuse).
 */
function sanitizeHistory(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const turns: ChatMessage[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const { role, content } = item as { role?: unknown; content?: unknown };
    if (typeof role !== "string" || typeof content !== "string") continue;
    if (role !== "user" && role !== "assistant") continue;
    turns.push({ role, content: content.slice(0, 2000) });
  }
  return turns.slice(-12);
}
