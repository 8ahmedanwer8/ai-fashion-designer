"use client";

import type { FontId, TextElement } from "@/lib/types";
import { useDesignStore } from "@/lib/store/designStore";
import { applyActions } from "@/lib/agent/applyActions";
import { FONTS, getFont } from "@/lib/fonts/registry";
import { fontStack } from "@/lib/fonts/loaded";
import { cn } from "@/lib/utils";
import { RotationControl } from "./RotationControl";
import { TechniqueControl } from "./TechniqueControl";

/**
 * Style panel for the selected text layer: content, font, weight, color.
 *
 * Font changes go through the same `setFont` action the AI emits (via
 * applyActions), so manual and AI restyles share one code path, including
 * re-fitting the box to the new font's width.
 */
export function TextControls() {
  const selected = useDesignStore((s) =>
    s.design.elements.find((el) => el.id === s.selectedElementId),
  );
  const updateElement = useDesignStore((s) => s.updateElement);
  if (!selected || selected.type !== "text") return null;
  const el = selected as TextElement;
  const font = getFont(el.font);

  function setFont(id: FontId) {
    applyActions([{ type: "setFont", target: el.id, font: id }]);
  }

  return (
    <div className="flex flex-col gap-3">
      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        Text
      </span>

      <input
        value={el.text}
        onChange={(e) => updateElement(el.id, { text: e.target.value })}
        className="h-8 rounded-md border border-border bg-transparent px-2 text-sm uppercase outline-none focus-visible:border-ring/60"
        aria-label="Text content"
      />

      <div className="grid grid-cols-2 gap-1.5">
        {FONTS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFont(f.id)}
            title={`${f.label}: ${f.description}`}
            className={cn(
              "truncate rounded-md border px-2 py-1.5 text-left text-[13px] leading-tight transition-colors",
              f.id === font.id
                ? "border-sky-400 bg-sky-400/10"
                : "border-border hover:bg-accent",
            )}
            style={{ fontFamily: fontStack(f.id) }}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <div className="flex flex-1 flex-wrap gap-1">
          {font.weights.map((w) => (
            <button
              key={w}
              onClick={() => updateElement(el.id, { fontWeight: w })}
              className={cn(
                "rounded border px-1.5 py-0.5 font-mono text-[10px]",
                el.fontWeight === w
                  ? "border-sky-400 text-foreground"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
              aria-label={`Weight ${w}`}
            >
              {w}
            </button>
          ))}
        </div>
        <label
          className="relative h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-md border border-border"
          style={{ backgroundColor: el.color }}
          title="Text color"
        >
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(el.color) ? el.color : "#ffffff"}
            onChange={(e) => updateElement(el.id, { color: e.target.value })}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label="Text color"
          />
        </label>
      </div>

      <TechniqueControl el={el} />
      <RotationControl id={el.id} rotation={el.rotation ?? 0} />
    </div>
  );
}
