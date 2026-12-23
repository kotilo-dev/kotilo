import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("./navigate", () => ({ navigateToAgent: vi.fn() }));
const ipc = vi.hoisted(() => ({ paneSendKeys: vi.fn(async () => {}) }));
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
import { navigateToAgent } from "./navigate";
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

  it("keeps waiting rows visible in a collapsed section", () => {
    useLayoutStore.setState((s) => ({ layout: { ...s.layout, collapsedAgentGroups: ["blocked"] } }));
    render(<AgentsPanel />);
    expect(cards()).toHaveLength(2);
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
