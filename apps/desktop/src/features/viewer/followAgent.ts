/**
 * "Follow the agent" (off by default): while it is on, the viewer shows the file the agent
 * edited last. It ends as soon as the user looks at something else, starts typing in the file,
 * hides the viewer or switches the workspace.
 */
import { useEffect, useRef } from "react";
import { useHubStore } from "../../stores/hubStore";
import { useAgentStore } from "../../stores/agentStore";
import { useDocumentStore, docKey } from "../../stores/documentStore";
import { useLayoutStore } from "../../stores/layoutStore";
import { useTerminalStore } from "../../stores/terminalStore";
import { isFileTab, useViewerStore } from "../../stores/viewerStore";
import { useWorkspaceStore } from "../../stores/workspaceStore";
import { useSessionEntries } from "../agents/useInbox";
import { useAgentTargets, type AgentTarget } from "../review/agentTargets";
import { turnFiles } from "../timeline/timelineLogic";
import { matchSession } from "../workspace/paneSession";
import { useViewerUi } from "./viewerUi";

export function stopFollowing(): void {
  if (useViewerUi.getState().follow) useViewerUi.setState({ follow: null });
}

/** The agent the button follows: the one in the active terminal, else a working one, else the first. */
export function useFollowCandidate(workspaceId: string): AgentTarget | null {
  const targets = useAgentTargets(workspaceId);
  const activePane = useTerminalStore((s) => {
    const ws = s.byWorkspace[workspaceId];
    return ws?.tabs.find((t) => t.id === ws.activeTabId)?.paneId ?? null;
  });
  return targets.find((t) => t.agent.paneId === activePane) ?? targets.find((t) => t.agent.state === "working") ?? targets[0] ?? null;
}

export function useFollowAgent(activeWorkspaceId: string | null): void {
  const follow = useViewerUi((s) => s.follow);
  const sessions = useHubStore((s) => s.sessions);
  const agents = useAgentStore((s) => s.agents);
  const session = follow ? (matchSession(sessions, follow.paneId, agents.find((a) => a.paneId === follow.paneId)) ?? null) : null;
  const entries = useSessionEntries(session);
  const workspacePath = useWorkspaceStore((s) => s.workspaces.find((w) => w.id === follow?.workspaceId)?.path);
  // Files outside the workspace open on a click only (D-098), so they are not followed.
  const latest = follow && workspacePath ? (turnFiles(entries, workspacePath, session?.projectRoot ?? null).find((f) => f.rel !== null)?.rel ?? null) : null;
  const shown = useRef<string | null>(null);

  useEffect(() => {
    shown.current = null;
  }, [follow]);

  useEffect(() => {
    if (!follow || !latest) return;
    shown.current = latest;
    useViewerStore.getState().openFile(follow.workspaceId, latest);
  }, [follow, latest]);

  useEffect(() => {
    if (!follow) return;
    if (follow.workspaceId !== activeWorkspaceId) return stopFollowing();
    const check = () => {
      if (!useLayoutStore.getState().layout.viewerVisible) return stopFollowing();
      const rel = shown.current;
      if (rel === null) return;
      const ws = useViewerStore.getState().byWorkspace[follow.workspaceId];
      const active = ws?.tabs.find((t) => t.id === ws.activeTabId);
      if (!active || !isFileTab(active) || active.rel !== rel) return stopFollowing();
      if (useDocumentStore.getState().docs[docKey(follow.workspaceId, rel)]?.dirty) stopFollowing();
    };
    const subs = [useViewerStore.subscribe(check), useDocumentStore.subscribe(check), useLayoutStore.subscribe(check)];
    return () => subs.forEach((off) => off());
  }, [follow, activeWorkspaceId]);
}
