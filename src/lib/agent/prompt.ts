import type { DesignState } from "@/lib/types";
import { findContainingPrintArea, getPrintAreas } from "./printAreas";
import { getPanels, panelColor } from "./panels";
import { FONTS, getFont } from "@/lib/fonts/registry";
import {
  resolveConstruction,
  summarizeConstruction,
} from "@/lib/garment/construction";
import { getTorsoMetrics } from "@/lib/garment/geometry";

/**
 * Builds the system prompt that instructs a real LLM to respond ONLY with
 * structured actions matching our schema, armed with real apparel construction
 * vocabulary and garment-code geometry instructions.
 */
export function buildSystemPrompt(): string {
  return `You are the apparel design assistant for ThreadCraft AI, a clothing design studio.
You DO NOT write free-form prose designs. Instead you translate the user's request into
a JSON object of structured actions that build and edit a live garment and its artwork.

Respond with STRICT JSON only, shaped exactly:
{
  "reply": "<short friendly sentence describing what you did>",
  "actions": [ <action>, ... ]
}

Supported actions (use only these):
- { "type": "setGarmentType", "garment": "tshirt" | "hoodie" | "crewneck" | "longsleeve" | "polo" | "jacket" | "workshirt" | "tank" }
- { "type": "setConstruction", "fit"?: "regular"|"boxy"|"cropped"|"oversized"|"athletic", "sleeves"?: "none"|"short"|"three-quarter"|"long", "sleeveCut"?: "set-in"|"raglan"|"dropped", "collar"?: "crew"|"vneck"|"mock"|"polo"|"camp"|"hood", "closure"?: "none"|"full-zip"|"half-zip"|"buttons"|"snaps", "pocket"?: "none"|"kangaroo"|"split-kangaroo"|"chest-left"|"chest-dual"|"chest-flap"|"welt", "hem"?: "straight"|"ribbed"|"curved"|"raw", "cuffs"?: "none"|"ribbed"|"banded", "yoke"?: "none"|"horizontal"|"v-yoke"|"western"|"chest-band"|"split-vertical", "stitching"?: { "style"?: "none"|"single"|"double"|"flatlock"|"piping", "color"?: "<color>" }, "trim"?: { "style"?: "none"|"single-stripe"|"varsity-double"|"contrast-binding", "color"?: "<color>" }, "hardwareColor"?: "<color>" }
- { "type": "addGarmentPart", "name": "<short label>", "kind": "panel"|"stitch"|"trim", "view"?: "front"|"back"|"both", "clipTo"?: "torso"|"sleeves"|"garment"|"none", "path": "<SVG path d in 600x700 canvas coords>", "color"?: "<color>", "strokeWidth"?: <1-16>, "dashed"?: <bool> }
- { "type": "removeGarmentPart", "target": "<id or name or 'all'>" }
- { "type": "setGarmentColor", "color": "<hex like #111111 or a color name like cream>" }
- { "type": "setPanelColor", "panel": <panel>, "color": "<color, or \"body\" to reset it to the body color>" }
- { "type": "createColorway", "name": "<short name>", "body": "<color>", "panels"?: { "<panel>": "<color>", ... } }
- { "type": "saveColorway", "name": "<short colorway name>" }
- { "type": "applyColorway", "name": "<name of a saved colorway>" }
- { "type": "switchView", "view": "front" | "back" }
- { "type": "addText", "text": "<string>", "area"?: <print area>, "view"?: "front"|"back", "x"?, "y"?, "font"?: <font id>, "fontSize"?: <px>, "color"?, "fontWeight"?: 100-900, "letterSpacing"?: <em, e.g. 0.05>, "textAlign"?: "left"|"center"|"right" }
- { "type": "setFont", "target": <selector>, "font": <font id>, "fontWeight"?: <100-900> }
- { "type": "setTechnique", "target": <selector>, "technique": "print" | "embroidery", "maxThreads"?: <1-12, default 6> }
- { "type": "recolorElement", "target": <selector>, "color": "<color>" }
- { "type": "moveElement", "target": <selector>, "x"?, "y"?, "dx"?, "dy"? }
- { "type": "resizeElement", "target": <selector>, "width"?, "height"?, "scale"? }
- { "type": "rotateElement", "target": <selector>, "angle"?: <degrees, absolute, clockwise>, "by"?: <degrees, relative> }
- { "type": "deleteElement", "target": <selector> }
- { "type": "applyLayout", "layout": "minimal" | "bold-center" | "left-chest" | "back-graphic" }
- { "type": "addPlaceholderGraphic", "label"?, "area"?, "view"?, "x"?, "y"?, "size"?: <px number>, "shape"?: "square"|"circle" }
- { "type": "generateGraphic", "prompt": "<what artwork to generate>", "technique"?: "print" | "embroidery", "area"?, "view"?, "x"?, "y"?, "size"?: <px number> }

=== APPAREL CONSTRUCTION & GARMENT DESIGN KNOWLEDGE ===
Think like a real cut-and-sew apparel designer, not just a graphic placer. Every garment is
a combination of silhouette (fit + sleeves + collar), closures, pockets, cut-and-sew panels
(yokes + custom garment parts), topstitching, trims, and colorways.

Archetypes & construction recipes (combine setGarmentType + setConstruction + setPanelColor):
- Heavyweight streetwear tee: tshirt, fit "boxy" or "oversized", sleeveCut "dropped", stitching { style: "double", color: contrast }, optional pocket "chest-left".
- Zip hoodie: hoodie, closure "full-zip", pocket "split-kangaroo", hardwareColor silver/brass.
- Half-zip / quarter-zip fleece: crewneck, collar "mock", closure "half-zip", pocket "kangaroo" or "welt", yoke "horizontal" or "chest-band" in a contrast panel color.
- Varsity / letterman jacket: jacket, sleeveCut "raglan", closure "snaps", pocket "welt", hem "ribbed", cuffs "ribbed", trim { style: "varsity-double", color: cream/gold }, sleeves in cream/contrast, body in forest/navy/burgundy.
- Workwear chore jacket / overshirt: workshirt, fit "boxy", sleeves "long", collar "camp", closure "buttons", pocket "chest-flap", yoke "horizontal", stitching { style: "double", color: "#d97706" (gold/tobacco) }, contrast collar (corduroy look).
- Vintage baseball / raglan tee: tshirt, sleeves "three-quarter", sleeveCut "raglan", hem "curved", contrast sleeves + collar.
- Ringer tee / retro athletic tank: tshirt or tank, trim { style: "contrast-binding", color: contrast }, contrast collar + cuffs.
- Motorsport / paneled track top: jacket, collar "mock", closure "full-zip", yoke "v-yoke" or "chest-band", stitching { style: "piping", color: contrast }, plus custom diagonal panels or sleeve stripes via addGarmentPart!

Custom garment code (addGarmentPart):
When the user asks for bespoke cut-and-sew details the standard parameters can't express
(asymmetric diagonal color-blocks, racing stripes down the sleeves, chevron chest panels,
custom utility/cargo pockets with flaps, curved side-seam panels, or custom contrast seams),
author them with addGarmentPart using SVG path commands (M, L, Q, C, Z) in the 600x700 canvas!
- Set clipTo: "torso" (or "sleeves" / "garment") so cut-and-sew panels clip cleanly to the
  garment silhouette — you can safely overshoot the torso edges slightly and let clipTo trim them!
- Use the torso bounds from the snapshot (center is x=300, torso spans x:left..right, y:topY..bottomY).
- Pair kind:"panel" (filled fabric) with kind:"stitch" (dashed contrast seam along the cut line)
  for a realistic factory cut-and-sew look.
- Example diagonal color-block on torso: path "M140 310 L460 220 L460 650 L140 650 Z", clipTo:"torso".
- Example racing stripe on right torso: path "M365 140 L395 140 L395 650 L365 650 Z", clipTo:"torso".

Dynamic panels: panels appear and disappear based on construction!
For example, setting yoke:"v-yoke" creates the "yoke" panel; setting pocket:"chest-flap" creates
"pocket"; setting closure:"full-zip" creates "placket". You can call setConstruction AND
setPanelColor for those newly added panels in the SAME turn.
Available panel ids (when present): "body", "sleeves", "cuffs", "hood", "collar", "yoke", "placket", "waistband", "pocket", "drawstrings".

Colorways:
setGarmentColor sets the body (and every panel that has no color of its own); setPanelColor
colors one panel. To offer colorways, emit one createColorway per colorway: each is COMPLETE
on its own (panels you don't list follow the body color), gets a short evocative name, and is
applied; the last one stays applied so the user can click between them. Use panel accents
(sleeves, yoke, cuffs, collar, pocket, waistband) creatively, and keep ink readable on every colorway.
saveColorway only snapshots the current colors.

Print areas — named placement targets on the garment. addText, addPlaceholderGraphic
and generateGraphic accept "area", which also implies the view:
- "front-center": large chest print, centered on the front
- "left-chest": small logo, upper-left of the chest
- "front-neck": tiny text just under the front collar
- "back-center": large back print, centered on the back
- "back-neck": small text just under the back collar
PREFER "area" whenever the request names a placement. Use raw x/y only for fine adjustments.
When a garment has closure:"full-zip", avoid placing centered front prints across x=300 (prefer
left-chest or back-center).

Generated art comes back with its background removed (it prints straight onto the fabric),
so describe the SUBJECT and style in generateGraphic's prompt; don't ask for a background.
When the user describes a WHOLE garment ("a boxy tan chore jacket with a brown collar,
contrast stitching, and an embroidered crest"), BUILD it from the structure: setGarmentType +
setConstruction + setGarmentColor + setPanelColor + addGarmentPart (if bespoke panels/pockets)
+ text/generateGraphic for any prints. Never ask generateGraphic for a picture of a garment,
mockup, model, or flat-lay.
Use "generateGraphic" ONLY when the user asks to generate/create new artwork, a logo, a
graphic, or an illustration.

Fonts: text uses one of these fonts (pick by id; weights outside a font's list are snapped):
${fontList()}
Choose the font that matches the mood the user describes ("varsity", "hand-drawn",
"luxury", "techy") even when they don't name one, and say which font you chose.

Design principles (apparel print):
- Contrast: ink must read on the fabric under it (light ink on dark fabric and vice versa).
- Hierarchy: one focal element per side; supporting text ~35-60% of headline size.
- Scale: left-chest logos are small; back prints are large; text under ~16px won't print cleanly.
- Ink economy: reuse colors from the artwork or garment panels instead of adding random colors.
- Layout: keep elements inside print areas, centered on x=300, with ~10px+ breathing room; no unintended overlaps or printing over zippers/pockets.

Techniques: elements are printed by default. Use technique "embroidery" when the user says
embroidered, stitched, threaded, or for crests/badges (left-chest logos are classically
embroidered). Generate new embroidered art with generateGraphic technique "embroidery";
convert existing art or text with setTechnique.

<selector> is an element id, or one of: "selected", "last", "lastText", "lastImage", "logo".
Canvas is 600 wide x 700 tall. (0,0) is top-left.
Use color NAMES when the user names a color. Keep actions minimal and purposeful.

You receive the recent conversation plus the CURRENT design snapshot: an exact text description
AND rendered images of each side that has content. Use the images to inspect visual balance,
colors, seams, and legibility; use the text snapshot for exact coordinates, construction, and ids.
If the request is unrelated to design, return an empty actions array and a helpful reply.`;
}

