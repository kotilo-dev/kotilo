/** Going to an agent from the inbox, the Overview grid, the tray and the mascot. */
import type { SessionDto } from "../../lib/hubTypes";
import { markSessionSeen } from "../../stores/hubStore";
import { useLayoutStore } from "../../stores/layoutStore";
import { useRouteStore } from "../../stores/routeStore";
import { useViewerStore } from "../../stores/viewerStore";
import { useWorkspaceStore } from "../../stores/workspaceStore";
import type { FilePlace } from "../timeline/timelineLogic";
import { openOutsideFile } from "../viewer/outsideFiles";
import type { InboxItem } from "./inbox";
import { navigateToAgent } from "./navigate";
import { readInbox } from "./useInbox";

/** Whether a click on the row does anything: go to the pane, or acknowledge outside finished work. */
export function canOpenItem(item: InboxItem): boolean {
  return item.agent !== null || item.group === "done";
}

/** Opens the agent's workspace and tab. Opening finished work marks it seen, also outside Kotilo. */
export function openItem(item: InboxItem): void {
  if (item.session?.unseen) void markSessionSeen(item.session);
  if (item.agent) navigateToAgent(item.agent, { ack: true });
}

/** The agent's pane with the timeline rail and the diff of the first file it changed. */
export function reviewItem(item: InboxItem, files: readonly FilePlace[] = []): void {
  openItem(item);
  const rel = files.find((f) => f.rel !== null)?.rel;
  if (item.agent && rel) useViewerStore.getState().openDiff(item.agent.workspaceId, rel);
  const { layout, toggleTimeline } = useLayoutStore.getState();
  if (!layout.timelineVisible) toggleTimeline();
}

/**
 * A file named on a finished row. The row stays "not seen": reading one file is not looking at
 * the agent, and the other names would be gone after the first click.
 */
export function openTurnFile(workspaceId: string, file: FilePlace): void {
  useRouteStore.getState().navigate("workspace");
  void useWorkspaceStore.getState().setActive(workspaceId);
  if (file.rel === null) void openOutsideFile(workspaceId, file.path);
  else useViewerStore.getState().openFile(workspaceId, file.rel, { pinned: true });
}

/** Opens a hub session's pane; false when it runs outside Kotilo. */
export function goToSession(session: SessionDto): boolean {
  const item = readInbox().find(
    (i) => i.agent && ((i.session?.agent === session.agent && i.session.sessionId === session.sessionId) || i.agent.paneId === session.paneId),
  );
  if (item) openItem(item);
  else if (session.unseen) void markSessionSeen(session);
  return item !== undefined;
}
