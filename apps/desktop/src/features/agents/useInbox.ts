/** `buildInbox` over the stores: a hook for the surfaces, a one-off read for commands. */
import { useEffect, useMemo } from "react";
import type { ActivityEntry, SessionDto } from "../../lib/hubTypes";
import { useAgentStore } from "../../stores/agentStore";
import { useDefinitionsStore } from "../../stores/definitionsStore";
import { useHubStore } from "../../stores/hubStore";
import { usePermissionAnswerStore } from "../../stores/permissionAnswerStore";
import { findTabByPaneIdInMap, isPaneClosed, useTerminalStore } from "../../stores/terminalStore";
import { useActivityStore } from "../timeline/activityStore";
import { sessionKey } from "../timeline/timelineLogic";
import { buildInbox, type InboxItem } from "./inbox";

export function useInbox(): InboxItem[] {
  const agents = useAgentStore((s) => s.agents);
  const sessions = useHubStore((s) => s.sessions);
  const definitions = useDefinitionsStore((s) => s.definitions);
  const answers = usePermissionAnswerStore((s) => s.answers);
  const gone = usePermissionAnswerStore((s) => s.gone);
  const byWorkspace = useTerminalStore((s) => s.byWorkspace);
  return useMemo(
    () =>
      buildInbox({ agents, sessions, definitions, answers, gone, workspaceOfPane: (paneId) => findTabByPaneIdInMap(byWorkspace, paneId)?.workspaceId, paneClosed: isPaneClosed }),
    [agents, sessions, definitions, answers, gone, byWorkspace],
  );
}

export function readInbox(): InboxItem[] {
  const { answers, gone } = usePermissionAnswerStore.getState();
  const { byWorkspace } = useTerminalStore.getState();
  return buildInbox({
    agents: useAgentStore.getState().agents,
    sessions: useHubStore.getState().sessions,
    definitions: useDefinitionsStore.getState().definitions,
    answers,
    gone,
    workspaceOfPane: (paneId) => findTabByPaneIdInMap(byWorkspace, paneId)?.workspaceId,
    paneClosed: isPaneClosed,
  });
}

const NO_ENTRIES: readonly ActivityEntry[] = [];

/** The session's tool calls (hub memory, metadata only) while a row shows them; `null` tracks nothing. */
export function useSessionEntries(session: SessionDto | null): readonly ActivityEntry[] {
  const agent = session?.agent;
  const sessionId = session?.sessionId;
  useEffect(() => {
    if (agent && sessionId) void useActivityStore.getState().ensure({ agent, sessionId });
  }, [agent, sessionId]);
  return useActivityStore((s) => (agent && sessionId ? s.bySession[sessionKey({ agent, sessionId })]?.entries : undefined) ?? NO_ENTRIES);
}
