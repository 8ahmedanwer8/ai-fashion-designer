import { create } from "zustand";
import { temporal } from "zundo";

import type {
  CustomGarmentPart,
  DesignElement,
  DesignState,
  GarmentConstruction,
  GarmentType,
  GarmentView,
  ImageElement,
  PanelColors,
  PanelId,
  TextElement,
} from "@/lib/types";
import { presetConstruction, resolveConstruction } from "@/lib/garment/construction";

/**
 * Centerpoint helpers — the canvas is a fixed logical coordinate space.
 * Elements are positioned in these px units regardless of zoom/render size.
 */
export const CANVAS_WIDTH = 600;
export const CANVAS_HEIGHT = 700;

let idCounter = 1;
function nextId(prefix: string) {
  return `${prefix}_${idCounter++}`;
}

interface DesignStore {
  /** The structured design document (the JSON that gets saved/exported). */
  design: DesignState;
  /** Currently selected element id (for the canvas + layers panel). */
  selectedElementId: string | null;

  // --- Garment-level actions ---
  setGarment: (garment: GarmentType) => void;
  setConstruction: (patch: Partial<Omit<GarmentConstruction, "stitching" | "trim">> & {
    stitching?: Partial<GarmentConstruction["stitching"]>;
    trim?: Partial<GarmentConstruction["trim"]>;
  }) => void;
  addGarmentPart: (part: CustomGarmentPart) => void;
  removeGarmentPart: (idOrAll: string) => void;
  setView: (view: GarmentView) => void;
  setGarmentColor: (color: string) => void;
  /** Color one panel; `null` (or setting "body") clears it back to the body color. */
  setPanelColor: (panel: PanelId, color: string | null) => void;

  // --- Colorways (saved, named sets of garment colors) ---
  /** Save the current colors under a name (replaces a same-named one). */
  saveColorway: (name: string) => string;
  applyColorway: (id: string) => void;
  /**
   * Define a complete colorway (body + panel overrides; unlisted panels follow
   * the body), save it under `name` and apply it, in ONE history step.
   */
  createColorway: (name: string, garmentColor: string, panelColors: PanelColors) => string;
  deleteColorway: (id: string) => void;

  // --- Selection ---
  selectElement: (id: string | null) => void;

  // --- Element creation ---
  addText: (partial?: Partial<TextElement>) => string;
  addImage: (src: string, name?: string, partial?: Partial<ImageElement>) => string;

  // --- Element mutation (these mirror the future AI tools) ---
  updateElement: (id: string, patch: Partial<DesignElement>) => void;
  moveElement: (id: string, x: number, y: number) => void;
  resizeElement: (id: string, width: number, height: number) => void;
  deleteElement: (id: string) => void;

  /** Replace the whole document (used by import / AI applyLayout later). */
  loadDesign: (design: DesignState) => void;
}

const initialDesign: DesignState = {
  garment: "hoodie",
  view: "front",
  garmentColor: "#111111",
  panelColors: {},
  colorways: [],
  elements: [
    {
      id: "element_seed_1",
      type: "text",
      view: "front",
      text: "SAMPLE TEXT",
      x: 195,
      y: 348, // centered in the hoodie's front-center print area
      width: 210,
      height: 50,
      zIndex: 1,
      fontSize: 34,
      color: "#ffffff",
      fontWeight: 800,
      letterSpacing: 0.08,
      textAlign: "center",
    },
  ],
};

/** Highest zIndex currently in use, so new elements land on top. */
function topZIndex(elements: DesignElement[]): number {
  return elements.reduce((max, el) => Math.max(max, el.zIndex), 0);
}

/**
 * The design store, wrapped in zundo's temporal middleware for undo/redo.
 *
 * ONLY the `design` document is history-tracked (selection is UI state and
 * excluded via partialize). Because manual edits AND the AI agent's actions
 * both mutate the store through the same methods, ONE undo system covers
 * both — Ctrl+Z reverts an agent turn exactly like a manual drag.
 *
 * Undo/redo are invoked via `useDesignStore.temporal.getState().undo/redo()`.
 */