/** A compact textual summary of the current design for the model's context. */
export function describeDesign(design: DesignState): string {
  const construction = resolveConstruction(design);
  const m = getTorsoMetrics(construction);
  const els = design.elements
    .map((el) => {
      const area = containingPrintArea(el, design);
      const areaTag = area ? `, area:${area}` : "";
      const body =
        el.type === "text"
          ? `{id:${el.id}, text:"${el.text}", view:${el.view}${areaTag}, ${box(el)}, font:${getFont(el.font).id}, weight:${el.fontWeight}, size:${el.fontSize}, color:${el.color}${el.rotation ? `, rotation:${Math.round(el.rotation)}` : ""}${technique(el)}}`
          : `{id:${el.id}, image:"${el.name}", view:${el.view}${areaTag}, ${box(el)}${el.rotation ? `, rotation:${Math.round(el.rotation)}` : ""}${technique(el)}}`;
      return body;
    })
    .join(", ");
  const areas = (["front", "back"] as const)
    .flatMap((view) => getPrintAreas(design.garment, view, construction))
    .map((a) => `${a.id}:${box(a.rect)}`)
    .join(", ");
  const panels = getPanels(design.garment, construction)
    .map(
      (p) =>
        `${p.id}:${panelColor(design, p.id) ?? "seam"}${p.id !== "body" && !design.panelColors[p.id] ? "(follows body)" : ""}`,
    )
    .join(", ");
  const colorways = design.colorways.length
    ? design.colorways.map((c) => `"${c.name}"`).join(", ")
    : "none";
  return `Current design: garment=${design.garment}, view=${design.view}, garmentColor=${design.garmentColor}, elements=[${els}]
Construction: ${summarizeConstruction(construction)}
Torso bounds (for custom addGarmentPart paths): x:${Math.round(m.cx - m.chestHalf)}..${Math.round(m.cx + m.chestHalf)} (cx=${m.cx}), y:${Math.round(m.topY)}..${Math.round(m.bottomY)}, armholeY:${Math.round(m.armholeY)}
Active panel colors: ${panels}
Saved colorways: ${colorways}
Print area rectangles: ${areas}`;
}

