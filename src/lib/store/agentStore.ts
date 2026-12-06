import { create } from "zustand";

import { asOneUndoStep, useDesignStore } from "@/lib/store/designStore";
import { getAgentProviderId, runAgentTurn, runGeneration } from "@/lib/agent/runtime";
import { runSelfCheck } from "@/lib/agent/review";
import { settleJobs } from "@/lib/agent/jobs";
import type { DesignAction, RetrievedConstraint } from "@/lib/agent/actions";
import type { ChatTurn } from "@/lib/agent/providers/types";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** The validated tool calls the model emitted this turn (assistant only). */
  toolCalls?: DesignAction[];
  /** pgvector RAG design constraints retrieved for this turn (assistant only). */
  constraintsUsed?: RetrievedConstraint[];
  /** Per-turn summary of actions the assistant applied (assistant only). */
  appliedSummaries?: string[];
  /** Validation problems for that turn, if any. */
  errors?: string[];
  /** True while an image is being generated for this message. */
  generating?: boolean;
  /** Error message if generation failed. */
  generationError?: string;
  /** "review" marks the automatic self-check that follows an AI turn. */
  kind?: "review";
  /** Self-check findings still present after its fixes. */
  notes?: string[];
}

interface AgentStore {
  messages: ChatMessage[];
  isThinking: boolean;
  /** True while any image generation is in flight. */
  isGenerating: boolean;
  /** True while the post-turn self-check runs. */
  isReviewing: boolean;
  /** Run the visual self-check after AI turns that change the design. */
  selfCheck: boolean;
  setSelfCheck: (on: boolean) => void;
  /** Send a user message through the agent pipeline. */
  send: (text: string) => Promise<void>;
  reset: () => void;
}

let msgId = 1;
const newId = () => `msg_${msgId++}`;

const greeting: ChatMessage = {
  id: "msg_greeting",
  role: "assistant",
  text: "Hi — tell me what to design. Try \"design a forest green varsity jacket with cream raglan sleeves\", \"make a boxy tan workwear chore shirt with contrast stitching\", or \"give me 3 colorways\".",
};

export const useAgentStore = create<AgentStore>((set, get) => ({
  messages: [greeting],
  isThinking: false,
  isGenerating: false,
  isReviewing: false,
  selfCheck: true,
  setSelfCheck: (on) => set({ selfCheck: on }),

  send: async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || get().isThinking || get().isGenerating || get().isReviewing) return;
    // The whole turn (tool calls, generated art, self-check fixes) is ONE
    // undo step: Ctrl+Z reverts everything the assistant just did.
    await asOneUndoStep(() => runTurn(trimmed));
  },

  reset: () =>
    set({ messages: [greeting], isThinking: false, isGenerating: false, isReviewing: false }),
}));

// Module-level access for the turn helpers below.
const setChat = (
  partial: Partial<AgentStore> | ((s: AgentStore) => Partial<AgentStore>),
) => useAgentStore.setState(partial);
const getChat = () => useAgentStore.getState();

/** One user turn: model call → cheap edits → image generation → self-check. */
async function runTurn(trimmed: string): Promise<void> {
  const designBefore = useDesignStore.getState().design;

  const userMsg: ChatMessage = { id: newId(), role: "user", text: trimmed };
  setChat((s) => ({ messages: [...s.messages, userMsg], isThinking: true }));

  // Pass the CURRENT design snapshot plus recent conversation as context,
  // so follow-ups ("make it bigger") resolve without repeating oneself.
  const history = buildHistory(getChat().messages);
  const result = await runAgentTurn(trimmed, designBefore, history);

  const hasGeneration = result.pendingGenerations.length > 0;
  const assistantId = newId();
  const assistantMsg: ChatMessage = {
    id: assistantId,
    role: "assistant",
    text: result.reply,
    toolCalls: result.actions,
    ...(result.constraintsUsed?.length ? { constraintsUsed: result.constraintsUsed } : {}),
    appliedSummaries: result.appliedSummaries,
    errors: result.validationErrors.length ? result.validationErrors : undefined,
    generating: hasGeneration,
  };
  setChat((s) => ({
    messages: [...s.messages, assistantMsg],
    isThinking: false,
    isGenerating: hasGeneration,
  }));

  if (hasGeneration) await runGenerations(assistantId, result);
  // e.g. embroidery thread conversion: must land before the self-check looks.
  await settleJobs();
  await maybeSelfCheck(trimmed, designBefore, result.actions);
}

/** Async image-generation pipeline (separate from cheap edits). */
async function runGenerations(
  assistantId: string,
  result: Awaited<ReturnType<typeof runAgentTurn>>,
): Promise<void> {
  const summaries: string[] = [...(result.appliedSummaries ?? [])];
  let lastError: string | undefined;

  for (const gen of result.pendingGenerations) {
    const genResult = await runGeneration(gen);
    if (genResult.ok) summaries.push(genResult.summary);
    else lastError = genResult.error;
  }

  // Patch the assistant message with the final result.
  setChat((s) => ({
    isGenerating: false,
    messages: s.messages.map((m) =>
      m.id === assistantId
        ? {
            ...m,
            generating: false,
            appliedSummaries: summaries,
            generationError: lastError,
            // Keep the model's own reply (it often explains choices or what
            // it couldn't do); only fall back to a generic line if it was empty.
            text: lastError
              ? `${m.text ? `${m.text}\n\n` : ""}I couldn't generate the artwork.`
              : m.text || "Done — generated and placed your artwork.",
          }
        : m,
    ),
  }));
}

/** One self-check pass, only if the turn actually changed the design. */
async function maybeSelfCheck(
  request: string,
  designBefore: unknown,
  turnActions: DesignAction[],
): Promise<void> {
  if (!getChat().selfCheck || useDesignStore.getState().design === designBefore) return;
  setChat({ isReviewing: true });
  try {
    const check = await runSelfCheck(request, {
      vision: getAgentProviderId() === "remote",
      turnActions,
    });
    const msg: ChatMessage = {
      id: newId(),
      role: "assistant",
      kind: "review",
      text: check.reply,
      toolCalls: check.actions.length ? check.actions : undefined,
      appliedSummaries: check.appliedSummaries.length ? check.appliedSummaries : undefined,
      notes: check.remaining.length ? check.remaining.map((r) => r.message) : undefined,
    };
    setChat((s) => ({ messages: [...s.messages, msg] }));
  } catch (err) {
    console.warn("Self-check failed", err);
  } finally {
    setChat({ isReviewing: false });
  }
}

/**
 * Convert chat messages into provider-ready context turns. The hardcoded
 * greeting is UI chrome, not a real model turn, so it's excluded. The last few
 * turns are enough to resolve references while keeping prompts cheap.
 */
function buildHistory(messages: ChatMessage[]): ChatTurn[] {
  return messages
    .filter((m) => m.id !== "msg_greeting")
    .slice(-10)
    .map((m) => ({
      role: m.role,
      text: m.text,
      ...(m.toolCalls?.length ? { toolCalls: m.toolCalls } : {}),
    }));
}
