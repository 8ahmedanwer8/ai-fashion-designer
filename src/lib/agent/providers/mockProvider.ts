import type { DesignState, FontId, PanelId } from "@/lib/types";
import { FONTS, getFont } from "@/lib/fonts/registry";
import type { AgentProvider, ChatTurn } from "./types";
import type { AgentResponse, DesignAction, ElementSelector } from "../actions";
import { hasPanel } from "../panels";
import {
  detectGenerationView,
  isGenerationRequest,
} from "../image/imagePrompt";

/**
 * Mock AI provider — no API key required.
 *
 * Uses lightweight keyword/intent matching to turn natural language into the
 * same structured DesignActions a real LLM would emit. It is intentionally
 * simple but covers the Phase-3 example prompts end-to-end so the whole feature
 * is demoable offline.
 */
export class MockProvider implements AgentProvider {
  readonly id = "mock";

  async generateActions(
    userMessage: string,
    design: DesignState,
    history?: ChatTurn[],
  ): Promise<AgentResponse> {
    // Tiny delay so the UI's "thinking" state is visible.
    await delay(350);

    const msg = userMessage.toLowerCase();
    const actions: DesignAction[] = [];
    // What unqualified references ("make it bigger") point at, from history.
    const implicitTarget = resolveImplicitTarget(msg, history);

    // --- Image generation (explicit "generate artwork" intent) ---
    // This is the ONLY branch that triggers async image generation. When it
    // fires we skip the cheap placeholder-logo/back-graphic branches so the
    // generated image isn't doubled up with a placeholder.
    const wantsGeneration = isGenerationRequest(userMessage);
    if (wantsGeneration) {
      const genView = detectGenerationView(userMessage);
      if (genView && genView !== design.view) {
        actions.push({ type: "switchView", view: genView });
      }
      actions.push({
        type: "generateGraphic",
        prompt: userMessage,
        area: genView === "back" ? "back-center" : "front-center",
      });
      return {
        reply: `Generating artwork for the ${genView ?? design.view}…`,
        actions,
      };
    }

    // --- Garment type ---
    if (/\bhoodie\b/.test(msg) && design.garment !== "hoodie") {
      actions.push({ type: "setGarmentType", garment: "hoodie" });
    } else if (/\b(t-?shirt|tee)\b/.test(msg) && design.garment !== "tshirt") {
      actions.push({ type: "setGarmentType", garment: "tshirt" });
    }

    // --- Colorways: "give me 3 colorways", "save this as Midnight" ---
    const colorwayActions = detectColorways(msg, userMessage, design);
    if (colorwayActions) {
      return { reply: colorwayActions.reply, actions: colorwayActions.actions };
    }

    // --- Panel colors ("red cuffs", "make the hood cream") ---
    const panelActions = detectPanelColors(msg);
    actions.push(...panelActions);

    // --- Garment color ("make it black", "change hoodie to cream") ---
    const garmentColor = detectGarmentColor(msg);
    if (garmentColor) {
      actions.push({ type: "setGarmentColor", color: garmentColor });
    }

    // --- View switches ---
    if (/\bback\b/.test(msg) && !/background/.test(msg)) {
      actions.push({ type: "switchView", view: "back" });
    } else if (/\bfront\b/.test(msg)) {
      actions.push({ type: "switchView", view: "front" });
    }

    // --- Add text ("add bold text on the back: HELLO") ---
    const addTextIntent = detectAddText(msg, userMessage);
    if (addTextIntent) {
      actions.push(addTextIntent);
    }

    // --- Logo / left chest ---
    if (/\b(left chest|chest logo|small logo)\b/.test(msg)) {
      actions.push({
        type: "addPlaceholderGraphic",
        label: "LOGO",
        area: "left-chest",
        size: 70,
      });
    } else if (/\blogo\b/.test(msg) && /\badd\b/.test(msg)) {
      actions.push({
        type: "addPlaceholderGraphic",
        label: "LOGO",
        area: /\bback\b/.test(msg) ? "back-center" : "front-center",
        size: 120,
      });
    }

    // --- Back graphic ---
    if (/\b(back graphic|back print|graphic on the back)\b/.test(msg)) {
      actions.push({ type: "applyLayout", layout: "back-graphic" });
    }

    // --- Minimal / premium styling ---
    if (/\bminimal\b/.test(msg)) {
      actions.push({ type: "applyLayout", layout: "minimal" });
    } else if (/\b(premium|clean|elevated|luxury)\b/.test(msg)) {
      // Premium = dark garment + centered refined text.
      if (!garmentColor) actions.push({ type: "setGarmentColor", color: "#111111" });
      actions.push({ type: "applyLayout", layout: "bold-center" });
    }

    // --- Move logo/text higher/lower/left/right ---
    const moveIntent = detectMove(msg, implicitTarget);
    if (moveIntent) actions.push(moveIntent);

    // --- Technique: "embroider the logo", "make it printed again" ---
    if (/\b(embroider(ed|y)?|stitch(ed)?)\b/.test(msg)) {
      const addIdx = actions.findIndex((a) => a.type === "addText");
      if (addIdx >= 0) {
        // Text added in this request: embroider it afterwards.
        actions.push({ type: "setTechnique", target: "lastText", technique: "embroidery" });
      } else {
        actions.push({ type: "setTechnique", target: implicitTarget, technique: "embroidery" });
      }
    } else if (/\b(screen ?print(ed)?|printed|as a print)\b/.test(msg)) {
      actions.push({ type: "setTechnique", target: implicitTarget, technique: "print" });
    }

    // --- Rotate / tilt / straighten ---
    if (/\b(straighten|level|upright)\b/.test(msg)) {
      actions.push({ type: "rotateElement", target: implicitTarget, angle: 0 });
    } else if (/\b(rotate|tilt|angle|slant)\b/.test(msg)) {
      const deg = Number(msg.match(/(-?\d+)\s*(?:deg|degrees|°)/)?.[1] ?? 12);
      const ccw = /\b(left|counter|anti)/.test(msg) ? -1 : 1;
      actions.push({ type: "rotateElement", target: implicitTarget, by: ccw * Math.abs(deg) });
    }

    // --- Bigger / smaller ---
    const resizeIntent = detectResize(msg, implicitTarget);
    if (resizeIntent) actions.push(resizeIntent);

    // --- Delete ---
    if (/\b(delete|remove)\b/.test(msg)) {
      const target = /logo|graphic|image/.test(msg) ? "logo" : "last";
      actions.push({ type: "deleteElement", target });
    }

    // --- Fonts ("in a varsity font", "make the text hand-drawn") ---
    const font = detectFont(msg);
    if (font) {
      const addIdx = actions.findIndex((a) => a.type === "addText");
      if (addIdx >= 0) {
        // Font for text added in this same request.
        actions[addIdx] = { ...(actions[addIdx] as Extract<DesignAction, { type: "addText" }>), font };
      } else {
        actions.push({ type: "setFont", target: "lastText", font });
      }
    }

    // --- Recolor existing text ("make the text black") ---
    const textColor = detectTextColor(msg);
    if (textColor) {
      actions.push({ type: "recolorElement", target: "lastText", color: textColor });
    }

    const reply = actions.length
      ? buildReply(actions)
      : "I couldn't map that to a design change yet. Try things like \"make it a black hoodie\", \"add a small left chest logo\", or \"move the logo higher\".";

    return { reply, actions };
  }
}

