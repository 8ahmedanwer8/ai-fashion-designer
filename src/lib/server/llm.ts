import { upstreamHeaders, type UpstreamConfig } from "./providerConfig";

/**
 * One JSON-mode chat call to an OpenAI-compatible API, shared by the agent and
 * review routes. Models occasionally wrap the JSON in prose or code fences, so
 * parsing is lenient, and a malformed answer is retried once (at temperature
 * 0) before giving up.
 */

export type ChatContent =
  | string
  | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[];

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: ChatContent;
}

export interface ModelJson {
  reply: string;
  actions: unknown[];
  [key: string]: unknown;
}

export class UpstreamError extends Error {}

export async function chatJson(
  cfg: UpstreamConfig,
  messages: ChatMessage[],
  { temperature = 0.2 }: { temperature?: number } = {},
): Promise<ModelJson | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const upstream = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: upstreamHeaders(cfg),
      body: JSON.stringify({
        model: cfg.model,
        temperature: attempt === 0 ? temperature : 0,
        response_format: { type: "json_object" },
        messages,
      }),
    });
    if (!upstream.ok) {
      const text = await upstream.text().catch(() => "");
      throw new UpstreamError(`Upstream provider error: ${text || upstream.status}`);
    }
    const data = await upstream.json();
    const parsed = parseModelJson(data?.choices?.[0]?.message?.content ?? "");
    if (parsed) {
      return {
        ...parsed,
        reply: typeof parsed.reply === "string" ? parsed.reply : "",
        actions: Array.isArray(parsed.actions) ? parsed.actions : [],
      };
    }
  }
  return null;
}

/**
 * Pull the { reply, actions } object out of a model response: plain JSON,
 * JSON in a code fence, or JSON with prose before/after it.
 */
export function parseModelJson(content: string): Record<string, unknown> | null {
  const candidates = [stripCodeFence(content)];
  const first = content.indexOf("{");
  const last = content.lastIndexOf("}");
  if (first >= 0 && last > first) candidates.push(content.slice(first, last + 1));
  for (const text of candidates) {
    try {
      const value = JSON.parse(text);
      if (value && typeof value === "object" && ("actions" in value || "reply" in value)) {
        return value;
      }
    } catch {
      // try the next candidate
    }
  }
  return null;
}

function stripCodeFence(text: string): string {
  const m = text.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return m ? m[1] : text;
}
