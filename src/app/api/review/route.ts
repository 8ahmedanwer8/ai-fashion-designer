import { NextResponse } from "next/server";

import type { DesignState } from "@/lib/types";
import { buildReviewPrompt, describeDesign } from "@/lib/agent/prompt";
import { agentConfig } from "@/lib/server/providerConfig";
import { chatJson, UpstreamError, type ChatMessage } from "@/lib/server/llm";
import { renderParts, sanitizeRenders } from "@/lib/server/renders";

/**
 * Self-check endpoint: a vision-capable model looks at a RENDER of the design
 * (PNG data URLs, one per side that has content) plus the deterministic check
 * findings, and returns small corrective tool calls. The client validates and
 * filters those exactly like any other model output.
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
    request?: string;
    design?: DesignState;
    renders?: unknown;
    findings?: string[];
    turnCalls?: string[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { design } = body;
  const renders = sanitizeRenders(body.renders);
  if (!design || renders.length === 0) {
    return NextResponse.json(
      { error: "design and at least one PNG render are required." },
      { status: 400 },
    );
  }

  const findings = (body.findings ?? [])
    .filter((f): f is string => typeof f === "string")
    .slice(0, 12)
    .map((f) => `- ${f.slice(0, 300)}`);

  const turnCalls = (body.turnCalls ?? [])
    .filter((c): c is string => typeof c === "string")
    .slice(0, 20)
    .map((c) => `- ${c.slice(0, 300)}`);

  const messages: ChatMessage[] = [
    { role: "system", content: buildReviewPrompt() },
    {
      role: "user",
      content: [
        {
          type: "text",
          text:
            `The user asked: "${(body.request ?? "").slice(0, 500)}"\n` +
            `${describeDesign(design)}\n` +
            `Tool calls you made this turn:\n${turnCalls.length ? turnCalls.join("\n") : "- none"}\n` +
            `Automated check findings:\n${findings.length ? findings.join("\n") : "- none"}\n` +
            `Renders follow (${renders.map((r) => r.view).join(", ")} view).`,
        },
        ...renderParts(renders),
      ],
    },
  ];

  try {
    const result = await chatJson(cfg, messages, { temperature: 0 });
    return NextResponse.json(result ?? { reply: "", actions: [] });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: err instanceof UpstreamError ? 502 : 500 },
    );
  }
}