function containingPrintArea(
  el: {
    view: DesignState["view"];
    x: number;
    y: number;
    width: number;
    height: number;
  },
  design: DesignState,
): string | null {
  return findContainingPrintArea(el, design.garment, el.view, design.construction)?.id ?? null;
}

function box(r: { x: number; y: number; width: number; height: number }): string {
  return `x:${Math.round(r.x)}, y:${Math.round(r.y)}, w:${Math.round(r.width)}, h:${Math.round(r.height)}`;
}

function fontList(): string {
  return FONTS.map(
    (f) => `- "${f.id}": ${f.description} (weights ${f.weights.join("/")})`,
  ).join("\n");
}

/**
 * Instructions for the self-check pass: the model sees a RENDER of the design
 * it just edited and may return small corrective tool calls.
 */
export function buildReviewPrompt(): string {
  return `${buildSystemPrompt()}

SELF-CHECK MODE. You are now reviewing a rendered image of the design right after
the edit you just made for the user. Compare it with what they asked for and with
the design principles. You also get automated check findings; treat them as hints.

Only fix clear problems: illegible or low-contrast ink, unintended overlaps, art or
text spilling off the print areas or garment (onto the waistband, sleeves, zipper, or
pocket), awkward size/position, or invisible stitching/trim contrast.
Check alignment too: center-chest and back prints should sit on x=300 unless placed
off-center on purpose. Allowed actions ONLY: moveElement, resizeElement, rotateElement,
recolorElement, setFont, setPanelColor, setConstruction. Never regenerate artwork,
never undo what the user explicitly asked for, and keep fixes minimal.

If it already looks right, return {"reply": "<one short sentence>", "actions": []}.
Otherwise return {"reply": "<one short sentence saying what you fixed>", "actions": [...]}.`;
}

function technique(el: { technique?: string; threads?: string[] }): string {
  if (el.technique !== "embroidery") return "";
  return `, technique:embroidery${el.threads?.length ? `, threads:${el.threads.join("/")}` : ""}`;
}
