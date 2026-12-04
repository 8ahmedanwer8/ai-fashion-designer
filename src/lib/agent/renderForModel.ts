import type { DesignState, GarmentView } from "@/lib/types";
import { designToSvg } from "@/lib/export/designToSvg";
import { svgToPngBlob } from "@/lib/export/exportPng";
import { fontFaceCss, fontsUsed } from "@/lib/fonts/embedFonts";

/**
 * What a model needs to SEE the design: a PNG render of each garment side
 * that has content (or the current side if the garment is empty), drawn with
 * the real fonts and panel colors. Used by every chat turn and the self-check,
 * so the planner and the reviewer look at exactly the same picture.
 */

export interface ModelRender {
  view: GarmentView;
  /** data:image/png;base64,... at 600x700 (about 600 image tokens). */
  src: string;
}

export async function renderDesignViews(design: DesignState): Promise<ModelRender[]> {
  const views = (["front", "back"] as GarmentView[]).filter((v) =>
    design.elements.some((el) => el.view === v),
  );
  if (views.length === 0) views.push(design.view);

  const fontCss = await fontFaceCss(fontsUsed(design));
  return Promise.all(
    views.map(async (view) => {
      const svg = designToSvg(design, { view, background: "#1f1f1f", fontCss });
      const blob = await svgToPngBlob(svg, 1, "#1f1f1f");
      return { view, src: await blobToDataUrl(blob) };
    }),
  );
}

/**
 * The design JSON without image pixels: models get names, boxes and colors
 * from the JSON and the pixels from the renders, so a 1 MB data URL per
 * generated image never travels with every chat message.
 */
export function leanDesign(design: DesignState): DesignState {
  return {
    ...design,
    elements: design.elements.map((el) =>
      el.type === "image" ? { ...el, src: "", originalSrc: undefined, printSrc: undefined } : el,
    ),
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
