/**
 * The agent inbox: own panes and hub sessions as one list, each agent once. The one source of
 * the inbox panel, the Overview grid, the status bar counters and Ctrl+Shift+A. Pure.
 */
import type { ActivityEntry, PendingPermission, SessionDto } from "../../lib/hubTypes";
import type { AdapterDefinition, Agent, AgentState } from "../../lib/ipc";
import type { GoneRequests, PermissionAnswer } from "../../stores/permissionAnswerStore";
import { matchSession, paneVisualState, type PaneVisualState } from "../workspace/paneSession";
import { AGENT_GROUP_ORDER, nextBlockedTarget } from "./agentLogic";
import { paneRequest, sectionState, type PaneRequest } from "./paneRequest";

export interface InboxItem {
  /** Pane id in Kotilo, else `s:<agent>:<sessionId>`. */
  key: string;
  /** The pane's record (a stand-in when only the hub knows the pane); null outside Kotilo. */
  agent: Agent | null;
  session: SessionDto | null;
  /** What the pane waits for; null outside Kotilo, where nothing can be answered. */
  request: PaneRequest | null;
  group: AgentState;
  visual: PaneVisualState;
  sinceMs: number;
}

export interface InboxInput {
  agents: readonly Agent[];
  /** Hub sessions after `bindPanelessSessions` (as `hubStore` keeps them). */
  sessions: readonly SessionDto[];
  definitions: readonly AdapterDefinition[];
  answers: Record<string, PermissionAnswer>;
  gone: GoneRequests;
  /** Workspace of the tab that runs a pane; undefined when no tab of this app does. */
  workspaceOfPane: (paneId: string) => string | undefined;
  /**
   * The user closed the pane's tab. Its agent gets a few seconds to exit and the hub notices later
   * still; a request in it can no longer be answered, so it is not listed meanwhile.
   */
  paneClosed?: (paneId: string) => boolean;
}

function groupOfVisual(visual: PaneVisualState): AgentState {
  return visual === "permission" || visual === "input" || visual === "error" ? "blocked" : visual;
}

function paneItem(agent: Agent, request: PaneRequest): InboxItem {
  const { session, pending } = request;
  const own = sectionState(agent, request);
  // Only the hub knows errors, and that finished work is still unseen after a restart.
  const group: AgentState = request.visual === "error" ? "blocked" : own === "idle" && request.visual === "done" ? "done" : own;
  let sinceMs = agent.sinceMs;
  if (request.open && pending) sinceMs = Date.parse(pending.permission.since);
  else if (group !== agent.state && session) sinceMs = Date.parse(session.stateSince);
  // The desktop record may be ahead of the hub: the icon follows the section it is listed in.
  const visual = request.visual && groupOfVisual(request.visual) === group ? request.visual : group === "blocked" ? "permission" : group;
  return { key: agent.paneId, agent, session, request, group, visual, sinceMs };
}

/** Every agent once: own panes first, then the sessions running elsewhere. Unsorted. */
export function buildInbox(input: InboxInput): InboxItem[] {
  const { agents, sessions, definitions, answers, gone, workspaceOfPane, paneClosed = () => false } = input;
  const items: InboxItem[] = [];
  const panes = new Set<string>();
  const used = new Set<SessionDto>();
  for (const agent of agents) {
    if (paneClosed(agent.paneId)) continue;
    const request = paneRequest(agent.paneId, agent, sessions, definitions, answers, gone);
    panes.add(agent.paneId);
    if (request.session) used.add(request.session);
    items.push(paneItem(agent, request));
  }
  for (const session of sessions) {
    if (session.state === "Ended" || session.state === "Unknown" || used.has(session)) continue;
    if (session.paneId && paneClosed(session.paneId)) continue;
    // An older session of a pane that already has a row.
    if (session.paneId && panes.has(session.paneId)) continue;
    if (agents.some((a) => a.sessionId === session.sessionId && (!a.adapterId || a.adapterId === session.agent))) continue;
    const workspaceId = session.paneId ? workspaceOfPane(session.paneId) : undefined;
    if (session.paneId && workspaceId !== undefined) {
      const shown = matchSession(sessions, session.paneId, undefined) ?? session;
      const request = paneRequest(session.paneId, undefined, sessions, definitions, answers, gone);
      panes.add(session.paneId);
      items.push(paneItem(standIn(shown, session.paneId, workspaceId), request));
      continue;
    }
    // A session gone quiet is not finished work, as in the taskbar badge (D-056).
    const visual = session.state === "Stale" ? "idle" : (paneVisualState(session, undefined) ?? "idle");
    items.push({
      key: `s:${session.agent}:${session.sessionId}`,
      agent: null,
      session,
      request: null,
      group: groupOfVisual(visual),
      visual,
      sinceMs: Date.parse(session.pendingPermission?.since ?? session.stateSince),
    });
  }
  return items;
}

