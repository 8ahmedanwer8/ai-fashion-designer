"use client";

import { useState } from "react";

import type {
  ClosureStyle,
  CollarStyle,
  Colorway,
  CuffStyle,
  DesignState,
  FitStyle,
  GarmentConstruction,
  GarmentType,
  GarmentView,
  HemStyle,
  PocketStyle,
  SleeveCut,
  SleeveLength,
  StitchStyle,
  TrimStyle,
  YokeStyle,
} from "@/lib/types";
import { useDesignStore } from "@/lib/store/designStore";
import { getPanels, panelColor } from "@/lib/agent/panels";
import {
  CLOSURE_STYLES,
  COLLAR_STYLES,
  CUFF_STYLES,
  FIT_STYLES,
  GARMENT_LABELS,
  GARMENT_TYPES,
  HEM_STYLES,
  POCKET_STYLES,
  resolveConstruction,
  SLEEVE_CUTS,
  SLEEVE_LENGTHS,
  STITCH_STYLES,
  TRIM_STYLES,
  YOKE_STYLES,
} from "@/lib/garment/construction";
import { cn } from "@/lib/utils";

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
      {/* Garment presets */}
      <Section label="Garment Preset">
        <div className="grid grid-cols-2 gap-1.5">
          {GARMENT_TYPES.map((g) => (
            <button
              key={g}
              onClick={() => setGarment(g)}
              className={cn(
                "rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
                garment === g
                  ? "border-transparent bg-primary text-primary-foreground"
                  : "border-border text-foreground hover:bg-accent",
              )}
            >
              {GARMENT_LABELS[g]}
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

      {/* Parametric construction */}
      <ConstructionControls />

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

/** Parametric construction controls: silhouette, sleeves, collar, closures, pockets, yokes, stitching, trim. */
function ConstructionControls() {
  const design = useDesignStore((s) => s.design);
  const setConstruction = useDesignStore((s) => s.setConstruction);
  const removeGarmentPart = useDesignStore((s) => s.removeGarmentPart);
  const [open, setOpen] = useState(true);
  const c = resolveConstruction(design);

  return (
    <div className="flex flex-col gap-2.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center justify-between text-left"
      >
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          Construction
        </span>
        <span className="font-mono text-[10px] text-muted-foreground">
          {open ? "−" : "+"}
        </span>
      </button>

      {open && (
        <div className="grid grid-cols-2 gap-2">
          <SelectField
            label="Fit"
            value={c.fit}
            options={FIT_STYLES}
            onChange={(fit) => setConstruction({ fit: fit as FitStyle })}
          />
          <SelectField
            label="Collar"
            value={c.collar}
            options={COLLAR_STYLES}
            onChange={(collar) => setConstruction({ collar: collar as CollarStyle })}
          />
          <SelectField
            label="Sleeves"
            value={c.sleeves}
            options={SLEEVE_LENGTHS}
            onChange={(sleeves) => setConstruction({ sleeves: sleeves as SleeveLength })}
          />
          <SelectField
            label="Sleeve Cut"
            value={c.sleeveCut}
            options={SLEEVE_CUTS}
            disabled={c.sleeves === "none"}
            onChange={(sleeveCut) => setConstruction({ sleeveCut: sleeveCut as SleeveCut })}
          />
          <SelectField
            label="Closure"
            value={c.closure}
            options={CLOSURE_STYLES}
            onChange={(closure) => setConstruction({ closure: closure as ClosureStyle })}
          />
          <SelectField
            label="Pocket"
            value={c.pocket}
            options={POCKET_STYLES}
            onChange={(pocket) => setConstruction({ pocket: pocket as PocketStyle })}
          />
          <SelectField
            label="Hem"
            value={c.hem}
            options={HEM_STYLES}
            onChange={(hem) => setConstruction({ hem: hem as HemStyle })}
          />
          <SelectField
            label="Cuffs"
            value={c.cuffs}
            options={CUFF_STYLES}
            disabled={c.sleeves === "none"}
            onChange={(cuffs) => setConstruction({ cuffs: cuffs as CuffStyle })}
          />
          <div className="col-span-2">
            <SelectField
              label="Yoke / Cut-and-Sew"
              value={c.yoke}
              options={YOKE_STYLES}
              onChange={(yoke) => setConstruction({ yoke: yoke as YokeStyle })}
            />
          </div>

          {/* Stitching + optional color */}
          <div className="col-span-2 flex items-end gap-1.5">
            <div className="flex-1">
              <SelectField
                label="Topstitching"
                value={c.stitching.style}
                options={STITCH_STYLES}
                onChange={(style) =>
                  setConstruction({ stitching: { style: style as StitchStyle } })
                }
              />
            </div>
            {c.stitching.style !== "none" && (
              <label
                className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md border border-border"
                style={{ backgroundColor: c.stitching.color ?? "#e5e5e5" }}
                title="Stitching thread color"
              >
                <input
                  type="color"
                  value={toHex(c.stitching.color ?? "#e5e5e5")}
                  onChange={(e) =>
                    setConstruction({ stitching: { color: e.target.value } })
                  }
                  className="absolute inset-0 cursor-pointer opacity-0"
                  aria-label="Stitching color"
                />
              </label>
            )}
          </div>

          {/* Trim + optional color */}
          <div className="col-span-2 flex items-end gap-1.5">
            <div className="flex-1">
              <SelectField
                label="Rib / Binding Trim"
                value={c.trim.style}
                options={TRIM_STYLES}
                onChange={(style) =>
                  setConstruction({ trim: { style: style as TrimStyle } })
                }
              />
            </div>
            {c.trim.style !== "none" && (
              <label
                className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md border border-border"
                style={{ backgroundColor: c.trim.color ?? "#f5f5f4" }}
                title="Trim stripe color"
              >
                <input
                  type="color"
                  value={toHex(c.trim.color ?? "#f5f5f4")}
                  onChange={(e) =>
                    setConstruction({ trim: { color: e.target.value } })
                  }
                  className="absolute inset-0 cursor-pointer opacity-0"
                  aria-label="Trim color"
                />
              </label>
            )}
          </div>

          {/* Custom garment parts authored via garment code */}
          {c.customParts && c.customParts.length > 0 && (
            <div className="col-span-2 mt-1 flex flex-col gap-1">
              <span className="text-[10px] font-medium text-muted-foreground">
                Custom Parts ({c.customParts.length})
              </span>
              {c.customParts.map((part) => (
                <div
                  key={part.id}
                  className="flex items-center gap-2 rounded-md border border-border px-2 py-1 text-xs"
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-sm border border-border"
                    style={{ backgroundColor: part.color ?? "#888888" }}
                  />
                  <span className="flex-1 truncate">{part.name}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {part.kind}
                  </span>
                  <button
                    onClick={() => removeGarmentPart(part.id)}
                    className="text-muted-foreground hover:text-foreground"
                    aria-label={`Remove ${part.name}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SelectField({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] text-muted-foreground">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus-visible:border-ring/60 disabled:opacity-40"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {formatOption(opt)}
          </option>
        ))}
      </select>
    </label>
  );
}

function formatOption(opt: string): string {
  return opt
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Per-panel colors: everything except the body, which has its own section. */
function PanelColors() {
  const design = useDesignStore((s) => s.design);
  const setPanelColor = useDesignStore((s) => s.setPanelColor);
  const panels = getPanels(design.garment, design.construction).filter(
    (p) => p.id !== "body",
  );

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
                  <ColorwaySwatch
                    colorway={cw}
                    garment={design.garment}
                    construction={design.construction}
                  />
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
  construction,
}: {
  colorway: Colorway;
  garment: GarmentType;
  construction?: GarmentConstruction;
}) {
  const accents = getPanels(garment, construction)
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
