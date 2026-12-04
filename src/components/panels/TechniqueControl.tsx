"use client";

import type { DesignElement } from "@/lib/types";
import { applyActions } from "@/lib/agent/applyActions";
import { cn } from "@/lib/utils";

/**
 * Print / Embroidery switch for any element, plus its thread colors. Goes
 * through the same `setTechnique` action the AI uses.
 */
export function TechniqueControl({ el }: { el: DesignElement }) {
  const technique = el.technique ?? "print";
  const set = (t: "print" | "embroidery") =>
    t !== technique && applyActions([{ type: "setTechnique", target: el.id, technique: t }]);

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-muted-foreground">Technique</span>
      <div className="flex rounded-md border border-border p-0.5">
        {(["print", "embroidery"] as const).map((t) => (
          <button
            key={t}
            onClick={() => set(t)}
            className={cn(
              "flex-1 rounded-[5px] px-2 py-1 text-xs capitalize transition-colors",
              technique === t
                ? "bg-secondary text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t}
          </button>
        ))}
      </div>
      {technique === "embroidery" && (
        <div className="flex flex-wrap items-center gap-1">
          {el.threads?.length ? (
            el.threads.map((c) => (
              <span
                key={c}
                title={c}
                className="h-4 w-4 rounded-full border border-border"
                style={{ backgroundColor: c }}
              />
            ))
          ) : (
            <span className="text-[11px] text-muted-foreground">Converting to threads…</span>
          )}
          {!!el.threads?.length && (
            <span className="ml-1 font-mono text-[10px] text-muted-foreground">
              {el.threads.length} thread{el.threads.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
