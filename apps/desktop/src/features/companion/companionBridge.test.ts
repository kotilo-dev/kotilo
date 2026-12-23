import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ipc = vi.hoisted(() => ({
  paneSendKeys: vi.fn(async () => {}),
  companionSend: vi.fn(async () => {}),
  companionSetAgents: vi.fn(async () => {}),
  companionSetUsage: vi.fn(async () => {}),
  companionStatus: vi.fn(async () => null),
}));
vi.mock("../../lib/ipc", async (original) => ({ ...(await original<typeof import("../../lib/ipc")>()), ...ipc }));
const bus = vi.hoisted(() => new Map<string, (e: { payload: unknown }) => void>());
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async (name: string, handler: (e: { payload: unknown }) => void) => {
    bus.set(name, handler);
    return () => {};
  }),
}));

import { COMPANION_MESSAGE_EVENT } from "../../lib/ipc";
import { useAgentStore } from "../../stores/agentStore";
import { useDefinitionsStore } from "../../stores/definitionsStore";
import { useHubStore } from "../../stores/hubStore";
import { answerPermission, usePermissionAnswerStore } from "../../stores/permissionAnswerStore";
import { useTerminalStore } from "../../stores/terminalStore";
import { builtinDefinitions } from "../../test/builtinDefinitions";
import { makeSession } from "../workspace/sessionFixture";
import { installCompanion } from "./companionBridge";

const since = new Date(Date.now() - 9000).toISOString();
const id = `claude-code:s1:${since}`;
const request = { paneId: "p1", requestKey: id, since: Date.parse(since) };
const respond = (decision: "approve" | "deny", approval = id) =>
  bus.get(COMPANION_MESSAGE_EVENT)!({ payload: { type: "approval.respond", payload: { id: approval, decision } } });
const resolved = (approval: string, decision: string, by: string) => ({ type: "agent.approval.resolved", payload: { id: approval, decision, by } });

let stop: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  usePermissionAnswerStore.setState({ answers: {}, gone: {} });
  useTerminalStore.setState({
    byWorkspace: { ws: { tabs: [{ id: "t1", title: "claude", paneId: "p1", status: "running" }], activeTabId: "t1" } } as never,
  });
  useAgentStore.setState({ agents: [] });
  useDefinitionsStore.setState({ loaded: true, definitions: builtinDefinitions() });
  useHubStore.setState({
    sessions: [makeSession({ paneId: "p1", state: "WaitingPermission", pendingPermission: { tool: "Bash", command: "npm test", path: null, risk: null, since } })],
  });
  stop = installCompanion();
  vi.advanceTimersByTime(100); // the first snapshot
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

describe("Kotilo Deck answers (one per request)", () => {
  it("a deck answer after a desktop one sends nothing and reports the desktop decision", () => {
    answerPermission(request, "allow", "1", "desktop");
    respond("deny");
    expect(ipc.paneSendKeys).toHaveBeenCalledExactlyOnceWith("p1", "1");
    expect(ipc.companionSend).toHaveBeenLastCalledWith(resolved(id, "approve", "desktop"));
  });

  it("a desktop answer after a deck one sends nothing", () => {
    respond("approve");
    expect(answerPermission(request, "deny", "Esc", "desktop")).toBe(false);
    expect(ipc.paneSendKeys).toHaveBeenCalledExactlyOnceWith("p1", "1");
    expect(ipc.companionSend).toHaveBeenCalledWith(resolved(id, "approve", "deck"));
  });

  it("two deck answers send one key", () => {
    respond("approve");
    respond("deny");
    expect(ipc.paneSendKeys).toHaveBeenCalledTimes(1);
  });

  it("the same prompt under its screen key is refused too", () => {
    answerPermission(request, "allow", "1", "desktop");
    // The hub moved on; the desktop still sees the dialog on Claude's screen.
    const sinceMs = Date.parse(since) + 200;
    useHubStore.setState({ sessions: [makeSession({ paneId: "p1", state: "Working" })] });
    useAgentStore.setState({
      agents: [{ id: "a1", paneId: "p1", workspaceId: "ws", kind: "claude", adapterId: "claude-code", state: "blocked", sinceMs, source: "hook", sessionId: null }],
    });
    respond("approve", `claude-code:p1:${sinceMs}`);
    expect(ipc.paneSendKeys).toHaveBeenCalledTimes(1);
    expect(ipc.companionSend).toHaveBeenLastCalledWith(expect.objectContaining({ payload: expect.objectContaining({ decision: "approve", by: "desktop" }) }));
  });

  it("a deck answer to a prompt answered in the terminal sends nothing", () => {
    usePermissionAnswerStore.getState().setGone({ [id]: true });
    vi.advanceTimersByTime(100);
    respond("deny");
    expect(ipc.paneSendKeys).not.toHaveBeenCalled();
    expect(ipc.companionSend).toHaveBeenLastCalledWith(resolved(id, "unknown", "agent"));
  });
});
