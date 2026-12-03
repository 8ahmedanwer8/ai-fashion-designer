"use client";

import { useDesignStore } from "@/lib/store/designStore";
import { applyActions } from "@/lib/agent/applyActions";

/**
 * Rotation slider for any element. Snaps go through the same `rotateElement`
 * action the AI uses; dragging the slider updates live.
 */
export function RotationControl({ id, rotation }: { id: string; rotation: number }) {
  const updateElement = useDesignStore((s) => s.updateElement);
  const rotate = (angle: number) =>
    applyActions([{ type: "rotateElement", target: id, angle }]);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">Rotation</span>
        <span className="font-mono text-[10px] text-muted-foreground">
          {Math.round(rotation)}°
        </span>
      </div>
      <input
        type="range"
        min={-180}
        max={180}
        step={1}
        value={rotation}
        onChange={(e) => updateElement(id, { rotation: Number(e.target.value) })}
        className="w-full accent-sky-400"
        aria-label="Rotation"
      />
      <div className="flex gap-1">
        {[-15, 0, 15].map((a) => (
          <button
            key={a}
            onClick={() => rotate(a === 0 ? 0 : rotation + a)}
            className="flex-1 rounded border border-border py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground"
          >
            {a === 0 ? "0°" : `${a > 0 ? "+" : ""}${a}°`}
          </button>
        ))}
      </div>
    </div>
  );
}
