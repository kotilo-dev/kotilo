/**
 * One terminal tab's body in the workspace (M2): the xterm view, and — when an agent runs in
 * it — the §7.3 header strip (with the M4 split button and the §7.5 permission popover, opened
 * only by the user), the §7.4 state frame and the §7.6 composer (M4). Hub data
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
import { paneRequest } from "../agents/paneRequest";
import { usePermissionAnswerStore } from "../../stores/permissionAnswerStore";
import { TerminalView } from "../terminal/TerminalView";
import { Composer } from "../composer/Composer";
import { AgentHeaderStrip, type HeaderLimit } from "./AgentHeaderStrip";
import { paneProjectName, statusFamily, type PaneVisualState } from "./paneSession";
import { LeftoverStrip } from "./LeftoverStrip";
import { openAgentContext } from "../context/contextActions";
import { useWorktreeMatch } from "../worktrees/WorktreeBadge";
import { worktreeFromSession } from "../worktrees/worktreeLogic";
import { useWorktreeStore } from "../../stores/worktreeStore";
import { PermissionPopover } from "./PermissionPopover";

const BRANCH_POLL_MS = 15000;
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

  const answers = usePermissionAnswerStore((st) => st.answers);
  const gone = usePermissionAnswerStore((st) => st.gone);
  const request = paneId ? paneRequest(paneId, agent, sessions, definitions, answers, gone) : null;
  const session = request?.session ?? null;
  const adapterId = request?.adapterId ?? null;
  const definition = request?.definition;
  const state = request?.visual ?? null;
  const hasAgent = state !== null && tab.status === "running";
  // Timers run only while the pane can be seen: its tab shown, the workspace route active and
  // the window focused (`useNow` also checks the window).
  const onWorkspace = useRouteStore((st) => st.route === "workspace");
  const appActive = useAppActive();
  const now = useNow(1000, visible && hasAgent && onWorkspace);
  // 0.6: in a worktree the badge names its branch; the main checkout's branch would be wrong.
  const cwdWorktree = useWorktreeMatch(workspaceId, tab.cwdRel);
  const branch = useBranch(workspaceId, visible && hasAgent && onWorkspace && appActive && !cwdWorktree);

  const agentKey = adapterId ?? agent?.kind ?? "other";
  // A bound hook session names the agent even when the pane record is its own OSC 7501 status (D-089).
  const agentName = agent && adapterId === "program" ? agentRecordName(agent, definitions) : adapterId ? agentDisplayName(adapterId, definitions) : agent ? s.agents.kindLabel[agent.kind] : "";
  const projectName = session?.projectName || paneProjectName(paneCwd, workspace);

  const confirmed = request?.answer?.status === "confirmed" ? request.answer : null;
  const sinceMs = confirmed ? confirmed.at : session ? Date.parse(session.stateSince) : (agent?.sinceMs ?? now);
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

  // Open for one request only, by a click on the state pill; the next request starts closed.
  const [popoverFor, setPopoverFor] = useState<string | null>(null);
  const waitingKey = hasAgent && state === "permission" ? (request?.pending?.requestKey ?? null) : null;
  const popoverOpen = waitingKey !== null && popoverFor === waitingKey;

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
          permission={waitingKey ? { open: popoverOpen, onToggle: () => setPopoverFor(popoverOpen ? null : waitingKey) } : null}
          noUsageSource={definition?.usage === "none"}
        />
      )}
      {paneId && <LeftoverStrip paneId={paneId} />}
      <div className="relative m-2 flex min-h-0 flex-1 rounded-control" data-pane-state={hasAgent ? state : undefined} style={hasAgent ? frameStyle(state) : undefined}>
        <TerminalView workspaceId={workspaceId} tab={tab} visible={visible} />
        {popoverOpen && request && (
          <PermissionPopover
            key={waitingKey}
            tabId={tab.id}
            request={request}
            agentName={agentName}
            directory={paneCwd ?? session?.projectRoot ?? workspacePath}
            onClose={() => setPopoverFor(null)}
          />
        )}
      </div>
      {hasAgent && paneId && <Composer workspaceId={workspaceId} tabId={tab.id} paneId={paneId} agentName={agentName} />}
    </div>
  );
}

