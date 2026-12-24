/** The agent inbox (left column) and the live session cards on Overview. `inbox.tr.ts` has the same shape. */
import type { SessionErrorKind } from "../../lib/hubTypes";
import { APP_NAME } from "../constants";

export const inboxEn = {
  counts: (blocked: number, working: number, done: number) => `${blocked} need you · ${working} working · ${done} done`,
  /** Status bar, after the number. */
  short: { blocked: "waiting", working: "working", done: "done" },
  listLabel: "Agent inbox",
  filter: "Filter",
  filterLabel: "Filter the inbox",
  noMatch: "No agent matches the filter",
  idle: (n: number) => `${n} idle ${n === 1 ? "session" : "sessions"}`,
  show: "Show",
  hide: "Hide",
  outside: `Outside ${APP_NAME}`,
  outsideAnswer: `Outside ${APP_NAME} · answer in its terminal`,
  answerInItsTerminal: "Answer in its own terminal",
  noPreviewOutside: `No preview: this session runs in a terminal outside ${APP_NAME}.`,
  filesChanged: (n: number) => `${n} ${n === 1 ? "file" : "files"} changed`,
  commandsRun: (n: number) => `${n} ${n === 1 ? "command" : "commands"} run`,
  review: "Review",
  reviewHint: "Open the agent with its timeline",
  open: "Open",
  markSeen: "Mark as seen",
  errors: {
    apiError: "API error",
    usageLimit: "usage limit reached",
    rateLimited: "rate limit reached",
    overloaded: "service overloaded",
    authError: "sign-in problem",
  } as Record<SessionErrorKind, string>,
  error: (reason: string | null) => (reason ? `Error · ${reason}` : "Stopped with an error"),
  liveSessions: "Live sessions",
  liveSessionsHint: "Sessions that need you come first",
};
