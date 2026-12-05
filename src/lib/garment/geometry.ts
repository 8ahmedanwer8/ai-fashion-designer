import type {
  GarmentConstruction,
  GarmentView,
  PanelId,
} from "@/lib/types";

/**
 * Parametric garment geometry engine in the 600x700 logical canvas space.
 *
 * Computes all silhouette paths (torso, sleeves, cuffs, collar/hood, waistband,
 * pockets, closures, yokes, topstitching, and trim stripes) from a
 * `GarmentConstruction` object, plus exact bounding metrics so dynamic print
 * areas and AI-authored custom garment parts stay aligned with the garment.
 */

export interface PanelShape {
  panel: PanelId;
  d: string;
  kind: "fill" | "stroke";
  sheen?: boolean;
  /** Optional clip region ("torso" | "sleeves" | "garment"). */
  clipTo?: "torso" | "sleeves" | "garment";
  strokeWidth?: number;
}

export interface DetailPath {
  d: string;
  stroke?: string;
  strokeWidth?: number;
  dasharray?: string;
  fill?: string;
  clipTo?: "torso" | "sleeves" | "garment";
}

export interface TorsoMetrics {
  cx: number;
  topY: number;
  bottomY: number;
  armholeY: number;
  shoulderHalf: number;
  chestHalf: number;
  hemHalf: number;
  neckHalf: number;
  waistbandH: number;
}

export interface GarmentGeometry {
  metrics: TorsoMetrics;
  /** Clip paths for torso, sleeves, and combined garment silhouette. */
  torsoClipPath: string;
  sleevesClipPaths: string[];
  /** Panel shapes in paint order (back to front). */
  panels: PanelShape[];
  /** Structural seam lines drawn in body seam color. */
  details: DetailPath[];
  /** Topstitching paths (drawn in stitching.color or contrast seam). */
  stitchPaths: string[];
  /** Secondary parallel paths for double-needle stitching. */
  doubleStitchPaths: string[];
  /** Trim stripe / binding paths (drawn in trim.color). */
  trimPaths: DetailPath[];
  /** Hardware (zipper teeth, puller, buttons, snaps, eyelets). */
  hardware: DetailPath[];
}

const CX = 300;

export function getTorsoMetrics(c: GarmentConstruction): TorsoMetrics {
  const isHood = c.collar === "hood";
  const topY = isHood ? 196 : 152;

  let shoulderHalf = 122;
  let chestHalf = 136;
  let hemHalf = 136;
  let length = isHood ? 416 : 428;

  switch (c.fit) {
    case "boxy":
      shoulderHalf = 138;
      chestHalf = 152;
      hemHalf = 152;
      length = isHood ? 392 : 398;
      break;
    case "cropped":
      shoulderHalf = 132;
      chestHalf = 144;
      hemHalf = 142;
      length = isHood ? 326 : 334;
      break;
    case "oversized":
      shoulderHalf = 148;
      chestHalf = 162;
      hemHalf = 160;
      length = isHood ? 444 : 454;
      break;
    case "athletic":
      shoulderHalf = 118;
      chestHalf = 128;
      hemHalf = 114;
      length = isHood ? 408 : 422;
      break;
    case "regular":
    default:
      break;
  }

  if (c.sleeveCut === "dropped" && c.sleeves !== "none") {
    shoulderHalf += 12;
  }

  const bottomY = Math.min(646, topY + length);
  const armholeY = topY + (c.sleeves === "none" ? 148 : 136);
  const neckHalf = c.collar === "mock" ? 46 : c.collar === "hood" ? 56 : 52;
  const waistbandH = c.hem === "ribbed" ? 26 : 0;

  return {
    cx: CX,
    topY,
    bottomY,
    armholeY,
    shoulderHalf,
    chestHalf,
    hemHalf,
    neckHalf,
    waistbandH,
  };
}

