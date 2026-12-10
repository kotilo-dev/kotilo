/**
 * One terminal tab's body in the workspace (M2): the xterm view, and — when an agent runs in
 * it — the §7.3 header strip (with the M4 split button), the §7.4 state frame, the §7.5
 * permission card and the §7.6 composer (M4). Hub data
 * (model, tokens, permission details) comes from `hubStore`; the desktop tracker covers
 * hookless agents and works without the hub.
 */
import { useEffect, useState, type CSSProperties } from "react";
import { useStrings } from "../../app/i18n";
import { agentDisplayName } from "../../app/ui";
import { agentRecordName } from "../../app/ui/agents";
import { useAppActive } from "../../app/ui/useAppActive";
import { useNow } from "../../app/ui/useNow";
import { gitHead } from "../../lib/ipc";
import { useRouteStore } from "../../stores/routeStore";
import { useDefinitionsStore } from "../../stores/definitionsStore";
import { useAgentStore } from "../../stores/agentStore";
import { useHubStore } from "../../stores/hubStore";
import type { TerminalTab } from "../../stores/terminalStore";
import { useWorkspaceStore } from "../../stores/workspaceStore";
import { formatElapsed } from "../agents/agentLogic";
import { pendingPermissionOf } from "../agents/pendingPermission";
import { hasScreenPermissionRule, permissionKeysOf } from "../agents/permissionKeys";
import { answerPermission, usePermissionAnswerStore, type PermissionAnswer } from "../../stores/permissionAnswerStore";
import { parseDialogOptions, screenPermissionKeys, type PromptOption } from "../agents/promptOptions";
import { focusTerminal, readBufferTail } from "../terminal/terminalRegistry";
import { TerminalView } from "../terminal/TerminalView";
import { Composer } from "../composer/Composer";
import { AgentHeaderStrip, type HeaderLimit } from "./AgentHeaderStrip";
import { matchSession, paneProjectName, paneVisualState, statusFamily, type PaneVisualState } from "./paneSession";
import { LeftoverStrip } from "./LeftoverStrip";
import { openAgentContext } from "../context/contextActions";
import { useWorktreeMatch } from "../worktrees/WorktreeBadge";
import { worktreeFromSession } from "../worktrees/worktreeLogic";
import { useWorktreeStore } from "../../stores/worktreeStore";
import { PermissionCard, PermissionResult, type PermissionDecision } from "./PermissionCard";

/** The newest answer sent to `paneId` (by the card or Kotilo Deck). */
function latestAnswerFor(answers: Record<string, PermissionAnswer>, paneId: string): PermissionAnswer | null {
  let latest: PermissionAnswer | null = null;
  for (const a of Object.values(answers)) if (a.paneId === paneId && (!latest || a.at > latest.at)) latest = a;
  return latest;
}

const RESULT_VISIBLE_MS = 2500;
const BRANCH_POLL_MS = 15000;
/** The card appears on the hook; the agent may draw its dialog a few hundred ms later. */
const DIALOG_RETRY_MS = 250;
const DIALOG_WAIT_MS = 1500;
const DIALOG_ROWS = 60;
/**
 * Agents whose "always" option exists only on some prompts: without it on screen the card has no
 * "always" button (Claude Code: per request; Cursor: an allowlist entry only for shell commands
 * not yet allowed; Codex: option 2 is a second "yes" on most dialogs but "No" on some).
 */
const STRICT_SCREEN_KEYS = new Set(["claude-code", "cursor", "codex"]);

/**
 * The numbered options of the dialog at the bottom of the tab's screen while `requestKey` is
 * open (0.3.2): read on open and again every 250 ms for 1.5 s until a dialog is found.
 */
function useScreenOptions(tabId: string, requestKey: string | null): PromptOption[] {
  const [found, setFound] = useState<{ key: string; options: PromptOption[] } | null>(null);
  useEffect(() => {
    if (!requestKey) return;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      const options = parseDialogOptions(readBufferTail(tabId, DIALOG_ROWS));
      if (options.length > 0) {
        setFound({ key: requestKey, options });
        return;
      }
      if (Date.now() - started < DIALOG_WAIT_MS) timer = setTimeout(read, DIALOG_RETRY_MS);
    };
    read();
    return () => clearTimeout(timer);
  }, [tabId, requestKey]);
  return found && found.key === requestKey ? found.options : [];
}

