import type {
  AddGarmentPartAction,
  AddPlaceholderGraphicAction,
  AddTextAction,
  DesignAction,
  ElementSelector,
  GenerateGraphicAction,
  LayoutPreset,
  SetConstructionAction,
  SetFontAction,
  SetTechniqueAction,
} from "./actions";
import { PRINT_AREA_IDS, type PrintAreaId } from "./printAreas";
import { normalizePanel } from "./panels";
import { normalizeFont } from "@/lib/fonts/registry";
import {
  CLOSURE_STYLES,
  COLLAR_STYLES,
  CUFF_STYLES,
  FIT_STYLES,
  HEM_STYLES,
  isSafeSvgPath,
  normalizeGarmentType,
  POCKET_STYLES,
  SLEEVE_CUTS,
  SLEEVE_LENGTHS,
  STITCH_STYLES,
  TRIM_STYLES,
  YOKE_STYLES,
} from "@/lib/garment/construction";

/**
 * Validates raw, untrusted action data (e.g. parsed from an LLM response)
 * BEFORE it is allowed to mutate the canvas. Invalid actions are dropped with a
 * recorded error rather than throwing, so a single bad action never discards a
 * whole batch.
 */

export interface ValidationResult {
  valid: DesignAction[];
  errors: string[];
}

const VIEWS = new Set(["front", "back"]);
const FIT_SET = new Set<string>(FIT_STYLES);
const SLEEVE_LEN_SET = new Set<string>(SLEEVE_LENGTHS);
const SLEEVE_CUT_SET = new Set<string>(SLEEVE_CUTS);
const COLLAR_SET = new Set<string>(COLLAR_STYLES);
const CLOSURE_SET = new Set<string>(CLOSURE_STYLES);
const POCKET_SET = new Set<string>(POCKET_STYLES);
const HEM_SET = new Set<string>(HEM_STYLES);
const CUFF_SET = new Set<string>(CUFF_STYLES);
const YOKE_SET = new Set<string>(YOKE_STYLES);
const STITCH_SET = new Set<string>(STITCH_STYLES);
const TRIM_SET = new Set<string>(TRIM_STYLES);
const ALIGNS = new Set(["left", "center", "right"]);
const LAYOUTS = new Set<LayoutPreset>([
  "minimal",
  "bold-center",
  "left-chest",
  "back-graphic",
]);
const SELECTOR_KEYWORDS = new Set([
  "selected",
  "last",
  "lastText",
  "lastImage",
  "logo",
]);

/** Accept arrays of actions, or a single action object, or {actions:[...]}. */
export function validateActions(raw: unknown): ValidationResult {
  const errors: string[] = [];

  let list: unknown[];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (raw && typeof raw === "object" && Array.isArray((raw as { actions?: unknown[] }).actions)) {
    list = (raw as { actions: unknown[] }).actions;
  } else if (raw && typeof raw === "object") {
    list = [raw];
  } else {
    return { valid: [], errors: ["Actions payload was not an array or object."] };
  }

  const valid: DesignAction[] = [];
  list.forEach((item, i) => {
    const result = validateOne(item, i);
    if (result.ok) {
      valid.push(result.action);
    } else {
      errors.push(result.error);
    }
  });

  return { valid, errors };
}

type OneResult =
  | { ok: true; action: DesignAction }
  | { ok: false; error: string };