export function buildGarmentGeometry(
  c: GarmentConstruction,
  view: GarmentView,
): GarmentGeometry {
  const m = getTorsoMetrics(c);
  const { cx, topY, bottomY, armholeY, shoulderHalf, chestHalf, hemHalf, neckHalf, waistbandH } = m;

  const panels: PanelShape[] = [];
  const details: DetailPath[] = [];
  const stitchPaths: string[] = [];
  const doubleStitchPaths: string[] = [];
  const trimPaths: DetailPath[] = [];
  const hardware: DetailPath[] = [];

  const leftShoulderX = cx - shoulderHalf;
  const rightShoulderX = cx + shoulderHalf;
  const leftChestX = cx - chestHalf;
  const rightChestX = cx + chestHalf;
  const leftHemX = cx - hemHalf;
  const rightHemX = cx + hemHalf;

  // --- 1. Torso silhouette -------------------------------------------------
  const hemCurve = c.hem === "curved" ? 20 : 0;
  const hemCorner = c.hem === "ribbed" ? 18 : c.hem === "raw" ? 4 : 14;
  let torsoD: string;

  if (c.sleeves === "none") {
    // Tank top: sculpted inward armholes from narrow straps.
    const strapOuterL = cx - neckHalf - 34;
    const strapOuterR = cx + neckHalf + 34;
    torsoD =
      `M${strapOuterL} ${topY} L${strapOuterR} ${topY} ` +
      `Q${strapOuterR + 4} ${topY + 95} ${rightChestX} ${armholeY} ` +
      `L${rightHemX} ${bottomY - hemCorner} ` +
      `Q${rightHemX} ${bottomY} ${rightHemX - hemCorner} ${bottomY} ` +
      (hemCurve
        ? `Q${cx} ${bottomY + hemCurve} ${leftHemX + hemCorner} ${bottomY} `
        : `L${leftHemX + hemCorner} ${bottomY} `) +
      `Q${leftHemX} ${bottomY} ${leftHemX} ${bottomY - hemCorner} ` +
      `L${leftChestX} ${armholeY} ` +
      `Q${strapOuterL - 4} ${topY + 95} ${strapOuterL} ${topY} Z`;

    if (c.trim.style === "contrast-binding") {
      trimPaths.push(
        { d: `M${strapOuterL} ${topY} Q${strapOuterL - 4} ${topY + 95} ${leftChestX} ${armholeY}`, strokeWidth: 5 },
        { d: `M${strapOuterR} ${topY} Q${strapOuterR + 4} ${topY + 95} ${rightChestX} ${armholeY}`, strokeWidth: 5 },
      );
    }
  } else {
    torsoD =
      `M${leftShoulderX} ${topY} L${rightShoulderX} ${topY} ` +
      `L${rightChestX} ${armholeY} L${rightHemX} ${bottomY - hemCorner} ` +
      `Q${rightHemX} ${bottomY} ${rightHemX - hemCorner} ${bottomY} ` +
      (hemCurve
        ? `Q${cx} ${bottomY + hemCurve} ${leftHemX + hemCorner} ${bottomY} `
        : `L${leftHemX + hemCorner} ${bottomY} `) +
      `Q${leftHemX} ${bottomY} ${leftHemX} ${bottomY - hemCorner} ` +
      `L${leftChestX} ${armholeY} Z`;
  }

  // --- 2. Hood (behind body) -----------------------------------------------
  if (c.collar === "hood") {
    const hoodL = cx - Math.min(shoulderHalf - 16, 98);
    const hoodR = cx + Math.min(shoulderHalf - 16, 98);
    const hoodCrownY = topY - 82;
    const hoodD =
      `M${hoodL} ${topY + 6} Q${cx} ${hoodCrownY} ${hoodR} ${topY + 6} ` +
      `Q${cx + 58} ${topY + 46} ${cx} ${topY + 50} ` +
      `Q${cx - 58} ${topY + 46} ${hoodL} ${topY + 6} Z`;
    panels.push({ panel: "hood", d: hoodD, kind: "fill" });
    if (view === "back") {
      details.push({ d: `M${hoodL} ${topY + 6} Q${cx} ${topY - 44} ${hoodR} ${topY + 6}`, strokeWidth: 3 });
    }
  }

  // --- 3. Sleeves + Cuffs --------------------------------------------------
  const sleevesClipPaths: string[] = [];
  if (c.sleeves !== "none") {
    const sleeveGeo = buildSleeves(c, m);
    sleevesClipPaths.push(sleeveGeo.leftD, sleeveGeo.rightD);

    // Non-raglan sleeves sit behind torso; raglan sleeves overlap shoulders cleanly.
    if (c.sleeveCut !== "raglan") {
      panels.push(
        { panel: "sleeves", d: sleeveGeo.leftD, kind: "fill", sheen: true },
        { panel: "sleeves", d: sleeveGeo.rightD, kind: "fill", sheen: true },
      );
    }

    if (sleeveGeo.cuffLeftD && sleeveGeo.cuffRightD) {
      panels.push(
        { panel: "cuffs", d: sleeveGeo.cuffLeftD, kind: "fill" },
        { panel: "cuffs", d: sleeveGeo.cuffRightD, kind: "fill" },
      );
      if (sleeveGeo.cuffTrim.length && (c.trim.style === "single-stripe" || c.trim.style === "varsity-double")) {
        for (const t of sleeveGeo.cuffTrim) {
          trimPaths.push({ d: t, strokeWidth: c.trim.style === "varsity-double" ? 2.5 : 3.5 });
        }
      }
    }

    if (c.sleeveCut === "dropped") {
      stitchPaths.push(
        `M${leftShoulderX} ${topY + 2} L${leftChestX} ${armholeY}`,
        `M${rightShoulderX} ${topY + 2} L${rightChestX} ${armholeY}`,
      );
      doubleStitchPaths.push(
        `M${leftShoulderX + 5} ${topY + 4} L${leftChestX + 5} ${armholeY}`,
        `M${rightShoulderX - 5} ${topY + 4} L${rightChestX - 5} ${armholeY}`,
      );
    } else if (c.sleeveCut === "set-in") {
      stitchPaths.push(
        `M${leftShoulderX + 3} ${topY + 3} L${leftChestX + 3} ${armholeY - 2}`,
        `M${rightShoulderX - 3} ${topY + 3} L${rightChestX - 3} ${armholeY - 2}`,
      );
      doubleStitchPaths.push(
        `M${leftShoulderX + 8} ${topY + 4} L${leftChestX + 8} ${armholeY - 2}`,
        `M${rightShoulderX - 8} ${topY + 4} L${rightChestX - 8} ${armholeY - 2}`,
      );
    }

    // Body torso comes after set-in/dropped sleeves.
    panels.push({ panel: "body", d: torsoD, kind: "fill", sheen: true });

    if (c.sleeveCut === "raglan") {
      // Raglan sleeves extend up to the collar edge, overlaying torso shoulders.
      const ragLeftD = buildRaglanOverlay(c, m, "left", sleeveGeo.leftD);
      const ragRightD = buildRaglanOverlay(c, m, "right", sleeveGeo.rightD);
      sleevesClipPaths.length = 0;
      sleevesClipPaths.push(ragLeftD, ragRightD);
      panels.push(
        { panel: "sleeves", d: ragLeftD, kind: "fill", sheen: true },
        { panel: "sleeves", d: ragRightD, kind: "fill", sheen: true },
      );
      // Re-push cuffs on top of raglan sleeves if present.
      if (sleeveGeo.cuffLeftD && sleeveGeo.cuffRightD) {
        panels.push(
          { panel: "cuffs", d: sleeveGeo.cuffLeftD, kind: "fill" },
          { panel: "cuffs", d: sleeveGeo.cuffRightD, kind: "fill" },
        );
      }
      stitchPaths.push(
        `M${cx - neckHalf} ${topY + 4} L${leftChestX} ${armholeY}`,
        `M${cx + neckHalf} ${topY + 4} L${rightChestX} ${armholeY}`,
      );
      doubleStitchPaths.push(
        `M${cx - neckHalf + 6} ${topY + 5} L${leftChestX + 6} ${armholeY}`,
        `M${cx + neckHalf - 6} ${topY + 5} L${rightChestX - 6} ${armholeY}`,
      );
    }
  } else {
    panels.push({ panel: "body", d: torsoD, kind: "fill", sheen: true });
  }

  // --- 4. Yoke / Cut-and-Sew color-block panel (clipped to torso) ----------
  if (c.yoke !== "none") {
    const yokeGeo = buildYoke(c.yoke, m);
    if (yokeGeo) {
      panels.push({
        panel: "yoke",
        d: yokeGeo.fillD,
        kind: "fill",
        sheen: true,
        clipTo: "torso",
      });
      if (yokeGeo.seamD) {
        stitchPaths.push(yokeGeo.seamD);
        if (yokeGeo.doubleSeamD) doubleStitchPaths.push(yokeGeo.doubleSeamD);
      }
    }
  }

  // --- 5. Waistband / Hem --------------------------------------------------
  if (c.hem === "ribbed") {
    const wbTop = bottomY - waistbandH;
    const wbD =
      `M${leftHemX + 4} ${wbTop} L${rightHemX - 4} ${wbTop} ` +
      `Q${rightHemX} ${wbTop} ${rightHemX} ${wbTop + 6} ` +
      `L${rightHemX} ${bottomY - 8} Q${rightHemX} ${bottomY} ${rightHemX - 10} ${bottomY} ` +
      `L${leftHemX + 10} ${bottomY} Q${leftHemX} ${bottomY} ${leftHemX} ${bottomY - 8} ` +
      `L${leftHemX} ${wbTop + 6} Q${leftHemX} ${wbTop} ${leftHemX + 4} ${wbTop} Z`;
    panels.push({ panel: "waistband", d: wbD, kind: "fill" });
    stitchPaths.push(`M${leftHemX + 6} ${wbTop - 3} L${rightHemX - 6} ${wbTop - 3}`);
    doubleStitchPaths.push(`M${leftHemX + 6} ${wbTop - 7} L${rightHemX - 6} ${wbTop - 7}`);

    if (c.trim.style === "single-stripe") {
      trimPaths.push({
        d: `M${leftHemX + 4} ${wbTop + waistbandH / 2} L${rightHemX - 4} ${wbTop + waistbandH / 2}`,
        strokeWidth: 4,
      });
    } else if (c.trim.style === "varsity-double") {
      trimPaths.push(
        { d: `M${leftHemX + 4} ${wbTop + 8} L${rightHemX - 4} ${wbTop + 8}`, strokeWidth: 3 },
        { d: `M${leftHemX + 4} ${wbTop + 18} L${rightHemX - 4} ${wbTop + 18}`, strokeWidth: 3 },
      );
    }
  } else {
    const hemY = bottomY - 12;
    if (c.hem === "raw") {
      details.push({
        d: `M${leftHemX + 6} ${bottomY - 3} Q${cx} ${bottomY + (hemCurve ? 12 : 1)} ${rightHemX - 6} ${bottomY - 3}`,
        dasharray: "3 3",
        strokeWidth: 1.5,
      });
    } else {
      stitchPaths.push(
        hemCurve
          ? `M${leftHemX + 8} ${hemY} Q${cx} ${hemY + hemCurve} ${rightHemX - 8} ${hemY}`
          : `M${leftHemX + 8} ${hemY} L${rightHemX - 8} ${hemY}`,
      );
      doubleStitchPaths.push(
        hemCurve
          ? `M${leftHemX + 8} ${hemY - 5} Q${cx} ${hemY - 5 + hemCurve} ${rightHemX - 8} ${hemY - 5}`
          : `M${leftHemX + 8} ${hemY - 5} L${rightHemX - 8} ${hemY - 5}`,
      );
    }
  }

  // --- 6. Front-only Closures & Pockets ------------------------------------
  if (view === "front") {
    buildClosure(c, m, panels, details, stitchPaths, hardware);
    buildPockets(c, m, panels, details, stitchPaths, doubleStitchPaths, hardware);
  }

  // --- 7. Collar / Neckline (front & back) ---------------------------------
  buildCollar(c, view, m, panels, details, trimPaths, hardware);

  return {
    metrics: m,
    torsoClipPath: torsoD,
    sleevesClipPaths,
    panels,
    details,
    stitchPaths,
    doubleStitchPaths,
    trimPaths,
    hardware,
  };
}

