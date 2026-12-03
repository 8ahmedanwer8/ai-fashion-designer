import { useMemo } from "react";

import type { GarmentType, GarmentView } from "@/lib/types";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "@/lib/store/designStore";
import type { GarmentColors } from "@/lib/agent/panels";
import { garmentMarkup } from "@/lib/export/garmentSvg";

interface GarmentMockupProps {
  garment: GarmentType;
  view: GarmentView;
  colors: GarmentColors;
}

/**
 * Colorable garment rendered as SVG. The markup comes from the shared
 * `garmentMarkup` renderer (colors are sanitized there), so the exported PNG
 * matches this exactly, per-panel colors included.
 */
export function GarmentMockup({ garment, view, colors }: GarmentMockupProps) {
  const markup = useMemo(
    () => garmentMarkup(garment, view, colors, "canvas-garment"),
    [garment, view, colors],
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
