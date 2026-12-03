"use client";

import { useState } from "react";

import type { Colorway, DesignState, GarmentType, GarmentView } from "@/lib/types";
import { useDesignStore } from "@/lib/store/designStore";
import { getPanels, panelColor } from "@/lib/agent/panels";
import { cn } from "@/lib/utils";

const GARMENTS: { value: GarmentType; label: string }[] = [
  { value: "tshirt", label: "T-Shirt" },
  { value: "hoodie", label: "Hoodie" },
];

const VIEWS: { value: GarmentView; label: string }[] = [
  { value: "front", label: "Front" },
  { value: "back", label: "Back" },
];

/** Common garment-color swatches plus a freeform picker. */
const SWATCHES = [
  "#111111",
  "#ffffff",
  "#6b7280",
  "#1e3a8a",
  "#7f1d1d",
  "#14532d",
  "#b45309",
  "#9d174d",
];

export function GarmentControls() {
  const garment = useDesignStore((s) => s.design.garment);
  const view = useDesignStore((s) => s.design.view);
  const garmentColor = useDesignStore((s) => s.design.garmentColor);
  const setGarment = useDesignStore((s) => s.setGarment);
  const setView = useDesignStore((s) => s.setView);
  const setGarmentColor = useDesignStore((s) => s.setGarmentColor);

  return (
    <div className="flex flex-col gap-6">
      {/* Garment type */}
      <Section label="Garment">
        <div className="grid grid-cols-2 gap-2">
          {GARMENTS.map((g) => (
            <button
              key={g.value}
              onClick={() => setGarment(g.value)}
              className={cn(
                "rounded-md border px-3 py-2.5 text-sm font-medium transition-colors",
                garment === g.value
                  ? "border-transparent bg-primary text-primary-foreground"
                  : "border-border text-foreground hover:bg-accent",
              )}
            >
              {g.label}
            </button>
          ))}
        </div>
      </Section>

      {/* View toggle */}
      <Section label="View">
        <div className="flex rounded-md border border-border p-0.5">
          {VIEWS.map((v) => (
            <button
              key={v.value}
              onClick={() => setView(v.value)}
              className={cn(
                "flex-1 rounded-[5px] px-3 py-1.5 text-sm font-medium transition-colors",
                view === v.value
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {v.label}
            </button>
          ))}
        </div>
      </Section>

      {/* Body color */}
      <Section label="Body Color">
        <div className="grid grid-cols-8 gap-1.5">
          {SWATCHES.map((c) => (
            <button
              key={c}
              onClick={() => setGarmentColor(c)}
              style={{ backgroundColor: c }}
              className={cn(
                "aspect-square rounded-md border transition-transform hover:scale-110",
                garmentColor.toLowerCase() === c.toLowerCase()
                  ? "border-sky-400 ring-1 ring-sky-400"
                  : "border-border",
              )}
              aria-label={`Set color ${c}`}
            />
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <label className="relative h-8 w-8 cursor-pointer overflow-hidden rounded-md border border-border">
            <input
              type="color"
              value={garmentColor}
              onChange={(e) => setGarmentColor(e.target.value)}
              className="absolute -left-1 -top-1 h-10 w-10 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>
          <span className="font-mono text-xs uppercase text-muted-foreground">
            {garmentColor}
          </span>
        </div>
      </Section>

      <PanelColors />
      <Colorways />
    </div>
  );
}

/** Per-panel colors: everything except the body, which has its own section. */
function PanelColors() {
  const design = useDesignStore((s) => s.design);
  const setPanelColor = useDesignStore((s) => s.setPanelColor);
  const panels = getPanels(design.garment).filter((p) => p.id !== "body");

  return (
    <Section label="Panels">
      <div className="grid grid-cols-2 gap-1.5">
        {panels.map((p) => {
          const own = design.panelColors[p.id];
          const shown = panelColor(design, p.id) ?? design.garmentColor;
          return (
            <div
              key={p.id}
              className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5"
            >
              <label
                className="relative h-5 w-5 shrink-0 cursor-pointer overflow-hidden rounded border border-border"
                style={{ backgroundColor: shown }}
                title={`${p.label} color`}
              >
                <input
                  type="color"
                  value={toHex(shown)}
                  onChange={(e) => setPanelColor(p.id, e.target.value)}
                  className="absolute inset-0 cursor-pointer opacity-0"
                  aria-label={`${p.label} color`}
                />
              </label>
              <span
                className={cn(
                  "flex-1 truncate text-xs",
                  own ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {p.label}
              </span>
              {own && (
                <button
                  onClick={() => setPanelColor(p.id, null)}
                  className="text-xs text-muted-foreground hover:text-foreground"
                  title="Reset to body color"
                  aria-label={`Reset ${p.label}`}
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/** Saved colorways: apply with a click, save the current colors by name. */
function Colorways() {
  const design = useDesignStore((s) => s.design);
  const saveColorway = useDesignStore((s) => s.saveColorway);
  const applyColorway = useDesignStore((s) => s.applyColorway);
  const deleteColorway = useDesignStore((s) => s.deleteColorway);
  const [name, setName] = useState("");

  function save() {
    saveColorway(name || `Colorway ${design.colorways.length + 1}`);
    setName("");
  }

  return (
    <Section label="Colorways">
      {design.colorways.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {design.colorways.map((cw) => {
            const active = matches(design, cw);
            return (
              <div
                key={cw.id}
                className={cn(
                  "group flex items-center gap-2 rounded-md border px-2 py-1.5 transition-colors",
                  active ? "border-sky-400 bg-sky-400/5" : "border-border hover:bg-accent",
                )}
              >
                <button
                  onClick={() => applyColorway(cw.id)}
                  className="flex flex-1 items-center gap-2 text-left"
                  title={`Apply ${cw.name}`}
                >
                  <ColorwaySwatch colorway={cw} garment={design.garment} />
                  <span className="truncate text-xs">{cw.name}</span>
                </button>
                <button
                  onClick={() => deleteColorway(cw.id)}
                  className="text-xs text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100"
                  aria-label={`Delete ${cw.name}`}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}
      <div className="flex gap-1.5">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
          placeholder="Name this colorway"
          className="h-8 min-w-0 flex-1 rounded-md border border-border bg-transparent px-2 text-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring/60"
        />
        <button
          onClick={save}
          className="h-8 rounded-md border border-border px-2.5 text-xs hover:bg-accent"
        >
          Save
        </button>
      </div>
    </Section>
  );
}

/** Body color as the base, with the panel accents as stripes. */
function ColorwaySwatch({
  colorway,
  garment,
}: {
  colorway: Colorway;
  garment: GarmentType;
}) {
  const accents = getPanels(garment)
    .filter((p) => p.id !== "body" && colorway.panelColors[p.id])
    .map((p) => colorway.panelColors[p.id]!)
    .filter((c, i, all) => all.indexOf(c) === i)
    .slice(0, 3);
  return (
    <span className="flex h-5 w-8 shrink-0 overflow-hidden rounded border border-border">
      <span className="flex-[2]" style={{ backgroundColor: colorway.garmentColor }} />
      {accents.map((c) => (
        <span key={c} className="flex-1" style={{ backgroundColor: c }} />
      ))}
    </span>
  );
}

function matches(design: DesignState, cw: Colorway): boolean {
  if (design.garmentColor.toLowerCase() !== cw.garmentColor.toLowerCase()) return false;
  const a = design.panelColors;
  const b = cw.panelColors;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof typeof a>;
  for (const k of Array.from(keys)) {
    if ((a[k] ?? "").toLowerCase() !== (b[k] ?? "").toLowerCase()) return false;
  }
  return true;
}

/** <input type=color> only accepts #rrggbb. */
function toHex(color: string): string {
  if (/^#[0-9a-f]{6}$/i.test(color)) return color;
  if (/^#[0-9a-f]{3}$/i.test(color))
    return "#" + color.slice(1).split("").map((c) => c + c).join("");
  return "#888888";
}

function Section({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      {children}
    </div>
  );
}
