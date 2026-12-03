/**
 * Client-side background removal for print art.
 *
 * Generated art comes back as an opaque square, which sits on the garment like
 * a sticker. We ask the image model for a flat, plain background and remove
 * it here with an edge flood fill: only background CONNECTED TO THE BORDER is
 * cut, so enclosed areas of the same color inside the artwork survive. Edges
 * get a soft alpha ramp so cut-outs aren't jagged. The result is trimmed to the
 * artwork and downscaled, which also shrinks the stored data URL a lot.
 *
 * Images whose border isn't a mostly-uniform color (photos, busy scenes) are
 * left alone instead of being mangled; already-transparent art is only
 * trimmed.
 */

export interface CutoutResult {
  src: string;
  width: number;
  height: number;
  /** True if a background was actually removed. */
  removed: boolean;
}

export interface CutoutOptions {
  /** RGB distance (0-441) treated as background. */
  tolerance?: number;
  /** Longest side of the output, px. */
  maxSize?: number;
}

export async function removeBackground(
  src: string,
  { tolerance = 48, maxSize = 768 }: CutoutOptions = {},
): Promise<CutoutResult> {
  const img = await loadImage(src);
  const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { src, width: img.width, height: img.height, removed: false };
  ctx.drawImage(img, 0, 0, w, h);
  const image = ctx.getImageData(0, 0, w, h);
  const px = image.data;

  // --- sample the border ---
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const transparent = border.filter((i) => px[i * 4 + 3] < 16).length;

  let removed = false;
  if (transparent / border.length < 0.5) {
    const bg = medianColor(px, border);
    const near = border.filter((i) => dist(px, i, bg) < tolerance).length;
    // A busy border (photo, scene) isn't a removable background.
    if (near / border.length >= 0.6) {
      floodRemove(px, w, h, border, bg, tolerance);
      ctx.putImageData(image, 0, 0);
      removed = true;
    }
  }

  // --- trim to the artwork and downscale ---
  const box = alphaBounds(px, w, h);
  if (!box) return { src, width: img.width, height: img.height, removed: false };
  const pad = Math.round(Math.max(box.w, box.h) * 0.02);
  const sx = Math.max(0, box.x - pad);
  const sy = Math.max(0, box.y - pad);
  const sw = Math.min(w - sx, box.w + pad * 2);
  const sh = Math.min(h - sy, box.h + pad * 2);
  const outScale = Math.min(1, maxSize / Math.max(sw, sh));
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(sw * outScale));
  out.height = Math.max(1, Math.round(sh * outScale));
  out.getContext("2d")!.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
  return { src: out.toDataURL("image/png"), width: out.width, height: out.height, removed };
}

/** BFS from every border pixel through background-colored pixels. */
function floodRemove(
  px: Uint8ClampedArray,
  w: number,
  h: number,
  seeds: number[],
  bg: [number, number, number],
  tol: number,
) {
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  for (const i of seeds) {
    if (!visited[i] && dist(px, i, bg) < tol) {
      visited[i] = 1;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const i = queue[head++];
    px[i * 4 + 3] = 0;
    const x = i % w;
    const y = (i / w) | 0;
    const next = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const n of next) {
      if (n < 0 || visited[n]) continue;
      visited[n] = 1;
      const d = dist(px, n, bg);
      if (d < tol) {
        queue[tail++] = n;
      } else if (d < tol * 2.2) {
        // Anti-aliased edge: fade instead of a hard cut.
        px[n * 4 + 3] = Math.round(px[n * 4 + 3] * ((d - tol) / (tol * 1.2)));
      }
    }
  }
}

function dist(px: Uint8ClampedArray, i: number, c: [number, number, number]): number {
  const r = px[i * 4] - c[0];
  const g = px[i * 4 + 1] - c[1];
  const b = px[i * 4 + 2] - c[2];
  return Math.sqrt(r * r + g * g + b * b);
}

function medianColor(px: Uint8ClampedArray, idx: number[]): [number, number, number] {
  const ch = (o: number) => {
    const v = idx.map((i) => px[i * 4 + o]).sort((a, b) => a - b);
    return v[v.length >> 1];
  };
  return [ch(0), ch(1), ch(2)];
}

function alphaBounds(px: Uint8ClampedArray, w: number, h: number) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image for background removal"));
    img.src = src;
  });
}
