import type { DesignElement, DesignState, TextElement } from "@/lib/types";
import type { DesignAction } from "./actions";
import { getPrintAreas, rectsIntersect, type Rect } from "./printAreas";
import { resolveConstruction } from "@/lib/garment/construction";

/**
 * Deterministic design checks: the cheap half of the self-check. These need no
 * model and run in every mode; their findings are also handed to the vision
 * reviewer as hints. Some come with a safe automatic fix.
 */

export interface DesignIssue {
  /** Stable kind, for tests and UI. */
  kind:
    | "contrast"
    | "text-over-art"
    | "off-print"
    | "tiny-text"
    | "overlap"
    | "zipper-collision"
    | "embroidery-threads"
    | "embroidery-detail";
  elementId: string;
  message: string;
  /** A safe tool call that resolves it, when there is one. */
  fix?: DesignAction;
}

export function checkDesign(design: DesignState): DesignIssue[] {
  const issues: DesignIssue[] = [];
  const els = design.elements;
  const construction = resolveConstruction(design);

  for (const el of els) {
    const sameView = els.filter((o) => o.view === el.view && o.id !== el.id);
    const label = el.type === "text" ? `"${el.text}"` : `image "${el.name}"`;

    if (el.type === "text") {
      // Any real text/art collision, whichever is layered on top.
      const overArt = sameView.filter(
        (o) => o.type === "image" && overlapFraction(el, o) > 0.15,
      );
      if (overArt.length) {
        issues.push({
          kind: "text-over-art",
          elementId: el.id,
          message: `Text ${label} collides with artwork and may be hard to read.`,
        });
      } else {
        // Text printed straight on fabric: check ink vs fabric contrast.
        const ratio = contrastRatio(el.color, design.garmentColor);
        if (ratio !== null && ratio < 2.5) {
          const best =
            (contrastRatio("#ffffff", design.garmentColor) ?? 0) >=
            (contrastRatio("#111111", design.garmentColor) ?? 0)
              ? "white"
              : "black";
          issues.push({
            kind: "contrast",
            elementId: el.id,
            message: `Text ${label} (${el.color}) has low contrast on the ${design.garmentColor} fabric (${ratio.toFixed(1)}:1).`,
            fix: { type: "recolorElement", target: el.id, color: best },
          });
        }
      }
      if ((el as TextElement).fontSize < 14) {
        issues.push({
          kind: "tiny-text",
          elementId: el.id,
          message: `Text ${label} is ${el.fontSize}px, too small to print cleanly.`,
        });
      }
    }

    // Embroidery production limits.
    if (el.technique === "embroidery") {
      if ((el.threads?.length ?? 0) > 12) {
        issues.push({
          kind: "embroidery-threads",
          elementId: el.id,
          message: `${capitalize(label)} needs ${el.threads!.length} thread colors; embroidery is practical up to ~12.`,
        });
      }
      if (el.type === "text" && el.fontSize < 18) {
        issues.push({
          kind: "embroidery-detail",
          elementId: el.id,
          message: `Embroidered text ${label} is ${el.fontSize}px; under ~18px the letters won't stitch cleanly.`,
        });
      } else if (el.type === "image" && Math.min(el.width, el.height) < 45) {
        issues.push({
          kind: "embroidery-detail",
          elementId: el.id,
          message: `Embroidered ${label} is very small; fine detail is lost in stitching below ~45px.`,
        });
      }
    }

    // Full-zip front closure collision (crossing x=300 on front view).
    if (
      el.view === "front" &&
      construction.closure === "full-zip" &&
      el.x < 294 &&
      el.x + el.width > 306
    ) {
      issues.push({
        kind: "zipper-collision",
        elementId: el.id,
        message: `${capitalize(label)} crosses the front zipper track; consider moving it to the left chest or back.`,
      });
    }

    // Mostly outside every print area for its view.
    const areas = getPrintAreas(design.garment, el.view, construction).map((a) => a.rect);
    const inside = Math.max(0, ...areas.map((r) => overlapArea(el, r)));
    if (inside / (el.width * el.height) < 0.5) {
      issues.push({
        kind: "off-print",
        elementId: el.id,
        message: `${capitalize(label)} is mostly outside the printable areas.`,
      });
    }
  }

  // Overlapping artwork / text-on-text (each pair once).
  for (let i = 0; i < els.length; i++) {
    for (let j = i + 1; j < els.length; j++) {
      const a = els[i];
      const b = els[j];
      if (a.view !== b.view || a.type !== b.type) continue;
      if (overlapFraction(a, b) > 0.2 || overlapFraction(b, a) > 0.2) {
        issues.push({
          kind: "overlap",
          elementId: b.id,
          message: `${capitalize(describe(a))} and ${describe(b)} overlap.`,
        });
      }
    }
  }
  return issues;
}

function describe(el: DesignElement): string {
  return el.type === "text" ? `text "${el.text}"` : `image "${el.name}"`;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function overlapArea(a: Rect, b: Rect): number {
  if (!rectsIntersect(a, b)) return 0;
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return Math.max(0, w) * Math.max(0, h);
}

/** Share of `a`'s area covered by `b`. */
function overlapFraction(a: Rect, b: Rect): number {
  return overlapArea(a, b) / Math.max(1, a.width * a.height);
}

/** WCAG contrast ratio between two hex colors; null if either isn't hex. */
export function contrastRatio(c1: string, c2: string): number | null {
  const l1 = luminance(c1);
  const l2 = luminance(c2);
  if (l1 === null || l2 === null) return null;
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

function luminance(color: string): number | null {
  let c = color.trim().replace("#", "");
  if (c.length === 3) c = c.split("").map((x) => x + x).join("");
  if (!/^[0-9a-f]{6}$/i.test(c)) return null;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(c.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