function validateOne(item: unknown, index: number): OneResult {
  if (!item || typeof item !== "object") {
    return { ok: false, error: `Action #${index} is not an object.` };
  }
  const a = item as Record<string, unknown>;
  const type = a.type;

  switch (type) {
    case "setGarmentType": {
      const garment = normalizeGarmentType(a.garment);
      if (!garment)
        return fail(
          index,
          "setGarmentType needs garment 'tshirt'|'hoodie'|'crewneck'|'longsleeve'|'polo'|'jacket'|'workshirt'|'tank'.",
        );
      return ok({ type, garment });
    }

    case "setConstruction": {
      const action: SetConstructionAction = { type };
      let hasAny = false;
      if (typeof a.fit === "string" && FIT_SET.has(a.fit)) {
        action.fit = a.fit as SetConstructionAction["fit"];
        hasAny = true;
      }
      if (typeof a.sleeves === "string" && SLEEVE_LEN_SET.has(a.sleeves)) {
        action.sleeves = a.sleeves as SetConstructionAction["sleeves"];
        hasAny = true;
      }
      if (typeof a.sleeveCut === "string" && SLEEVE_CUT_SET.has(a.sleeveCut)) {
        action.sleeveCut = a.sleeveCut as SetConstructionAction["sleeveCut"];
        hasAny = true;
      }
      if (typeof a.collar === "string" && COLLAR_SET.has(a.collar)) {
        action.collar = a.collar as SetConstructionAction["collar"];
        hasAny = true;
      }
      if (typeof a.closure === "string" && CLOSURE_SET.has(a.closure)) {
        action.closure = a.closure as SetConstructionAction["closure"];
        hasAny = true;
      }
      if (typeof a.pocket === "string" && POCKET_SET.has(a.pocket)) {
        action.pocket = a.pocket as SetConstructionAction["pocket"];
        hasAny = true;
      }
      if (typeof a.hem === "string" && HEM_SET.has(a.hem)) {
        action.hem = a.hem as SetConstructionAction["hem"];
        hasAny = true;
      }
      if (typeof a.cuffs === "string" && CUFF_SET.has(a.cuffs)) {
        action.cuffs = a.cuffs as SetConstructionAction["cuffs"];
        hasAny = true;
      }
      if (typeof a.yoke === "string" && YOKE_SET.has(a.yoke)) {
        action.yoke = a.yoke as SetConstructionAction["yoke"];
        hasAny = true;
      }
      if (a.stitching && typeof a.stitching === "object") {
        const st = a.stitching as Record<string, unknown>;
        const out: { style?: SetConstructionAction["stitching"] extends infer T ? T extends { style?: infer S } ? S : never : never; color?: string } = {};
        if (typeof st.style === "string" && STITCH_SET.has(st.style)) out.style = st.style as NonNullable<SetConstructionAction["stitching"]>["style"];
        if (isColor(st.color)) out.color = st.color as string;
        if (out.style || out.color) {
          action.stitching = out;
          hasAny = true;
        }
      } else if (typeof a.stitching === "string" && STITCH_SET.has(a.stitching)) {
        action.stitching = { style: a.stitching as NonNullable<SetConstructionAction["stitching"]>["style"] };
        hasAny = true;
      }
      if (a.trim && typeof a.trim === "object") {
        const tr = a.trim as Record<string, unknown>;
        const out: { style?: NonNullable<SetConstructionAction["trim"]>["style"]; color?: string } = {};
        if (typeof tr.style === "string" && TRIM_SET.has(tr.style)) out.style = tr.style as NonNullable<SetConstructionAction["trim"]>["style"];
        if (isColor(tr.color)) out.color = tr.color as string;
        if (out.style || out.color) {
          action.trim = out;
          hasAny = true;
        }
      } else if (typeof a.trim === "string" && TRIM_SET.has(a.trim)) {
        action.trim = { style: a.trim as NonNullable<SetConstructionAction["trim"]>["style"] };
        hasAny = true;
      }
      if (isColor(a.hardwareColor)) {
        action.hardwareColor = a.hardwareColor as string;
        hasAny = true;
      }
      if (!hasAny) {
        return fail(index, "setConstruction needs at least one valid construction property.");
      }
      return ok(action);
    }

    case "addGarmentPart": {
      if (typeof a.name !== "string" || a.name.trim() === "")
        return fail(index, "addGarmentPart needs a non-empty name.");
      const kind = a.kind === "panel" || a.kind === "stitch" || a.kind === "trim" ? a.kind : null;
      if (!kind)
        return fail(index, "addGarmentPart needs kind 'panel'|'stitch'|'trim'.");
      if (!isSafeSvgPath(a.path))
        return fail(index, "addGarmentPart needs a valid SVG path string starting with M.");
      const action: AddGarmentPartAction = {
        type,
        name: a.name.trim().slice(0, 48),
        kind,
        path: a.path.trim(),
      };
      if (typeof a.id === "string" && a.id.trim()) action.id = a.id.trim().slice(0, 48);
      if (a.view === "front" || a.view === "back" || a.view === "both") action.view = a.view;
      if (a.clipTo === "torso" || a.clipTo === "sleeves" || a.clipTo === "garment" || a.clipTo === "none")
        action.clipTo = a.clipTo;
      if (isColor(a.color)) action.color = a.color as string;
      if (isNum(a.strokeWidth)) action.strokeWidth = clamp(a.strokeWidth as number, 1, 16);
      if (typeof a.dashed === "boolean") action.dashed = a.dashed;
      return ok(action);
    }

    case "removeGarmentPart": {
      if (typeof a.target !== "string" || a.target.trim() === "")
        return fail(index, "removeGarmentPart needs a target id/name or 'all'.");
      return ok({ type, target: a.target.trim() });
    }

    case "setGarmentColor":
      if (!isColor(a.color))
        return fail(index, "setGarmentColor needs a valid color string.");
      return ok({ type, color: a.color as string });

    case "rotateElement": {
      if (!isSelector(a.target))
        return fail(index, "rotateElement needs a valid target.");
      if (!isNum(a.angle) && !isNum(a.by))
        return fail(index, "rotateElement needs angle or by (degrees).");
      return ok({
        type,
        target: a.target as string,
        ...(isNum(a.angle) ? { angle: a.angle as number } : {}),
        ...(isNum(a.by) ? { by: a.by as number } : {}),
      });
    }

    case "setTechnique": {
      if (!isSelector(a.target))
        return fail(index, "setTechnique needs a valid target.");
      if (a.technique !== "print" && a.technique !== "embroidery")
        return fail(index, "setTechnique needs technique 'print'|'embroidery'.");
      const action: SetTechniqueAction = {
        type,
        target: a.target as string,
        technique: a.technique,
      };
      if (isNum(a.maxThreads)) action.maxThreads = clamp(Math.round(a.maxThreads as number), 1, 12);
      return ok(action);
    }

    case "setFont": {
      if (!isSelector(a.target))
        return fail(index, "setFont needs a valid target.");
      const font = normalizeFont(a.font ?? a.fontFamily);
      if (!font)
        return fail(index, `setFont: unknown font ${JSON.stringify(a.font ?? a.fontFamily)}.`);
      const action: SetFontAction = { type, target: a.target as string, font };
      if (isNum(a.fontWeight))
        action.fontWeight = clamp(Math.round((a.fontWeight as number) / 100) * 100, 100, 900);
      return ok(action);
    }

    case "setPanelColor": {
      const panel = normalizePanel(a.panel);
      if (!panel)
        return fail(index, `setPanelColor: unknown panel ${JSON.stringify(a.panel)}.`);
      if (!isColor(a.color))
        return fail(index, "setPanelColor needs a valid color string.");
      return ok({ type, panel, color: a.color as string });
    }

    case "createColorway": {
      if (typeof a.name !== "string" || a.name.trim() === "")
        return fail(index, "createColorway needs a name.");
      if (!isColor(a.body))
        return fail(index, "createColorway needs a body color.");
      const panels: Record<string, string> = {};
      if (a.panels && typeof a.panels === "object") {
        for (const [key, color] of Object.entries(a.panels as Record<string, unknown>)) {
          const panel = normalizePanel(key);
          if (panel && panel !== "body" && isColor(color)) panels[panel] = color as string;
        }
      }
      return ok({ type, name: a.name.trim().slice(0, 40), body: a.body as string, panels });
    }

    case "saveColorway":
    case "applyColorway":
      if (typeof a.name !== "string" || a.name.trim() === "")
        return fail(index, `${type} needs a name.`);
      return ok({ type, name: a.name.trim().slice(0, 40) });

    case "switchView":
      if (!isView(a.view))
        return fail(index, "switchView needs view 'front'|'back'.");
      return ok({ type, view: a.view as "front" | "back" });

    case "addText": {
      if (typeof a.text !== "string" || a.text.trim() === "")
        return fail(index, "addText needs non-empty text.");
      const action: AddTextAction = { type, text: a.text };
      if (isArea(a.area)) action.area = a.area;
      if (isView(a.view)) action.view = a.view as "front" | "back";
      if (isNum(a.x)) action.x = a.x as number;
      if (isNum(a.y)) action.y = a.y as number;
      if (isNum(a.fontSize)) action.fontSize = clamp(a.fontSize as number, 6, 200);
      {
        const font = normalizeFont(a.font ?? a.fontFamily);
        if (font) action.font = font;
      }
      if (isColor(a.color)) action.color = a.color as string;
      if (isNum(a.fontWeight))
        action.fontWeight = clamp(Math.round((a.fontWeight as number) / 100) * 100, 100, 900);
      if (isNum(a.letterSpacing)) {
        // Letter spacing is in em. Models often send px ("2"); anything above
        // 1em is treated as px and converted, then clamped to a sane range.
        let ls = a.letterSpacing as number;
        if (Math.abs(ls) > 1) ls = ls / (action.fontSize ?? 32);
        action.letterSpacing = clamp(ls, -0.1, 0.5);
      }
      if (typeof a.textAlign === "string" && ALIGNS.has(a.textAlign))
        action.textAlign = a.textAlign as "left" | "center" | "right";
      return ok(action);
    }

    case "recolorElement": {
      if (!isSelector(a.target))
        return fail(index, "recolorElement needs a valid target.");
      if (!isColor(a.color))
        return fail(index, "recolorElement needs a valid color.");
      return ok({ type, target: a.target as ElementSelector, color: a.color as string });
    }

    case "moveElement": {
      if (!isSelector(a.target))
        return fail(index, "moveElement needs a valid target.");
      const action: DesignAction = { type, target: a.target as ElementSelector };
      if (isNum(a.x)) action.x = a.x as number;
      if (isNum(a.y)) action.y = a.y as number;
      if (isNum(a.dx)) action.dx = a.dx as number;
      if (isNum(a.dy)) action.dy = a.dy as number;
      if (
        action.x === undefined &&
        action.y === undefined &&
        action.dx === undefined &&
        action.dy === undefined
      )
        return fail(index, "moveElement needs x/y or dx/dy.");
      return ok(action);
    }

    case "resizeElement": {
      if (!isSelector(a.target))
        return fail(index, "resizeElement needs a valid target.");
      const action: DesignAction = { type, target: a.target as ElementSelector };
      if (isNum(a.width)) action.width = clamp(a.width as number, 8, 600);
      if (isNum(a.height)) action.height = clamp(a.height as number, 8, 700);
      if (isNum(a.scale)) action.scale = clamp(a.scale as number, 0.1, 5);
      if (
        action.width === undefined &&
        action.height === undefined &&
        action.scale === undefined
      )
        return fail(index, "resizeElement needs width/height or scale.");
      return ok(action);
    }

    case "deleteElement":
      if (!isSelector(a.target))
        return fail(index, "deleteElement needs a valid target.");
      return ok({ type, target: a.target as ElementSelector });

    case "applyLayout":
      if (typeof a.layout !== "string" || !LAYOUTS.has(a.layout as LayoutPreset))
        return fail(
          index,
          "applyLayout needs layout 'minimal'|'bold-center'|'left-chest'|'back-graphic'.",
        );
      return ok({ type, layout: a.layout as LayoutPreset });

    case "addPlaceholderGraphic": {
      const action: AddPlaceholderGraphicAction = { type };
      if (typeof a.label === "string") action.label = a.label;
      if (isArea(a.area)) action.area = a.area;
      if (isView(a.view)) action.view = a.view as "front" | "back";
      if (isNum(a.x)) action.x = a.x as number;
      if (isNum(a.y)) action.y = a.y as number;
      if (isNum(a.size)) action.size = clamp(a.size as number, 20, 400);
      if (a.shape === "square" || a.shape === "circle") action.shape = a.shape;
      return ok(action);
    }

    case "generateGraphic": {
      if (typeof a.prompt !== "string" || a.prompt.trim() === "")
        return fail(index, "generateGraphic needs a non-empty prompt.");
      if (isGarmentPhotoPrompt(a.prompt))
        return fail(
          index,
          "generateGraphic is for print artwork, not a photo or mockup of a whole garment.",
        );
      const action: GenerateGraphicAction = { type, prompt: a.prompt };
      if (a.technique === "embroidery" || a.technique === "print") action.technique = a.technique;
      if (isArea(a.area)) action.area = a.area;
      if (isView(a.view)) action.view = a.view as "front" | "back";
      if (isNum(a.x)) action.x = a.x as number;
      if (isNum(a.y)) action.y = a.y as number;
      if (isNum(a.size)) action.size = clamp(a.size as number, 40, 600);
      return ok(action);
    }

    default:
      return fail(index, `Unknown action type: ${JSON.stringify(type)}.`);
  }
}

