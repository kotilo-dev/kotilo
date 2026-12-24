import { describe, expect, it } from "vitest";
import type { Agent } from "../../lib/ipc";
import { bindPanelessSessions, boundPanes, keepClosedPanes, matchSession, paneProjectName, paneVisualState, rememberPanes, statusFamily, type LastPanes } from "./paneSession";
import { makeSession } from "./sessionFixture";

function agent(partial: Partial<Agent>): Agent {
  return { id: "p1", paneId: "p1", workspaceId: "w", kind: "claude", state: "idle", sinceMs: 0, source: "hook", sessionId: null, ...partial };
}

describe("matchSession", () => {
  it("prefers the session that carries the pane id, newest first", () => {
    const older = makeSession({ sessionId: "a", paneId: "p1", lastEventAt: "2026-10-04T09:00:00Z" });
    const newer = makeSession({ sessionId: "b", paneId: "p1", lastEventAt: "2026-10-04T10:00:00Z" });
    expect(matchSession([older, newer], "p1", undefined)?.sessionId).toBe("b");
  });

  it("falls back to the desktop record's session id and adapter id (Codex has no pane id)", () => {
    const codex = makeSession({ sessionId: "cx", agent: "codex" });
    const claudeSameId = makeSession({ sessionId: "cx", agent: "claude-code" });
    const found = matchSession([claudeSameId, codex], "p9", agent({ paneId: "p9", kind: "codex", adapterId: "codex", sessionId: "cx" }));
    expect(found).toBe(codex);
  });

  it("ignores ended sessions and returns null without a link", () => {
    expect(matchSession([makeSession({ paneId: "p1", state: "Ended" })], "p1", undefined)).toBeNull();
    expect(matchSession([makeSession({ sessionId: "x" })], "p1", agent({ sessionId: null }))).toBeNull();
  });
});