// --- intent detectors ---

/**
 * Resolve what an unqualified reference ("it", "the text") points at. Uses
 * conversation history: if the previous assistant turn placed or generated a
 * graphic, "make it bigger" means that image — otherwise the latest text.
 */
function resolveImplicitTarget(
  msg: string,
  history?: ChatTurn[],
): ElementSelector {
  if (/logo|graphic|image/.test(msg)) return "logo";
  const lastAssistant = [...(history ?? [])]
    .reverse()
    .find((t) => t.role === "assistant");
  const calls = lastAssistant?.toolCalls ?? [];
  // "it" = whatever the last turn acted on: an explicit target first...
  const targeted = [...calls]
    .reverse()
    .find((a): a is Extract<typeof a, { target: ElementSelector }> => "target" in a);
  if (targeted) return targeted.target;
  // ...else what it created.
  const placedGraphic = calls.some(
    (a) => a.type === "generateGraphic" || a.type === "addPlaceholderGraphic",
  );
  return placedGraphic ? "lastImage" : "lastText";
}

const COLOR_WORDS = [
  "black",
  "white",
  "cream",
  "ivory",
  "grey",
  "gray",
  "charcoal",
  "navy",
  "blue",
  "red",
  "maroon",
  "green",
  "olive",
  "forest",
  "brown",
  "tan",
  "beige",
  "orange",
  "yellow",
  "pink",
  "purple",
  "sand",
  "stone",
];

