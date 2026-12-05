import type {
  DesignElement,
  DesignState,
  PanelId,
} from "@/lib/types";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  useDesignStore,
} from "@/lib/store/designStore";
import type {
  DesignAction,
  ElementSelector,
  LayoutPreset,
} from "./actions";
import { resolveColor } from "./colors";
import { getPanels, hasPanel } from "./panels";
import { fitTextBox } from "@/lib/fonts/metrics";
import { toThreadPalette } from "@/lib/image/threadPalette";
import { trackJob } from "./jobs";
import { DEFAULT_FONT, getFont, snapWeight } from "@/lib/fonts/registry";
import { makePlaceholderGraphic } from "./placeholderGraphic";
import {
  findArea,
  graphicAreaPlacement,
  rectsIntersect,
  textAreaPlacement,
} from "./printAreas";

/**
 * THE single design-mutation handler for the AI agent.
 *
 * Every action the assistant produces flows through here, and here only.
 * It resolves element selectors, then routes each action to the existing
 * design-store methods (the same ones manual editing uses). This guarantees
 * AI edits and manual edits share one code path.
 *
 * Returns a short human-readable summary line per applied action (used to show
 * "what the AI did" in the chat).
 */
export function applyActions(actions: DesignAction[]): string[] {
  const summaries: string[] = [];
  for (const action of actions) {
    const summary = applyOne(action);
    if (summary) summaries.push(summary);
  }
  return summaries;
}

