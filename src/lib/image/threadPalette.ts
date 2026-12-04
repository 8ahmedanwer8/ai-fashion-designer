/**
 * Convert artwork into embroidery-ready form: a handful of flat thread
 * colors with hard edges.
 *
 * Real embroidery can't do gradients or semi-transparency: every area is one
 * thread color, and each color is a separate thread change on the machine. So
 * we quantize the opaque pixels to at most `maxColors` (k-means in RGB),
 * snap alpha to on/off, and drop specks too small to stitch. The palette is
 * returned so the design sheet can list the threads.
 */

export interface ThreadResult {
  src: string;
  /** Thread colors actually used, most-used first (hex). */
  threads: string[];
}

export async function toThreadPalette(src: string, maxColors = 6): Promise<ThreadResult> {
  const img = await loadImage(src);
  const scale = Math.min(1, 640 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;

  // Opaque pixels only; alpha becomes binary (thread is there or it isn't).
  const opaque: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (px[i * 4 + 3] >= 128) opaque.push(i);
    else px[i * 4 + 3] = 0;
  }
  if (opaque.length === 0) return { src, threads: [] };

  const centers = kMeans(px, opaque, Math.max(1, Math.min(12, maxColors)));
  const assign = new Uint8Array(w * h).fill(255);
  for (const i of opaque) assign[i] = nearest(px, i, centers);

  // Specks: a pixel whose 4 neighbours are all another thread takes their
  // color (one pass; removes salt-and-pepper noise that can't be stitched).
  for (const i of opaque) {
    const x = i % w;
    const y = (i / w) | 0;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) continue;
    const n = [assign[i - 1], assign[i + 1], assign[i - w], assign[i + w]];
    if (n.every((c) => c === n[0] && c !== 255 && c !== assign[i])) assign[i] = n[0];
  }

  const counts = new Array(centers.length).fill(0);
  for (const i of opaque) {
    const c = centers[assign[i]];
    px[i * 4] = c[0];
    px[i * 4 + 1] = c[1];
    px[i * 4 + 2] = c[2];
    px[i * 4 + 3] = 255;
    counts[assign[i]]++;
  }
  ctx.putImageData(data, 0, 0);

  const threads = centers
    .map((c, k) => ({ hex: toHex(c), n: counts[k] }))
    .filter((t) => t.n > opaque.length * 0.002) // ignore negligible clusters
    .sort((a, b) => b.n - a.n)
    .map((t) => t.hex);
  return { src: canvas.toDataURL("image/png"), threads };
}

type RGB = [number, number, number];

function kMeans(px: Uint8ClampedArray, idx: number[], k: number): RGB[] {
  // Sample for speed, seed with k-means++ style spread.
  const step = Math.max(1, Math.floor(idx.length / 6000));
  const sample = idx.filter((_, j) => j % step === 0);
  const centers: RGB[] = [color(px, sample[(sample.length / 2) | 0])];
  while (centers.length < k) {
    let best = sample[0];
    let bestD = -1;
    for (const i of sample) {
      const d = Math.min(...centers.map((c) => dist2(px, i, c)));
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    if (bestD <= 0) break; // fewer distinct colors than k
    centers.push(color(px, best));
  }
  for (let iter = 0; iter < 8; iter++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const i of sample) {
      const c = nearest(px, i, centers);
      sums[c][0] += px[i * 4];
      sums[c][1] += px[i * 4 + 1];
      sums[c][2] += px[i * 4 + 2];
      sums[c][3]++;
    }
    sums.forEach((s, c) => {
      if (s[3]) centers[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
  }
  return centers.map((c) => c.map(Math.round) as RGB);
}

function nearest(px: Uint8ClampedArray, i: number, centers: RGB[]): number {
  let best = 0;
  let bestD = Infinity;
  centers.forEach((c, k) => {
    const d = dist2(px, i, c);
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  });
  return best;
}

function dist2(px: Uint8ClampedArray, i: number, c: RGB): number {
  const r = px[i * 4] - c[0];
  const g = px[i * 4 + 1] - c[1];
  const b = px[i * 4 + 2] - c[2];
  return r * r + g * g + b * b;
}

function color(px: Uint8ClampedArray, i: number): RGB {
  return [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
}

function toHex(c: RGB): string {
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image for embroidery"));
    img.src = src;
  });
}
