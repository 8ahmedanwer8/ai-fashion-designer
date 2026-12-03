import { NextResponse } from "next/server";

import type { DesignState } from "@/lib/types";
import { buildSystemPrompt, describeDesign } from "@/lib/agent/prompt";
import { agentConfig, upstreamHeaders } from "@/lib/server/providerConfig";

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
  const cfg = agentConfig();
  if (!cfg) {
    return NextResponse.json(
      { error: "No AGENT_API_KEY or OPENROUTER_API_KEY configured." },
      { status: 501 },
    );
  }

  let body: {
    message?: string;
    design?: DesignState;
    history?: unknown;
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

  try {
    const upstream = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: upstreamHeaders(cfg),
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: buildSystemPrompt() },
          // Recent conversation, so follow-ups like "make it bigger" resolve.
          ...sanitizeHistory(body.history),
          // The CURRENT design snapshot always comes last (it reflects all
          // prior actions) followed by the new user message.
          { role: "user", content: describeDesign(design) },
          { role: "user", content: message },
        ],
      }),
    });

    if (!upstream.ok) {
      const text = await upstream.text().catch(() => "");
      return NextResponse.json(
        { error: `Upstream provider error: ${text || upstream.status}` },
        { status: 502 },
      );
    }

    const data = await upstream.json();
    const content: string = data?.choices?.[0]?.message?.content ?? "{}";

    let parsed: { reply?: string; actions?: unknown };
    try {
      parsed = JSON.parse(stripCodeFence(content));
    } catch {
      parsed = { reply: content, actions: [] };
    }

    return NextResponse.json({
      reply: parsed.reply ?? "",
      actions: Array.isArray(parsed.actions) ? parsed.actions : [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: `Request failed: ${(err as Error).message}` },
      { status: 500 },
    );
  }
}

/**
 * Client-supplied history is untrusted input: keep only well-formed user /
 * assistant turns, cap the count (token cost) and per-turn length (abuse).
 */
function sanitizeHistory(raw: unknown): { role: string; content: string }[] {
  if (!Array.isArray(raw)) return [];
  const turns: { role: string; content: string }[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const { role, content } = item as { role?: unknown; content?: unknown };
    if (typeof role !== "string" || typeof content !== "string") continue;
    if (role !== "user" && role !== "assistant") continue;
    turns.push({ role, content: content.slice(0, 2000) });
  }
  return turns.slice(-12);
}

/** Some models wrap JSON in ```json fences even in JSON mode. */
function stripCodeFence(text: string): string {
  const m = text.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return m ? m[1] : text;
}