function applyOne(action: DesignAction): string | null {
  const store = useDesignStore.getState();
  const design = store.design;

  switch (action.type) {
    case "setGarmentType":
      store.setGarment(action.garment);
      return `Set garment to ${action.garment}`;

    case "setConstruction": {
      const patch: Parameters<typeof store.setConstruction>[0] = {};
      const changes: string[] = [];
      if (action.fit) { patch.fit = action.fit; changes.push(`fit=${action.fit}`); }
      if (action.sleeves) { patch.sleeves = action.sleeves; changes.push(`sleeves=${action.sleeves}`); }
      if (action.sleeveCut) { patch.sleeveCut = action.sleeveCut; changes.push(`cut=${action.sleeveCut}`); }
      if (action.collar) { patch.collar = action.collar; changes.push(`collar=${action.collar}`); }
      if (action.closure) { patch.closure = action.closure; changes.push(`closure=${action.closure}`); }
      if (action.pocket) { patch.pocket = action.pocket; changes.push(`pocket=${action.pocket}`); }
      if (action.hem) { patch.hem = action.hem; changes.push(`hem=${action.hem}`); }
      if (action.cuffs) { patch.cuffs = action.cuffs; changes.push(`cuffs=${action.cuffs}`); }
      if (action.yoke) { patch.yoke = action.yoke; changes.push(`yoke=${action.yoke}`); }
      if (action.stitching) {
        patch.stitching = {
          ...(action.stitching.style ? { style: action.stitching.style } : {}),
          ...(action.stitching.color ? { color: resolveColor(action.stitching.color) } : {}),
        };
        changes.push(`stitching=${action.stitching.style ?? "color"}`);
      }
      if (action.trim) {
        patch.trim = {
          ...(action.trim.style ? { style: action.trim.style } : {}),
          ...(action.trim.color ? { color: resolveColor(action.trim.color) } : {}),
        };
        changes.push(`trim=${action.trim.style ?? "color"}`);
      }
      if (action.hardwareColor) {
        patch.hardwareColor = resolveColor(action.hardwareColor);
        changes.push(`hardware=${patch.hardwareColor}`);
      }
      store.setConstruction(patch);
      return `Updated construction (${changes.join(", ")})`;
    }

    case "addGarmentPart": {
      const slug = action.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const id = action.id ?? (slug || `part_${Date.now().toString(36)}`);
      store.addGarmentPart({
        id,
        name: action.name,
        kind: action.kind,
        view: action.view ?? design.view,
        clipTo: action.clipTo ?? "torso",
        path: action.path,
        ...(action.color ? { color: resolveColor(action.color) } : {}),
        ...(action.strokeWidth !== undefined ? { strokeWidth: action.strokeWidth } : {}),
        ...(action.dashed !== undefined ? { dashed: action.dashed } : {}),
      });
      return `Added custom ${action.kind} "${action.name}"`;
    }

    case "removeGarmentPart":
      store.removeGarmentPart(action.target);
      return action.target === "all"
        ? "Cleared custom garment parts"
        : `Removed garment part "${action.target}"`;

    case "setGarmentColor": {
      const color = resolveColor(action.color);
      store.setGarmentColor(color);
      return `Set garment color to ${color}`;
    }

    case "setPanelColor": {
      if (!hasPanel(design.garment, action.panel, design.construction)) {
        const has = getPanels(design.garment, design.construction).map((p) => p.id).join(", ");
        return `This ${design.garment} has no ${action.panel} (active panels: ${has})`;
      }
      if (/^(body|default|reset|none|same)$/i.test(action.color)) {
        store.setPanelColor(action.panel, null);
        return `Reset ${action.panel} to the body color`;
      }
      const color = resolveColor(action.color);
      store.setPanelColor(action.panel, color);
      return `Set ${action.panel} to ${color}`;
    }

    case "createColorway": {
      const panelColors: Record<string, string> = {};
      const skipped: string[] = [];
      for (const [panel, color] of Object.entries(action.panels ?? {})) {
        if (!color || /^(body|default|reset|none|same)$/i.test(color)) continue;
        if (hasPanel(design.garment, panel as PanelId, design.construction))
          panelColors[panel] = resolveColor(color);
        else skipped.push(panel);
      }
      store.createColorway(action.name, resolveColor(action.body), panelColors);
      const accents = Object.keys(panelColors);
      return (
        `Created colorway "${action.name}"` +
        (accents.length ? ` (${accents.join(", ")} accents)` : "") +
        (skipped.length ? `; no ${skipped.join("/")} on this ${design.garment}` : "")
      );
    }

    case "saveColorway":
      store.saveColorway(action.name);
      return `Saved colorway "${action.name}"`;

    case "applyColorway": {
      const cw = design.colorways.find(
        (c) => c.name.toLowerCase() === action.name.toLowerCase(),
      );
      if (!cw) return `No saved colorway named "${action.name}"`;
      store.applyColorway(cw.id);
      return `Applied colorway "${cw.name}"`;
    }

    case "switchView":
      store.setView(action.view);
      return `Switched to ${action.view} view`;

    case "addText": {
      // Named area wins for placement (and implies the view); raw x/y remains
      // the fallback for fine positioning.
      const area = action.area
        ? findArea(action.area, design.garment, design.construction)
        : null;
      const view = area ? area.view : (action.view ?? design.view);
      // If targeting a non-active view, switch so the user sees the result.
      if (view !== design.view) store.setView(view);
      const boxWidth = area ? area.rect.width : 180;
      const font = action.font ?? DEFAULT_FONT;
      const fontWeight = snapWeight(font, action.fontWeight ?? 700);
      const { fontSize, height } = fitTextBox(action.text, {
        fontSize: action.fontSize ?? 32,
        width: boxWidth,
        fontWeight,
        letterSpacing: action.letterSpacing,
        font,
      });
      // The area picks view + width; explicit x/y (the model's fine
      // positioning) override where in/around it the text sits.
      const fromArea = area ? textAreaPlacement(area, height) : null;
      const width = fromArea?.width ?? 180;
      const placement = {
        x: action.x !== undefined ? clampX(action.x, width) : fromArea?.x,
        y: action.y !== undefined ? clampY(action.y, height) : fromArea?.y,
        width: fromArea?.width,
      };
      store.addText({
        text: action.text.toUpperCase(),
        view,
        ...(placement.x !== undefined ? { x: placement.x } : {}),
        ...(placement.y !== undefined ? { y: placement.y } : {}),
        ...(placement.width !== undefined ? { width: placement.width } : {}),
        height,
        fontSize,
        ...(action.color ? { color: resolveColor(action.color) } : {}),
        font,
        fontWeight,
        ...(action.letterSpacing !== undefined
          ? { letterSpacing: action.letterSpacing }
          : {}),
        ...(action.textAlign
          ? { textAlign: action.textAlign }
          : area
            ? { textAlign: "center" as const }
            : {}),
      });
      return (
        `Added text "${action.text}"${area ? ` in ${area.id}` : ""}` +
        (font !== DEFAULT_FONT ? `, set in ${getFont(font).label}` : "")
      );
    }

    case "recolorElement": {
      const el = resolveElement(design, action.target);
      if (!el) return `Could not find element to recolor (${action.target})`;
      const color = resolveColor(action.color);
      store.updateElement(el.id, { color });
      return `Recolored ${describe(el)} ${color}`;
    }

    case "setTechnique": {
      const el = resolveElement(design, action.target);
      if (!el) return `Could not find element (${action.target})`;
      return applyTechnique(el, action.technique, action.maxThreads);
    }

    case "setFont": {
      const el = resolveElement(design, action.target);
      if (!el || el.type !== "text")
        return `Could not find text to restyle (${action.target})`;
      const fontWeight = snapWeight(action.font, action.fontWeight ?? el.fontWeight);
      // Re-fit: fonts differ wildly in width. Start from the size the user
      // (or AI) last chose, capped so a narrow font can't balloon the box.
      const fit = fitTextBox(el.text, {
        fontSize: el.fontSize,
        width: el.width,
        fontWeight,
        letterSpacing: el.letterSpacing,
        font: action.font,
      });
      store.updateElement(el.id, {
        font: action.font,
        fontWeight,
        fontSize: fit.fontSize,
        height: fit.height,
        // Keep the box vertically centered where it was.
        y: el.y + (el.height - fit.height) / 2,
      });
      return `Set ${describe(el)} in ${getFont(action.font).label}`;
    }

    case "moveElement": {
      const el = resolveElement(design, action.target);
      if (!el) return `Could not find element to move (${action.target})`;
      const x =
        action.x !== undefined
          ? action.x
          : el.x + (action.dx ?? 0);
      const y =
        action.y !== undefined
          ? action.y
          : el.y + (action.dy ?? 0);
      store.moveElement(el.id, clampX(x, el.width), clampY(y, el.height));
      return `Moved ${describe(el)}`;
    }

    case "resizeElement": {
      const el = resolveElement(design, action.target);
      if (!el) return `Could not find element to resize (${action.target})`;
      let width = action.width ?? el.width;
      let height = action.height ?? el.height;
      if (action.scale !== undefined) {
        width = el.width * action.scale;
        height = el.height * action.scale;
      }
      width = clamp(width, 8, CANVAS_WIDTH);
      height = clamp(height, 8, CANVAS_HEIGHT);
      if (el.type === "text") {
        // Text scales with its box (by the tighter axis), then the box is
        // re-fit so the text stays on one line instead of wrapping into
        // whatever sits below. Keeps the box's center.
        const factor = Math.min(width / el.width, height / el.height);
        const fit = fitTextBox(el.text, {
          fontSize: Math.max(8, Math.round(el.fontSize * factor)),
          width,
          fontWeight: el.fontWeight,
          letterSpacing: el.letterSpacing,
          font: el.font,
          minSize: 8,
        });
        store.updateElement(el.id, {
          width,
          height: fit.height,
          fontSize: fit.fontSize,
          x: el.x + (el.width - width) / 2,
          y: el.y + (el.height - fit.height) / 2,
        });
        return `Resized ${describe(el)}`;
      }
      store.resizeElement(el.id, width, height);
      return `Resized ${describe(el)}`;
    }

    case "rotateElement": {
      const el = resolveElement(design, action.target);
      if (!el) return `Could not find element to rotate (${action.target})`;
      const raw = action.angle ?? (el.rotation ?? 0) + (action.by ?? 0);
      // Normalize to (-180, 180] so "tilt it back" math stays readable.
      const rotation = ((((raw + 180) % 360) + 360) % 360) - 180 || 0;
      store.updateElement(el.id, { rotation });
      return rotation === 0 ? `Straightened ${describe(el)}` : `Rotated ${describe(el)} to ${Math.round(rotation)}°`;
    }

    case "deleteElement": {
      const el = resolveElement(design, action.target);
      if (!el) return `Could not find element to delete (${action.target})`;
      store.deleteElement(el.id);
      return `Deleted ${describe(el)}`;
    }

    case "applyLayout":
      return applyLayout(action.layout);

    case "addPlaceholderGraphic": {
      const area = action.area
        ? findArea(action.area, design.garment, design.construction)
        : null;
      const view = area ? area.view : (action.view ?? design.view);
      if (view !== design.view) store.setView(view);
      const label = action.label ?? "GRAPHIC";
      const src = makePlaceholderGraphic(label, action.shape ?? "square", 240);
      const fromArea = area ? graphicAreaPlacement(area, action.size) : null;
      const size = fromArea?.size ?? action.size ?? 160;
      const placement = {
        size,
        x: action.x !== undefined ? clampX(action.x, size) : fromArea?.x,
        y: action.y !== undefined ? clampY(action.y, size) : fromArea?.y,
      };
      store.addImage(src, `Placeholder: ${label}`, {
        view,
        width: placement.size,
        height: placement.size,
        ...(placement.x !== undefined ? { x: placement.x } : {}),
        ...(placement.y !== undefined ? { y: placement.y } : {}),
      });
      return `Added placeholder graphic "${label}"${area ? ` in ${area.id}` : ""}`;
    }

    case "generateGraphic":
      // Intentionally NOT handled here. Image generation is async + expensive
      // and is processed separately by the runtime so synchronous canvas edits
      // (move/resize/delete/recolor) stay cheap and instant.
      return null;

    default:
      return null;
  }
}

