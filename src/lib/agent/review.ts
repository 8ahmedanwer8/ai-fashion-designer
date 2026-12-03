import type { DesignState, GarmentView } from "@/lib/types";
import { useDesignStore } from "@/lib/store/designStore";
import { designToSvg } from "@/lib/export/designToSvg";
import { svgToPngBlob } from "@/lib/export/exportPng";
import { fontFaceCss, fontsUsed } from "@/lib/fonts/embedFonts";
import { formatActionParams, type DesignAction, type DesignActionType } from "./actions";
import { applyActions } from "./applyActions";
import { checkDesign, type DesignIssue } from "./designCheck";
import { validateActions } from "./validateActions";

/**
 * The self-check pass, run once after an AI turn changed the design.
 *
 * 1. Deterministic checks (designCheck) — always.
 * 2. Live mode: render each side that has content to PNG and let a vision
 *    model look at it, with the check findings as hints. Its corrective tool
 *    calls are validated like any model output and limited to small
 *    adjustments (no regeneration, no view switching, no deletes).
 * 3. Mock mode, or if the reviewer is unavailable: apply the checks' own safe
 *    fixes (e.g. recolor illegible text).
 *
 * One pass per turn, never a loop.
 */

export interface SelfCheckResult {
  reply: string;
  actions: DesignAction[];
  appliedSummaries: string[];
  /** Findings that are still present after the fixes. */
  remaining: DesignIssue[];
  usedVision: boolean;
}

const ALLOWED: ReadonlySet<DesignActionType> = new Set<DesignActionType>([
  "moveElement",
  "resizeElement",
  "rotateElement",
  "recolorElement",
  "setFont",
  "setPanelColor",
]);

export async function runSelfCheck(
  request: string,
  { vision, turnActions = [] }: { vision: boolean; turnActions?: DesignAction[] },
): Promise<SelfCheckResult> {
  const design = useDesignStore.getState().design;
  const findings = checkDesign(design);

  let actions: DesignAction[] = [];
  let reply = "";
  let usedVision = false;

  if (vision) {
    try {
      const review = await reviewWithVision(request, design, findings, turnActions);
      actions = review.actions;
      reply = review.reply;
      usedVision = true;
    } catch (err) {
      console.warn("Visual self-check unavailable; using rule checks only.", err);
    }
  }
  if (!usedVision) {
    const fixable = findings.filter((f) => f.fix);
    actions = fixable.map((f) => f.fix!);
    if (fixable.length) {
      reply = `${fixable.map((f) => f.message).join(" ")} Fixed ${fixable.length === 1 ? "it" : "them"}.`;
    }
  }

  let appliedSummaries = actions.length ? applyActions(actions) : [];
  let remaining = checkDesign(useDesignStore.getState().design);

  // Never leave it worse than we found it: if the reviewer's fixes add
  // problems the rule checks can see, put the design back.
  if (usedVision && actions.length && remaining.length > findings.length) {
    useDesignStore.setState({ design });
    appliedSummaries = [];
    actions = [];
    remaining = findings;
    reply = "I tried an adjustment but it introduced new problems, so I left the design as it was.";
  }

  if (!reply) {
    reply = appliedSummaries.length
      ? `Fixed ${appliedSummaries.length === 1 ? "an issue" : `${appliedSummaries.length} issues`} I spotted.`
      : remaining.length
        ? "Checked the design; a few notes below."
        : "Checked the design: looks good.";
  }
  return { reply, actions, appliedSummaries, remaining, usedVision };
}

async function reviewWithVision(
  request: string,
  design: DesignState,
  findings: DesignIssue[],
  turnActions: DesignAction[],
): Promise<{ reply: string; actions: DesignAction[] }> {
  const views = (["front", "back"] as GarmentView[]).filter((v) =>
    design.elements.some((el) => el.view === v),
  );
  if (views.length === 0) views.push(design.view);

  const fontCss = await fontFaceCss(fontsUsed(design));
  const renders = await Promise.all(
    views.map(async (view) => {
      const svg = designToSvg(design, { view, background: "#1f1f1f", fontCss });
      const blob = await svgToPngBlob(svg, 1, "#1f1f1f");
      return { view, src: await blobToDataUrl(blob) };
    }),
  );

  // Image data stays out of the JSON design (the renders carry the pixels).
  const lean: DesignState = {
    ...design,
    elements: design.elements.map((el) =>
      el.type === "image" ? { ...el, src: "", originalSrc: undefined } : el,
    ),
  };

  const res = await fetch("/api/review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      request,
      design: lean,
      renders,
      findings: findings.map((f) => f.message),
      // What the assistant changed this turn, so it can own (and fix) it.
      turnCalls: turnActions.map((a) => `${a.type} ${formatActionParams(a)}`),
    }),
  });
  if (!res.ok) throw new Error(`review ${res.status}: ${await res.text().catch(() => "")}`);
  const data = (await res.json()) as { reply?: string; actions?: unknown };
  const { valid } = validateActions(data.actions ?? []);
  return {
    reply: typeof data.reply === "string" ? data.reply : "",
    actions: valid.filter((a) => ALLOWED.has(a.type)),
  };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
