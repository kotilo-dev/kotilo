/**
 * Answers sent to agent permission prompts (D-016 keys), from any surface: the Agents panel row,
 * the pane header's popover or Kotilo Deck (D-072). All go through `answerPermission`, which
 * sends one answer per request. What became of an answer is followed by `agents/answerWatch.ts`.
 * In memory only; old entries are pruned.
 */
import { create } from "zustand";
import { paneSendKeys } from "../lib/ipc";

export type AnswerDecision = "allow" | "always" | "deny";
export type AnswerSource = "desktop" | "deck";
/**
 * `sent`: the key went out, nothing proves yet that the agent took it. `confirmed`: the wait
 * ended or the dialog left the screen. `rejected`: the dialog is still there after the timeout.
 * `failed`: the key did not reach the pane; the only status that allows another answer.
 */
export type AnswerStatus = "sent" | "confirmed" | "rejected" | "failed";

export interface PermissionAnswer {
  requestKey: string;
  paneId: string;
  decision: AnswerDecision;
  keyName: string;
  by: AnswerSource;
  at: number;
  status: AnswerStatus;
  statusAt: number;
}

/**
 * Long on purpose: the hub reports the wait until the allowed command ends (no event says
 * "allowed"), and a pruned answer would offer the same request again.
 */
const KEEP_MS = 24 * 60 * 60_000;

/** By request key. */
export type GoneRequests = Readonly<Record<string, true>>;

interface AnswerState {
  /** By request key. */
  answers: Record<string, PermissionAnswer>;
  /** Unanswered requests whose dialog left the terminal screen: answered in the terminal itself. */
  gone: GoneRequests;
  setGone: (gone: GoneRequests) => void;
  record: (answer: PermissionAnswer) => void;
  setStatus: (requestKey: string, status: AnswerStatus) => void;
}

export const usePermissionAnswerStore = create<AnswerState>((set) => ({
  answers: {},
  gone: {},
  setGone: (gone) => set({ gone }),
  record: (answer) =>
    set((st) => {
      const next: Record<string, PermissionAnswer> = {};
      for (const [key, a] of Object.entries(st.answers)) if (answer.at - a.at < KEEP_MS) next[key] = a;
      next[answer.requestKey] = answer;
      return { answers: next };
    }),
  setStatus: (requestKey, status) =>
    set((st) => {
      const answer = st.answers[requestKey];
      if (!answer || answer.status === status) return st;
      return { answers: { ...st.answers, [requestKey]: { ...answer, status, statusAt: Date.now() } } };
    }),
}));

/** The newest answer sent to `paneId`. */
export function latestAnswerFor(answers: Record<string, PermissionAnswer>, paneId: string): PermissionAnswer | null {
  let latest: PermissionAnswer | null = null;
  for (const a of Object.values(answers)) if (a.paneId === paneId && (!latest || a.at > latest.at)) latest = a;
  return latest;
}

/** One prompt an answer is meant for. */
export interface RequestRef {
  paneId: string;
  requestKey: string;
  /** When the agent began to wait (epoch ms). */
  since: number;
}

/**
 * The answer already given to this request. The same prompt can come back under another key (the
 * hub's request ends while the desktop still sees the dialog on screen), so an answer newer than
 * the start of the wait counts too.
 */
export function answerTo(answers: Record<string, PermissionAnswer>, request: RequestRef): PermissionAnswer | null {
  const exact = answers[request.requestKey];
  if (exact) return exact;
  const latest = latestAnswerFor(answers, request.paneId);
  return latest && latest.status !== "failed" && latest.at >= request.since ? latest : null;
}

/**
 * Sends the prompt's key to the pane and records who answered. Returns false, sending nothing,
 * when the request was already answered from any surface.
 */
export function answerPermission(request: RequestRef, decision: AnswerDecision, keyName: string, by: AnswerSource): boolean {
  const store = usePermissionAnswerStore.getState();
  const earlier = answerTo(store.answers, request);
  if (earlier && earlier.status !== "failed") return false;
  const at = Date.now();
  const { requestKey, paneId } = request;
  store.record({ requestKey, paneId, decision, keyName, by, at, status: "sent", statusAt: at });
  void paneSendKeys(paneId, keyName).catch(() => usePermissionAnswerStore.getState().setStatus(requestKey, "failed"));
  return true;
}
