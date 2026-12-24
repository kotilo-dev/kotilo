/**
 * M2: which hub session belongs to a terminal pane, and how the pane should look. Pure;
 * the hub session (rich: model, tokens, permission details) is preferred, the desktop
 * tracker's pane record (fast, includes hookless agents) fills gaps. "Done" = finished and not
 * seen yet, by either source (D-056: the hub stores seen state too).
 */
import type { Agent } from "../../lib/ipc";
import type { SessionDto } from "../../lib/hubTypes";

/**
 * The live hub session for `paneId`: by the hook's pane id first (newest event wins), else
 * by the desktop record's `(adapterId, sessionId)` — Codex hooks run without our pane env (D-013).
 */
export function matchSession(sessions: readonly SessionDto[], paneId: string, agent: Agent | undefined): SessionDto | null {
  const live = sessions.filter((s) => s.state !== "Ended");
  // A real agent session beats the OSC 7501 status the same agent writes on the pane (D-089).
  const byPane = live
    .filter((s) => s.paneId === paneId)
    .sort((a, b) => Number(a.agent === PROGRAM) - Number(b.agent === PROGRAM) || Date.parse(b.lastEventAt) - Date.parse(a.lastEventAt))[0];
  if (byPane) return byPane;
  if (!agent?.sessionId) return null;
  const adapter = agent.adapterId ?? null;
  return live.find((s) => s.sessionId === agent.sessionId && (adapter === null || s.agent === adapter)) ?? null;
}

/** The hidden built-in agent of OSC 7501 program statuses (D-086). */
const PROGRAM = "program";

/**
 * The agent a pane record runs, for binding a paneless hub session. Codex and OpenCode write
 * OSC 7501 themselves, so their pane may hold a program record labelled with the agent's id
 * (D-089). The label alone never makes the pane that agent: only a real hook session of that
 * agent, bound here, does, so a program still cannot pose as an agent.
 */
function paneAgentOf(a: Agent): string | null {
  if (a.adapterId !== PROGRAM) return a.adapterId ?? null;
  return a.label ? a.label.trim().toLowerCase() : null;
}

/** Lower-case, forward slashes, no trailing slash: paths compared across platforms. */
function normPath(path: string): string {
  return path.split("\\").join("/").replace(/\/+$/, "").toLowerCase();
}

/**
 * The project a pane names before its agent's first hook (or with no hook session at all): the
 * workspace while the shell's current directory (D-090) is inside the workspace folder or unknown,
 * else that directory's last segment. agy, for one, creates its session only with the first prompt,
 * so `cd ../other; agy` used to show the workspace's name until then.
 */
export function paneProjectName(cwd: string | undefined, workspace: { name: string; path: string } | undefined): string {
  const fallback = workspace?.name ?? "";
  if (!cwd || (workspace && isInside(cwd, workspace.path))) return fallback;
  return cwd.split("\\").join("/").split("/").filter(Boolean).pop() ?? fallback;
}

function isInside(path: string, root: string): boolean {
  const p = normPath(path);
  const r = normPath(root);
  return r !== "" && (p === r || p.startsWith(`${r}/`));
}

/**
 * Agents whose hooks run outside the pane's process tree (Codex's app-server, OpenCode's service:
 * D-089), so their sessions arrive without a pane id while running in a Kotilo tab. Any other
 * agent's hook carries the pane env or finds the app from its process chain: a paneless session of
 * it runs outside Kotilo (another terminal, an IDE) and is never bound to a tab.
 */
const PANELESS_HOOK_AGENTS: ReadonlySet<string> = new Set(["codex", "opencode"]);

/**
 * Codex 0.174+ runs hooks in its background app-server, outside the pane's process tree, so
 * neither the pane env nor the process chain (D-013) names the pane: the hub session arrives
 * without a pane id. Such a live session is given to the pane that runs that agent without a
 * session of its own, when that pane is the only such one whose directory holds the session's
 * project; newest session first, so an older one (a run that never ended) does not take the
 * pane. A pane's directory is its shell's current one when known (`paneCwds`, D-090: the
 * project may be the directory or one above it), else its workspace folder. With two such
 * panes nothing is bound: "no data" beats another pane's numbers. A session outside every
 * candidate's directory is bound only when it and its pane are the only candidates of that
 * agent anywhere. Two panes equally close (two Codex tabs in one folder) are told apart by the
 * agent's own OSC 7501 status on each pane: the session waiting for permission belongs to the
 * pane that shows a blocked status, a working session to the only working pane (D-093).
 * `previous` (session id → pane id) keeps a binding made earlier while its pane still waits for
 * that agent, so a quiet moment with both panes idle does not unbind it. Pure; returns
 * `sessions` itself when nothing changes.
 */
