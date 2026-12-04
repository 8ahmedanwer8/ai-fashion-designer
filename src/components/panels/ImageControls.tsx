"use client";

import { useState } from "react";

import type { ImageElement } from "@/lib/types";
import { useDesignStore } from "@/lib/store/designStore";
import { removeBackground } from "@/lib/image/removeBackground";
import { RotationControl } from "./RotationControl";
import { TechniqueControl } from "./TechniqueControl";

/**
 * Panel for the selected image: rotation, and background removal / restore.
 * Background removal works on uploads too, as long as they have a plain
 * background (busy photos are left untouched, with a note).
 */
export function ImageControls({ el }: { el: ImageElement }) {
  const updateElement = useDesignStore((s) => s.updateElement);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function cutOut() {
    setBusy(true);
    setNote(null);
    try {
      const cut = await removeBackground(el.src);
      if (!cut.removed) {
        setNote("No plain background to remove.");
        return;
      }
      updateElement(el.id, {
        src: cut.src,
        originalSrc: el.src,
        ...fitBox(el, cut.width / cut.height),
      });
    } catch (err) {
      setNote((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function restore() {
    if (!el.originalSrc) return;
    const img = new Image();
    img.onload = () =>
      updateElement(el.id, {
        src: el.originalSrc!,
        originalSrc: undefined,
        // Back to the untouched original: embroidery conversion goes too.
        printSrc: undefined,
        technique: "print",
        threads: undefined,
        ...fitBox(el, img.width / img.height || 1),
      });
    img.src = el.originalSrc;
  }

  return (
    <div className="flex flex-col gap-3">
      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        Image
      </span>
      <span className="truncate text-xs">{el.name}</span>
      {el.originalSrc ? (
        <button
          onClick={restore}
          className="h-8 rounded-md border border-border text-xs hover:bg-accent"
        >
          Restore background
        </button>
      ) : (
        <button
          onClick={cutOut}
          disabled={busy}
          className="h-8 rounded-md border border-border text-xs hover:bg-accent disabled:opacity-50"
        >
          {busy ? "Removing…" : "Remove background"}
        </button>
      )}
      {note && <span className="text-[11px] text-muted-foreground">{note}</span>}
      <TechniqueControl el={el} />
      <RotationControl id={el.id} rotation={el.rotation ?? 0} />
    </div>
  );
}

/** Keep the element's center and longest side, adopting a new aspect ratio. */
function fitBox(el: ImageElement, aspect: number) {
  const side = Math.max(el.width, el.height);
  const width = Math.round(aspect >= 1 ? side : side * aspect);
  const height = Math.round(aspect >= 1 ? side / aspect : side);
  return {
    width,
    height,
    x: Math.round(el.x + (el.width - width) / 2),
    y: Math.round(el.y + (el.height - height) / 2),
  };
}
