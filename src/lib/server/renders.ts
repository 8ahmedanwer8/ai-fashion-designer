/**
 * Renders arrive from the browser, so treat them as untrusted: only PNG data
 * URLs, only front/back, size-capped. Shared by the agent and review routes.
 */

const MAX_IMAGE_CHARS = 3_000_000; // ~2 MB of base64 per render

export interface Render {
  view: "front" | "back";
  src: string;
}

export function sanitizeRenders(raw: unknown): Render[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (r): r is Render =>
        !!r &&
        typeof r === "object" &&
        typeof (r as Render).src === "string" &&
        (r as Render).src.startsWith("data:image/png;base64,") &&
        (r as Render).src.length < MAX_IMAGE_CHARS &&
        ((r as Render).view === "front" || (r as Render).view === "back"),
    )
    .slice(0, 2);
}

/** OpenAI-style content parts for the images. */
export function renderParts(renders: Render[]) {
  return renders.map((r) => ({ type: "image_url" as const, image_url: { url: r.src } }));
}
