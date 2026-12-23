import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ipc = vi.hoisted(() => ({ paneSendKeys: vi.fn(async () => {}) }));
vi.mock("../../lib/ipc", async (original) => ({ ...(await original<typeof import("../../lib/ipc")>()), ...ipc }));

import type { SessionDto } from "../../lib/hubTypes";
import { useAgentStore } from "../../stores/agentStore";
import { useDefinitionsStore } from "../../stores/definitionsStore";
import { useHubStore } from "../../stores/hubStore";
import { answerPermission, usePermissionAnswerStore } from "../../stores/permissionAnswerStore";
import { useTerminalStore } from "../../stores/terminalStore";
import { useWorkspaceStore } from "../../stores/workspaceStore";
import { builtinDefinitions } from "../../test/builtinDefinitions";
import { disposeTerminal, getOrCreateEntry } from "../terminal/terminalRegistry";
import { makeSession } from "../workspace/sessionFixture";
import { installAnswerWatch, installDialogWatch } from "./answerWatch";

const since = new Date(Date.now() - 9000).toISOString();
const request = { paneId: "p2", requestKey: `claude-code:s1:${since}`, since: Date.parse(since) };
const waiting = (partial: Partial<SessionDto> = {}) =>
  makeSession({
    paneId: "p2",
    state: "WaitingPermission",
    pendingPermission: { tool: "Bash", command: "npm test", path: null, risk: null, since },
    ...partial,
  });
const DIALOG = "Bash command\r\n\r\n  npm test\r\n\r\nDo you want to proceed?\r\n\u276f 1. Yes\r\n  2. No\r\n";
const status = () => usePermissionAnswerStore.getState().answers[request.requestKey]?.status;

/** A real xterm buffer that was never opened: the tab of a workspace that is not shown. */
const write = (text: string) => new Promise<void>((done) => getOrCreateEntry("hidden-tab").term.write(text, done));

let stop: () => void;
beforeEach(() => {
  useWorkspaceStore.setState({ activeId: "ws-shown" });
  useTerminalStore.setState({
    byWorkspace: {
      "ws-shown": { tabs: [], activeTabId: null },
      "ws-hidden": { tabs: [{ id: "hidden-tab", title: "claude", paneId: "p2", status: "running" }], activeTabId: "hidden-tab" },
    } as never,
  });
  useAgentStore.setState({ agents: [] });
  useDefinitionsStore.setState({ loaded: true, definitions: builtinDefinitions() });
  useHubStore.setState({ sessions: [waiting()] });
  usePermissionAnswerStore.setState({ answers: {}, gone: {} });
  stop = installAnswerWatch();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  disposeTerminal("hidden-tab");
});

function answer() {
  vi.useFakeTimers();
  expect(answerPermission(request, "allow", "1", "desktop")).toBe(true);
}
async function writeNow(text: string) {
  const written = write(text);
  await vi.advanceTimersByTimeAsync(1);
  await written;
}

describe("answer watch, pane of a workspace that is not active", () => {
  it("confirms when the dialog leaves the screen, while the hub still reports the wait", async () => {
    await write(DIALOG);
    answer();
    await vi.advanceTimersByTimeAsync(1000);
    expect(status()).toBe("sent");
    await writeNow("\u001b[2J\u001b[H\u25cf Bash(npm test)\r\n  Running\r\n");
    await vi.advanceTimersByTimeAsync(600);
    expect(useHubStore.getState().sessions[0]!.state).toBe("WaitingPermission");
    expect(status()).toBe("confirmed");
  });

  it("reports a rejected answer only while the same dialog is still there after 4 s", async () => {
    await write(DIALOG);
    answer();
    await vi.advanceTimersByTimeAsync(3700);
    expect(status()).toBe("sent");
    await vi.advanceTimersByTimeAsync(600);
    expect(status()).toBe("rejected");
    // Answered by hand in the terminal later.
    await writeNow("\u001b[2J\u001b[H");
    await vi.advanceTimersByTimeAsync(2500);
    expect(status()).toBe("confirmed");
  });

  it("one empty look during a redraw confirms nothing", async () => {
    await write(DIALOG);
    answer();
    await vi.advanceTimersByTimeAsync(240);
    await writeNow("\u001b[2J\u001b[H");
    await vi.advanceTimersByTimeAsync(20);
    await writeNow(DIALOG);
    await vi.advanceTimersByTimeAsync(1000);
    expect(status()).toBe("sent");
  });

  it("stays 'sent' without a readable dialog, and is confirmed by the hub", async () => {
    await write("some agent without a numbered menu\r\n");
    answer();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(status()).toBe("sent");
    useHubStore.setState({ sessions: [waiting({ state: "Working", pendingPermission: null })] });
    await vi.advanceTimersByTimeAsync(1100);
    expect(status()).toBe("confirmed");
  });
});

describe("dialog watch, answered in the terminal itself", () => {
  const CLOSED = "\u001b[2J\u001b[H\u25cf Bash(npm test)\r\n  Running\r\n";
  const gone = () => Object.keys(usePermissionAnswerStore.getState().gone);
  let stopWatch: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    stopWatch = installDialogWatch();
  });
  afterEach(() => stopWatch());

  it("closes the request while the hub still reports the wait, and reopens it with the dialog", async () => {
    await writeNow(DIALOG);
    await vi.advanceTimersByTimeAsync(1000);
    expect(gone()).toEqual([]);
    await writeNow(CLOSED);
    await vi.advanceTimersByTimeAsync(600);
    expect(useHubStore.getState().sessions[0]!.state).toBe("WaitingPermission");
    expect(gone()).toEqual([request.requestKey]);
    await writeNow(`\u001b[2J\u001b[H${DIALOG}`);
    await vi.advanceTimersByTimeAsync(1100);
    expect(gone()).toEqual([]);
  });

  it("one empty look during a redraw closes nothing", async () => {
    await writeNow(DIALOG);
    await vi.advanceTimersByTimeAsync(500);
    await writeNow("\u001b[2J\u001b[H");
    await vi.advanceTimersByTimeAsync(250);
    await writeNow(DIALOG);
    await vi.advanceTimersByTimeAsync(1000);
    expect(gone()).toEqual([]);
  });

  it("leaves a request alone whose dialog was never readable, and forgets one that ended", async () => {
    await writeNow("some agent without a numbered menu\r\n");
    await vi.advanceTimersByTimeAsync(5000);
    expect(gone()).toEqual([]);
    await writeNow(DIALOG);
    await vi.advanceTimersByTimeAsync(300);
    await writeNow(CLOSED);
    await vi.advanceTimersByTimeAsync(600);
    expect(gone()).toHaveLength(1);
    useHubStore.setState({ sessions: [waiting({ state: "Working", pendingPermission: null })] });
    await vi.advanceTimersByTimeAsync(1100);
    expect(gone()).toEqual([]);
  });
});
