/** Pure helpers for the live session cards on Overview (unit-tested). */
import type { SessionDto } from "../../lib/hubTypes";
import type { InboxItem } from "../agents/inbox";

export type MissionFilter = "all" | "blocked" | "working" | "done";

/** Rows read from the end of an xterm buffer per preview tick; enough to skip blank rows below the cursor. */
export const PREVIEW_SCAN_ROWS = 120;
/** Lines shown in a card preview. */
export const PREVIEW_LINES = 5;

export function filterItems(items: readonly InboxItem[], filter: MissionFilter): InboxItem[] {
  return filter === "all" ? items.slice() : items.filter((i) => i.group === filter);
}

/** The last `count` non-blank lines (right-trimmed), oldest first. */
export function lastNonBlankLines(rows: readonly string[], count = PREVIEW_LINES): string[] {
  const out: string[] = [];
  for (let i = rows.length - 1; i >= 0 && out.length < count; i--) {
    const line = rows[i]!.replace(/\s+$/, "");
    if (line.trim() !== "") out.push(line);
  }
  return out.reverse();
}

export function sameLines(a: readonly string[] | undefined, b: readonly string[]): boolean {
  return a !== undefined && a.length === b.length && a.every((line, i) => line === b[i]);
}

export type FallbackLine =
  | { kind: "permission"; tool: string | null; target: string | null }
  | { kind: "notification"; text: string }
  | { kind: "tool"; tool: string };

const MAX_TARGET = 200;

/**
 * Preview for a session without a pane in this app (or an empty buffer): the pending permission,
 * the agent's own last notification and the current tool. Never conversation content.
 */
export function fallbackLines(session: SessionDto): FallbackLine[] {
  const lines: FallbackLine[] = [];
  const p = session.pendingPermission;
  if (p) {
    const target = p.command ?? p.path;
    lines.push({ kind: "permission", tool: p.tool, target: target ? target.slice(0, MAX_TARGET) : null });
  }
  if (session.lastNotification) lines.push({ kind: "notification", text: session.lastNotification });
  if (session.currentTool && !p) lines.push({ kind: "tool", tool: session.currentTool });
  return lines;
}

/** D-056: whether "Mark all as seen" has anything to do. */
export function hasUnseen(items: readonly InboxItem[]): boolean {
  return items.some((i) => i.session?.unseen);
}
