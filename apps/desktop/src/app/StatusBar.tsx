import { useStrings } from "./strings";
import { useHelpStore } from "../features/help/helpStore";
import { useWorkspaceStore } from "../stores/workspaceStore";
import { useViewerStore } from "../stores/viewerStore";
import { useDocument } from "../stores/documentStore";
import { useRouteStore } from "../stores/routeStore";
import { countInbox, sortInbox, type InboxItem } from "../features/agents/inbox";
import { openItem } from "../features/agents/openAgent";
import { useInbox } from "../features/agents/useInbox";
import { useGitHead } from "../features/workspaces/useGitHead";
import { PaneStatusDot } from "../features/workspace/PaneStatus";
import { visualStateForAgent } from "../features/workspace/paneSession";
import { PomodoroChip } from "../features/companion/PomodoroChip";

/**
 * Git branch/detached SHA (faz6-spec §6). Refreshed immediately when the active workspace
 * changes or the window gains focus, and every 5 s while focused; polling stops while unfocused.
 * Shows nothing without a repo (`null`).
 */
function GitBranch({ workspaceId }: { workspaceId: string }) {
  const head = useGitHead(workspaceId);

  if (!head) return null;
  return <span> {head.kind === "branch" ? head.name : head.sha}</span>;
}

type CountedState = "blocked" | "working" | "done";

/** Last agent jumped to per state, so repeated clicks cycle through that state. */
const lastJump: Partial<Record<CountedState, string>> = {};

function jumpToNext(items: readonly InboxItem[], state: CountedState) {
  const list = sortInbox(items).filter((i) => i.group === state && i.agent);
  if (list.length === 0) {
    // Only sessions outside Kotilo: Overview has their cards.
    useRouteStore.getState().navigate("overview");
    return;
  }
  const next = list[(list.findIndex((i) => i.key === lastJump[state]) + 1) % list.length]!;
  lastJump[state] = next.key;
  openItem(next);
}

/**
 * The inbox's three counters (D-096): status glyph, count and word. Zero counts are hidden;
 * idle agents are not counted here (SPEC §4.2).
 */
function AgentSummary() {
  const strings = useStrings();
  const items = useInbox();
  const counts = countInbox(items);
  const parts = (["blocked", "working", "done"] as const).filter((state) => counts[state] > 0);
  if (parts.length === 0) return null;
  // 0.3.7: the working ring stands still when every working agent only waits for background work.
  const background = items.every((i) => i.group !== "working" || (i.agent?.backgroundTasks ?? i.session?.backgroundTasks ?? []).length > 0);
  return (
    <span data-testid="status-agents" className="flex items-center gap-3">
      {parts.map((state) => {
        const label = { blocked: strings.statusBar.agentsBlocked, working: strings.statusBar.agentsWorking, done: strings.statusBar.agentsDone }[state](counts[state]);
        return (
          <button
            key={state}
            type="button"
            title={label}
            aria-label={label}
            onClick={() => jumpToNext(items, state)}
            className="flex items-center gap-1 rounded-badge px-1 hover:bg-surface-4 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <PaneStatusDot state={visualStateForAgent(state)} background={state === "working" && background} />
            <span className="font-mono">{counts[state]}</span>
            <span>{strings.inbox.short[state]}</span>
          </button>
        );
      })}
    </span>
  );
}

/** Active workspace, its branch, the open document's encoding/EOL (display only) and the agent counters. */
export function StatusBar() {
  const strings = useStrings();
  const activeId = useWorkspaceStore((s) => s.activeId);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const active = activeId ? workspaces.find((w) => w.id === activeId) : undefined;

  const wsViewer = useViewerStore((s) => (activeId ? s.byWorkspace[activeId] : undefined));
  const activeTab = wsViewer?.tabs.find((t) => t.id === wsViewer.activeTabId);
  const doc = useDocument(activeId ?? "", activeTab?.rel ?? "");
  const showEncoding = doc?.status === "ready";

  return (
    <div
      className="flex h-6 shrink-0 items-center justify-between border-t border-border bg-surface-3 px-2 text-label text-muted"
    >
      <span>
        {active ? active.name : strings.statusBar.noActiveWorkspace}
        {active && <GitBranch workspaceId={active.id} />}
      </span>
      <div className="flex items-center gap-3">
        {showEncoding && doc && (
          <span>
            {strings.viewer.encoding[doc.encoding]} · {strings.viewer.eol[doc.eol]}
          </span>
        )}
        <PomodoroChip />
        <AgentSummary />
        <button
          type="button"
          aria-label={strings.help.statusBarButtonLabel}
          title={strings.help.statusBarButtonLabel}
          onClick={() => useHelpStore.getState().openHelp()}
          className="px-1 text-muted"
        >
          ?
        </button>
      </div>
    </div>
  );
}
