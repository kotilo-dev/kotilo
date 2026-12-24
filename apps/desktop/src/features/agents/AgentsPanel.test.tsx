import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("./navigate", () => ({ navigateToAgent: vi.fn() }));
const ipc = vi.hoisted(() => ({
  paneSendKeys: vi.fn(async (..._a: unknown[]) => {}),
  hubRequest: vi.fn(async (..._a: unknown[]): Promise<unknown> => ({ entries: [], plan: null })),
  onHubEvent: vi.fn(async () => () => {}),
  onHubStatus: vi.fn(async () => () => {}),
  saveStateSlice: vi.fn(async (..._a: unknown[]) => {}),
  frontendLog: vi.fn(async (..._a: unknown[]) => {}),
}));
vi.mock("../workspaces/useGitHead", () => ({ useGitHead: () => ({ kind: "branch", name: "feature/approval-flow" }) }));
vi.mock("../../lib/ipc", async (original) => ({ ...(await original<typeof import("../../lib/ipc")>()), ...ipc }));

import { AgentsPanel } from "./AgentsPanel";
import { useAgentStore } from "../../stores/agentStore";
import { useHubStore } from "../../stores/hubStore";
import { useWorkspaceStore } from "../../stores/workspaceStore";
import { useI18nStore } from "../../app/i18n";
import { useDefinitionsStore } from "../../stores/definitionsStore";
import { useLayoutStore } from "../../stores/layoutStore";
import { usePermissionAnswerStore } from "../../stores/permissionAnswerStore";
import { builtinDefinitions } from "../../test/builtinDefinitions";
import { useTerminalStore } from "../../stores/terminalStore";
import { resetActivityStoreForTests } from "../timeline/activityStore";
import { navigateToAgent } from "./navigate";
import { clearAllEntries, getOrCreateEntry, resetCreateTerminalFactory, setCreateTerminalFactory } from "../terminal/terminalRegistry";
import type { Agent } from "../../lib/ipc";
import type { SessionDto } from "../../lib/hubTypes";

function session(partial: Partial<SessionDto>): SessionDto {
  return {
    sessionId: "s",
    agent: "opencode",
    paneId: null,
    projectRoot: "C:/dev/todo-dock-cmdpal",
    projectName: "todo-dock-cmdpal",
    state: "Idle",
    stateSince: new Date().toISOString(),
    lastEventAt: new Date().toISOString(),
    currentTool: null,
    model: null,
    tokens: 0,
    costUsd: null,
    contextUsedPercent: null,
    lastCompletedAt: null,
    unseen: false,
    turnStartedAt: null,
    endedAt: null,
    activeSubagents: 0,
    lastNotification: null,
    error: null,
    tasks: null,
    pendingPermission: null,
    ...partial,
  };
}

// OpenCode writes OSC 7501 itself: its pane holds a program record labelled "opencode" (D-089).
const programRecord: Agent = {
  id: "a1",
  paneId: "p1",
  workspaceId: "w1",
  kind: "custom",
  adapterId: "program",
  state: "idle",
  sinceMs: Date.now(),
  source: "program",
  sessionId: "pane:p1",
  label: "opencode",
};

describe("AgentsPanel rows", () => {
  beforeEach(() => {
    useI18nStore.setState({ language: "en" });
    useLayoutStore.setState((s) => ({ layout: { ...s.layout, idleAgentsShown: true } }));
    useWorkspaceStore.setState({ workspaces: [{ id: "w1", name: "kotilo", path: "C:/dev/kotilo" }] as never });
    useAgentStore.setState({ ready: true, init: async () => {}, agents: [programRecord], paneCwds: {} });
  });

  it("name the agent and project of the hook session bound to the pane", () => {
    useHubStore.setState({ sessions: [session({ sessionId: "ses_1", paneId: "p1" })] });
    render(<AgentsPanel />);
    expect(screen.getByRole("img", { name: "OpenCode" })).toBeInTheDocument();
    expect(screen.queryByText("opencode")).toBeNull();
    expect(screen.getByText("todo-dock-cmdpal")).toBeInTheDocument();
  });

  it("keep the program label and the workspace while no agent session is bound", () => {
    useHubStore.setState({ sessions: [] });
    render(<AgentsPanel />);
    expect(screen.getByText("opencode")).toBeInTheDocument();
    expect(screen.getByText("kotilo")).toBeInTheDocument();
  });

  it("name the tab's current directory before a session exists when the shell left the workspace", () => {
    useHubStore.setState({ sessions: [] });
    useAgentStore.setState({ paneCwds: { p1: "C:/dev/todo-dock-cmdpal" } });
    render(<AgentsPanel />);
    expect(screen.getByText("todo-dock-cmdpal")).toBeInTheDocument();
  });
});