/** A pane record for a session whose pane the desktop tracker has not reported (yet). */
function standIn(session: SessionDto, paneId: string, workspaceId: string): Agent {
  return {
    id: paneId,
    paneId,
    workspaceId,
    kind: "other",
    adapterId: session.agent,
    state: groupOfVisual(paneVisualState(session, undefined) ?? "idle"),
    sinceMs: Date.parse(session.stateSince),
    source: "hook",
    sessionId: session.sessionId,
  };
}

/** Section order, the longest in its state first. */
export function sortInbox(items: readonly InboxItem[]): InboxItem[] {
  const rank = (item: InboxItem) => AGENT_GROUP_ORDER.indexOf(item.group);
  return [...items].sort((a, b) => rank(a) - rank(b) || a.sinceMs - b.sinceMs || a.key.localeCompare(b.key));
}

export function countInbox(items: readonly InboxItem[]): Record<AgentState, number> {
  const counts: Record<AgentState, number> = { blocked: 0, working: 0, done: 0, idle: 0 };
  for (const item of items) counts[item.group] += 1;
  return counts;
}

/** Ctrl+Shift+A: the next waiting pane after the focused one, also when only the hub knows it waits. */
export function nextWaitingAgent(items: readonly InboxItem[], focusedPaneId: string | null): Agent | null {
  const waiting = sortInbox(items).flatMap((i) => (i.group === "blocked" && i.agent ? [{ ...i.agent, state: "blocked" as const }] : []));
  return nextBlockedTarget(waiting, focusedPaneId);
}

/** What a permission asks for, on one line. */
export function permissionSubject(permission: PendingPermission | null): string | null {
  return permission ? (permission.command ?? permission.path ?? permission.tool) : null;
}

// ---------------------------------------------------------------------------
// Row text (read from memory only; never logged or stored, rule 5)

/** Bullets agents put before their own messages (Claude Code, Codex, Gemini). */
const MESSAGE_BULLET = /^\s*[●⏺•✦]\s+(.+)$/;
/** `Bash(npm test)`, `Edit src/a.ts (+1 −2)`: a tool call, not an answer. */
const TOOL_CALL = /^(?:[A-Z]\w*\(|(?:Bash|Edit|Write|Read|Update|Search|Ran|Edited|Explored|Added)\b)/;
const HAS_WORD = /[\p{L}\p{N}]{2}/u;
/** Input prompt, box borders and hint lines at the bottom of an agent's screen. */
const CHROME = /^\s*[❯›>│╭╰─━┃⏵?]/;

/**
 * One line that says what the agent last answered: its newest message line on screen, else the
 * last line with words that is not part of its input area.
 */
export function outputLine(rows: readonly string[]): string | null {
  for (let i = rows.length - 1; i >= 0; i--) {
    const text = MESSAGE_BULLET.exec(rows[i]!)?.[1]?.trim();
    if (text && HAS_WORD.test(text) && !TOOL_CALL.test(text)) return text;
  }
  for (let i = rows.length - 1; i >= 0; i--) {
    if (HAS_WORD.test(rows[i]!) && !CHROME.test(rows[i]!)) return rows[i]!.trim();
  }
  return null;
}

/** The newest tool call, `null` before the first one of the turn. */
export function latestTool(entries: readonly ActivityEntry[]): { tool: string; target: string | null } | null {
  const last = entries[entries.length - 1];
  return last && last.kind !== "turn" ? { tool: last.tool, target: last.target ?? null } : null;
}

/** Shell commands the last turn ran: agents may write files that way (Codex), which no hook reports as an edit. */
export function commandCount(entries: readonly ActivityEntry[]): number {
  const turn = entries.slice(entries.map((e) => e.kind).lastIndexOf("turn") + 1);
  return turn.filter((e) => e.kind === "bash" && e.status !== "denied").length;
}

/** Files the last turn edited or wrote. */
export function changedFileCount(entries: readonly ActivityEntry[]): number {
  const files = new Set<string>();
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i]!;
    if (entry.kind === "turn") break;
    if ((entry.kind !== "edit" && entry.kind !== "write") || entry.status === "failed" || entry.status === "denied") continue;
    for (const path of entry.paths ?? (entry.target ? [entry.target] : [])) files.add(path);
  }
  return files.size;
}
