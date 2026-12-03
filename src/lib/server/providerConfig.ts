/**
 * Server-only resolution of upstream API credentials.
 *
 * Explicit AGENT_* / IMAGE_* vars always win. Otherwise an OpenRouter key
 * (OPENROUTER_API_KEY, or OPEN_ROUTER_API_KEY) enables both routes against
 * OpenRouter with sensible default models, so one key is enough to go live.
 */

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

export interface UpstreamConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  isOpenRouter: boolean;
}

function openRouterKey(): string | undefined {
  return process.env.OPENROUTER_API_KEY || process.env.OPEN_ROUTER_API_KEY;
}

function resolve(
  explicitKey: string | undefined,
  explicitBase: string | undefined,
  explicitModel: string | undefined,
  defaults: { openai: string; openrouter: string },
): UpstreamConfig | null {
  const orKey = openRouterKey();
  const apiKey = explicitKey || orKey;
  if (!apiKey) return null;

  // Use OpenRouter when it's the configured base URL, or when the only key we
  // have is the OpenRouter one and no other base URL was given.
  const baseUrl =
    explicitBase ?? (explicitKey ? "https://api.openai.com/v1" : OPENROUTER_BASE_URL);
  const isOpenRouter = baseUrl.includes("openrouter.ai");
  const model =
    explicitModel ?? (isOpenRouter ? defaults.openrouter : defaults.openai);

  return { apiKey, baseUrl: baseUrl.replace(/\/+$/, ""), model, isOpenRouter };
}

export function agentConfig(): UpstreamConfig | null {
  return resolve(
    process.env.AGENT_API_KEY,
    process.env.AGENT_BASE_URL,
    process.env.AGENT_MODEL,
    { openai: "gpt-4o-mini", openrouter: "anthropic/claude-haiku-5.5" },
  );
}

export function imageConfig(): UpstreamConfig | null {
  return resolve(
    process.env.IMAGE_API_KEY,
    process.env.IMAGE_BASE_URL,
    process.env.IMAGE_MODEL,
    { openai: "gpt-image-1", openrouter: "google/gemini-3.1-flash-image" },
  );
}

/** Optional OpenRouter attribution headers (shown on openrouter.ai). */
export function upstreamHeaders(cfg: UpstreamConfig): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${cfg.apiKey}`,
    ...(cfg.isOpenRouter ? { "X-Title": "ThreadCraft AI" } : {}),
  };
}