describe("bindPanelessSessions", () => {
  const workspaces = [
    { id: "w", path: "C:\\src\\app" },
    { id: "w2", path: "/Users/u/other" },
  ];
  const codexPane = (paneId: string, workspaceId = "w") => agent({ id: paneId, paneId, workspaceId, kind: "codex", adapterId: "codex", source: "heuristic" });

  it("gives the newest paneless live session to the only waiting pane of that agent in the workspace", () => {
    const stale = makeSession({ sessionId: "old", agent: "codex", projectRoot: "C:/src/app", lastEventAt: "2026-10-04T09:00:00Z" });
    const live = makeSession({ sessionId: "new", agent: "codex", projectRoot: "c:/src/app/sub", lastEventAt: "2026-10-04T10:00:00Z" });
    const bound = bindPanelessSessions([stale, live], [codexPane("p1")], workspaces);
    expect(bound.find((s) => s.sessionId === "new")?.paneId).toBe("p1");
    expect(bound.find((s) => s.sessionId === "old")?.paneId).toBeNull();
    expect(matchSession(bound, "p1", codexPane("p1"))?.sessionId).toBe("new");
  });

  it("never binds a paneless session of an agent whose hooks name their pane (it runs outside Kotilo)", () => {
    const claudePane = agent({ id: "p1", paneId: "p1", kind: "claude", adapterId: "claude-code", state: "working" });
    const outside = makeSession({ sessionId: "ext", agent: "claude-code", projectRoot: "C:/src/app" });
    const elsewhere = makeSession({ sessionId: "ext2", agent: "claude-code", projectRoot: "D:/docs-site" });
    expect(bindPanelessSessions([outside], [claudePane], workspaces)).toEqual([outside]);
    expect(bindPanelessSessions([elsewhere], [claudePane], workspaces)).toEqual([elsewhere]);
  });

  it("binds nothing when two waiting panes of the agent share the workspace", () => {
    const sessions = [makeSession({ sessionId: "a", agent: "codex" }), makeSession({ sessionId: "b", agent: "codex" })];
    expect(bindPanelessSessions(sessions, [codexPane("p1"), codexPane("p2")], workspaces)).toBe(sessions);
  });

  it("tells two Codex tabs in one folder apart by each tab's own status (D-093)", () => {
    // Codex writes OSC 7501 on its own pane: a program record labelled with its id.
    const tab = (paneId: string, state: Agent["state"]) => agent({ id: paneId, paneId, kind: "other", adapterId: "program", label: "codex", state, source: "program" });
    const asking = makeSession({ sessionId: "b", agent: "codex", state: "WaitingPermission", lastEventAt: "2026-10-04T10:00:00Z" });
    const working = makeSession({ sessionId: "a", agent: "codex", state: "Working", lastEventAt: "2026-10-04T09:00:00Z" });
    const bound = bindPanelessSessions([working, asking], [tab("p1", "working"), tab("p2", "blocked")], workspaces);
    expect(bound.find((s) => s.sessionId === "b")?.paneId).toBe("p2");
    expect(bound.find((s) => s.sessionId === "a")?.paneId).toBe("p1");

    // Both quiet again: nothing tells them apart, the earlier binding stays.
    const idleA = { ...working, state: "Idle" as const };
    const idleB = { ...asking, state: "Idle" as const };
    const quiet = [tab("p1", "idle"), tab("p2", "idle")];
    expect(bindPanelessSessions([idleA, idleB], quiet, workspaces)).toEqual([idleA, idleB]);
    const kept = bindPanelessSessions([idleA, idleB], quiet, workspaces, {}, boundPanes([working, asking], bound));
    expect(kept.map((s) => s.paneId)).toEqual(["p1", "p2"]);
  });

  it("binds nothing on a tie when no single tab's status matches", () => {
    const tab = (paneId: string, state: Agent["state"]) => agent({ id: paneId, paneId, kind: "other", adapterId: "program", label: "codex", state, source: "program" });
    const asking = makeSession({ sessionId: "b", agent: "codex", state: "WaitingPermission" });
    const sessions = [asking];
    expect(bindPanelessSessions(sessions, [tab("p1", "blocked"), tab("p2", "blocked")], workspaces)).toBe(sessions);
    // A kept binding whose pane no longer waits for Codex is dropped.
    expect(bindPanelessSessions(sessions, [tab("p1", "idle")], workspaces, {}, new Map([["b", "p9"]]))[0]?.paneId).toBe("p1");
  });

  it("binds a session outside the workspace only when it and the pane are the only candidates", () => {
    const parent = makeSession({ sessionId: "up", agent: "codex", projectRoot: "C:/src" });
    expect(bindPanelessSessions([parent], [codexPane("p1")], workspaces)[0]?.paneId).toBe("p1");
    const other = makeSession({ sessionId: "up2", agent: "codex", projectRoot: "D:/elsewhere" });
    expect(bindPanelessSessions([parent, other], [codexPane("p1")], workspaces)).toEqual([parent, other]);
    expect(bindPanelessSessions([parent], [codexPane("p1"), codexPane("p2", "w2")], workspaces)).toEqual([parent]);
  });

  it("leaves sessions alone that are elsewhere, ended, of another agent or already claimed", () => {
    const sessions = [
      makeSession({ sessionId: "out", agent: "codex", projectRoot: "C:/src/application" }),
      makeSession({ sessionId: "out2", agent: "codex", projectRoot: "D:/other" }),
      makeSession({ sessionId: "end", agent: "codex", state: "Ended" }),
      makeSession({ sessionId: "cl", agent: "claude-code" }),
      makeSession({ sessionId: "mine", agent: "codex" }),
    ];
    const owner = agent({ id: "p3", paneId: "p3", workspaceId: "w2", kind: "codex", adapterId: "codex", sessionId: "mine" });
    expect(bindPanelessSessions(sessions, [codexPane("p1"), owner], workspaces)).toBe(sessions);
  });

  it("binds a second run in the same tab although the pane record keeps the ended session's id", () => {
    const sessions = [
      makeSession({ sessionId: "first", agent: "codex", state: "Ended" }),
      makeSession({ sessionId: "second", agent: "codex" }),
    ];
    const pane = agent({ id: "p1", paneId: "p1", workspaceId: "w", kind: "codex", adapterId: "codex", source: "hook", sessionId: "first" });
    expect(bindPanelessSessions(sessions, [pane], workspaces).find((s) => s.sessionId === "second")?.paneId).toBe("p1");
  });

  it("binds the agent's session to a pane holding that agent's own OSC 7501 status, and prefers it there", () => {
    const status = makeSession({ sessionId: "pane:p1", agent: "program", paneId: "p1", projectName: "?", lastEventAt: "2026-10-04T11:00:00Z" });
    const real = makeSession({ sessionId: "cx", agent: "codex", lastEventAt: "2026-10-04T10:00:00Z" });
    const pane = agent({ id: "p1", paneId: "p1", workspaceId: "w", kind: "other", adapterId: "program", label: "codex", source: "program", sessionId: "pane:p1" });
    const bound = bindPanelessSessions([status, real], [pane], workspaces);
    expect(bound.find((s) => s.sessionId === "cx")?.paneId).toBe("p1");
    expect(matchSession(bound, "p1", pane)?.sessionId).toBe("cx");
  });

  it("never binds a session of another agent to a program status by its label", () => {
    const sessions = [makeSession({ sessionId: "cl", agent: "claude-code" })];
    const pane = agent({ id: "p1", paneId: "p1", workspaceId: "w", kind: "other", adapterId: "program", label: "my-script", source: "program", sessionId: "pane:p1" });
    expect(bindPanelessSessions(sessions, [pane], workspaces)).toBe(sessions);
  });

  it("binds each session to the tab whose shell sits in its project after a cd (D-090)", () => {
    const todo = makeSession({ sessionId: "t", agent: "opencode", projectRoot: "C:\\dev\\todo", lastEventAt: "2026-10-04T10:00:00Z" });
    const dock = makeSession({ sessionId: "d", agent: "opencode", projectRoot: "C:\\dev\\dock", lastEventAt: "2026-10-04T10:01:00Z" });
    const pane = (paneId: string) => agent({ id: paneId, paneId, workspaceId: "w", kind: "opencode", adapterId: "opencode", source: "heuristic" });
    const panes = [pane("p1"), pane("p2")];
    // Without the tabs' directories both sessions are outside the workspace and two tabs compete.
    expect(bindPanelessSessions([todo, dock], panes, workspaces)).toEqual([todo, dock]);
    const bound = bindPanelessSessions([todo, dock], panes, workspaces, { p1: "C:/dev/todo", p2: "c:\\DEV\\dock\\" });
    expect(bound.map((s) => s.paneId)).toEqual(["p1", "p2"]);
  });

  it("matches a tab directory inside the project or holding it, and the closest directory wins", () => {
    const s = makeSession({ sessionId: "x", agent: "codex", projectRoot: "C:/dev/app" });
    expect(bindPanelessSessions([s], [codexPane("p1")], workspaces, { p1: "C:/dev/app/src" })[0]?.paneId).toBe("p1");
    const panes = [codexPane("p1"), codexPane("p2")];
    expect(bindPanelessSessions([s], panes, workspaces, { p1: "C:/dev", p2: "C:/dev/app" })[0]?.paneId).toBe("p2");
    expect(bindPanelessSessions([s], panes, workspaces, { p1: "C:/dev/app", p2: "C:/dev/app" })).toEqual([s]);
  });

  it("does not bind by workspace when the tab's shell is known to be elsewhere", () => {
    const inside = makeSession({ sessionId: "in", agent: "codex", projectRoot: "C:/src/app" });
    const other = makeSession({ sessionId: "o", agent: "codex", projectRoot: "D:/other" });
    const panes = [codexPane("p1"), codexPane("p2", "w2")];
    expect(bindPanelessSessions([inside, other], panes, workspaces, { p1: "D:/x", p2: "D:/y" })).toEqual([inside, other]);
  });

  it("skips a pane that already has a session by pane id", () => {
    const sessions = [makeSession({ sessionId: "x", agent: "codex", paneId: "p1" }), makeSession({ sessionId: "y", agent: "codex" })];
    expect(bindPanelessSessions(sessions, [codexPane("p1")], workspaces)).toBe(sessions);
  });
});