describe("AgentsPanel permission rows", () => {
  const T0 = Date.now() - 60_000;
  const agent = (n: number, partial: Partial<Agent> = {}): Agent => ({
    id: `a${n}`, paneId: `p${n}`, workspaceId: `w${n}`, kind: "claude", adapterId: "claude-code", state: "working", sinceMs: T0, source: "hook", sessionId: `s${n}`, ...partial,
  });
  const asks = (n: number, command: string, ageMs = 0) =>
    session({
      sessionId: `s${n}`, agent: "claude-code", paneId: `p${n}`, projectName: `project-${n}`, state: "WaitingPermission",
      pendingPermission: { tool: "Bash", command, path: null, risk: null, since: new Date(T0 - ageMs).toISOString() },
    });
  const cards = () => screen.queryAllByRole("region", { name: "Permission request" });

  beforeEach(() => {
    vi.clearAllMocks();
    useI18nStore.setState({ language: "en" });
    useDefinitionsStore.setState({ loaded: true, definitions: builtinDefinitions() });
    usePermissionAnswerStore.setState({ answers: {} });
    useLayoutStore.setState((s) => ({ layout: { ...s.layout, collapsedAgentGroups: [] } }));
    useAgentStore.setState({ ready: true, init: async () => {}, agents: [agent(1), agent(2)], paneCwds: {} });
    useHubStore.setState({ sessions: [asks(1, "npm test"), asks(2, "npm run build", 5000)] });
  });

  it("lists every waiting agent under Waiting, also when only the hub knows, and answers in place", () => {
    render(<AgentsPanel />);
    const waiting = screen.getByTestId("agents-section-blocked");
    expect(within(waiting).getAllByRole("region")).toHaveLength(2);
    const card = screen.getByText("npm test").closest<HTMLElement>("[role=region]")!;
    fireEvent.click(within(card).getByRole("button", { name: /^Allow/ }));
    expect(ipc.paneSendKeys).toHaveBeenCalledExactlyOnceWith("p1", "1");
    expect(navigateToAgent).not.toHaveBeenCalled();
    expect(cards()).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("Allow sent");
  });

  it("gives a free focus to the longest wait only", () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    render(<AgentsPanel />);
    expect(document.activeElement!.closest("[role=region]")).toHaveTextContent("npm run build");
  });

  it("follows the answer: rejected offers the terminal, confirmed leaves Waiting", () => {
    useHubStore.setState({ sessions: [asks(1, "npm test")] });
    useAgentStore.setState({ agents: [agent(1, { state: "blocked" })] });
    render(<AgentsPanel />);
    fireEvent.click(screen.getByRole("button", { name: /^Allow/ }));
    const key = Object.keys(usePermissionAnswerStore.getState().answers)[0]!;
    act(() => usePermissionAnswerStore.getState().setStatus(key, "rejected"));
    expect(screen.getByRole("status")).toHaveTextContent("The agent did not accept the answer");
    fireEvent.click(screen.getByRole("button", { name: "Go to terminal" }));
    expect(navigateToAgent).toHaveBeenCalledTimes(1);
    act(() => usePermissionAnswerStore.getState().setStatus(key, "confirmed"));
    expect(screen.queryByTestId("agents-section-blocked")).toBeNull();
    expect(within(screen.getByTestId("agents-section-working")).getByRole("status")).toHaveTextContent("Allowed, confirmed");
  });

  it("has no card, and so no hidden focus, while the left column is hidden", () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    render(<AgentsPanel />);
    expect(document.activeElement).not.toBe(document.body);
    act(() => useLayoutStore.setState((s) => ({ layout: { ...s.layout, leftVisible: false } })));
    expect(cards()).toHaveLength(0);
    expect(document.activeElement).toBe(document.body);
    act(() => useLayoutStore.setState((s) => ({ layout: { ...s.layout, leftVisible: true } })));
  });

  it("cannot close Needs you, whatever an older layout says", () => {
    useLayoutStore.setState((s) => ({ layout: { ...s.layout, collapsedAgentGroups: ["blocked"] } }));
    render(<AgentsPanel />);
    expect(cards()).toHaveLength(2);
    expect(within(screen.getByTestId("agents-section-blocked")).queryByRole("button", { name: /Needs you/ })).toBeNull();
  });

  it("a question only leads to the terminal", () => {
    useHubStore.setState({ sessions: [session({ sessionId: "s1", agent: "claude-code", paneId: "p1", state: "WaitingInput" })] });
    useAgentStore.setState({ agents: [agent(1, { state: "blocked", questionPending: true })] });
    render(<AgentsPanel />);
    expect(cards()).toHaveLength(0);
    expect(screen.getByText("Asks a question")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Answer in terminal" }));
    expect(navigateToAgent).toHaveBeenCalledTimes(1);
    expect(ipc.paneSendKeys).not.toHaveBeenCalled();
  });
});

