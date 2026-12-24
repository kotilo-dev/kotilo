/**
 * e2e fake data for D-098 (`files=done`): the Claude session finished a turn in which it wrote a
 * plan, a table, code and a note outside the workspace. The outside commands keep a grant list
 * like the Rust side, so a read without the user's click fails here too.
 */
import type { ActivityDto, SessionDto } from "../lib/hubTypes";
import type { AppError, TextFile } from "../lib/ipc";

const iso = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
export const OUTSIDE_NOTE = "C:\\Users\\demo\\.claude\\plans\\cancel-flow.md";

export function finished(sessions: SessionDto[]): SessionDto[] {
  return sessions.map((s) => (s.sessionId === "demo-claude-1" ? { ...s, state: "Idle" as const, currentTool: null, unseen: true, lastCompletedAt: iso(1), stateSince: iso(1) } : s));
}

const write = (id: number, kind: "write" | "edit", target: string) => ({ id, kind, tool: kind === "edit" ? "Edit" : "Write", target, startedAt: iso(2), durationMs: 40, status: "ok" as const });

export function activityFor(path: string): ActivityDto | null {
  if (!path.includes("/demo-claude-1/")) return null;
  return {
    entries: [
      { id: 200, kind: "turn", at: iso(9) },
      write(201, "write", "src/old.ts"),
      { id: 202, kind: "turn", at: iso(4) },
      write(203, "write", "reports/test-results.csv"),
      write(204, "edit", "src/approval/approval.ts"),
      write(205, "write", OUTSIDE_NOTE),
      write(206, "write", "docs/approval-plan.md"),
    ],
    plan: null,
  };
}

const PLAN = `# Approval flow rollout plan

Cancelled provider answers now map to \`Rejected\`. This plan covers the rollout.

## State mapping

\`\`\`mermaid
flowchart LR
  A[Provider answer] --> B["mapState()"] --> C[Order: Rejected]
\`\`\`

> [!NOTE]
> Orders already stuck in Pending need the one-off backfill script.

## Steps

- [x] Map CANCELLED to Rejected
- [ ] Run the backfill on staging
`;

const CSV = ["test,status,duration,retries", '"maps cancelled, late",pass,41 ms,0', ...Array.from({ length: 500 }, (_, i) => `case ${i + 1},pass,${i} ms,0`)].join("\n");

const files: Record<string, string> = {
  "docs/approval-plan.md": PLAN,
  "reports/test-results.csv": CSV,
};
const outside: Record<string, string> = {
  [OUTSIDE_NOTE]: "# Cancel flow notes\n\nThe provider answers CANCELLED when the buyer backs out.\n",
};
/** Opened outside files → editing on. */
const grants = new Map<string, boolean>();

const textFile = (text: string, extra: Partial<TextFile> = {}): TextFile => ({ text, encoding: "utf8", eol: "lf", mixedEol: false, hash: `h${text.length}`, mtimeMs: 0, size: text.length, readOnly: false, readOnlyReason: null, ...extra });
const fail = (code: AppError["code"]): never => {
  throw { code, message: code } satisfies AppError;
};

export function readText(rel: string): TextFile | undefined {
  return files[rel] === undefined ? undefined : textFile(files[rel]);
}

/** `fs_outside_*`; `undefined` for other commands. */
export function outsideCommand(cmd: string, args: Record<string, unknown>): unknown {
  if (!cmd.startsWith("fs_outside_")) return undefined;
  const path = String(args.path).replace(/\//g, "\\");
  if (cmd === "fs_outside_open") {
    if (path.endsWith("auth.json")) fail("outside_denied");
    if (outside[path] === undefined) fail("not_found");
    if (!grants.has(path)) grants.set(path, false);
    return { path };
  }
  const editing = grants.get(path);
  if (editing === undefined) return fail("outside_workspace");
  const text = outside[path]!;
  switch (cmd) {
    case "fs_outside_set_editing":
      grants.set(path, args.editing === true);
      return null;
    case "fs_outside_read_text":
      return textFile(text, editing ? {} : { readOnly: true, readOnlyReason: "outside_workspace" });
    case "fs_outside_write_text":
      if (!editing) fail("outside_workspace");
      outside[path] = String(args.text);
      return { hash: textFile(outside[path]).hash, mtimeMs: 1 };
    case "fs_outside_stat":
      return { size: text.length, mtimeMs: 0, hash: textFile(text).hash };
    default:
      return true;
  }
}

/** What `fs_resolve_link` says about the note's path in the terminal. */
export function outsideLink(candidate: string): { rel: string; line: null; column: null; outside: string } | null {
  return candidate.replace(/\//g, "\\") === OUTSIDE_NOTE ? { rel: "", line: null, column: null, outside: OUTSIDE_NOTE } : null;
}
