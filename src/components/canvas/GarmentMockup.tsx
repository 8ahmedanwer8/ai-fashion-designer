import { useMemo } from "react";

import type { GarmentConstruction, GarmentType, GarmentView } from "@/lib/types";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "@/lib/store/designStore";
import type { GarmentColors } from "@/lib/agent/panels";
import { garmentMarkup } from "@/lib/export/garmentSvg";

interface GarmentMockupProps {
  garment: GarmentType;
  view: GarmentView;
  colors: GarmentColors;
  construction?: GarmentConstruction;
}

/**
 * Colorable garment rendered as SVG. The markup comes from the shared
 * `garmentMarkup` renderer (colors are sanitized there), so the exported PNG
 * matches this exactly, per-panel colors and construction included.
 */
export function GarmentMockup({ garment, view, colors, construction }: GarmentMockupProps) {
  const markup = useMemo(
    () => garmentMarkup(garment, view, colors, "canvas-garment", construction),
    [garment, view, colors, construction],
  );

  return (
    <svg
      width={CANVAS_WIDTH}
      height={CANVAS_HEIGHT}
      viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
      className="pointer-events-none absolute inset-0 h-full w-full select-none"
      aria-label={`${garment} ${view} view`}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}
