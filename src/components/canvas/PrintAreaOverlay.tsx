"use client";

import type { GarmentConstruction, GarmentType, GarmentView } from "@/lib/types";
import { getPrintAreas } from "@/lib/agent/printAreas";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "@/lib/store/designStore";

interface PrintAreaOverlayProps {
  garment: GarmentType;
  view: GarmentView;
  construction?: GarmentConstruction;
}

/**
 * Dashed outlines of the named print areas for the current garment + view.
 * Purely informational (pointer-events-none) — elements are never clipped,
 * the overlay just shows where printing is possible.
 */
export function PrintAreaOverlay({ garment, view, construction }: PrintAreaOverlayProps) {
  const areas = getPrintAreas(garment, view, construction);

  return (
    <svg
      width={CANVAS_WIDTH}
      height={CANVAS_HEIGHT}
      viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
      className="pointer-events-none absolute inset-0 h-full w-full select-none"
      aria-label="Print areas"
    >
      {areas.map((area) => (
        <g key={area.id}>
          <rect
            x={area.rect.x}
            y={area.rect.y}
            width={area.rect.width}
            height={area.rect.height}
            fill="none"
            stroke="rgba(251, 191, 36, 0.55)"
            strokeWidth={1.5}
            strokeDasharray="6 5"
            rx={2}
          />
          {/* Label inside the box's bottom-right corner, so overlapping
              areas (left-chest sits inside front-center) never collide. */}
          <text
            x={area.rect.x + area.rect.width - 4}
            y={area.rect.y + area.rect.height - 5}
            textAnchor="end"
            fill="rgba(251, 191, 36, 0.8)"
            fontSize={8}
            fontFamily="ui-monospace, monospace"
            letterSpacing={1}
          >
            {area.id.toUpperCase()}
          </text>
        </g>
      ))}
    </svg>
  );
}