export function bindPanelessSessions(
  sessions: readonly SessionDto[],
  agents: readonly Agent[],
  workspaces: readonly { id: string; path: string }[],
  paneCwds: Readonly<Record<string, string>> = {},
  previous: ReadonlyMap<string, string> = new Map(),
): readonly SessionDto[] {
  const live = sessions.filter((s) => s.state !== "Ended" && s.agent !== PROGRAM);
  const liveIds = new Set(live.map((s) => s.sessionId));
  // A pane record keeps the id of its last session after that session ended (a second run in
  // the same tab): only a live session claims a pane.
  const ownLive = (a: Agent) => a.adapterId !== PROGRAM && a.sessionId !== null && liveIds.has(a.sessionId);
  const claimed = new Set(agents.flatMap((a) => (ownLive(a) && a.sessionId ? [a.sessionId] : [])));
  const panesWithSession = new Set(live.flatMap((s) => (s.paneId ? [s.paneId] : [])));
  const unbound = live.filter((s) => !s.paneId && !claimed.has(s.sessionId) && PANELESS_HOOK_AGENTS.has(s.agent));
  if (unbound.length === 0) return sessions;

  const bound = new Map<SessionDto, string>();
  const taken = new Set<string>();
  const waiting = agents.filter((a) => paneAgentOf(a) && !ownLive(a) && !panesWithSession.has(a.paneId));
  // How closely pane `a`'s directory holds session `s`'s project: the directory's length, or -1.
  const closeness = (a: Agent, s: SessionDto): number => {
    const cwd = paneCwds[a.paneId];
    if (cwd) return isInside(s.projectRoot, cwd) || isInside(cwd, s.projectRoot) ? normPath(cwd).length : -1;
    const path = workspaces.find((w) => w.id === a.workspaceId)?.path;
    return path !== undefined && isInside(s.projectRoot, path) ? normPath(path).length : -1;
  };
  const newestFirst = [...unbound].sort((x, y) => Date.parse(y.lastEventAt) - Date.parse(x.lastEventAt));
  for (const s of newestFirst) {
    const kept = previous.get(s.sessionId);
    const pane = kept === undefined ? undefined : waiting.find((a) => a.paneId === kept && paneAgentOf(a) === s.agent);
    if (pane && !taken.has(pane.paneId)) {
      bound.set(s, pane.paneId);
      taken.add(pane.paneId);
    }
  }
  for (const s of newestFirst) {
    if (bound.has(s)) continue;
    // The closest directory wins (a tab in `dev\app` over one in `dev`); a tie goes to the only
    // tied pane whose own status matches the session, else binds nothing.
    const ranked = waiting
      .filter((a) => paneAgentOf(a) === s.agent && !taken.has(a.paneId))
      .map((a) => ({ a, score: closeness(a, s) }))
      .filter((c) => c.score >= 0)
      .sort((x, y) => y.score - x.score);
    const top = ranked.filter((c) => c.score === ranked[0]?.score).map((c) => c.a);
    const pick = top.length === 1 ? top[0] : onlyMatchingState(top, s);
    if (!pick) continue;
    bound.set(s, pick.paneId);
    taken.add(pick.paneId);
  }
  // The agent may run outside its tab's directory (`cd x; agent` on one line: no prompt reported
  // the new directory). Without a project match, one waiting pane and one paneless session of
  // that agent across all workspaces still belong together; any second candidate on either side
  // binds nothing.
  for (const agentId of new Set(waiting.map(paneAgentOf))) {
    const panes = waiting.filter((a) => paneAgentOf(a) === agentId && !taken.has(a.paneId));
    const free = unbound.filter((s) => s.agent === agentId && !bound.has(s));
    if (panes.length === 1 && free.length === 1 && free[0] && panes[0]) bound.set(free[0], panes[0].paneId);
  }
  return bound.size === 0 ? sessions : sessions.map((s) => (bound.has(s) ? { ...s, paneId: bound.get(s) ?? null } : s));
}