// --- Sleeve helper ---------------------------------------------------------

interface SleeveGeo {
  leftD: string;
  rightD: string;
  cuffLeftD?: string;
  cuffRightD?: string;
  cuffTrim: string[];
}

function buildSleeves(c: GarmentConstruction, m: TorsoMetrics): SleeveGeo {
  const { cx, topY, armholeY, shoulderHalf, chestHalf } = m;
  const lsX = cx - shoulderHalf;
  const rsX = cx + shoulderHalf;
  const lcX = cx - chestHalf;
  const rcX = cx + chestHalf;
  const cuffTrim: string[] = [];

  if (c.sleeves === "short") {
    const out = c.fit === "oversized" ? 105 : c.fit === "boxy" ? 96 : 86;
    const drop = c.fit === "oversized" ? 132 : 114;
    const leftD =
      `M${lsX} ${topY} L${lsX - out * 0.62} ${topY + 28} L${lsX - out} ${topY + drop - 20} ` +
      `L${lsX - out + 42} ${topY + drop + 28} L${lcX} ${armholeY} Z`;
    const rightD =
      `M${rsX} ${topY} L${rsX + out * 0.62} ${topY + 28} L${rsX + out} ${topY + drop - 20} ` +
      `L${rsX + out - 42} ${topY + drop + 28} L${rcX} ${armholeY} Z`;

    if (c.cuffs === "banded" || c.cuffs === "ribbed") {
      const lx1 = lsX - out;
      const ly1 = topY + drop - 20;
      const lx2 = lsX - out + 42;
      const ly2 = topY + drop + 28;
      const rx1 = rsX + out;
      const ry1 = ly1;
      const rx2 = rsX + out - 42;
      const ry2 = ly2;
      const cuffLeftD = `M${lx1 + 10} ${ly1 - 9} L${lx2 + 10} ${ly2 - 9} L${lx2} ${ly2} L${lx1} ${ly1} Z`;
      const cuffRightD = `M${rx1 - 10} ${ry1 - 9} L${rx2 - 10} ${ry2 - 9} L${rx2} ${ry2} L${rx1} ${ry1} Z`;
      cuffTrim.push(
        `M${lx1 + 5} ${ly1 - 4.5} L${lx2 + 5} ${ly2 - 4.5}`,
        `M${rx1 - 5} ${ry1 - 4.5} L${rx2 - 5} ${ry2 - 4.5}`,
      );
      return { leftD, rightD, cuffLeftD, cuffRightD, cuffTrim };
    }
    return { leftD, rightD, cuffTrim };
  }

  // Three-quarter or long sleeves.
  const isThreeQuarter = c.sleeves === "three-quarter";
  const sleeveLen = isThreeQuarter ? 245 : 352;
  const wristOut = isThreeQuarter ? 114 : 124;
  const wristW = c.fit === "oversized" ? 66 : 58;

  const wristOuterL = Math.max(18, lsX - wristOut);
  const wristInnerL = wristOuterL + wristW;
  const wristY = Math.min(620, topY + sleeveLen);
  const wristOuterR = Math.min(582, rsX + wristOut);
  const wristInnerR = wristOuterR - wristW;

  const elbowOuterL = lsX - wristOut * 0.72;
  const elbowOuterR = rsX + wristOut * 0.72;
  const elbowY = topY + sleeveLen * 0.45;

  const leftD =
    `M${lsX} ${topY} L${lsX - 58} ${topY + 24} ` +
    `Q${elbowOuterL} ${elbowY} ${wristOuterL} ${wristY} ` +
    `L${wristInnerL} ${wristY + 8} L${lcX - 34} ${armholeY + 75} L${lcX} ${armholeY} Z`;
  const rightD =
    `M${rsX} ${topY} L${rsX + 58} ${topY + 24} ` +
    `Q${elbowOuterR} ${elbowY} ${wristOuterR} ${wristY} ` +
    `L${wristInnerR} ${wristY + 8} L${rcX + 34} ${armholeY + 75} L${rcX} ${armholeY} Z`;

  if (c.cuffs === "ribbed" || c.cuffs === "banded") {
    const ch = c.cuffs === "ribbed" ? 20 : 14;
    const cuffLeftD =
      `M${wristOuterL + 2} ${wristY - ch} L${wristInnerL + 2} ${wristY - ch + 8} ` +
      `L${wristInnerL} ${wristY + 8} L${wristOuterL} ${wristY} Z`;
    const cuffRightD =
      `M${wristOuterR - 2} ${wristY - ch} L${wristInnerR - 2} ${wristY - ch + 8} ` +
      `L${wristInnerR} ${wristY + 8} L${wristOuterR} ${wristY} Z`;
    if (c.trim.style === "varsity-double") {
      cuffTrim.push(
        `M${wristOuterL + 1} ${wristY - ch + 6} L${wristInnerL + 1} ${wristY - ch + 14}`,
        `M${wristOuterL + 0.5} ${wristY - 6} L${wristInnerL + 0.5} ${wristY + 2}`,
        `M${wristOuterR - 1} ${wristY - ch + 6} L${wristInnerR - 1} ${wristY - ch + 14}`,
        `M${wristOuterR - 0.5} ${wristY - 6} L${wristInnerR - 0.5} ${wristY + 2}`,
      );
    } else {
      cuffTrim.push(
        `M${wristOuterL + 1} ${wristY - ch / 2} L${wristInnerL + 1} ${wristY - ch / 2 + 8}`,
        `M${wristOuterR - 1} ${wristY - ch / 2} L${wristInnerR - 1} ${wristY - ch / 2 + 8}`,
      );
    }
    return { leftD, rightD, cuffLeftD, cuffRightD, cuffTrim };
  }

  return { leftD, rightD, cuffTrim };
}

