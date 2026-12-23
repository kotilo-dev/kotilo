import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StoreApi, UseBoundStore } from "zustand";
import type { Agent } from "../../lib/ipc";
import type { SessionDto } from "../../lib/hubTypes";
import type { TerminalTab } from "../../stores/terminalStore";
import { makeSession } from "./sessionFixture";

const ipc = vi.hoisted(() => ({
  paneSendKeys: vi.fn(),
  gitHead: vi.fn(),
  onHubEvent: vi.fn(),
  onHubStatus: vi.fn(),
}));
vi.mock("../../lib/ipc", () => ipc);

const focusTerminal = vi.hoisted(() => vi.fn());
vi.mock("../terminal/terminalRegistry", () => ({ focusTerminal, readBufferTail: () => [] }));
vi.mock("../composer/Composer", () => ({
  Composer: ({ paneId, agentName }: { paneId: string; agentName: string }) => <div data-testid={`composer-${paneId}`}>{agentName}</div>,
}));
vi.mock("../terminal/TerminalView", () => ({
  TerminalView: ({ tab }: { tab: TerminalTab }) => <div data-testid={`terminal-${tab.id}`} />,
}));

const agentStore = vi.hoisted(() => ({ store: null as unknown as UseBoundStore<StoreApi<{ agents: Agent[] }>> }));
vi.mock("../../stores/agentStore", async () => {
  const { create: createStore } = await import("zustand");
  agentStore.store = createStore<{ agents: Agent[] }>(() => ({ agents: [] }));
  return { useAgentStore: agentStore.store };
});
vi.mock("../../stores/workspaceStore", async () => {
  const { create: createStore } = await import("zustand");
  return { useWorkspaceStore: createStore(() => ({ workspaces: [{ id: "ws1", name: "Workspace One" }] })) };
});

import { useHubStore } from "../../stores/hubStore";
import { useDefinitionsStore } from "../../stores/definitionsStore";
import { builtinDefinitions } from "../../test/builtinDefinitions";
import { AgentPane, frameStyle } from "./AgentPane";
import { usePermissionAnswerStore } from "../../stores/permissionAnswerStore";

function tab(partial: Partial<TerminalTab> = {}): TerminalTab {
  return { id: "t1", title: "codex", paneId: "p1", status: "running", ...partial } as TerminalTab;
}

