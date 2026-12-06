import type {
  ClosureStyle,
  CollarStyle,
  CuffStyle,
  FitStyle,
  FontId,
  GarmentType,
  GarmentView,
  HemStyle,
  PanelColors,
  PanelId,
  PocketStyle,
  SleeveCut,
  SleeveLength,
  StitchStyle,
  Technique,
  TrimStyle,
  YokeStyle,
} from "@/lib/types";
import type { PrintAreaId } from "./printAreas";

/**
 * The structured "tool calls" the AI assistant emits. The AI never mutates the
 * canvas directly — it returns an array of these `DesignAction`s, which are
 * validated (validateActions.ts) and then applied through ONE handler
 * (applyActions.ts). This is the only contract between the model and the store.
 */

export type DesignActionType =
  | "setGarmentType"
  | "setConstruction"
  | "addGarmentPart"
  | "removeGarmentPart"
  | "setGarmentColor"
  | "setPanelColor"
  | "createColorway"
  | "saveColorway"
  | "applyColorway"
  | "switchView"
  | "addText"
  | "recolorElement"
  | "setFont"
  | "setTechnique"
  | "moveElement"
  | "resizeElement"
  | "rotateElement"
  | "deleteElement"
  | "applyLayout"
  | "addPlaceholderGraphic"
  | "generateGraphic";

/**
 * How an action targets an existing element. The model can use a concrete id,
 * or a semantic selector so prompts like "move the logo higher" work without
 * the model knowing exact ids.
 */
export type ElementSelector =
  | string // a concrete element id
  | "selected"
  | "last"
  | "lastText"
  | "lastImage"
  | "logo";

export type LayoutPreset =
  | "minimal"
  | "bold-center"
  | "left-chest"
  | "back-graphic";

export interface SetGarmentTypeAction {
  type: "setGarmentType";
  garment: GarmentType;
}

/** Update any combination of parametric garment construction properties in one step. */
export interface SetConstructionAction {
  type: "setConstruction";
  fit?: FitStyle;
  sleeves?: SleeveLength;
  sleeveCut?: SleeveCut;
  collar?: CollarStyle;
  closure?: ClosureStyle;
  pocket?: PocketStyle;
  hem?: HemStyle;
  cuffs?: CuffStyle;
  yoke?: YokeStyle;
  stitching?: { style?: StitchStyle; color?: string };
  trim?: { style?: TrimStyle; color?: string };
  hardwareColor?: string;
}

/**
 * Add a custom cut-and-sew panel, pocket, trim, or seam ("garment code")
 * as a validated SVG path clipped to the garment silhouette.
 */
export interface AddGarmentPartAction {
  type: "addGarmentPart";
  id?: string;
  name: string;
  kind: "panel" | "stitch" | "trim";
  view?: "front" | "back" | "both";
  clipTo?: "torso" | "sleeves" | "garment" | "none";
  path: string;
  color?: string;
  strokeWidth?: number;
  dashed?: boolean;
}

/** Remove a custom garment part by id/name, or "all" to clear custom parts. */
export interface RemoveGarmentPartAction {
  type: "removeGarmentPart";
  target: string;
}

export interface SetGarmentColorAction {
  type: "setGarmentColor";
  color: string;
}

/** Color one garment panel. color "body" resets it to follow the body color. */
export interface SetPanelColorAction {
  type: "setPanelColor";
  panel: PanelId;
  color: string;
}

/**
 * Define a COMPLETE colorway in one step: body color plus panel overrides.
 * Panels not listed follow the body, so nothing leaks between colorways.
 * It is saved under `name` and applied.
 */
export interface CreateColorwayAction {
  type: "createColorway";
  name: string;
  body: string;
  panels?: PanelColors;
}

/** Save the current garment colors as a named colorway. */
export interface SaveColorwayAction {
  type: "saveColorway";
  name: string;
}

/** Re-apply a saved colorway by name. */
export interface ApplyColorwayAction {
  type: "applyColorway";
  name: string;
}

export interface SwitchViewAction {
  type: "switchView";
  view: GarmentView;
}

export interface AddTextAction {
  type: "addText";
  text: string;
  /** Named placement target — preferred over raw x/y. Implies the view. */
  area?: PrintAreaId;
  view?: GarmentView;
  x?: number;
  y?: number;
  /** Library font id; defaults to Inter. */
  font?: FontId;
  fontSize?: number;
  color?: string;
  fontWeight?: number;
  letterSpacing?: number;
  textAlign?: "left" | "center" | "right";
}

/**
 * Switch how an element is applied: "embroidery" reduces art to at most
 * `maxThreads` flat thread colors and renders it stitched; "print" reverts.
 */
export interface SetTechniqueAction {
  type: "setTechnique";
  target: ElementSelector;
  technique: Technique;
  maxThreads?: number;
}

/** Change a text element's font (and optionally weight); the box is re-fit. */
export interface SetFontAction {
  type: "setFont";
  target: ElementSelector;
  font: FontId;
  fontWeight?: number;
}

