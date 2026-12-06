"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import type { DesignState } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { useDesignStore } from "@/lib/store/designStore";
import { useAgentStore } from "@/lib/store/agentStore";
import { exportDesignJson, readDesignFile } from "@/lib/export";
import { ExportMenu } from "./ExportMenu";

/**
 * Top app bar — brand, project title, credits indicator, undo/redo, Import/Save/Export.
 *
 * Phase 2: Save -> JSON download, Import -> load a saved project,
 * Export -> PNG / JSON / Design Sheet menu.
 */
export function TopBar() {
  const design = useDesignStore((s) => s.design);
  const loadDesign = useDesignStore((s) => s.loadDesign);
  const importInputRef = useRef<HTMLInputElement>(null);
  // History depth for enabling/disabling undo & redo. The temporal store is a
  // plain StoreApi (not a hook), so we subscribe via useSyncExternalStore.
  const temporal = useDesignStore.temporal;
  const pastLength = useSyncExternalStore(
    temporal.subscribe,
    () => temporal.getState().pastStates.length,
    () => 0, // server snapshot: no history during SSR
  );
  const futureLength = useSyncExternalStore(
    temporal.subscribe,
    () => temporal.getState().futureStates.length,
    () => 0,
  );

  const undo = () => temporal.getState().undo();
  const redo = () => temporal.getState().redo();

  function handleSave() {
    exportDesignJson(design);
  }

  function handleImportClick() {
    importInputRef.current?.click();
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const imported = await readDesignFile(file);
      loadDesign(imported);
    } catch (err) {
      alert(`Import failed: ${(err as Error).message}`);
    }
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-surface px-5">
      <div className="flex items-center gap-5">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded bg-primary text-xs font-black text-primary-foreground">
            TC
          </div>
          <span className="text-[15px] font-bold tracking-tight">
            ThreadCraft AI
          </span>
        </div>
        <div className="hidden items-center gap-2 md:flex">
          <span className="text-muted-foreground">/</span>
          <span className="text-sm text-muted-foreground">
            Untitled Design
          </span>
        </div>

        {/* Undo / redo — one history across manual AND AI edits */}
        <div className="hidden items-center gap-1 sm:flex">
          <button
            onClick={undo}
            disabled={pastLength === 0}
            title="Undo (Ctrl/Cmd+Z)"
            aria-label="Undo"
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
          >
            <UndoIcon />
          </button>
          <button
            onClick={redo}
            disabled={futureLength === 0}
            title="Redo (Ctrl/Cmd+Shift+Z)"
            aria-label="Redo"
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
          >
            <RedoIcon />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden items-center gap-1.5 rounded-full bg-secondary px-3 py-1 sm:flex">
          <WalletIcon />
          <span className="font-mono text-[11px] font-bold text-muted-foreground">
            2,450 CREDITS
          </span>
        </div>

        <input
          ref={importInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleImportFile}
          className="hidden"
        />
        <SessionsMenu />
        <Button variant="ghost" size="sm" onClick={handleImportClick}>
          Import
        </Button>
        <Button variant="outline" size="sm" onClick={handleSave}>
          Save
        </Button>
        <ExportMenu />
      </div>
    </header>
  );
}

function WalletIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="text-muted-foreground"
    >
      <path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5" />
      <path d="M16 12h.01" />
    </svg>
  );
}

function UndoIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11" />
    </svg>
  );
}

function RedoIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m15 14 5-5-5-5" />
      <path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5v0A5.5 5.5 0 0 0 9.5 20H13" />
    </svg>
  );
}

interface SavedSession {
  id: string;
  title: string;
  design: DesignState;
  updatedAt: string;
}

/** PostgreSQL-backed session switcher (save / load / delete via FastAPI backend). */
function SessionsMenu() {
  const design = useDesignStore((s) => s.design);
  const loadDesign = useDesignStore((s) => s.loadDesign);
  const messages = useAgentStore((s) => s.messages);
  const [open, setOpen] = useState(false);
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setStatus("Loading…");
    fetch("/api/sessions")
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json()).error || "Backend offline");
        return r.json() as Promise<SavedSession[]>;
      })
      .then((list) => {
        setSessions(list);
        setStatus(null);
      })
      .catch(() => setStatus("Start PostgreSQL backend via docker compose to persist sessions."));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  async function saveSession() {
    const clean = title.trim() || `${design.garment} design`;
    setStatus("Saving…");
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: clean, design, messages }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Save failed");
      const created = (await res.json()) as SavedSession;
      setSessions((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
      setTitle("");
      setStatus(null);
    } catch (err) {
      setStatus((err as Error).message);
    }
  }

  async function removeSession(id: string) {
    await fetch(`/api/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
    setSessions((prev) => prev.filter((s) => s.id !== id));
  }

  return (
    <div ref={containerRef} className="relative">
      <Button variant="ghost" size="sm" onClick={() => setOpen((v) => !v)}>
        Sessions
      </Button>
      {open && (
        <div className="absolute right-0 top-10 z-50 w-72 rounded-lg border border-border bg-surface p-3 shadow-xl">
          <div className="mb-2 flex gap-1.5">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void saveSession()}
              placeholder="Session title"
              className="h-7 min-w-0 flex-1 rounded border border-border bg-transparent px-2 text-xs outline-none focus-visible:border-ring/60"
            />
            <Button size="sm" className="h-7 px-2.5 text-xs" onClick={() => void saveSession()}>
              Save DB
            </Button>
          </div>
          {status && <p className="py-1.5 text-[11px] text-muted-foreground">{status}</p>}
          {!status && sessions.length === 0 && (
            <p className="py-1.5 text-[11px] text-muted-foreground">No saved sessions yet.</p>
          )}
          <div className="flex max-h-56 flex-col gap-1 overflow-y-auto">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center gap-2 rounded border border-border px-2 py-1.5 text-xs hover:bg-accent"
              >
                <button
                  onClick={() => {
                    loadDesign(s.design);
                    setOpen(false);
                  }}
                  className="flex-1 truncate text-left"
                >
                  {s.title}
                </button>
                <button
                  onClick={() => void removeSession(s.id)}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label={`Delete ${s.title}`}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
