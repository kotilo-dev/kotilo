import { describe, expect, it } from "vitest";
import type { SessionDto } from "../../lib/hubTypes";
import type { InboxItem } from "../agents/inbox";
import { fallbackLines, filterItems, hasUnseen, lastNonBlankLines, sameLines } from "./missionLogic";

function session(partial: Partial<SessionDto>): SessionDto {
  return {
    sessionId: "s",
    agent: "claude-code",
    paneId: null,
    projectRoot: "C:/src/app",
    projectName: "app",
    state: "Idle",
    stateSince: "2026-10-04T10:00:00Z",
    lastEventAt: "2026-10-04T10:00:00Z",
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

const item = (key: string, group: InboxItem["group"], s: SessionDto | null = null): InboxItem => ({ key, agent: null, session: s, request: null, group, visual: "idle", sinceMs: 0 });

describe("missionLogic", () => {
  it("filters by inbox group", () => {
    const items = [item("a", "blocked"), item("b", "working"), item("c", "idle")];
    expect(filterItems(items, "all")).toHaveLength(3);
    expect(filterItems(items, "working").map((i) => i.key)).toEqual(["b"]);
    expect(filterItems(items, "done")).toEqual([]);
  });

  it("offers Mark all as seen only for unseen sessions (D-056)", () => {
    expect(hasUnseen([item("a", "idle", session({})), item("b", "working")])).toBe(false);
    expect(hasUnseen([item("a", "done", session({ unseen: true }))])).toBe(true);
  });

  it("takes the last five non-blank lines, right-trimmed", () => {
    const rows = ["one", "two   ", "", "three", "   ", "four", "five", "six", "", "", "    "];
    expect(lastNonBlankLines(rows)).toEqual(["two", "three", "four", "five", "six"]);
    expect(lastNonBlankLines(["  indented  ", ""], 5)).toEqual(["  indented"]);
    expect(lastNonBlankLines([])).toEqual([]);
  });

  it("compares line arrays", () => {
    expect(sameLines(["a", "b"], ["a", "b"])).toBe(true);
    expect(sameLines(["a"], ["a", "b"])).toBe(false);
    expect(sameLines(undefined, [])).toBe(false);
  });

  it("builds a fallback preview from metadata only", () => {
    expect(fallbackLines(session({}))).toEqual([]);
    const waiting = session({
      currentTool: "Bash",
      lastNotification: "Claude needs your permission to use Bash",
      pendingPermission: { tool: "Bash", command: "x".repeat(500), path: null, risk: null, since: "2026-10-04T10:00:00Z" },
    });
    const lines = fallbackLines(waiting);
    expect(lines[0]).toEqual({ kind: "permission", tool: "Bash", target: "x".repeat(200) });
    expect(lines[1]).toEqual({ kind: "notification", text: "Claude needs your permission to use Bash" });
    // The current tool is the permission's tool: not repeated.
    expect(lines).toHaveLength(2);
    expect(fallbackLines(session({ currentTool: "Edit" }))).toEqual([{ kind: "tool", tool: "Edit" }]);
  });
});