export const useDesignStore = create<DesignStore>()(
  temporal(
    (set, get) => ({
      design: initialDesign,
      selectedElementId: null,

      setGarment: (garment) =>
        set((s) => ({
          design: {
            ...s.design,
            garment,
            construction: presetConstruction(garment),
          },
        })),

      setConstruction: (patch) =>
        set((s) => {
          const cur = resolveConstruction(s.design);
          const next: GarmentConstruction = {
            ...cur,
            ...patch,
            stitching: patch.stitching ? { ...cur.stitching, ...patch.stitching } : cur.stitching,
            trim: patch.trim ? { ...cur.trim, ...patch.trim } : cur.trim,
            customParts: patch.customParts ?? cur.customParts ?? [],
          };
          return { design: { ...s.design, construction: next } };
        }),

      addGarmentPart: (part) =>
        set((s) => {
          const cur = resolveConstruction(s.design);
          const existing = cur.customParts ?? [];
          const replaced = existing.some((p) => p.id === part.id);
          const customParts = replaced
            ? existing.map((p) => (p.id === part.id ? part : p))
            : [...existing, part];
          return {
            design: {
              ...s.design,
              construction: { ...cur, customParts },
            },
          };
        }),

      removeGarmentPart: (idOrAll) =>
        set((s) => {
          const cur = resolveConstruction(s.design);
          const existing = cur.customParts ?? [];
          const customParts =
            idOrAll === "all"
              ? []
              : existing.filter(
                  (p) => p.id !== idOrAll && p.name.toLowerCase() !== idOrAll.toLowerCase(),
                );
          return {
            design: {
              ...s.design,
              construction: { ...cur, customParts },
            },
          };
        }),

      setView: (view) =>
        set((s) => ({ design: { ...s.design, view }, selectedElementId: null })),

      setGarmentColor: (garmentColor) =>
        set((s) => ({ design: { ...s.design, garmentColor } })),

      setPanelColor: (panel, color) =>
        set((s) => {
          if (panel === "body") {
            return color ? { design: { ...s.design, garmentColor: color } } : s;
          }
          const panelColors = { ...s.design.panelColors };
          if (color) panelColors[panel] = color;
          else delete panelColors[panel];
          return { design: { ...s.design, panelColors } };
        }),

      saveColorway: (name) => {
        const { design } = get();
        const clean = name.trim().slice(0, 40) || `Colorway ${design.colorways.length + 1}`;
        const existing = design.colorways.find(
          (c) => c.name.toLowerCase() === clean.toLowerCase(),
        );
        const id = existing?.id ?? `${nextId("colorway")}_${Date.now().toString(36)}`;
        const colorway = {
          id,
          name: clean,
          garmentColor: design.garmentColor,
          panelColors: { ...design.panelColors },
        };
        set((s) => ({
          design: {
            ...s.design,
            colorways: existing
              ? s.design.colorways.map((c) => (c.id === id ? colorway : c))
              : [...s.design.colorways, colorway],
          },
        }));
        return id;
      },

      createColorway: (name, garmentColor, panelColors) => {
        const { design } = get();
        const clean = name.trim().slice(0, 40) || `Colorway ${design.colorways.length + 1}`;
        const existing = design.colorways.find(
          (c) => c.name.toLowerCase() === clean.toLowerCase(),
        );
        const id = existing?.id ?? `${nextId("colorway")}_${Date.now().toString(36)}`;
        const colorway = { id, name: clean, garmentColor, panelColors: { ...panelColors } };
        set((s) => ({
          design: {
            ...s.design,
            garmentColor,
            panelColors: { ...panelColors },
            colorways: existing
              ? s.design.colorways.map((c) => (c.id === id ? colorway : c))
              : [...s.design.colorways, colorway],
          },
        }));
        return id;
      },

      applyColorway: (id) =>
        set((s) => {
          const cw = s.design.colorways.find((c) => c.id === id);
          if (!cw) return s;
          return {
            design: {
              ...s.design,
              garmentColor: cw.garmentColor,
              panelColors: { ...cw.panelColors },
            },
          };
        }),

      deleteColorway: (id) =>
        set((s) => ({
          design: {
            ...s.design,
            colorways: s.design.colorways.filter((c) => c.id !== id),
          },
        })),

      selectElement: (id) => set({ selectedElementId: id }),

      addText: (partial) => {
        const id = nextId("element");
        const { design } = get();
        const newEl: TextElement = {
          id,
          type: "text",
          view: design.view,
          text: "NEW TEXT",
          x: CANVAS_WIDTH / 2 - 90,
          y: CANVAS_HEIGHT / 2 - 25,
          width: 180,
          height: 50,
          zIndex: topZIndex(design.elements) + 1,
          fontSize: 32,
          color: "#ffffff",
          fontWeight: 700,
          letterSpacing: 0.02,
          textAlign: "center",
          ...partial,
        };
        set((s) => ({
          design: { ...s.design, elements: [...s.design.elements, newEl] },
          selectedElementId: id,
        }));
        return id;
      },

      addImage: (src, name = "Uploaded image", partial) => {
        const id = nextId("element");
        const { design } = get();
        const newEl: ImageElement = {
          id,
          type: "image",
          view: design.view,
          src,
          name,
          x: CANVAS_WIDTH / 2 - 100,
          y: CANVAS_HEIGHT / 2 - 100,
          width: 200,
          height: 200,
          zIndex: topZIndex(design.elements) + 1,
          ...partial,
        };
        set((s) => ({
          design: { ...s.design, elements: [...s.design.elements, newEl] },
          selectedElementId: id,
        }));
        return id;
      },

      updateElement: (id, patch) =>
        set((s) => ({
          design: {
            ...s.design,
            elements: s.design.elements.map((el) =>
              el.id === id ? ({ ...el, ...patch } as DesignElement) : el,
            ),
          },
        })),

      moveElement: (id, x, y) =>
        set((s) => ({
          design: {
            ...s.design,
            elements: s.design.elements.map((el) =>
              el.id === id ? { ...el, x, y } : el,
            ),
          },
        })),

      resizeElement: (id, width, height) =>
        set((s) => ({
          design: {
            ...s.design,
            elements: s.design.elements.map((el) =>
              el.id === id ? { ...el, width, height } : el,
            ),
          },
        })),

      deleteElement: (id) =>
        set((s) => ({
          design: {
            ...s.design,
            elements: s.design.elements.filter((el) => el.id !== id),
          },
          selectedElementId:
            s.selectedElementId === id ? null : s.selectedElementId,
        })),

      loadDesign: (design) => {
        set({ design, selectedElementId: null });
        // Importing a document starts a fresh history — undoing across
        // documents would be confusing.
        useDesignStore.temporal.getState().clear();
      },
    }),
    {
      // Only the design document is tracked; selection is ephemeral UI state.
      partialize: (state) => ({ design: state.design }),
      // A history entry exists only when the design reference changed.
      equality: (past, current) => past.design === current.design,
      limit: 50,
    },
  ),
);

/**
 * Run `fn` (sync or async) as ONE undo step: history is paused while it runs,
 * then the pre-run design is recorded as a single entry. An AI turn applies
 * many store mutations (several tool calls, image placement, self-check
 * fixes); this makes Ctrl+Z revert the whole turn at once. Nested calls fold
 * into the outermost one.
 */
export async function asOneUndoStep<T>(fn: () => Promise<T> | T): Promise<T> {
  const temporal = useDesignStore.temporal;
  if (!temporal.getState().isTracking) return fn();
  const before = useDesignStore.getState().design;
  temporal.getState().pause();
  try {
    return await fn();
  } finally {
    temporal.getState().resume();
    if (useDesignStore.getState().design !== before) {
      temporal.setState((t) => ({
        pastStates: [...t.pastStates, { design: before }].slice(-50),
        futureStates: [],
      }));
    }
  }
}