describe("paneProjectName", () => {
  const workspace = { name: "kotilo", path: "C:\\Users\\u\\dev\\kotilo" };

  it("names the workspace while the shell is inside it or its directory is unknown", () => {
    expect(paneProjectName(undefined, workspace)).toBe("kotilo");
    expect(paneProjectName("C:\\Users\\u\\dev\\kotilo", workspace)).toBe("kotilo");
    expect(paneProjectName("c:/users/u/dev/kotilo/apps/desktop", workspace)).toBe("kotilo");
  });

  it("names the shell's directory after a cd out of the workspace (agy before its first prompt)", () => {
    expect(paneProjectName("C:\\Users\\u\\dev\\todo-dock-cmdpal\\", workspace)).toBe("todo-dock-cmdpal");
    expect(paneProjectName("/home/u/src/app", undefined)).toBe("app");
    expect(paneProjectName("C:\\Users\\u\\dev\\kotilo-site", workspace)).toBe("kotilo-site");
  });
});

describe("paneVisualState", () => {
  it("maps hub session states", () => {
    expect(paneVisualState(makeSession({ state: "WaitingPermission" }), undefined)).toBe("permission");
    expect(paneVisualState(makeSession({ state: "WaitingInput" }), undefined)).toBe("input");
    expect(paneVisualState(makeSession({ state: "Working" }), undefined)).toBe("working");
    expect(paneVisualState(makeSession({ state: "Error" }), undefined)).toBe("error");
  });

  it("keeps the desktop's unseen done over a hub Idle", () => {
    expect(paneVisualState(makeSession({ state: "Idle" }), agent({ state: "done" }))).toBe("done");
    expect(paneVisualState(makeSession({ state: "Idle" }), agent({ state: "idle" }))).toBe("idle");
  });

  it("shows the hub's unseen finished work as done, with or without a pane record (D-056)", () => {
    expect(paneVisualState(makeSession({ state: "Idle", unseen: true }), undefined)).toBe("done");
    expect(paneVisualState(makeSession({ state: "Idle", unseen: true }), agent({ state: "idle" }))).toBe("done");
    expect(paneVisualState(makeSession({ state: "Idle", unseen: false }), undefined)).toBe("idle");
  });

  it("falls back to the desktop record, and is null without any agent", () => {
    expect(paneVisualState(null, agent({ state: "blocked" }))).toBe("permission");
    expect(paneVisualState(null, undefined)).toBeNull();
  });

  it("shows a desktop record blocked on a question as waiting for input", () => {
    expect(paneVisualState(null, agent({ state: "blocked", questionPending: true }), true)).toBe("input");
    expect(paneVisualState(makeSession({ state: "Working" }), agent({ state: "blocked", questionPending: true }), true)).toBe("working");
  });

  it("lets a screen-detected permission prompt win over the hub's Working (Cursor)", () => {
    const working = makeSession({ state: "Working" });
    expect(paneVisualState(working, agent({ state: "blocked" }), true)).toBe("permission");
    // Without a screen rule the hub stays the source.
    expect(paneVisualState(working, agent({ state: "blocked" }), false)).toBe("working");
    expect(paneVisualState(working, agent({ state: "working" }), true)).toBe("working");
    expect(paneVisualState(makeSession({ state: "WaitingInput" }), agent({ state: "blocked" }), true)).toBe("input");
  });

  it("groups waiting states into the blocked color family", () => {
    expect(statusFamily("permission")).toBe("blocked");
    expect(statusFamily("input")).toBe("blocked");
    expect(statusFamily("done")).toBe("done");
  });
});

