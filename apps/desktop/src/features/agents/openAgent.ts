/** Going to an agent from the inbox, the Overview grid, the tray and the mascot. */
import type { SessionDto } from "../../lib/hubTypes";
import { markSessionSeen } from "../../stores/hubStore";
import { useLayoutStore } from "../../stores/layoutStore";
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

/** The agent's pane with the timeline rail, which lists the files it changed. */
export function reviewItem(item: InboxItem): void {
  openItem(item);
  const { layout, toggleTimeline } = useLayoutStore.getState();
  if (!layout.timelineVisible) toggleTimeline();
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