function detectGarmentColor(msg: string): string | null {
  for (const c of COLOR_WORDS) {
    if (!new RegExp(`\\b${c}\\b`).test(msg)) continue;
    // Skip if this color clearly refers to text or a panel, not the garment.
    if (textContext(msg, c) || panelContext(msg, c)) continue;

    // Match when the color sits near a garment word or a change/make phrase.
    const patterns = [
      new RegExp(`\\b${c}\\b[\\w\\s]*\\b(hoodie|t-?shirt|tee|garment)\\b`),
      new RegExp(`\\b(hoodie|t-?shirt|tee|garment)\\b[\\w\\s]*\\b${c}\\b`),
      new RegExp(`\\b(change|make|set|turn)\\b[\\w\\s]*\\bto\\b[\\w\\s]*\\b${c}\\b`),
      new RegExp(`\\bmake\\s+it\\b[\\w\\s]*\\b${c}\\b`),
    ];
    if (patterns.some((re) => re.test(msg))) return c;
  }
  return null;
}

function detectTextColor(msg: string): string | null {
  for (const c of COLOR_WORDS) {
    const re = new RegExp(
      `\\btext\\b(?:\\s+\\w+){0,2}\\s+\\b${c}\\b|\\b${c}\\b(?:\\s+\\w+){0,2}\\s+\\btext\\b`,
    );
    if (re.test(msg)) return c;
  }
  return null;
}

/**
 * True if the color mention is clearly about text, not the garment. Uses a
 * tight window (a few words) so "cream ... make the text black" doesn't get
 * mis-attributed to the text just because both words share a sentence.
 */
function textContext(msg: string, color: string): boolean {
  const re = new RegExp(
    `\\btext\\b(?:\\s+\\w+){0,2}\\s+\\b${color}\\b|\\b${color}\\b(?:\\s+\\w+){0,2}\\s+\\btext\\b`,
  );
  return re.test(msg);
}

/** Mood words → library fonts, only when the message is about type. */
const FONT_MOODS: [RegExp, FontId][] = [
  [/\b(varsity|college|collegiate)\b/, "graduate"],
  [/\b(hand[- ]?drawn|handwritten|marker|graffiti|scribbl\w*)\b/, "permanent-marker"],
  [/\b(serif|elegant|luxury|luxe|classy)\b/, "playfair"],
  [/\b(mono|monospace|techy|code|terminal)\b/, "space-mono"],
  [/\b(gothic|blackletter|old english|metal)\b/, "blackletter"],
  [/\b(condensed|tall|bebas)\b/, "bebas-neue"],
  [/\b(impact|heavy|loud)\b/, "anton"],
  [/\b(sporty|athletic|jersey)\b/, "oswald"],
  [/\b(chunky|wide|blocky)\b/, "archivo-black"],
];

function detectFont(msg: string): FontId | null {
  if (!/\b(font|type|typeface|lettering|letters|text|style)\b/.test(msg)) return null;
  for (const f of FONTS) {
    if (msg.includes(f.label.toLowerCase())) return f.id;
  }
  for (const [re, id] of FONT_MOODS) if (re.test(msg)) return id;
  return null;
}

const PANEL_WORDS: Record<string, PanelId> = {
  sleeves: "sleeves",
  sleeve: "sleeves",
  cuffs: "cuffs",
  cuff: "cuffs",
  hood: "hood",
  waistband: "waistband",
  hem: "waistband",
  pocket: "pocket",
  drawstrings: "drawstrings",
  strings: "drawstrings",
  collar: "collar",
  neckline: "collar",
};
const PANEL_RE = Object.keys(PANEL_WORDS).join("|");

/** "<color> cuffs", "cuffs (to|in) <color>", "make the hood <color>". */
function detectPanelColors(msg: string): DesignAction[] {
  const out: DesignAction[] = [];
  const seen = new Set<PanelId>();
  for (const c of COLOR_WORDS) {
    const re = new RegExp(
      `\\b${c}\\s+(${PANEL_RE})\\b|\\b(${PANEL_RE})\\b(?:\\s+\\w+){0,2}\\s+${c}\\b`,
      "g",
    );
    let m: RegExpExecArray | null;
    while ((m = re.exec(msg)) !== null) {
      const panel = PANEL_WORDS[m[1] ?? m[2]];
      if (!seen.has(panel)) {
        seen.add(panel);
        out.push({ type: "setPanelColor", panel, color: c });
      }
    }
  }
  return out;
}

