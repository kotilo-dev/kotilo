import { describe, expect, it } from "vitest";
import type { ActivityEntry, SessionDto } from "../../lib/hubTypes";
import type { Agent } from "../../lib/ipc";
import { builtinDefinitions } from "../../test/builtinDefinitions";
import { buildInbox, changedFileCount, commandCount, countInbox, latestTool, nextWaitingAgent, outputLine, sortInbox, type InboxInput } from "./inbox";

const T0 = Date.parse("2026-12-24T10:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

function session(partial: Partial<SessionDto>): SessionDto {
  return {
    sessionId: "s", agent: "claude-code", paneId: null, projectRoot: "C:/src/app", projectName: "app", state: "Idle", stateSince: iso(T0),
    lastEventAt: iso(T0), currentTool: null, model: null, tokens: 0, costUsd: null, contextUsedPercent: null, lastCompletedAt: null,
    unseen: false, turnStartedAt: null, endedAt: null, activeSubagents: 0, lastNotification: null, error: null, tasks: null, pendingPermission: null,
    ...partial,
  };
}
const agent = (n: number, partial: Partial<Agent> = {}): Agent => ({
  id: `a${n}`, paneId: `p${n}`, workspaceId: "w1", kind: "claude", adapterId: "claude-code", state: "idle", sinceMs: T0, source: "hook", sessionId: `s${n}`, ...partial,
});
const permission = (since: number) => ({ tool: "Bash", command: "npm test", path: null, risk: null, since: iso(since) });
const inbox = (partial: Partial<InboxInput>) =>
  buildInbox({ agents: [], sessions: [], definitions: builtinDefinitions(), answers: {}, gone: {}, workspaceOfPane: () => undefined, ...partial });
const shape = (items: ReturnType<typeof inbox>) => sortInbox(items).map((i) => `${i.key}:${i.group}:${i.visual}`);

describe("buildInbox", () => {
  it("lists a pane and its hub session once, by pane id or by session id", () => {
    const items = inbox({
      agents: [agent(1, { state: "working" }), agent(2, { adapterId: "codex", state: "working" })],
      sessions: [session({ sessionId: "s1", paneId: "p1", state: "Working" }), session({ sessionId: "s2", agent: "codex", state: "Working" })],
    });
    expect(shape(items)).toEqual(["p1:working:working", "p2:working:working"]);
    expect(items.map((i) => i.session?.sessionId)).toEqual(["s1", "s2"]);
  });

  it("does not list an older session of a pane that already has a row", () => {
    const items = inbox({
      agents: [agent(1)],
      sessions: [session({ sessionId: "old", paneId: "p1", lastEventAt: iso(T0 - 9000) }), session({ sessionId: "s1", paneId: "p1" })],
    });
    expect(items).toHaveLength(1);
    expect(items[0]!.session?.sessionId).toBe("s1");
  });

  it("lists sessions outside Kotilo without anything to answer; ended ones not at all", () => {
    const items = inbox({
      sessions: [
        session({ sessionId: "out", state: "WaitingPermission", pendingPermission: permission(T0 - 5000) }),
        session({ sessionId: "err", state: "Error", stateSince: iso(T0 - 1000) }),
        session({ sessionId: "fin", unseen: true }),
        session({ sessionId: "quiet", state: "Stale", unseen: true }),
        session({ sessionId: "gone", state: "Ended" }),
      ],
    });
    expect(shape(items)).toEqual([
      "s:claude-code:out:blocked:permission",
      "s:claude-code:err:blocked:error",
      "s:claude-code:fin:done:done",
      "s:claude-code:quiet:idle:idle",
    ]);
    expect(items.every((i) => i.agent === null && i.request === null)).toBe(true);
    expect(countInbox(items)).toEqual({ blocked: 2, working: 0, done: 1, idle: 1 });
  });

  it("gives a session in one of our tabs a pane even before the desktop reports an agent there", () => {
    const [item] = inbox({
      sessions: [session({ sessionId: "s9", paneId: "p9", state: "WaitingPermission", pendingPermission: permission(T0) })],
      workspaceOfPane: (p) => (p === "p9" ? "w2" : undefined),
    });
    expect(item).toMatchObject({ key: "p9", group: "blocked", agent: { paneId: "p9", workspaceId: "w2" }, request: { open: true } });
  });

  it("drops an agent as soon as its tab is closed, also while the hub still reports it waiting", () => {
    const waiting = session({ sessionId: "s1", paneId: "p1", state: "WaitingPermission", pendingPermission: permission(T0) });
    const paneClosed = (p: string) => p === "p1";
    expect(inbox({ agents: [agent(1, { state: "blocked" })], sessions: [waiting], paneClosed })).toEqual([]);
    expect(inbox({ sessions: [waiting], paneClosed })).toEqual([]);
  });

  it("counts an error and a wait only the hub knows as needing the user", () => {
    const items = inbox({
      agents: [agent(1, { state: "idle" }), agent(2, { state: "working", sinceMs: T0 - 60_000 })],
      sessions: [
        session({ sessionId: "s1", paneId: "p1", state: "Error" }),
        session({ sessionId: "s2", paneId: "p2", state: "WaitingPermission", pendingPermission: permission(T0 - 9000) }),
      ],
    });
    expect(shape(items)).toEqual(["p2:blocked:permission", "p1:blocked:error"]);
    expect(items[1]!.sinceMs).toBe(T0 - 9000);
  });
});

describe("nextWaitingAgent (Ctrl+Shift+A)", () => {
  it("goes through own waiting panes, longest wait first, and skips sessions outside Kotilo", () => {
    const items = inbox({
      agents: [agent(1, { state: "working" }), agent(2, { state: "blocked", sinceMs: T0 - 1000 }), agent(3)],
      sessions: [
        session({ sessionId: "s1", paneId: "p1", state: "WaitingPermission", pendingPermission: permission(T0 - 5000) }),
        session({ sessionId: "out", state: "WaitingInput", stateSince: iso(T0 - 90_000) }),
      ],
    });
    expect(nextWaitingAgent(items, null)?.paneId).toBe("p1");
    expect(nextWaitingAgent(items, "p1")?.paneId).toBe("p2");
    expect(nextWaitingAgent(items, "p2")?.paneId).toBe("p1");
    expect(nextWaitingAgent(inbox({ agents: [agent(3)] }), null)).toBeNull();
  });
});

describe("row text", () => {
  it("outputLine takes the last message, not tool calls or the input area", () => {
    expect(
      outputLine(["● Bash(npm test)", "  42 passed", "● Mapped CANCELLED to Rejected; 42 tests pass.", "", "● Edit(src/a.ts)", "╭────╮", "│ >  │", "╰────╯", "  ? for shortcuts"]),
    ).toBe("Mapped CANCELLED to Rejected; 42 tests pass.");
    expect(outputLine(["• Ran npm test", "• İşlem bitti, testler geçti", "› Ask Codex"])).toBe("İşlem bitti, testler geçti");
    expect(outputLine(["All files written", "", "> ", "────"])).toBe("All files written");
    expect(outputLine(["", "───"])).toBeNull();
  });

  const call = (id: number, partial: object): ActivityEntry => ({ id, kind: "edit", tool: "Edit", startedAt: iso(T0), status: "ok", ...partial }) as ActivityEntry;
  const turn = (id: number): ActivityEntry => ({ id, kind: "turn", at: iso(T0) });

  it("changedFileCount counts the last turn's edited files once, without failed or denied calls", () => {
    const entries = [
      call(1, { target: "old.ts" }),
      turn(2),
      call(3, { target: "a.ts" }),
      call(4, { target: "a.ts", kind: "write" }),
      call(5, { target: "x", paths: ["b.ts", "c.ts"] }),
      call(6, { target: "d.ts", status: "denied" }),
      call(7, { target: "e.ts", kind: "read" }),
    ];
    expect(changedFileCount(entries)).toBe(3);
    expect(changedFileCount([])).toBe(0);
  });

  it("commandCount counts the last turn's shell commands that were not denied", () => {
    expect(commandCount([call(1, { kind: "bash" }), turn(2), call(3, { kind: "bash" }), call(4, { kind: "bash", status: "denied" }), call(5, { target: "a.ts" })])).toBe(1);
    expect(commandCount([])).toBe(0);
  });

  it("latestTool is the newest call of the running turn", () => {
    expect(latestTool([turn(1), call(2, { target: "CHANGELOG.md" })])).toEqual({ tool: "Edit", target: "CHANGELOG.md" });
    expect(latestTool([call(1, {}), turn(2)])).toBeNull();
    expect(latestTool([])).toBeNull();
  });
});