/** Extend a sleeve path inward to the neckline for raglan shoulder color-blocking. */
function buildRaglanOverlay(
  _c: GarmentConstruction,
  m: TorsoMetrics,
  side: "left" | "right",
  baseSleeveD: string,
): string {
  const { cx, topY, armholeY, shoulderHalf, chestHalf, neckHalf } = m;
  const neckX = side === "left" ? cx - neckHalf : cx + neckHalf;
  const shoulderX = side === "left" ? cx - shoulderHalf : cx + shoulderHalf;
  const chestX = side === "left" ? cx - chestHalf : cx + chestHalf;
  // Append the raglan shoulder wedge cleanly onto the sleeve path.
  const wedge = ` M${neckX} ${topY} L${shoulderX} ${topY} L${chestX} ${armholeY} Z`;
  return baseSleeveD + wedge;
}

// --- Yoke / Cut-and-Sew helper ---------------------------------------------

function buildYoke(
  yoke: GarmentConstruction["yoke"],
  m: TorsoMetrics,
): { fillD: string; seamD?: string; doubleSeamD?: string } | null {
  const { cx, topY, bottomY, chestHalf } = m;
  const L = cx - chestHalf - 10;
  const R = cx + chestHalf + 10;

  switch (yoke) {
    case "horizontal": {
      const y = topY + 94;
      return {
        fillD: `M${L} ${topY - 6} L${R} ${topY - 6} L${R} ${y} L${L} ${y} Z`,
        seamD: `M${L + 10} ${y} L${R - 10} ${y}`,
        doubleSeamD: `M${L + 10} ${y - 5} L${R - 10} ${y - 5}`,
      };
    }
    case "v-yoke": {
      const sideY = topY + 78;
      const pointY = topY + 152;
      return {
        fillD: `M${L} ${topY - 6} L${R} ${topY - 6} L${R} ${sideY} L${cx} ${pointY} L${L} ${sideY} Z`,
        seamD: `M${L + 10} ${sideY} L${cx} ${pointY} L${R - 10} ${sideY}`,
        doubleSeamD: `M${L + 10} ${sideY - 5} L${cx} ${pointY - 6} L${R - 10} ${sideY - 5}`,
      };
    }
    case "western": {
      const sideY = topY + 86;
      const midY = topY + 114;
      const peakY = topY + 72;
      return {
        fillD:
          `M${L} ${topY - 6} L${R} ${topY - 6} L${R} ${sideY} ` +
          `Q${cx + 75} ${midY} ${cx + 42} ${peakY + 26} ` +
          `Q${cx} ${midY + 18} ${cx - 42} ${peakY + 26} ` +
          `Q${cx - 75} ${midY} ${L} ${sideY} Z`,
        seamD:
          `M${L + 10} ${sideY} Q${cx - 75} ${midY} ${cx - 42} ${peakY + 26} ` +
          `Q${cx} ${midY + 18} ${cx + 42} ${peakY + 26} Q${cx + 75} ${midY} ${R - 10} ${sideY}`,
      };
    }
    case "chest-band": {
      const y1 = topY + 108;
      const y2 = topY + 190;
      return {
        fillD: `M${L} ${y1} L${R} ${y1} L${R} ${y2} L${L} ${y2} Z`,
        seamD: `M${L + 10} ${y1} L${R - 10} ${y1} M${L + 10} ${y2} L${R - 10} ${y2}`,
      };
    }
    case "split-vertical": {
      return {
        fillD: `M${cx} ${topY - 6} L${R} ${topY - 6} L${R} ${bottomY + 10} L${cx} ${bottomY + 10} Z`,
        seamD: `M${cx} ${topY + 10} L${cx} ${bottomY - 6}`,
        doubleSeamD: `M${cx - 4} ${topY + 10} L${cx - 4} ${bottomY - 6}`,
      };
    }
    default:
      return null;
  }
}