// --- helpers ---
function ok(action: DesignAction): OneResult {
  return { ok: true, action };
}
function fail(index: number, msg: string): OneResult {
  return { ok: false, error: `Action #${index}: ${msg}` };
}
function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}
function isView(v: unknown): boolean {
  return typeof v === "string" && VIEWS.has(v);
}
function isColor(v: unknown): boolean {
  if (typeof v !== "string") return false;
  // Accept hex (#fff / #ffffff) or common CSS color keywords.
  return (
    /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ||
    /^[a-z]+$/i.test(v) // keyword like "black", "cream" — resolved later
  );
}
function isSelector(v: unknown): v is ElementSelector {
  if (typeof v !== "string" || v.trim() === "") return false;
  return SELECTOR_KEYWORDS.has(v) || true; // any non-empty string is a candidate id
}
function isArea(v: unknown): v is PrintAreaId {
  return typeof v === "string" && PRINT_AREA_IDS.has(v);
}
function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

/**
 * A prompt that asks for a picture OF a garment (product shot, mockup,
 * flat-lay) rather than artwork to print ON it. Pasting a whole product
 * description sometimes makes the model forward it verbatim, which would put a
 * photo of a hoodie on the hoodie.
 */
export function isGarmentPhotoPrompt(prompt: string): boolean {
  const p = prompt.toLowerCase();
  const garment = /\b(hoodie|sweatshirt|t-?shirt|tee|jacket|garment|apparel|outfit|clothing)\b/.test(p);
  const shot =
    /\b(product (photo|photography|shot)|studio (shot|photo|lighting)|mock-?up|flat-?lay|lookbook|worn by|on a model|mannequin|photoshoot)\b/.test(p);
  return garment && shot;
}