/** §7.4 frame: working = thin amber border + 4px halo; waiting = stronger blocked border + glow. */
export function frameStyle(state: PaneVisualState | null): CSSProperties | undefined {
  if (!state) return undefined;
  const family = statusFamily(state);
  const mix = (token: string, pct: number) => `color-mix(in srgb, var(--status-${token}) ${pct}%, transparent)`;
  if (family === "blocked" || family === "error") {
    return {
      border: `1px solid ${mix(family, 55)}`,
      boxShadow: `0 0 0 4px ${mix(family, 8)}, 0 0 40px ${mix(family, 10)}`,
    };
  }
  if (family === "working") {
    return { border: `1px solid ${mix("working", 28)}`, boxShadow: `0 0 0 4px ${mix("working", 5)}` };
  }
  return { border: "1px solid var(--border)" };
}

function useBranch(workspaceId: string, active: boolean): string | null {
  const [branch, setBranch] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const refresh = () =>
      gitHead(workspaceId)
        .then((head) => {
          if (!cancelled) setBranch(head ? (head.kind === "branch" ? head.name : head.sha) : null);
        })
        .catch(() => {
          if (!cancelled) setBranch(null);
        });
    void refresh();
    const timer = setInterval(() => void refresh(), BRANCH_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [workspaceId, active]);
  return branch;
}

/** M4 split pane controls of one pane (§7.3 header split button). */
export interface PaneSplit {
  /** The panel is split (the button then closes this half). */
  open: boolean;
  onToggle: () => void;
}

function SplitButton({ split }: { split: PaneSplit }) {
  const s = useStrings();
  const label = split.open ? s.composer.split.closeSplit : s.composer.split.splitRight;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={split.open}
      className={`flex h-[30px] w-[30px] items-center justify-center rounded-control border border-border hover:text-text ${split.open ? "bg-accent-soft text-accent" : "text-text-3"}`}
      onClick={split.onToggle}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M12 4v16" />
      </svg>
    </button>
  );
}

/** 0.9: opens the workspace's "Agent context" tab for this pane's agent. */
function ContextButton({ onClick }: { onClick: () => void }) {
  const label = useStrings().agentContext.paneButton;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="flex h-[30px] w-[30px] items-center justify-center rounded-control border border-border text-text-3 hover:text-text"
      onClick={onClick}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M12 3 3 8l9 5 9-5-9-5Z" />
        <path d="m3 13 9 5 9-5" />
      </svg>
    </button>
  );
}

