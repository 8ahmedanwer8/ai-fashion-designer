/**
 * ThreadCraft AI — core domain types.
 *
 * The entire design is represented as a single structured JSON object
 * (see `DesignState`). This is the single source of truth that:
 *   - the canvas renders from
 *   - the left panel + layers panel edit
 *   - (in a later phase) the AI agent mutates via tool calls
 *     such as addText / moveElement / resizeElement / setGarmentColor.
 */

export type GarmentType =
  | "tshirt"
  | "hoodie"
  | "crewneck"
  | "longsleeve"
  | "polo"
  | "jacket"
  | "workshirt"
  | "tank";

export type FitStyle = "regular" | "boxy" | "cropped" | "oversized" | "athletic";
export type SleeveLength = "none" | "short" | "three-quarter" | "long";
export type SleeveCut = "set-in" | "raglan" | "dropped";
export type CollarStyle = "crew" | "vneck" | "mock" | "polo" | "camp" | "hood";
export type ClosureStyle = "none" | "full-zip" | "half-zip" | "buttons" | "snaps";
export type PocketStyle =
  | "none"
  | "kangaroo"
  | "split-kangaroo"
  | "chest-left"
  | "chest-dual"
  | "chest-flap"
  | "welt";
export type HemStyle = "straight" | "ribbed" | "curved" | "raw";
export type CuffStyle = "none" | "ribbed" | "banded";
export type YokeStyle =
  | "none"
  | "horizontal"
  | "v-yoke"
  | "western"
  | "chest-band"
  | "split-vertical";
export type StitchStyle = "none" | "single" | "double" | "flatlock" | "piping";
export type TrimStyle = "none" | "single-stripe" | "varsity-double" | "contrast-binding";

/**
 * Custom cut-and-sew panel, pocket, trim, or seam authored as validated SVG
 * path geometry in the 600x700 canvas space and clipped to the garment.
 */
export interface CustomGarmentPart {
  id: string;
  name: string;
  kind: "panel" | "stitch" | "trim";
  view: "front" | "back" | "both";
  /** Which silhouette clip mask constrains this part so it stays on the garment. */
  clipTo: "torso" | "sleeves" | "garment" | "none";
  /** Validated SVG path `d` string in 600x700 coordinates. */
  path: string;
  color?: string;
  strokeWidth?: number;
  dashed?: boolean;
}

/** Full parametric construction specification of a garment. */
export interface GarmentConstruction {
  fit: FitStyle;
  sleeves: SleeveLength;
  sleeveCut: SleeveCut;
  collar: CollarStyle;
  closure: ClosureStyle;
  pocket: PocketStyle;
  hem: HemStyle;
  cuffs: CuffStyle;
  yoke: YokeStyle;
  stitching: {
    style: StitchStyle;
    color?: string;
  };
  trim: {
    style: TrimStyle;
    color?: string;
  };
  hardwareColor?: string;
  customParts?: CustomGarmentPart[];
}

export type GarmentView = "front" | "back";

export type ElementType = "text" | "image";

/** Properties shared by every element placed on the garment. */
interface BaseElement {
  id: string;
  type: ElementType;
  /** Which side of the garment this element lives on. */
  view: GarmentView;
  /** Position of the element's top-left corner, in canvas px. */
  x: number;
  y: number;
  /** Bounding-box size in canvas px. */
  width: number;
  height: number;
  /** Stacking order — higher renders on top. */
  zIndex: number;
  /** Clockwise rotation in degrees around the box center (default 0). */
  rotation?: number;
  /** How it's applied to the fabric (default "print"). */
  technique?: Technique;
  /** Embroidery thread colors (hex), for the design sheet / production. */
  threads?: string[];
}

/** Decoration method. Embroidery renders stitched and uses few thread colors. */
export type Technique = "print" | "embroidery";

/** Fonts in the library (see lib/fonts/registry.ts). */
export type FontId =
  | "inter"
  | "bebas-neue"
  | "anton"
  | "oswald"
  | "graduate"
  | "archivo-black"
  | "permanent-marker"
  | "playfair"
  | "space-mono"
  | "blackletter";

export interface TextElement extends BaseElement {
  type: "text";
  text: string;
  /** Library font; missing means the default (Inter). */
  font?: FontId;
  fontSize: number;
  color: string;
  fontWeight: number;
  /** Letter spacing in em, used for the streetwear "tracked-out" look. */
  letterSpacing: number;
  textAlign: "left" | "center" | "right";
}

export interface ImageElement extends BaseElement {
  type: "image";
  /** Data URL (Phase 1: uploaded images are stored inline as base64). */
  src: string;
  /** Human-friendly label shown in the layers panel. */
  name: string;
  /** The image before background removal, so it can be restored. */
  originalSrc?: string;
  /** The image before conversion to embroidery threads, so it can revert. */
  printSrc?: string;
}

export type DesignElement = TextElement | ImageElement;

/**
 * Named, separately colorable parts of a garment. Which ones exist depends on
 * the garment type (see lib/agent/panels.ts). "body" is the base color.
 */
export type PanelId =
  | "body"
  | "sleeves"
  | "cuffs"
  | "hood"
  | "waistband"
  | "pocket"
  | "drawstrings"
  | "collar"
  | "yoke"
  | "placket";

/** Per-panel color overrides; a missing panel follows the body color. */
export type PanelColors = Partial<Record<PanelId, string>>;

/** A saved, named set of garment colors that can be re-applied. */
export interface Colorway {
  id: string;
  name: string;
  garmentColor: string;
  panelColors: PanelColors;
}

/** The full design document. This is the JSON that gets saved/exported. */
export interface DesignState {
  garment: GarmentType;
  view: GarmentView;
  /** Parametric construction overrides; missing fields fall back to the garment preset. */
  construction?: GarmentConstruction;
  /** Body color, and the default for every panel without an override. */
  garmentColor: string;
  panelColors: PanelColors;
  colorways: Colorway[];
  elements: DesignElement[];
}
