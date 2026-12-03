import { NextResponse } from "next/server";

import {
  imageConfig,
  upstreamHeaders,
  type UpstreamConfig,
} from "@/lib/server/providerConfig";

/**
 * Server-side image-generation endpoint.
 *
 * Two upstream styles, picked from env (see providerConfig):
 *   - OpenAI-compatible images API  (POST /images/generations, b64_json)
 *   - OpenRouter                    (POST /chat/completions with
 *                                    modalities: ["image", "text"])
 *
 *   IMAGE_API_KEY    enables the route (or set OPENROUTER_API_KEY alone)
 *   IMAGE_BASE_URL   defaults to OpenAI, or OpenRouter with an OpenRouter key
 *   IMAGE_MODEL      defaults to gpt-image-1 / google/gemini-3.1-flash-image
 *
 * Returns the image as a data URL so it embeds in the design state and exports
 * cleanly. The API key never reaches the browser.
 */
export async function POST(req: Request) {
  const cfg = imageConfig();
  if (!cfg) {
    return NextResponse.json(
      { error: "No IMAGE_API_KEY or OPENROUTER_API_KEY configured." },
      { status: 501 },
    );
  }

  let body: { prompt?: string; size?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const prompt = body.prompt?.trim();
  if (!prompt) {
    return NextResponse.json({ error: "prompt is required." }, { status: 400 });
  }

  try {
    const src = cfg.isOpenRouter
      ? await generateViaOpenRouter(cfg, prompt)
      : await generateViaImagesApi(cfg, prompt, body.size);

    return NextResponse.json({
      src,
      label: prompt.split(/[\s,]+/).slice(0, 3).join(" "),
      provider: "remote",
    });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 502 },
    );
  }
}

/** OpenAI-compatible /images/generations. */
async function generateViaImagesApi(
  cfg: UpstreamConfig,
  prompt: string,
  size?: number,
): Promise<string> {
  const upstream = await fetch(`${cfg.baseUrl}/images/generations`, {
    method: "POST",
    headers: upstreamHeaders(cfg),
    body: JSON.stringify({
      model: cfg.model,
      prompt,
      size: pickSize(size),
      n: 1,
      response_format: "b64_json",
    }),
  });
  if (!upstream.ok) {
    const text = await upstream.text().catch(() => "");
    throw new Error(`Upstream image error: ${text || upstream.status}`);
  }
  const data = await upstream.json();
  const item = data?.data?.[0];
  const src = item?.b64_json ? `data:image/png;base64,${item.b64_json}` : item?.url;
  if (!src) throw new Error("Image provider returned no image.");
  return src;
}

/**
 * OpenRouter serves image models through chat completions: the image comes
 * back on `choices[0].message.images[0].image_url.url` as a data URL.
 */
async function generateViaOpenRouter(
  cfg: UpstreamConfig,
  prompt: string,
): Promise<string> {
  const upstream = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: upstreamHeaders(cfg),
    body: JSON.stringify({
      model: cfg.model,
      modalities: ["image", "text"],
      image_config: { aspect_ratio: "1:1" },
      messages: [
        {
          role: "user",
          content: `Generate one square image: ${prompt}`,
        },
      ],
    }),
  });
  if (!upstream.ok) {
    const text = await upstream.text().catch(() => "");
    throw new Error(`Upstream image error: ${text || upstream.status}`);
  }
  const data = await upstream.json();
  const src: string | undefined =
    data?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!src) {
    const said = data?.choices?.[0]?.message?.content;
    throw new Error(
      `Image model returned no image${said ? `: ${String(said).slice(0, 200)}` : "."}`,
    );
  }
  return src;
}

/** Clamp to the common square sizes most image APIs accept. */
function pickSize(size?: number): string {
  if (!size || size <= 512) return "512x512";
  if (size <= 768) return "768x768";
  return "1024x1024";
}