/**
 * Composite presets. Built entirely from primitive store actions so there is no
 * separate mutation path — applyLayout just orchestrates the same primitives.
 */
function applyLayout(layout: LayoutPreset): string {
  const store = useDesignStore.getState();
  const design = store.design;

  switch (layout) {
    case "minimal": {
      // Keep only the topmost text element on the current view; shrink + center.
      const onView = design.elements
        .filter((el) => el.view === design.view)
        .sort((a, b) => b.zIndex - a.zIndex);
      const keep = onView.find((el) => el.type === "text") ?? onView[0];
      for (const el of onView) {
        if (!keep || el.id !== keep.id) store.deleteElement(el.id);
      }
      if (keep) {
        store.moveElement(keep.id, CANVAS_WIDTH / 2 - 90, CANVAS_HEIGHT / 2 - 25);
        store.resizeElement(keep.id, 180, 50);
        if (keep.type === "text") {
          store.updateElement(keep.id, {
            fontSize: 24,
            fontWeight: 500,
            letterSpacing: 0.15,
            textAlign: "center",
          });
        }
      }
      return "Applied minimal layout";
    }

    case "bold-center": {
      const text = topText(design);
      if (text) {
        store.moveElement(text.id, CANVAS_WIDTH / 2 - 150, CANVAS_HEIGHT / 2 - 50);
        store.resizeElement(text.id, 300, 100);
        store.updateElement(text.id, {
          fontSize: 64,
          fontWeight: 800,
          letterSpacing: -0.02,
          textAlign: "center",
        });
      }
      return "Applied bold-center layout";
    }

    case "left-chest": {
      const text = topText(design);
      if (text) {
        // Left chest = upper-left quadrant of the garment, small.
        const area = findArea("left-chest", design.garment, design.construction)!.rect;
        store.moveElement(text.id, area.x, area.y + 20);
        store.resizeElement(text.id, 110, 30);
        store.updateElement(text.id, { fontSize: 18, fontWeight: 600 });
      }
      return "Applied left-chest layout";
    }

    case "back-graphic": {
      store.setView("back");
      store.addText({
        text: "BACK PRINT",
        view: "back",
        x: CANVAS_WIDTH / 2 - 150,
        y: 280,
        width: 300,
        height: 90,
        fontSize: 56,
        fontWeight: 800,
        letterSpacing: 0.02,
        textAlign: "center",
      });
      return "Applied back-graphic layout";
    }

    default:
      return "Unknown layout";
  }
}