/** The pane record state the agent's own OSC 7501 status shows for a session state; null when ambiguous. */
function recordStateOf(state: SessionDto["state"]): Agent["state"] | null {
  switch (state) {
    case "WaitingPermission":
    case "WaitingInput":
      return "blocked";
    case "Working":
      return "working";
    default:
      return null;
  }
}

/** The one pane among `panes` whose own status matches session `s` (blocked or working); else none. */
function onlyMatchingState(panes: readonly Agent[], s: SessionDto): Agent | undefined {
  const want = recordStateOf(s.state);
  if (!want) return undefined;
  const matching = panes.filter((a) => a.state === want);
  return matching.length === 1 ? matching[0] : undefined;
}

/** Session id → pane id of the sessions `bindPanelessSessions` bound (input had no pane, output has one). */
export function boundPanes(raw: readonly SessionDto[], bound: readonly SessionDto[]): Map<string, string> {
  const out = new Map<string, string>();
  raw.forEach((s, i) => {
    const pane = bound[i]?.paneId;
    if (!s.paneId && pane) out.set(s.sessionId, pane);
  });
  return out;
}

/** The pane a paneless session was last bound to, and the turn it was in then. */
export type LastPanes = Map<string, { paneId: string; turn: string | null }>;

/**
 * Codex's app-server outlives the tab, so the hub keeps the session of a closed tab as live. Such
 * a session keeps the closed pane's id: it is neither listed as running outside Kotilo nor bound
 * to a new tab in the same folder. A new turn means it was resumed elsewhere and frees it.
 */
export function keepClosedPanes(sessions: readonly SessionDto[], last: LastPanes, isClosed: (paneId: string) => boolean): readonly SessionDto[] {
  return sessions.map((s) => {
    const known = s.paneId ? undefined : last.get(s.sessionId);
    if (!known || !isClosed(known.paneId)) return s;
    if (s.turnStartedAt === null || s.turnStartedAt === known.turn) return { ...s, paneId: known.paneId };
    last.delete(s.sessionId);
    return s;
  });
}

/** Notes the current binding of every session that came without a pane id. */
export function rememberPanes(raw: readonly SessionDto[], bound: readonly SessionDto[], last: LastPanes): void {
  for (const [sessionId, paneId] of boundPanes(raw, bound)) {
    last.set(sessionId, { paneId, turn: raw.find((s) => s.sessionId === sessionId)?.turnStartedAt ?? null });
  }
  const known = new Set(raw.map((s) => s.sessionId));
  for (const id of last.keys()) if (!known.has(id)) last.delete(id);
}

/** What the pane frame, header pill and status dots show (DESIGN_SYSTEM §7.3/§7.4, §10). */
export type PaneVisualState = "working" | "permission" | "input" | "done" | "idle" | "error";

/**
 * `screenPermission`: the agent's definition detects permission prompts on its terminal
 * screen (Cursor: no hook reports them), so the desktop's `blocked` wins over the hub.
 */
export function paneVisualState(session: SessionDto | null, agent: Agent | undefined, screenPermission = false): PaneVisualState | null {
  if (screenPermission && agent?.state === "blocked" && !agent.questionPending && session?.state !== "WaitingInput") return "permission";
  if (session) {
    switch (session.state) {
      case "WaitingPermission":
        return "permission";
      case "WaitingInput":
        return "input";
      case "Error":
        return "error";
      case "Working":
        return "working";
      case "Idle":
      case "Stale":
        return session.unseen || agent?.state === "done" ? "done" : "idle";
      case "Unknown":
      case "Ended":
        break;
    }
  }
  if (!agent) return null;
  if (agent.state === "blocked" && agent.questionPending) return "input";
  return visualStateForAgent(agent.state);
}

/** The desktop tracker's own states (hookless agents, or no hub). */
export function visualStateForAgent(state: Agent["state"]): PaneVisualState {
  switch (state) {
    case "blocked":
      return "permission";
    case "working":
      return "working";
    case "done":
      return "done";
    case "idle":
      return "idle";
  }
}

/** Token family for a visual state (`--status-<family>*`, Tailwind `*-<family>`). */
export function statusFamily(state: PaneVisualState): "working" | "blocked" | "done" | "idle" | "error" {
  switch (state) {
    case "permission":
    case "input":
      return "blocked";
    default:
      return state;
  }
}