// --- Closure helper --------------------------------------------------------

function buildClosure(
  c: GarmentConstruction,
  m: TorsoMetrics,
  panels: PanelShape[],
  details: DetailPath[],
  stitchPaths: string[],
  hardware: DetailPath[],
) {
  const { cx, topY, bottomY } = m;
  const startY = c.collar === "hood" ? topY + 46 : c.collar === "mock" ? topY - 4 : topY + 22;

  if (c.closure === "full-zip" || c.closure === "half-zip") {
    const endY = c.closure === "full-zip" ? bottomY - 4 : Math.min(bottomY - 80, startY + 148);
    // Zipper tape
    panels.push({
      panel: "placket",
      d: `M${cx - 5} ${startY} L${cx + 5} ${startY} L${cx + 5} ${endY} L${cx - 5} ${endY} Z`,
      kind: "fill",
    });
    // Center seam + teeth ticks
    hardware.push({ d: `M${cx} ${startY} L${cx} ${endY}`, strokeWidth: 2.2, dasharray: "2 3" });
    // Zipper puller
    const pullY = startY + 14;
    hardware.push({
      d: `M${cx - 4} ${pullY - 4} L${cx + 4} ${pullY - 4} L${cx + 3} ${pullY + 10} L${cx - 3} ${pullY + 10} Z`,
      fill: "current",
      strokeWidth: 1.5,
    });
    stitchPaths.push(
      `M${cx - 8} ${startY} L${cx - 8} ${endY}`,
      `M${cx + 8} ${startY} L${cx + 8} ${endY}`,
    );
    return;
  }

  if (c.closure === "buttons" || c.closure === "snaps") {
    const isShortPlacket = c.collar === "polo" || c.collar === "crew" || c.collar === "vneck";
    const endY = isShortPlacket ? Math.min(bottomY - 120, startY + 120) : bottomY - 4;
    const pw = 13;
    panels.push({
      panel: "placket",
      d: `M${cx - pw} ${startY} L${cx + pw} ${startY} L${cx + pw} ${endY} L${cx - pw} ${endY} Z`,
      kind: "fill",
    });
    stitchPaths.push(
      `M${cx - pw + 3} ${startY} L${cx - pw + 3} ${endY}`,
      `M${cx + pw - 3} ${startY} L${cx + pw - 3} ${endY}`,
    );
    const count = isShortPlacket ? 3 : 6;
    const span = endY - startY - 26;
    for (let i = 0; i < count; i++) {
      const by = startY + 16 + (span * i) / (count - 1);
      const r = c.closure === "snaps" ? 4.2 : 3.8;
      hardware.push({
        d: `M${cx - r} ${by} A${r} ${r} 0 1 0 ${cx + r} ${by} A${r} ${r} 0 1 0 ${cx - r} ${by} Z`,
        fill: "current",
        strokeWidth: 1.2,
      });
    }
    if (isShortPlacket) {
      details.push({ d: `M${cx - pw} ${endY} L${cx + pw} ${endY}`, strokeWidth: 2 });
    }
  }
}