/**
 * Place an already-generated image onto the garment as a normal, fully editable
 * image element. Called by the runtime AFTER async generation completes — this
 * step itself is cheap/synchronous. Once placed, the image is just like any
 * uploaded image: move/resize/delete work as ordinary canvas operations.
 */
export function placeGeneratedImage(
  src: string,
  label: string,
  opts: {
    view?: import("@/lib/types").GarmentView;
    x?: number;
    y?: number;
    size?: number;
    area?: import("./printAreas").PrintAreaId;
    /** Width / height of the art (after trimming); 1 = square. */
    aspect?: number;
    /** Pre-cut-out image, kept so the background can be restored. */
    originalSrc?: string;
    technique?: "print" | "embroidery";
    threads?: string[];
    /** Pre-thread-conversion art (embroidery), kept so it can revert to print. */
    printSrc?: string;
  } = {},
): string {
  const store = useDesignStore.getState();
  const design = store.design;
  const area = opts.area ? findArea(opts.area, design.garment, design.construction) : null;
  const view = area ? area.view : (opts.view ?? design.view);
  if (view !== design.view) store.setView(view);

  let size = opts.size ?? 240;
  // Default placement: centered horizontally, in the upper-mid "print area".
  let x = opts.x ?? Math.round(CANVAS_WIDTH / 2 - size / 2);
  let y = opts.y ?? Math.round(CANVAS_HEIGHT / 2 - size / 2 - 30);
  if (area) {
    const p = graphicAreaPlacement(area, opts.size);
    size = p.size;
    x = opts.x ?? p.x;
    y = opts.y ?? p.y;
  }

  // Fit the art's real aspect ratio inside the size x size square, centered.
  const aspect = opts.aspect && Number.isFinite(opts.aspect) ? opts.aspect : 1;
  const width = Math.round(aspect >= 1 ? size : size * aspect);
  const height = Math.round(aspect >= 1 ? size / aspect : size);
  x += (size - width) / 2;
  y += (size - height) / 2;

  const box = { x: clampX(x, width), y: clampY(y, height), width, height };
  const id = store.addImage(src, label, {
    view,
    ...box,
    ...(opts.originalSrc ? { originalSrc: opts.originalSrc } : {}),
    ...(opts.technique ? { technique: opts.technique } : {}),
    ...(opts.threads ? { threads: opts.threads } : {}),
    ...(opts.printSrc ? { printSrc: opts.printSrc } : {}),
  });

  // Artwork goes behind type: any text it lands on is raised above it, so a
  // generated back graphic never hides the slogan the user already added.
  const after = useDesignStore.getState().design;
  let top = Math.max(...after.elements.map((el) => el.zIndex));
  for (const el of after.elements) {
    if (el.type === "text" && el.view === view && rectsIntersect(el, box)) {
      store.updateElement(el.id, { zIndex: ++top });
    }
  }
  useDesignStore.getState().selectElement(id);
  return id;
}