describe("inbox", () => {
  const T0 = Date.now() - 60_000;
  const pane = (n: number, partial: Partial<Agent> = {}): Agent => ({
    id: `a${n}`, paneId: `p${n}`, workspaceId: "w1", kind: "claude", adapterId: "claude-code", state: "idle", sinceMs: T0 + n, source: "hook", sessionId: `s${n}`, ...partial,
  });
  const hub = (n: number, partial: Partial<SessionDto>) => session({ sessionId: `s${n}`, agent: "claude-code", paneId: `p${n}`, projectName: `project-${n}`, ...partial });
  const permission = (command: string, watch?: object) => ({ tool: "Bash", command, path: null, risk: null, since: new Date(T0).toISOString(), ...(watch ? { watch } : {}) }) as SessionDto["pendingPermission"];
  const row = (key: string) => document.querySelector<HTMLElement>(`[data-inbox-row="${key}"]`)!;
  const list = () => document.querySelector<HTMLElement>("[data-inbox-list]")!;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(document, "hasFocus").mockReturnValue(false);
    resetActivityStoreForTests();
    useI18nStore.setState({ language: "en" });
    useDefinitionsStore.setState({ loaded: true, definitions: builtinDefinitions() });
    usePermissionAnswerStore.setState({ answers: {}, gone: {} });
    useWorkspaceStore.setState({ workspaces: [{ id: "w1", name: "kotilo", path: "C:/dev/kotilo" }] as never });
    useTerminalStore.setState({ byWorkspace: {} });
    useLayoutStore.setState((s) => ({ layout: { ...s.layout, leftVisible: true, collapsedAgentGroups: [], idleAgentsShown: false } }));
    useAgentStore.setState({ ready: true, init: async () => {}, agents: [], paneCwds: {} });
    useHubStore.setState({ sessions: [] });
  });

  it("shows sessions outside Kotilo without buttons, and counts them", () => {
    useAgentStore.setState({ agents: [pane(1, { state: "working" })] });
    useHubStore.setState({
      sessions: [hub(1, { state: "Working" }), session({ sessionId: "out", agent: "claude-code", projectName: "payments-api", state: "WaitingPermission", pendingPermission: permission("rm x") })],
    });
    render(<AgentsPanel />);
    const outside = row("s:claude-code:out");
    expect(outside).toHaveTextContent("payments-api");
    expect(outside).toHaveTextContent("Outside Kotilo · answer in its terminal");
    expect(within(outside).queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByTestId("inbox-counts")).toHaveTextContent("1 need you · 1 working · 0 done");
  });

  it("names the branch of a waiting agent, the reason of an error and the running tool", async () => {
    ipc.hubRequest.mockImplementation(async (_m, path) =>
      String(path).includes("/s3/") ? { entries: [{ id: 1, kind: "edit", tool: "Edit", target: "CHANGELOG.md", startedAt: "", status: "running" }], plan: null } : { entries: [], plan: null },
    );
    useAgentStore.setState({ agents: [pane(1, { state: "blocked" }), pane(2), pane(3, { state: "working" })] });
    useHubStore.setState({
      sessions: [
        hub(1, { state: "WaitingPermission", projectRoot: "C:\\dev\\kotilo", pendingPermission: permission("npm test") }),
        hub(2, { state: "Error", error: { kind: "rateLimited", resetsAt: null } }),
        hub(3, { state: "Working", currentTool: "Edit" }),
      ],
    });
    render(<AgentsPanel />);
    expect(within(row("p1")).getByTestId("inbox-detail")).toHaveTextContent("Claude Code · feature/approval-flow");
    expect(within(row("p2")).getByTestId("inbox-detail")).toHaveTextContent("Error · rate limit reached");
    expect(await within(row("p3")).findByText("Edit · CHANGELOG.md")).toBeInTheDocument();
  });

  it("previews finished work from the screen, names its files, and never sends the text anywhere", async () => {
    const SECRET = "Mapped the zebra column";
    const log = [vi.spyOn(console, "log"), vi.spyOn(console, "warn"), vi.spyOn(console, "error")];
    const storage = vi.spyOn(Storage.prototype, "setItem");
    const rows = [`● ${SECRET}`, "", "╭──╮", "│ > │"];
    setCreateTerminalFactory(
      () => ({ cols: 80, rows: 24, write: vi.fn(), reset: vi.fn(), dispose: vi.fn(), buffer: { active: { length: rows.length, getLine: (y: number) => ({ translateToString: () => rows[y] }) } } }) as never,
    );
    getOrCreateEntry("tab-1");
    useTerminalStore.setState({ byWorkspace: { w1: { tabs: [{ id: "tab-1", title: "claude", cwdRel: "", status: "running", paneId: "p1", titleEdited: false }] as never, activeTabId: "tab-1" } } });
    ipc.hubRequest.mockImplementation(async () => ({ entries: [{ id: 1, kind: "write", tool: "Write", target: "a.ts", startedAt: "", status: "ok" }], plan: null }));
    useAgentStore.setState({ agents: [pane(1, { state: "done" })] });
    useHubStore.setState({ sessions: [hub(1, { unseen: true })] });
    render(<AgentsPanel />);
    expect(screen.getByText(SECRET)).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "a.ts" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    expect(navigateToAgent).toHaveBeenCalledWith(expect.objectContaining({ paneId: "p1" }), { ack: true });
    expect(ipc.hubRequest).toHaveBeenCalledWith("POST", "/v1/sessions/claude-code/s1/seen");
    // Rule 5: the preview stays in the component.
    const sent = [...Object.values(ipc), ...log, storage].flatMap((f) => (f as ReturnType<typeof vi.fn>).mock.calls);
    expect(JSON.stringify(sent)).not.toContain("zebra");
    clearAllEntries();
    resetCreateTerminalFactory();
  });

  it("offers Review with the command count when no hook named a changed file (Codex)", async () => {
    ipc.hubRequest.mockImplementation(async () => ({ entries: [{ id: 1, kind: "bash", tool: "Bash", target: "x", startedAt: "", status: "ok" }], plan: null }));
    useAgentStore.setState({ agents: [pane(1, { state: "done" })] });
    useHubStore.setState({ sessions: [hub(1, { unseen: true })] });
    render(<AgentsPanel />);
    expect(await screen.findByText("1 command run")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review" })).toBeInTheDocument();
  });

  it("a click on outside finished work marks it seen", () => {
    useHubStore.setState({ sessions: [session({ sessionId: "out", agent: "claude-code", projectName: "docs", unseen: true })] });
    render(<AgentsPanel />);
    expect(row("s:claude-code:out")).toHaveTextContent("Claude Code · Outside Kotilo");
    fireEvent.click(within(row("s:claude-code:out")).getByRole("button"));
    expect(ipc.hubRequest).toHaveBeenCalledWith("POST", "/v1/sessions/claude-code/out/seen");
    expect(navigateToAgent).not.toHaveBeenCalled();
    expect(screen.queryByTestId("agents-section-done")).toBeNull();
  });

  it("keeps idle agents closed until asked for; a filter finds them anyway", () => {
    useAgentStore.setState({ agents: [pane(1), pane(2)] });
    useHubStore.setState({ sessions: [hub(1, {}), hub(2, { projectName: "İşler" })] });
    render(<AgentsPanel />);
    expect(row("p1")).toBeNull();
    const filter = screen.getByRole("textbox", { name: "Filter the inbox" });
    fireEvent.change(filter, { target: { value: "işler" } });
    expect(row("p2")).not.toBeNull();
    expect(row("p1")).toBeNull();
    fireEvent.change(filter, { target: { value: "nothing" } });
    expect(screen.getByText("No agent matches the filter")).toBeInTheDocument();
    fireEvent.keyDown(filter, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: /2 idle sessions/ }));
    expect(row("p1")).not.toBeNull();
    expect(useLayoutStore.getState().layout.idleAgentsShown).toBe(true);
  });

  it("J and K move between rows; Esc denies the focused request, Enter stays off for a watch rule", () => {
    useAgentStore.setState({ agents: [pane(1, { state: "blocked" }), pane(2, { state: "blocked" }), pane(3, { state: "working" })] });
    useHubStore.setState({
      sessions: [
        hub(1, { state: "WaitingPermission", pendingPermission: permission("npm test") }),
        hub(2, { state: "WaitingPermission", pendingPermission: { ...permission("git push -f")!, since: new Date(T0 + 5).toISOString(), watch: { id: "user.1", name: "Force push" } } }),
        hub(3, { state: "Working" }),
      ],
    });
    render(<AgentsPanel />);
    list().focus();
    fireEvent.keyDown(list(), { key: "j" });
    expect(row("p1")).toContainElement(document.activeElement as HTMLElement);
    expect(document.activeElement).toHaveTextContent("Allow");
    fireEvent.keyDown(document.activeElement!, { key: "j" });
    expect(row("p2")).toContainElement(document.activeElement as HTMLElement);
    expect(document.activeElement).toHaveTextContent("Details");
    fireEvent.keyDown(document.activeElement!, { key: "Enter" });
    expect(ipc.paneSendKeys).not.toHaveBeenCalled();
    fireEvent.keyDown(document.activeElement!, { key: "j" });
    expect(row("p3")).toContainElement(document.activeElement as HTMLElement);
    fireEvent.keyDown(document.activeElement!, { key: "k" });
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(ipc.paneSendKeys).toHaveBeenCalledTimes(1);
    expect(ipc.paneSendKeys.mock.calls[0]![0]).toBe("p2");
  });
});
