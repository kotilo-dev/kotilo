import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("./navigate", () => ({ navigateToAgent: vi.fn() }));

import { AgentsPanel } from "./AgentsPanel";
import { useAgentStore } from "../../stores/agentStore";
import { useHubStore } from "../../stores/hubStore";
import { useWorkspaceStore } from "../../stores/workspaceStore";
import { useI18nStore } from "../../app/i18n";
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