/** True if the color mention belongs to a panel phrase, not the garment. */
function panelContext(msg: string, color: string): boolean {
  return new RegExp(
    `\\b${color}\\s+(${PANEL_RE})\\b|\\b(${PANEL_RE})\\b(?:\\s+\\w+){0,2}\\s+${color}\\b`,
  ).test(msg);
}

/** Preset palettes the mock uses for "give me N colorways". */
const PRESET_COLORWAYS: { name: string; body: string; panels: Partial<Record<PanelId, string>> }[] = [
  { name: "Midnight", body: "black", panels: { cuffs: "charcoal", waistband: "charcoal", drawstrings: "white" } },
  { name: "Sandstorm", body: "sand", panels: { hood: "cream", cuffs: "brown", waistband: "brown" } },
  { name: "Varsity", body: "navy", panels: { sleeves: "cream", cuffs: "red", waistband: "red", collar: "red" } },
  { name: "Forest", body: "forest", panels: { hood: "olive", pocket: "olive", drawstrings: "cream" } },
];

function detectColorways(
  msg: string,
  original: string,
  design: DesignState,
): { reply: string; actions: DesignAction[] } | null {
  // "save this (as|colorway) <name>"
  const save = original.match(/\bsave\b.*?\b(?:as|called|named)\s+["']?([\w\s-]{1,40}?)["']?\s*$/i);
  if (save && /\b(save)\b/.test(msg)) {
    const name = save[1].replace(/\bcolorway\b/i, "").trim() || "Saved";
    return {
      reply: `Saved the current colors as "${name}".`,
      actions: [{ type: "saveColorway", name }],
    };
  }
  // "apply/switch to/use <name>"
  for (const cw of design.colorways) {
    if (new RegExp(`\\b(apply|use|switch to|go back to|show)\\b.*\\b${escapeRe(cw.name.toLowerCase())}\\b`).test(msg)) {
      return {
        reply: `Switched to the "${cw.name}" colorway.`,
        actions: [{ type: "applyColorway", name: cw.name }],
      };
    }
  }
  // "give me 3 colorways"
  const many = msg.match(/\b(\d|two|three|four|a few|some)\b[\w\s]*\bcolou?rways?\b/);
  if (many) {
    const words: Record<string, number> = { two: 2, three: 3, four: 4, "a few": 3, some: 3 };
    const n = Math.min(4, Math.max(1, Number(many[1]) || words[many[1]] || 3));
    const actions: DesignAction[] = [];
    for (const preset of PRESET_COLORWAYS.slice(0, n)) {
      // Only panels this garment has (a hoodie has no collar, a tee no hood).
      const panels = Object.fromEntries(
        Object.entries(preset.panels).filter(([id]) => hasPanel(design.garment, id as PanelId)),
      );
      actions.push({ type: "createColorway", name: preset.name, body: preset.body, panels });
    }
    const names = PRESET_COLORWAYS.slice(0, n).map((p) => p.name);
    return {
      reply: `Made ${n} colorways: ${joinHuman(names)}. ${names[names.length - 1]} is applied; switch between them in the Colorways list.`,
      actions,
    };
  }
  return null;
}

function escapeRe(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function detectAddText(msg: string, original: string): DesignAction | null {
  if (!/\badd\b.*\btext\b|\btext\b.*\bsay|\bwrite\b|\bput\b.*\btext\b/.test(msg)) {
    // Also handle "add text on the back" without explicit content.
    if (!/\badd\b.*\btext\b/.test(msg)) return null;
  }
  // Try to extract quoted or trailing content.
  const quoted = original.match(/["'“”']([^"'“”']+)["'“”']/);
  const sayMatch = original.match(/(?:say|saying|that says|reads?)\s+(.+)$/i);
  const text = (quoted?.[1] || sayMatch?.[1] || "NEW TEXT")
    // "... CYBER XI in a varsity font" → "CYBER XI"
    .replace(/\s+(?:in|with|using)\s+(?:a|an|the)?\s*[\w\s-]*?\b(?:font|type|typeface|lettering|style)\b.*$/i, "")
    .replace(/\s+(?:on|for)\s+the\s+(?:back|front|chest)\b.*$/i, "")
    .trim()
    .replace(/[.!?,;:]+$/, "") // strip trailing punctuation
    .trim();

  // Named placement: neck/collar text, else view-based center areas.
  const onBack = /\bback\b/.test(msg);
  const area = /\b(neck|collar)\b/.test(msg)
    ? onBack
      ? ("back-neck" as const)
      : ("front-neck" as const)
    : onBack
      ? ("back-center" as const)
      : ("front-center" as const);
  const bold = /\bbold\b/.test(msg);

  return {
    type: "addText",
    text,
    area,
    fontWeight: bold ? 800 : 600,
    fontSize: bold ? 48 : 32,
    textAlign: "center",
  };
}

function detectMove(msg: string, target: ElementSelector): DesignAction | null {
  if (!/\bmove\b|\bnudge\b|\bshift\b|\bhigher\b|\blower\b/.test(msg)) return null;
  const step = 60;
  let dx = 0;
  let dy = 0;
  if (/\bhigher\b|\bup\b/.test(msg)) dy -= step;
  if (/\blower\b|\bdown\b/.test(msg)) dy += step;
  if (/\bleft\b/.test(msg)) dx -= step;
  if (/\bright\b/.test(msg)) dx += step;
  if (dx === 0 && dy === 0) dy = -step; // default "move" = up a bit
  return { type: "moveElement", target, dx, dy };
}

function detectResize(msg: string, target: ElementSelector): DesignAction | null {
  if (/\bbigger|larger|increase|grow\b/.test(msg))
    return { type: "resizeElement", target, scale: 1.4 };
  if (/\bsmaller|tinier|reduce|shrink\b/.test(msg))
    return { type: "resizeElement", target, scale: 0.7 };
  return null;
}

function buildReply(actions: DesignAction[]): string {
  const verbs = actions.map((a) => describeAction(a));
  return `Done — ${joinHuman(verbs)}.`;
}

function describeAction(a: DesignAction): string {
  switch (a.type) {
    case "setGarmentType":
      return `switched to a ${a.garment}`;
    case "setGarmentColor":
      return `recolored the garment ${a.color}`;
    case "setPanelColor":
      return a.color === "body"
        ? `reset the ${a.panel} to the body color`
        : `made the ${a.panel} ${a.color}`;
    case "createColorway":
      return `created the "${a.name}" colorway`;
    case "saveColorway":
      return `saved the "${a.name}" colorway`;
    case "applyColorway":
      return `applied the "${a.name}" colorway`;
    case "switchView":
      return `showing the ${a.view}`;
    case "addText":
      return `added text "${a.text}"${a.font ? ` in ${getFont(a.font).label}` : ""}`;
    case "recolorElement":
      return `recolored the ${humanTarget(a.target)} ${a.color}`;
    case "setFont":
      return `set the ${humanTarget(a.target)} in ${getFont(a.font).label}`;
    case "setTechnique":
      return a.technique === "embroidery"
        ? `embroidered the ${humanTarget(a.target)}`
        : `switched the ${humanTarget(a.target)} to print`;
    case "moveElement":
      return `moved the ${humanTarget(a.target)}`;
    case "resizeElement":
      return `resized the ${humanTarget(a.target)}`;
    case "rotateElement":
      return a.angle === 0 ? `straightened the ${humanTarget(a.target)}` : `rotated the ${humanTarget(a.target)}`;
    case "deleteElement":
      return `removed the ${humanTarget(a.target)}`;
    case "applyLayout":
      return `applied a ${a.layout} layout`;
    case "addPlaceholderGraphic":
      return `placed a ${a.label ?? "graphic"} placeholder`;
    case "generateGraphic":
      return `generated artwork`;
    default:
      return "updated the design";
  }
}

/** Semantic selectors read as plain words in chat replies. */
function humanTarget(target: ElementSelector): string {
  switch (target) {
    case "lastText":
      return "text";
    case "lastImage":
    case "logo":
      return "graphic";
    case "selected":
      return "selected element";
    case "last":
      return "last element";
    default:
      return "element";
  }
}

function joinHuman(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
