/**
 * `kotilo-cli` bridge: Rust receives the CLI's requests and asks the webview for the three things
 * only it can do (open a tab, type into a pane with the right paste mode, read an xterm buffer)
 * through the `cli:request` event; every request is answered with `cli_reply`.
 *
 * Rule 5: terminal text only travels in the `read` reply; it is never put into an error, a log or
 * a store. Errors are short fixed messages.
 */
import { cliReply, onCliRequest, type CliRequest } from "../../lib/ipc";
import { useDefinitionsStore } from "../../stores/definitionsStore";
import { useTerminalStore } from "../../stores/terminalStore";
import { commandLine } from "../agents/launchOptions";
import { sendToPane } from "../composer/sendToPane";
import { resolveDefaultProfileId } from "../terminal/defaultShell";
import { useSettingsStore } from "../../stores/settingsStore";
import { bracketedPasteMode, getOrCreateEntry, readBufferTail, resizeTerminal, terminalSize } from "../terminal/terminalRegistry";

const PANE_WAIT_MS = 12_000;
/** Extra rows read so blank rows under the cursor do not eat the requested lines. */
const BLANK_ROWS_SLACK = 200;

class BridgeError extends Error {}

type Reply = { paneId?: string; text?: string };
/** A finished `run` also carries its tab so a reply Rust no longer awaits can close it. */
type RunReply = Reply & { tabId: string; workspaceId: string };

/** Resolves once the tab has a pane id; fails when it exits, disappears or takes too long. */
function waitForPane(workspaceId: string, tabId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const find = () => useTerminalStore.getState().byWorkspace[workspaceId]?.tabs.find((t) => t.id === tabId);
    const check = (): boolean => {
      const tab = find();
      if (!tab) return fail("helper tab closed");
      if (tab.paneId) {
        cleanup();
        resolve(tab.paneId);
        return true;
      }
      if (tab.status === "exited") return fail("helper could not start");
      return false;
    };
    const fail = (message: string): boolean => {
      cleanup();
      reject(new BridgeError(message));
      return true;
    };
    const unsubscribe = useTerminalStore.subscribe(() => void check());
    const timer = setTimeout(() => fail("helper did not start in time"), PANE_WAIT_MS);
    function cleanup() {
      unsubscribe();
      clearTimeout(timer);
    }
    check();
  });
}

async function runHelper(req: Extract<CliRequest, { kind: "run" }>): Promise<RunReply> {
  const store = useTerminalStore.getState();
  const caller = store.findTabByPaneId(req.callerPaneId);
  if (!caller) throw new BridgeError("caller tab not found");
  const { definitions, installed } = useDefinitionsStore.getState();
  const def = definitions.find((d) => d.id === req.agentId && d.launch);
  if (!def?.launch) throw new BridgeError(`unknown agent: ${req.agentId}`);
  if (installed && !installed.includes(def.id)) throw new BridgeError(`agent is not installed: ${req.agentId}`);

  const { workspaceId } = caller;
  const profileId = resolveDefaultProfileId(store.profiles, useSettingsStore.getState().settings.terminal.defaultShell);
  const tabId = store.newTerminal(workspaceId, {
    profileId,
    // The caller's folder (a worktree or sub-project), so a reviewer sees the same checkout.
    cwdRel: caller.tab.cwdRel,
    agentCommand: commandLine(def.launch),
    activate: false,
    parentTabId: caller.tab.id,
    helperName: req.name,
  });
  // Same size as the caller, so the agent's first screen is laid out like a visible tab's.
  const size = terminalSize(caller.tab.id);
  getOrCreateEntry(tabId);
  if (size && size.cols > 0 && size.rows > 0) resizeTerminal(tabId, size.cols, size.rows);
  try {
    const started = useTerminalStore.getState().start(workspaceId, tabId);
    const paneId = await waitForPane(workspaceId, tabId);
    await started;
    return { paneId, tabId, workspaceId };
  } catch (e) {
    // No orphan tab for a run that failed.
    await useTerminalStore.getState().closeTab(workspaceId, tabId).catch(() => {});
    throw e;
  }
}

async function sendText(req: Extract<CliRequest, { kind: "send" }>): Promise<Reply> {
  const found = useTerminalStore.getState().findTabByPaneId(req.paneId);
  if (!found) throw new BridgeError("pane not found");
  await sendToPane(req.paneId, req.text, bracketedPasteMode(found.tab.id));
  return {};
}

function readText(req: Extract<CliRequest, { kind: "read" }>): Reply {
  const found = useTerminalStore.getState().findTabByPaneId(req.paneId);
  if (!found) throw new BridgeError("pane not found");
  // A fresh screen is mostly blank rows below the text: drop them, then keep the last N lines.
  const rows = readBufferTail(found.tab.id, req.lines + BLANK_ROWS_SLACK);
  while (rows.length > 0 && rows[rows.length - 1] === "") rows.pop();
  return { text: rows.slice(-Math.max(1, req.lines)).join("\n") };
}

export async function handleCliRequest(req: CliRequest): Promise<void> {
  let reply: Reply;
  let created: { tabId: string; workspaceId: string } | null = null;
  try {
    switch (req.kind) {
      case "run": {
        const { tabId, workspaceId, ...rest } = await runHelper(req);
        created = { tabId, workspaceId };
        reply = rest;
        break;
      }
      case "send":
        reply = await sendText(req);
        break;
      case "read":
        reply = readText(req);
        break;
      default:
        throw new BridgeError("unsupported request");
    }
  } catch (e) {
    const error = e instanceof BridgeError ? e.message : "request failed";
    await cliReply({ id: req.id, ok: false, error }).catch(() => {});
    return;
  }
  const delivered = await cliReply({ id: req.id, ok: true, ...reply }).catch(() => false);
  // Rust already timed out: nobody will use this helper, so do not leave its tab behind.
  if (!delivered && created) await useTerminalStore.getState().closeTab(created.workspaceId, created.tabId).catch(() => {});
}

/** Installs the `cli:request` listener; returns the uninstaller. */
export function installCliBridge(): () => void {
  let unlisten: (() => void) | null = null;
  let disposed = false;
  void onCliRequest((req) => void handleCliRequest(req)).then((fn) => {
    if (disposed) fn();
    else unlisten = fn;
  });
  return () => {
    disposed = true;
    unlisten?.();
  };
}