// --- Pockets helper --------------------------------------------------------

function buildPockets(
  c: GarmentConstruction,
  m: TorsoMetrics,
  panels: PanelShape[],
  details: DetailPath[],
  stitchPaths: string[],
  doubleStitchPaths: string[],
  hardware: DetailPath[],
) {
  const { cx, topY, bottomY, waistbandH, chestHalf } = m;
  const wbTop = bottomY - waistbandH;

  switch (c.pocket) {
    case "kangaroo": {
      const py2 = wbTop - 16;
      const py1 = py2 - 78;
      const d = `M${cx - 72} ${py1} L${cx + 72} ${py1} L${cx + 88} ${py2} L${cx - 88} ${py2} Z`;
      panels.push({ panel: "pocket", d, kind: "fill" });
      stitchPaths.push(`M${cx - 69} ${py1 + 4} L${cx + 69} ${py1 + 4} L${cx + 84} ${py2 - 4} L${cx - 84} ${py2 - 4} Z`);
      break;
    }
    case "split-kangaroo": {
      const py2 = wbTop - 16;
      const py1 = py2 - 78;
      const gap = 12;
      const leftD = `M${cx - 74} ${py1} L${cx - gap} ${py1} L${cx - gap} ${py2} L${cx - 90} ${py2} Z`;
      const rightD = `M${cx + gap} ${py1} L${cx + 74} ${py1} L${cx + 90} ${py2} L${cx + gap} ${py2} Z`;
      panels.push(
        { panel: "pocket", d: leftD, kind: "fill" },
        { panel: "pocket", d: rightD, kind: "fill" },
      );
      stitchPaths.push(
        `M${cx - 71} ${py1 + 4} L${cx - gap - 3} ${py1 + 4} L${cx - gap - 3} ${py2 - 4} L${cx - 86} ${py2 - 4} Z`,
        `M${cx + gap + 3} ${py1 + 4} L${cx + 71} ${py1 + 4} L${cx + 86} ${py2 - 4} L${cx + gap + 3} ${py2 - 4} Z`,
      );
      break;
    }
    case "chest-left": {
      const px = cx + 32;
      const py = topY + 112;
      const pw = 62;
      const ph = 66;
      const d = `M${px} ${py} L${px + pw} ${py} L${px + pw} ${py + ph - 12} L${px + pw / 2} ${py + ph} L${px} ${py + ph - 12} Z`;
      panels.push({ panel: "pocket", d, kind: "fill" });
      stitchPaths.push(`M${px + 4} ${py + 4} L${px + pw - 4} ${py + 4}`);
      doubleStitchPaths.push(`M${px + 4} ${py + 9} L${px + pw - 4} ${py + 9}`);
      break;
    }
    case "chest-dual": {
      const py = topY + 112;
      const pw = 62;
      const ph = 66;
      for (const px of [cx - 32 - pw, cx + 32]) {
        const d = `M${px} ${py} L${px + pw} ${py} L${px + pw} ${py + ph - 12} L${px + pw / 2} ${py + ph} L${px} ${py + ph - 12} Z`;
        panels.push({ panel: "pocket", d, kind: "fill" });
        stitchPaths.push(`M${px + 4} ${py + 4} L${px + pw - 4} ${py + 4}`);
      }
      break;
    }
    case "chest-flap": {
      const py = topY + 110;
      const pw = 66;
      const ph = 72;
      const flapH = 22;
      for (const px of [cx - 30 - pw, cx + 30]) {
        const bodyD = `M${px} ${py} L${px + pw} ${py} L${px + pw} ${py + ph - 8} Q${px + pw} ${py + ph} ${px + pw - 8} ${py + ph} L${px + 8} ${py + ph} Q${px} ${py + ph} ${px} ${py + ph - 8} Z`;
        const flapD = `M${px - 1} ${py} L${px + pw + 1} ${py} L${px + pw + 1} ${py + flapH - 6} L${px + pw / 2} ${py + flapH + 4} L${px - 1} ${py + flapH - 6} Z`;
        panels.push(
          { panel: "pocket", d: bodyD, kind: "fill" },
          { panel: "pocket", d: flapD, kind: "fill" },
        );
        const bx = px + pw / 2;
        const by = py + flapH - 5;
        hardware.push({
          d: `M${bx - 3} ${by} A3 3 0 1 0 ${bx + 3} ${by} A3 3 0 1 0 ${bx - 3} ${by} Z`,
          fill: "current",
          strokeWidth: 1,
        });
        stitchPaths.push(`M${px + 4} ${py + ph - 5} L${px + pw - 4} ${py + ph - 5}`);
      }
      break;
    }
    case "welt": {
      const py1 = wbTop - 88;
      const py2 = wbTop - 22;
      const lx1 = cx - chestHalf + 30;
      const lx2 = cx - chestHalf + 52;
      const rx1 = cx + chestHalf - 30;
      const rx2 = cx + chestHalf - 52;
      const leftWelt = `M${lx1} ${py2} L${lx2} ${py1} L${lx2 + 10} ${py1 + 3} L${lx1 + 10} ${py2 + 3} Z`;
      const rightWelt = `M${rx1} ${py2} L${rx2} ${py1} L${rx2 - 10} ${py1 + 3} L${rx1 - 10} ${py2 + 3} Z`;
      panels.push(
        { panel: "pocket", d: leftWelt, kind: "fill" },
        { panel: "pocket", d: rightWelt, kind: "fill" },
      );
      details.push(
        { d: `M${lx1} ${py2} L${lx2} ${py1}`, strokeWidth: 2.5 },
        { d: `M${rx1} ${py2} L${rx2} ${py1}`, strokeWidth: 2.5 },
      );
      break;
    }
    default:
      break;
  }
}

