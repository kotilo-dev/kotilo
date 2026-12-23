/**
 * Follows every permission answer until its request is over. No agent reports "allowed": the hub
 * leaves WaitingPermission only with the next event, for Claude Code when the command has ended.
 * So the dialog leaving the terminal screen confirms an answer too. The buffer of a tab is kept
 * up to date while hidden, which covers panes of other workspaces. "Rejected" needs proof, the
 * same dialog still on screen; without a readable dialog an answer just stays "sent".
 * A request answered in the terminal itself has no answer to follow: `installDialogWatch` closes
 * it when its dialog, once seen, has left the screen. Its buttons would otherwise send a stray
 * key, for Deny an Esc that interrupts the running command.
 */
import { useAgentStore } from "../../stores/agentStore";
import { useDefinitionsStore } from "../../stores/definitionsStore";
import { useHubStore } from "../../stores/hubStore";
import { usePermissionAnswerStore, type GoneRequests, type PermissionAnswer } from "../../stores/permissionAnswerStore";
import { useTerminalStore } from "../../stores/terminalStore";
import { paneRequest, readDialog, type PaneRequest } from "./paneRequest";

const POLL_MS = 250;
/** After the timeout the user may still answer in the terminal; that needs no quick look. */
const SLOW_POLL_MS = 1000;
export const ACCEPT_TIMEOUT_MS = 4000;
/** A TUI may erase and redraw its dialog in two writes: one empty look proves nothing. */
const GONE_LOOKS = 2;

/** What the agent's reports say, whatever the screen shows. */
function reportedRequest(paneId: string): PaneRequest {
  return paneRequest(
    paneId,
    useAgentStore.getState().agents.find((a) => a.paneId === paneId),
    useHubStore.getState().sessions,
    useDefinitionsStore.getState().definitions,
    usePermissionAnswerStore.getState().answers,
    {},
  );
}

/** The pane no longer waits on the request `answer` was given to. */
function waitEnded(answer: PermissionAnswer): boolean {
  const request = reportedRequest(answer.paneId);
  return request.pending === null || request.answer?.requestKey !== answer.requestKey;
}

function dialogOf(paneId: string): string | null {
  const tab = useTerminalStore.getState().findTabByPaneId(paneId)?.tab;
  const options = tab ? readDialog(tab.id) : [];
  return options.length > 0 ? options.map((o) => `${o.number} ${o.label}`).join("\n") : null;
}

function follow(answer: PermissionAnswer, onEnd: () => void): () => void {
  const setStatus = usePermissionAnswerStore.getState().setStatus;
  // Read while the key is still on its way: the dialog being answered.
  let dialog = dialogOf(answer.paneId);
  let gone = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const look = () => {
    const current = usePermissionAnswerStore.getState().answers[answer.requestKey];
    if (!current || current.at !== answer.at || current.status === "failed") return onEnd();
    const now = dialogOf(answer.paneId);
    dialog ??= now;
    gone = dialog !== null && now !== dialog ? gone + 1 : 0;
    if (waitEnded(answer) || gone >= GONE_LOOKS) {
      setStatus(answer.requestKey, "confirmed");
      return onEnd();
    }
    const late = Date.now() - answer.at >= ACCEPT_TIMEOUT_MS;
    if (late && dialog !== null && gone === 0) setStatus(answer.requestKey, "rejected");
    timer = setTimeout(look, late ? SLOW_POLL_MS : POLL_MS);
  };
  timer = setTimeout(look, POLL_MS);
  return () => clearTimeout(timer);
}

export function installAnswerWatch(): () => void {
  const running = new Map<string, () => void>();
  const unsubscribe = usePermissionAnswerStore.subscribe((st, prev) => {
    for (const [key, answer] of Object.entries(st.answers)) {
      if (prev.answers[key]?.at === answer.at) continue;
      running.get(key)?.();
      running.set(key, follow(answer, () => running.delete(key)));
    }
  });
  return () => {
    unsubscribe();
    for (const stop of running.values()) stop();
    running.clear();
  };
}

/**
 * Marks open requests whose dialog left the screen as `gone`. Reversible: a dialog that comes back
 * (the agent showed another view for a moment) opens its request again. A request whose dialog
 * was never readable is left alone.
 */
export function installDialogWatch(): () => void {
  /** Request key → empty looks in a row since its dialog was last seen. */
  let seen = new Map<string, number>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const look = () => {
    timer = undefined;
    const next = new Map<string, number>();
    const gone: Record<string, true> = {};
    let onScreen = false;
    for (const { tabs } of Object.values(useTerminalStore.getState().byWorkspace)) {
      for (const tab of tabs) {
        const request = tab.paneId ? reportedRequest(tab.paneId) : null;
        if (!request?.open || !request.pending) continue;
        const key = request.pending.requestKey;
        const before = seen.get(key);
        const empty = readDialog(tab.id).length > 0 ? 0 : before === undefined ? undefined : before + 1;
        if (empty !== undefined) next.set(key, empty);
        if (empty !== undefined && empty >= GONE_LOOKS) gone[key] = true;
        else onScreen = true;
      }
    }
    seen = next;
    const store = usePermissionAnswerStore.getState();
    if (!sameKeys(store.gone, gone)) store.setGone(gone);
    if (onScreen || Object.keys(gone).length > 0) timer ??= setTimeout(look, onScreen ? POLL_MS : SLOW_POLL_MS);
  };
  const wake = () => {
    timer ??= setTimeout(look, POLL_MS);
  };
  const unsubs = [useHubStore.subscribe(wake), useAgentStore.subscribe(wake)];
  wake();
  return () => {
    clearTimeout(timer);
    for (const unsub of unsubs) unsub();
  };
}

function sameKeys(a: GoneRequests, b: GoneRequests): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => b[key]);
}