function waiting(partial: Partial<SessionDto> = {}): SessionDto {
  return makeSession({
    sessionId: "cx",
    agent: "codex",
    paneId: "p1",
    projectName: "payments-gateway",
    state: "WaitingPermission",
    stateSince: new Date(Date.now() - 72_000).toISOString(),
    pendingPermission: {
      tool: "Bash",
      command: "dotnet ef database update",
      path: null,
      risk: "writesDatabase",
      since: new Date(Date.now() - 72_000).toISOString(),
    },
    ...partial,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  ipc.paneSendKeys.mockResolvedValue(undefined);
  ipc.gitHead.mockResolvedValue({ kind: "branch", name: "main" });
  agentStore.store.setState({ agents: [] });
  useHubStore.setState({ sessions: [], limits: [], connected: true });
  useDefinitionsStore.setState({ loaded: true, definitions: builtinDefinitions() });
  usePermissionAnswerStore.setState({ answers: {} });
});

const pill = () => screen.getByRole("button", { name: /^Needs permission/ });
const region = () => screen.queryByRole("region", { name: "Permission request" });

describe("AgentPane", () => {
  it("is a plain terminal without an agent: no header, no frame, no card", () => {
    const { container } = render(<AgentPane workspaceId="ws1" tab={tab()} visible />);
    expect(screen.getByTestId("terminal-t1")).toBeInTheDocument();
    expect(screen.queryByRole("group")).toBeNull();
    expect(container.querySelector("[data-pane-state]")).toBeNull();
  });

  it("shows the header and the working frame for a hub session on this pane", () => {
    useHubStore.setState({ sessions: [waiting({ state: "Working", pendingPermission: null })] });
    const { container } = render(<AgentPane workspaceId="ws1" tab={tab()} visible />);
    expect(screen.getByRole("group", { name: "Codex CLI in payments-gateway" })).toBeInTheDocument();
    expect(container.querySelector('[data-pane-state="working"]')).not.toBeNull();
    expect(region()).toBeNull();
  });

  it("finds a Codex session through the desktop record when the hub has no pane id", () => {
    agentStore.store.setState({
      agents: [{ id: "p1", paneId: "p1", workspaceId: "ws1", kind: "codex", adapterId: "codex", state: "blocked", sinceMs: 0, source: "hook", sessionId: "cx" }],
    });
    useHubStore.setState({ sessions: [waiting({ paneId: null })] });
    render(<AgentPane workspaceId="ws1" tab={tab()} visible />);
    fireEvent.click(pill());
    expect(screen.getByRole("dialog", { name: "Codex CLI wants to run a command" })).toBeInTheDocument();
  });

  it("puts nothing over the terminal by itself, not even for a new request", () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    useHubStore.setState({ sessions: [waiting()] });
    const { container } = render(<AgentPane workspaceId="ws1" tab={tab()} visible />);
    expect(region()).toBeNull();
    expect(container.querySelector("[data-pane-state]")!.children).toHaveLength(1);
    expect(document.activeElement).toBe(document.body);
  });

  it("answers from the header popover and gives the focus back to the terminal", () => {
    useHubStore.setState({ sessions: [waiting()] });
    render(<AgentPane workspaceId="ws1" tab={tab()} visible />);
    expect(pill()).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(pill());
    expect(pill()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("dotnet ef database update")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Allow" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    expect(ipc.paneSendKeys).toHaveBeenCalledExactlyOnceWith("p1", "1");
    expect(focusTerminal).toHaveBeenCalledWith("t1");
    expect(screen.queryByRole("button", { name: "Allow" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Allow sent");
  });

  it("Esc and a click elsewhere close the popover without answering", () => {
    useHubStore.setState({ sessions: [waiting()] });
    render(<AgentPane workspaceId="ws1" tab={tab()} visible />);
    fireEvent.click(pill());
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1000); // past the focus grace
    fireEvent.keyDown(screen.getByText("dotnet ef database update"), { key: "Escape" });
    expect(region()).toBeNull();
    fireEvent.click(pill());
    expect(region()).not.toBeNull();
    fireEvent.pointerDown(screen.getByTestId("terminal-t1"));
    expect(region()).toBeNull();
    expect(ipc.paneSendKeys).not.toHaveBeenCalled();
    vi.mocked(Date.now).mockRestore();
  });

  it("the next request starts with the popover closed", () => {
    useHubStore.setState({ sessions: [waiting()] });
    render(<AgentPane workspaceId="ws1" tab={tab()} visible />);
    fireEvent.click(pill());
    act(() => {
      useHubStore.setState({ sessions: [waiting({ pendingPermission: { ...waiting().pendingPermission!, since: new Date(Date.now() + 1000).toISOString() } })] });
    });
    expect(region()).toBeNull();
    expect(pill()).toBeInTheDocument();
  });

  it("a confirmed answer ends the waiting look while the hub still waits for the command to finish", () => {
    useHubStore.setState({ sessions: [waiting()] });
    const { container } = render(<AgentPane workspaceId="ws1" tab={tab()} visible />);
    fireEvent.click(pill());
    fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    const key = Object.keys(usePermissionAnswerStore.getState().answers)[0]!;
    act(() => usePermissionAnswerStore.getState().setStatus(key, "confirmed"));
    expect(container.querySelector('[data-pane-state="working"]')).not.toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers only 'Answer in terminal' for an agent without verified keys (Droid)", () => {
    useHubStore.setState({ sessions: [waiting({ agent: "droid" })] });
    render(<AgentPane workspaceId="ws1" tab={tab()} visible />);
    fireEvent.click(pill());
    expect(screen.queryByRole("button", { name: "Allow" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Answer in terminal" }));
    expect(region()).toBeNull();
    expect(focusTerminal).toHaveBeenCalledWith("t1");
    expect(ipc.paneSendKeys).not.toHaveBeenCalled();
  });

  it("answers a Cursor prompt found on its screen with its own keys (hub still Working)", () => {
    agentStore.store.setState({
      agents: [{ id: "p1", paneId: "p1", workspaceId: "ws1", kind: "cursor", adapterId: "cursor", state: "blocked", sinceMs: Date.now() - 5000, source: "hook", sessionId: null }],
    });
    useHubStore.setState({ sessions: [waiting({ agent: "cursor", state: "Working", pendingPermission: null })] });
    render(<AgentPane workspaceId="ws1" tab={tab({ title: "cursor-agent" })} visible />);
    fireEvent.click(pill());
    expect(screen.getByText("Read the prompt in the terminal before you answer.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Answer in terminal" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Deny" }));
    expect(ipc.paneSendKeys).toHaveBeenCalledWith("p1", "Esc");
  });

  it.each(["AskUserQuestion", "ExitPlanMode"])("offers no answer for Claude's %s question (older hub)", (tool) => {
    useHubStore.setState({ sessions: [waiting({ agent: "claude-code", pendingPermission: { ...waiting().pendingPermission!, tool, command: null } })] });
    render(<AgentPane workspaceId="ws1" tab={tab({ title: "claude" })} visible />);
    expect(screen.queryByRole("button", { name: /^Needs permission/ })).toBeNull();
  });

  it("offers no answer for a Claude question while the hub is down", () => {
    agentStore.store.setState({
      agents: [{ id: "p1", paneId: "p1", workspaceId: "ws1", kind: "claude", adapterId: "claude-code", state: "blocked", sinceMs: Date.now() - 2000, source: "hook", sessionId: null, questionPending: true }],
    });
    const { container } = render(<AgentPane workspaceId="ws1" tab={tab({ title: "claude" })} visible />);
    expect(screen.queryByRole("button", { name: /^Needs permission/ })).toBeNull();
    expect(container.querySelector('[data-pane-state="input"]')).not.toBeNull();
  });

  it("offers no answer while the hub reports Claude waiting for input", () => {
    agentStore.store.setState({
      agents: [{ id: "p1", paneId: "p1", workspaceId: "ws1", kind: "claude", adapterId: "claude-code", state: "blocked", sinceMs: Date.now() - 2000, source: "hook", sessionId: null }],
    });
    useHubStore.setState({ sessions: [waiting({ agent: "claude-code", state: "WaitingInput", pendingPermission: null })] });
    render(<AgentPane workspaceId="ws1" tab={tab({ title: "claude" })} visible />);
    expect(screen.queryByRole("button", { name: /^Needs permission/ })).toBeNull();
  });
});

describe("frameStyle", () => {
  it("uses status tokens for working and waiting, nothing without an agent", () => {
    expect(frameStyle(null)).toBeUndefined();
    expect(frameStyle("working")?.border).toContain("var(--status-working)");
    expect(frameStyle("permission")?.boxShadow).toContain("var(--status-blocked)");
    expect(frameStyle("idle")?.border).toContain("var(--border)");
  });
});

describe("AgentPane composer and split button (M4)", () => {
  it("shows the composer only for a running agent pane", () => {
    const { unmount } = render(<AgentPane workspaceId="ws1" tab={tab()} visible />);
    expect(screen.queryByTestId("composer-p1")).toBeNull();
    unmount();
    useHubStore.setState({ sessions: [waiting({ state: "Working", pendingPermission: null })] });
    render(<AgentPane workspaceId="ws1" tab={tab()} visible />);
    expect(screen.getByTestId("composer-p1")).toHaveTextContent("Codex CLI");
  });

  it("hides the composer once the pane's process exited", () => {
    useHubStore.setState({ sessions: [waiting({ state: "Working", pendingPermission: null })] });
    render(<AgentPane workspaceId="ws1" tab={tab({ status: "exited" })} visible />);
    expect(screen.queryByTestId("composer-p1")).toBeNull();
  });

  it("the header split button toggles the split", () => {
    useHubStore.setState({ sessions: [waiting({ state: "Working", pendingPermission: null })] });
    const onToggle = vi.fn();
    const { rerender } = render(<AgentPane workspaceId="ws1" tab={tab()} visible split={{ open: false, onToggle }} />);
    fireEvent.click(screen.getByRole("button", { name: "Split right" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(<AgentPane workspaceId="ws1" tab={tab()} visible split={{ open: true, onToggle }} />);
    expect(screen.getByRole("button", { name: "Close split" })).toHaveAttribute("aria-pressed", "true");
  });
});