// --- Collar helper ---------------------------------------------------------

function buildCollar(
  c: GarmentConstruction,
  view: GarmentView,
  m: TorsoMetrics,
  panels: PanelShape[],
  details: DetailPath[],
  trimPaths: DetailPath[],
  hardware: DetailPath[],
) {
  const { cx, topY, neckHalf } = m;
  const nl = cx - neckHalf;
  const nr = cx + neckHalf;

  if (c.collar === "hood") {
    if (view === "front") {
      // Drawstrings + eyelets
      const dsX1 = cx - 22;
      const dsX2 = cx + 22;
      const dsTop = topY + 38;
      const dsBot = topY + 104;
      panels.push({
        panel: "drawstrings",
        d: `M${dsX1} ${dsTop} L${dsX1} ${dsBot} M${dsX2} ${dsTop} L${dsX2} ${dsBot}`,
        kind: "stroke",
        strokeWidth: 3,
      });
      for (const ex of [dsX1, dsX2]) {
        hardware.push({
          d: `M${ex - 3} ${dsTop} A3 3 0 1 0 ${ex + 3} ${dsTop} A3 3 0 1 0 ${ex - 3} ${dsTop} Z`,
          strokeWidth: 1.8,
        });
      }
    }
    return;
  }

  if (c.collar === "crew") {
    const outerD = view === "front" ? topY + 46 : topY + 24;
    const innerD = view === "front" ? topY + 30 : topY + 14;
    const d = `M${nl} ${topY} Q${cx} ${outerD} ${nr} ${topY} L${nr - 14} ${topY} Q${cx} ${innerD} ${nl + 14} ${topY} Z`;
    panels.push({ panel: "collar", d, kind: "fill" });
    if (c.trim.style === "single-stripe" || c.trim.style === "contrast-binding") {
      trimPaths.push({ d: `M${nl + 7} ${topY} Q${cx} ${(outerD + innerD) / 2} ${nr - 7} ${topY}`, strokeWidth: 3.5 });
    } else if (c.trim.style === "varsity-double") {
      trimPaths.push(
        { d: `M${nl + 4} ${topY} Q${cx} ${outerD - 4} ${nr - 4} ${topY}`, strokeWidth: 2.2 },
        { d: `M${nl + 10} ${topY} Q${cx} ${innerD + 4} ${nr - 10} ${topY}`, strokeWidth: 2.2 },
      );
    }
    return;
  }

  if (c.collar === "vneck") {
    if (view === "front") {
      const d = `M${nl} ${topY} L${cx} ${topY + 62} L${nr} ${topY} L${nr - 14} ${topY} L${cx} ${topY + 44} L${nl + 14} ${topY} Z`;
      panels.push({ panel: "collar", d, kind: "fill" });
      if (c.trim.style === "single-stripe" || c.trim.style === "varsity-double") {
        trimPaths.push({ d: `M${nl + 7} ${topY} L${cx} ${topY + 53} L${nr - 7} ${topY}`, strokeWidth: 3 });
      }
    } else {
      const d = `M${nl} ${topY} Q${cx} ${topY + 24} ${nr} ${topY} L${nr - 14} ${topY} Q${cx} ${topY + 14} ${nl + 14} ${topY} Z`;
      panels.push({ panel: "collar", d, kind: "fill" });
    }
    return;
  }

  if (c.collar === "mock") {
    const h = 24;
    const d =
      `M${nl} ${topY + 6} L${nl + 6} ${topY - h} Q${cx} ${topY - h - 6} ${nr - 6} ${topY - h} ` +
      `L${nr} ${topY + 6} Q${cx} ${topY + 18} ${nl} ${topY + 6} Z`;
    panels.push({ panel: "collar", d, kind: "fill" });
    if (c.trim.style === "single-stripe") {
      trimPaths.push({ d: `M${nl + 3} ${topY - h / 2 + 2} Q${cx} ${topY - h / 2 + 8} ${nr - 3} ${topY - h / 2 + 2}`, strokeWidth: 3.5 });
    } else if (c.trim.style === "varsity-double") {
      trimPaths.push(
        { d: `M${nl + 4} ${topY - h + 7} Q${cx} ${topY - h + 11} ${nr - 4} ${topY - h + 7}`, strokeWidth: 2.5 },
        { d: `M${nl + 2} ${topY - 3} Q${cx} ${topY + 4} ${nr - 2} ${topY - 3}`, strokeWidth: 2.5 },
      );
    }
    return;
  }

  if (c.collar === "polo") {
    // Back stand
    const standD = `M${nl} ${topY + 2} Q${cx} ${topY - 16} ${nr} ${topY + 2} Q${cx} ${topY + 14} ${nl} ${topY + 2} Z`;
    panels.push({ panel: "collar", d: standD, kind: "fill" });
    if (view === "front") {
      // Left & right folded collar points
      const leftPoint = `M${nl} ${topY + 2} L${cx - 6} ${topY + 26} L${nl - 12} ${topY + 42} L${nl - 6} ${topY + 8} Z`;
      const rightPoint = `M${nr} ${topY + 2} L${cx + 6} ${topY + 26} L${nr + 12} ${topY + 42} L${nr + 6} ${topY + 8} Z`;
      panels.push(
        { panel: "collar", d: leftPoint, kind: "fill" },
        { panel: "collar", d: rightPoint, kind: "fill" },
      );
      if (c.trim.style === "single-stripe" || c.trim.style === "varsity-double") {
        trimPaths.push(
          { d: `M${nl - 10} ${topY + 38} L${cx - 8} ${topY + 23}`, strokeWidth: 2.5 },
          { d: `M${nr + 10} ${topY + 38} L${cx + 8} ${topY + 23}`, strokeWidth: 2.5 },
        );
      }
    } else {
      details.push({ d: `M${nl + 6} ${topY + 6} Q${cx} ${topY + 20} ${nr - 6} ${topY + 6}`, strokeWidth: 2 });
    }
    return;
  }

  if (c.collar === "camp") {
    const standD = `M${nl} ${topY + 2} Q${cx} ${topY - 12} ${nr} ${topY + 2} Q${cx} ${topY + 14} ${nl} ${topY + 2} Z`;
    panels.push({ panel: "collar", d: standD, kind: "fill" });
    if (view === "front") {
      // Open notched camp lapels
      const leftLapel = `M${nl} ${topY + 2} L${cx - 4} ${topY + 48} L${nl - 20} ${topY + 44} L${nl - 8} ${topY + 10} Z`;
      const rightLapel = `M${nr} ${topY + 2} L${cx + 4} ${topY + 48} L${nr + 20} ${topY + 44} L${nr + 8} ${topY + 10} Z`;
      panels.push(
        { panel: "collar", d: leftLapel, kind: "fill" },
        { panel: "collar", d: rightLapel, kind: "fill" },
      );
    }
  }
}