describe("keepClosedPanes (Codex session of a closed tab)", () => {
  const codex = (turnStartedAt: string | null) => makeSession({ sessionId: "cx", agent: "codex", turnStartedAt });
  const step = (s: ReturnType<typeof codex>, last: LastPanes, agents: Agent[], closed: boolean) => {
    const bound = bindPanelessSessions(keepClosedPanes([s], last, () => closed), agents, [{ id: "w1", path: "C:/src/app" }]);
    rememberPanes([s], bound, last);
    return bound[0]?.paneId ?? null;
  };
  const pane = (paneId: string) => agent({ id: paneId, paneId, kind: "codex", adapterId: "codex", sessionId: null });

  it("keeps the closed pane, never takes a new tab, and is freed by a new turn", () => {
    const last: LastPanes = new Map();
    expect(step(codex("t1"), last, [pane("p1")], false)).toBe("p1");
    expect(step(codex("t1"), last, [], true)).toBe("p1");
    expect(step(codex(null), last, [pane("p2")], true)).toBe("p1");
    expect(step(codex("t2"), last, [], true)).toBeNull();
    expect(step(codex(null), last, [], true)).toBeNull();
  });

  it("forgets sessions the hub no longer reports", () => {
    const last: LastPanes = new Map([["old", { paneId: "p1", turn: null }]]);
    rememberPanes([], [], last);
    expect(last.size).toBe(0);
  });
});