export function AgentPane({ workspaceId, tab, visible, split }: { workspaceId: string; tab: TerminalTab; visible: boolean; split?: PaneSplit }) {
  const s = useStrings();
  const paneId = tab.paneId ?? null;
  const agent = useAgentStore((st) => (paneId ? st.agents.find((a) => a.paneId === paneId) : undefined));
  const sessions = useHubStore((st) => st.sessions);
  const limits = useHubStore((st) => st.limits);
  const workspace = useWorkspaceStore((st) => st.workspaces.find((w) => w.id === workspaceId));
  const paneCwd = useAgentStore((st) => (paneId ? st.paneCwds?.[paneId] : undefined));

  const definitions = useDefinitionsStore((st) => st.definitions);

  const session = paneId ? matchSession(sessions, paneId, agent) : null;
  const adapterId = session?.agent ?? agent?.adapterId ?? null;
  const definition = adapterId ? definitions.find((d) => d.id === adapterId) : undefined;
  const screenPermission = hasScreenPermissionRule(definition);
  const state = paneVisualState(session, agent, screenPermission);
  const hasAgent = state !== null && tab.status === "running";
  // Timers run only while the pane can be seen: its tab shown, the workspace route active and
  // the window focused (`useNow` also checks the window).
  const onWorkspace = useRouteStore((st) => st.route === "workspace");
  const appActive = useAppActive();
  const now = useNow(1000, visible && hasAgent && onWorkspace);
  // 0.6: in a worktree the badge names its branch; the main checkout's branch would be wrong.
  const cwdWorktree = useWorktreeMatch(workspaceId, tab.cwdRel);
  const branch = useBranch(workspaceId, visible && hasAgent && onWorkspace && appActive && !cwdWorktree);

  const [dismissed, setDismissed] = useState<string | null>(null);
  // The card's and Kotilo Deck's answers (D-072) both land here; shown for a moment.
  const lastAnswer = usePermissionAnswerStore((st) => (paneId ? latestAnswerFor(st.answers, paneId) : null));
  const [result, setResult] = useState<PermissionAnswer | null>(null);
  useEffect(() => {
    if (!lastAnswer || Date.now() - lastAnswer.at > RESULT_VISIBLE_MS) return;
    setResult(lastAnswer);
    const timer = setTimeout(() => setResult(null), RESULT_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [lastAnswer]);

  const agentKey = adapterId ?? agent?.kind ?? "other";
  // A bound hook session names the agent even when the pane record is its own OSC 7501 status (D-089).
  const agentName = agent && adapterId === "program" ? agentRecordName(agent, definitions) : adapterId ? agentDisplayName(adapterId, definitions) : agent ? s.agents.kindLabel[agent.kind] : "";
  const projectName = session?.projectName || paneProjectName(paneCwd, workspace);

  const sinceMs = session ? Date.parse(session.stateSince) : (agent?.sinceMs ?? now);
  const elapsed = state && state !== "idle" ? formatElapsed(now, sinceMs) : null;

  const backgroundTasks = session?.backgroundTasks ?? agent?.backgroundTasks ?? [];
  const background = state === "working" && backgroundTasks.length > 0 ? s.workspace.background(backgroundTasks.join(", ")) : null;

  const limit: HeaderLimit | null = adapterId
    ? limits
        .filter((l) => l.agent === adapterId)
        .reduce<HeaderLimit | null>((best, l) => (best && best.usedPercent >= l.usedPercent ? best : { window: l.window, usedPercent: l.usedPercent }), null)
    : null;

  const workspacePath = useWorkspaceStore((st) => st.workspaces.find((w) => w.id === workspaceId)?.path ?? null);
  const listed = useWorktreeStore((st) => st.byWorkspace[workspaceId]?.list?.worktrees ?? null);
  const worktree = cwdWorktree ?? worktreeFromSession(session, workspacePath, listed);

  const pending = pendingPermissionOf(session, agent, definition);
  const permission = pending?.permission ?? null;
  const requestKey = pending?.requestKey ?? null;
  const screenOptions = useScreenOptions(tab.id, hasAgent && permission ? requestKey : null);
  const showCard =
    hasAgent &&
    permission !== null &&
    requestKey !== dismissed &&
    lastAnswer?.requestKey !== requestKey &&
    !(result && result.at >= Date.parse(permission.since));

  function decide(decision: PermissionDecision, keyName: string) {
    if (!paneId || !requestKey) return;
    answerPermission(paneId, requestKey, decision, keyName, "desktop");
    setDismissed(requestKey);
    focusTerminal(tab.id);
  }

  return (
    <div data-agent-pane className="flex min-h-0 min-w-0 flex-1 flex-col">
      {hasAgent && state && (
        <AgentHeaderStrip
          agent={agentKey}
          agentName={agentName}
          projectName={projectName}
          branch={branch}
          model={session?.model ?? null}
          state={state}
          elapsed={elapsed}
          contextPercent={session?.contextUsedPercent ?? null}
          tokens={session ? session.tokens : null}
          costUsd={session?.costUsd ?? null}
          limit={limit}
          background={background}
          actions={
            <>
              {adapterId && <ContextButton onClick={() => openAgentContext(workspaceId, adapterId)} />}
              {split && <SplitButton split={split} />}
            </>
          }
          worktree={worktree}
          noUsageSource={definition?.usage === "none"}
        />
      )}
      {paneId && <LeftoverStrip paneId={paneId} />}
      <div className="relative flex min-h-0 flex-1" data-pane-state={hasAgent ? state : undefined} style={hasAgent ? frameStyle(state) : undefined}>
        <TerminalView workspaceId={workspaceId} tab={tab} visible={visible} />
        {showCard && permission && (
          <PermissionCard
            key={requestKey}
            agentName={agentName}
            projectName={projectName}
            waiting={formatElapsed(now, Date.parse(permission.since))}
            permission={permission}
            keys={screenPermissionKeys(permissionKeysOf(definition), screenOptions, STRICT_SCREEN_KEYS.has(adapterId ?? ""))}
            autoFocus={visible && document.hasFocus()}
            onDecide={decide}
            onAnswerInTerminal={() => {
              setDismissed(requestKey);
              focusTerminal(tab.id);
            }}
          />
        )}
        {result && !showCard && <PermissionResult decision={result.decision} keyName={result.keyName} />}
      </div>
      {hasAgent && paneId && <Composer workspaceId={workspaceId} tabId={tab.id} paneId={paneId} agentName={agentName} />}
    </div>
  );
}

