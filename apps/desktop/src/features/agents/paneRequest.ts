/**
 * What an agent pane waits for and what became of the last answer: the one source of the Agents
 * panel row, the pane header with its popover, and the answer watch.
 */
import { useEffect, useState } from "react";
import type { SessionDto } from "../../lib/hubTypes";
import type { AdapterDefinition, Agent, AgentState } from "../../lib/ipc";
import { answerTo, type GoneRequests, type PermissionAnswer, type RequestRef } from "../../stores/permissionAnswerStore";
import { readBufferTail } from "../terminal/terminalRegistry";
import { matchSession, paneVisualState, visualStateForAgent, type PaneVisualState } from "../workspace/paneSession";
import { pendingPermissionOf, type PendingRequest } from "./pendingPermission";
import { hasScreenPermissionRule, permissionKeysOf, type PermissionKeys } from "./permissionKeys";
import { parseDialogOptions, screenPermissionKeys, type PromptOption } from "./promptOptions";

/** The surfaces appear on the hook; the agent may draw its dialog a few hundred ms later. */
const DIALOG_RETRY_MS = 250;
const DIALOG_WAIT_MS = 1500;
const DIALOG_ROWS = 60;
/**
 * Agents whose "always" option exists only on some prompts: without it on screen there is no
 * "always" button (Claude Code: per request; Cursor: an allowlist entry only for shell commands
 * not yet allowed; Codex: option 2 is a second "yes" on most dialogs but "No" on some).
 */
const STRICT_SCREEN_KEYS = new Set(["claude-code", "cursor", "codex"]);

export interface PaneRequest {
  paneId: string;
  session: SessionDto | null;
  adapterId: string | null;
  definition: AdapterDefinition | undefined;
  pending: PendingRequest | null;
  /** The answer already given to `pending`. */
  answer: PermissionAnswer | null;
  /** The user can (still) answer: nothing sent yet, or sending failed. */
  open: boolean;
  /** The dialog left the screen without an answer from Kotilo; the reports still say "waiting". */
  answeredInTerminal: boolean;
  /** Pane state; an answer, also one given in the terminal, ends "Needs permission" before the hub hears of it. */
  visual: PaneVisualState | null;
}

export function requestRef(paneId: string, pending: PendingRequest): RequestRef {
  return { paneId, requestKey: pending.requestKey, since: Date.parse(pending.permission.since) };
}

export function paneRequest(
  paneId: string,
  agent: Agent | undefined,
  sessions: readonly SessionDto[],
  definitions: readonly AdapterDefinition[],
  answers: Record<string, PermissionAnswer>,
  gone: GoneRequests,
): PaneRequest {
  const session = matchSession(sessions, paneId, agent);
  const adapterId = session?.agent ?? agent?.adapterId ?? null;
  const definition = adapterId ? definitions.find((d) => d.id === adapterId) : undefined;
  const pending = pendingPermissionOf(session, agent, definition, gone);
  const answer = pending ? answerTo(answers, requestRef(paneId, pending)) : null;
  const answeredInTerminal = !pending && pendingPermissionOf(session, agent, definition, {}) !== null;
  let visual = paneVisualState(session, agent, hasScreenPermissionRule(definition));
  if (visual === "permission" && answer?.status === "confirmed") {
    visual = agent && agent.state !== "blocked" ? visualStateForAgent(agent.state) : answer.decision === "deny" ? "idle" : "working";
  } else if (visual === "permission" && answeredInTerminal) {
    // Answered in the terminal: what was chosen shows only in what the agent does next.
    visual = agent && agent.state !== "blocked" ? visualStateForAgent(agent.state) : "working";
  }
  return { paneId, session, adapterId, definition, pending, answer, open: pending !== null && (answer === null || answer.status === "failed"), answeredInTerminal, visual };
}

/** The Agents panel section of a pane: a wait known only to the hub counts as "Waiting" too. */
export function sectionState(agent: Agent, request: PaneRequest): AgentState {
  if (request.visual === "permission" || request.visual === "input") return "blocked";
  if (request.answer?.status === "confirmed" && agent.state === "blocked") return request.answer.decision === "deny" ? "idle" : "working";
  // The desktop's own record may not have moved on yet.
  if (request.answeredInTerminal && agent.state === "blocked") return "working";
  return agent.state;
}

/** The options of the dialog on the tab's screen; read from the buffer, so hidden tabs work too. */
export function readDialog(tabId: string): PromptOption[] {
  return parseDialogOptions(readBufferTail(tabId, DIALOG_ROWS));
}

/**
 * The options of the dialog at the bottom of the tab's screen while `requestKey` is open
 * (0.3.2): read on open and again every 250 ms for 1.5 s until a dialog is found.
 */
function useScreenOptions(tabId: string | undefined, requestKey: string | null): PromptOption[] {
  const [found, setFound] = useState<{ key: string; options: PromptOption[] } | null>(null);
  useEffect(() => {
    if (!requestKey || !tabId) return;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      const options = readDialog(tabId);
      if (options.length > 0) {
        setFound({ key: requestKey, options });
        return;
      }
      if (Date.now() - started < DIALOG_WAIT_MS) timer = setTimeout(read, DIALOG_RETRY_MS);
    };
    read();
    return () => clearTimeout(timer);
  }, [tabId, requestKey]);
  return found && found.key === requestKey ? found.options : [];
}

/** The keys that answer the open request (D-016), after a look at the dialog on screen. */
export function useRequestKeys(tabId: string | undefined, request: PaneRequest): PermissionKeys | null {
  const options = useScreenOptions(tabId, request.open ? (request.pending?.requestKey ?? null) : null);
  return screenPermissionKeys(permissionKeysOf(request.definition), options, STRICT_SCREEN_KEYS.has(request.adapterId ?? ""));
}