/**
 * Print <-> embroidery. Text: its thread is simply its color. Images: the
 * stitched look applies at once; the art is converted to flat thread colors
 * in a tracked background job, keeping the original so "print" can restore it.
 */
export function applyTechnique(
  el: DesignElement,
  technique: "print" | "embroidery",
  maxThreads = 6,
): string {
  const store = useDesignStore.getState();
  if (technique === "print") {
    store.updateElement(el.id, {
      technique: "print",
      threads: undefined,
      ...(el.type === "image" && el.printSrc ? { src: el.printSrc, printSrc: undefined } : {}),
    });
    return `Switched ${describe(el)} to print`;
  }
  if (el.type === "text") {
    store.updateElement(el.id, { technique: "embroidery", threads: [el.color] });
    return `Embroidered ${describe(el)} (1 thread)`;
  }
  store.updateElement(el.id, { technique: "embroidery" });
  const base = el.printSrc ?? el.src;
  trackJob(
    toThreadPalette(base, maxThreads).then(({ src, threads }) => {
      // The element may have been deleted or reverted meanwhile.
      const now = useDesignStore.getState().design.elements.find((e) => e.id === el.id);
      if (now?.technique !== "embroidery") return;
      useDesignStore.getState().updateElement(el.id, { src, printSrc: base, threads });
    }),
  ).catch((err) => console.warn("Thread conversion failed", err));
  return `Embroidering ${describe(el)} (up to ${maxThreads} threads)`;
}

// --- selector resolution ---

/**
 * Resolve an ElementSelector to a concrete element on the design. Falls back
 * gracefully: a concrete id, then semantic selectors scoped to the current view.
 */
export function resolveElement(
  design: DesignState,
  selector: ElementSelector,
): DesignElement | null {
  // 1. Direct id match.
  const byId = design.elements.find((el) => el.id === selector);
  if (byId) return byId;

  const selectedId = useDesignStore.getState().selectedElementId;
  const onView = design.elements.filter((el) => el.view === design.view);
  const byZDesc = [...onView].sort((a, b) => b.zIndex - a.zIndex);

  switch (selector) {
    case "selected":
      return design.elements.find((el) => el.id === selectedId) ?? byZDesc[0] ?? null;
    case "last":
      return byZDesc[0] ?? null;
    case "lastText":
      return byZDesc.find((el) => el.type === "text") ?? null;
    case "lastImage":
    case "logo":
      return byZDesc.find((el) => el.type === "image") ?? byZDesc[0] ?? null;
    default:
      // Unknown id-like selector: best-effort to the selected/last element.
      return (
        design.elements.find((el) => el.id === selectedId) ?? byZDesc[0] ?? null
      );
  }
}

function topText(design: DesignState) {
  return design.elements
    .filter((el) => el.view === design.view && el.type === "text")
    .sort((a, b) => b.zIndex - a.zIndex)[0];
}

function describe(el: DesignElement): string {
  return el.type === "text" ? `text "${el.text}"` : `image "${el.name}"`;
}

function clampX(x: number, width = 0): number {
  return clamp(x, 0, CANVAS_WIDTH - width);
}
function clampY(y: number, height = 0): number {
  return clamp(y, 0, CANVAS_HEIGHT - height);
}
function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}