export interface RecolorElementAction {
  type: "recolorElement";
  target: ElementSelector;
  /** New text color (only applies to text elements). */
  color: string;
}

export interface MoveElementAction {
  type: "moveElement";
  target: ElementSelector;
  /** Absolute coordinates (top-left), in canvas px. */
  x?: number;
  y?: number;
  /** Relative nudges, in canvas px. Applied if x/y are omitted. */
  dx?: number;
  dy?: number;
}

export interface ResizeElementAction {
  type: "resizeElement";
  target: ElementSelector;
  width?: number;
  height?: number;
  /** Multiply current size (e.g. 0.5 = half, 2 = double). */
  scale?: number;
}

/** Rotate an element: `angle` sets it absolutely, `by` adds to it (degrees, clockwise). */
export interface RotateElementAction {
  type: "rotateElement";
  target: ElementSelector;
  angle?: number;
  by?: number;
}

export interface DeleteElementAction {
  type: "deleteElement";
  target: ElementSelector;
}

export interface ApplyLayoutAction {
  type: "applyLayout";
  layout: LayoutPreset;
}

export interface AddPlaceholderGraphicAction {
  type: "addPlaceholderGraphic";
  /** Label drawn inside the placeholder (e.g. "LOGO", "GRAPHIC"). */
  label?: string;
  /** Named placement target — preferred over raw x/y. Implies the view. */
  area?: PrintAreaId;
  view?: GarmentView;
  x?: number;
  y?: number;
  size?: number;
  shape?: "square" | "circle";
}

/**
 * Generate NEW artwork via the image model and place it on the garment.
 *
 * This is the ONLY action that triggers (async, expensive) image generation.
 * It is deliberately not applied through the synchronous applyActions handler —
 * the runtime processes it separately so normal canvas edits stay cheap.
 */
export interface GenerateGraphicAction {
  type: "generateGraphic";
  /** The user's description of the artwork to generate. */
  prompt: string;
  /** "embroidery" designs the art for stitching and converts it to threads. */
  technique?: Technique;
  /** Named placement target — preferred over raw x/y. Implies the view. */
  area?: PrintAreaId;
  view?: GarmentView;
  x?: number;
  y?: number;
  size?: number;
}

export type DesignAction =
  | SetGarmentTypeAction
  | SetConstructionAction
  | AddGarmentPartAction
  | RemoveGarmentPartAction
  | SetGarmentColorAction
  | SetPanelColorAction
  | CreateColorwayAction
  | SaveColorwayAction
  | ApplyColorwayAction
  | SwitchViewAction
  | AddTextAction
  | RecolorElementAction
  | SetFontAction
  | SetTechniqueAction
  | MoveElementAction
  | ResizeElementAction
  | RotateElementAction
  | DeleteElementAction
  | ApplyLayoutAction
  | AddPlaceholderGraphicAction
  | GenerateGraphicAction;

/** A pgvector RAG design constraint retrieved during a LangGraph turn. */
export interface RetrievedConstraint {
  slug: string;
  category: string;
  title: string;
  score?: number;
}

/** What a provider returns for one user turn. */
export interface AgentResponse {
  /** Natural-language reply shown in the chat. */
  reply: string;
  /** Structured actions to apply to the design. */
  actions: DesignAction[];
  /** Apparel design constraints retrieved via pgvector RAG (when backend is active). */
  constraintsUsed?: RetrievedConstraint[];
}

/** The full list of action type names (for prompts / docs / validation). */
export const ACTION_TYPES: DesignActionType[] = [
  "setGarmentType",
  "setConstruction",
  "addGarmentPart",
  "removeGarmentPart",
  "setGarmentColor",
  "setPanelColor",
  "createColorway",
  "saveColorway",
  "applyColorway",
  "switchView",
  "addText",
  "recolorElement",
  "setFont",
  "setTechnique",
  "moveElement",
  "resizeElement",
  "rotateElement",
  "deleteElement",
  "applyLayout",
  "addPlaceholderGraphic",
  "generateGraphic",
];

/**
 * Compact one-line rendering of a tool call's params, e.g. `{ color: "black" }`.
 * Used by the chat UI (tool-call panel) and by history serialization for the
 * LLM, so both show identical, readable tool calls.
 */
export function formatActionParams(action: DesignAction): string {
  const params = Object.entries(action).filter(([key]) => key !== "type");
  if (params.length === 0) return "{}";
  const parts = params.map(([key, value]) => {
    let display =
      typeof value === "string"
        ? `"${value}"`
        : value && typeof value === "object" && !Array.isArray(value)
          ? `{ ${Object.entries(value as Record<string, unknown>)
              .map(([k, v]) => `${k}: ${typeof v === "string" ? `"${v}"` : JSON.stringify(v)}`)
              .join(", ")} }`
          : JSON.stringify(value);
    if (display === undefined) display = String(value);
    const max = value && typeof value === "object" ? 140 : 60;
    if (display.length > max) display = display.slice(0, max - 3) + "…";
    return `${key}: ${display}`;
  });
  return `{ ${parts.join(", ")} }`;
}
