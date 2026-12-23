/**
 * Agents panel (faz5-spec §2.2, §2.3). The list is derived from `agentStore.agents` with
 * `sortAgents` (the pure ordering is tested in `agentLogic.ts`). A row that waits for permission
 * carries the shared Allow / Deny actions (D-094), for agents of every workspace. One 1 s timer for the elapsed time (`useNow`, paused when not seen).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { HeaderButton } from "../../app/HeaderButton";
import { PanelHeader } from "../../app/PanelHeader";
import { EmptyState } from "../../app/ui/EmptyState";
import { Icon } from "../../app/icons";
import { AgentAvatar } from "../../app/ui";
import { useStrings } from "../../app/strings";
import { useAppActive } from "../../app/ui/useAppActive";
import { useNow } from "../../app/ui/useNow";
import { useRouteStore } from "../../stores/routeStore";
import { useAgentStore } from "../../stores/agentStore";
import { useLayoutStore } from "../../stores/layoutStore";
import { useWorkspaceStore } from "../../stores/workspaceStore";
import { useTerminalStore, findTabByPaneIdInMap } from "../../stores/terminalStore";
import type { Agent } from "../../lib/ipc";
import { agentRecordName } from "../../app/ui/agents";
import { useDefinitionsStore } from "../../stores/definitionsStore";
import { formatElapsed, groupAgents, nestHelpers, type AgentGroup, type NestedAgents } from "./agentLogic";
import { navigateToAgent } from "./navigate";
import { ContextMenu, type ContextMenuItem } from "../workspaces/ContextMenu";
import { PaneStatusDot } from "../workspace/PaneStatus";
import { paneProjectName, visualStateForAgent } from "../workspace/paneSession";
import { answerPermission, latestAnswerFor, usePermissionAnswerStore, type PermissionAnswer } from "../../stores/permissionAnswerStore";
import { PermissionActions, PermissionAnswerNote } from "./PermissionActions";
import { paneRequest, requestRef, sectionState, useRequestKeys, type PaneRequest } from "./paneRequest";
import { useHubStore } from "../../stores/hubStore";

function AgentsMenuButton() {
  const strings = useStrings();
  const hooks = useAgentStore((s) => s.hooks);
  const installHooks = useAgentStore((s) => s.installHooks);
  const updateHooks = useAgentStore((s) => s.updateHooks);
  const uninstallHooks = useAgentStore((s) => s.uninstallHooks);
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLDivElement>(null);
  const rect = btnRef.current?.getBoundingClientRect();

  const items: ContextMenuItem[] = [
    { label: strings.agents.menu.install, onClick: () => void installHooks(), disabled: hooks?.installed ?? false },
    { label: strings.agents.menu.update, onClick: () => void updateHooks(), disabled: !hooks?.installed },
    { label: strings.agents.menu.uninstall, onClick: () => void uninstallHooks(), disabled: !hooks?.installed },
  ];

  return (
    <div ref={btnRef} className="flex items-center">
      <HeaderButton title={strings.agents.menu.title} onClick={() => setOpen((o) => !o)}>
        …
      </HeaderButton>
      {open && rect && (
        <ContextMenu state={{ x: rect.right - 200, y: rect.bottom, items }} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}

function InstallBanner() {
  const strings = useStrings();
  const hooks = useAgentStore((s) => s.hooks);
  const installHooks = useAgentStore((s) => s.installHooks);
  const updateHooks = useAgentStore((s) => s.updateHooks);

  if (!hooks || (hooks.hubAvailable && hooks.installed && hooks.upToDate)) return null;

  if (!hooks.hubAvailable) {
    return (
      <div className="flex shrink-0 items-center gap-2 border-t border-border px-2 py-1.5 text-label text-muted">
        <span className="truncate">{strings.agents.banner.hubUnavailable}</span>
      </div>
    );
  }

  const notice = hooks.installed ? strings.agents.banner.outOfDate : strings.agents.banner.notInstalled;
  const actionLabel = hooks.installed ? strings.agents.banner.update : strings.agents.banner.install;
  const onAction = hooks.installed ? updateHooks : installHooks;

  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-2 py-1.5 text-label text-muted">
      <span className="truncate">{notice}</span>
      <button
        type="button"
        className="shrink-0 rounded bg-accent px-2 py-0.5 text-on-accent"
        onClick={() => void onAction()}
      >
        {actionLabel}
      </button>
    </div>
  );
}

/** How long "Allowed, confirmed" stays on a row. */
const CONFIRMED_VISIBLE_MS = 4000;

interface PanelView {
  now: number;
  requests: ReadonlyMap<string, PaneRequest>;
  /** The newest answer of each pane. */
  answers: ReadonlyMap<string, PermissionAnswer>;
  /**
   * The panel can be seen. A hidden left column stays mounted at zero width: a card in it could
   * hold the focus and take an Enter nobody sees, so none is rendered.
   */
  shown: boolean;
  /** The pane that has waited longest: only its card may take a free focus. */
  oldestPane: string | null;
}

/** The part of a row under its first line: the answer buttons, or what became of the answer. */
function RowWait({ agent, view, tabId, directory }: { agent: Agent; view: PanelView; tabId: string | undefined; directory: string | null }) {
  const strings = useStrings();
  const request = view.requests.get(agent.paneId)!;
  const keys = useRequestKeys(tabId, request);
  const goToTerminal = () => navigateToAgent(agent, { ack: true });
  const latest = view.answers.get(agent.paneId);
  if (!view.shown) return null;

  let body: ReactNode = null;
  if (request.pending && request.open) {
    const { pending } = request;
    body = (
      <PermissionActions
        key={pending.requestKey}
        permission={pending.permission}
        keys={keys}
        directory={directory}
        focus={view.oldestPane === agent.paneId ? "free" : "none"}
        shortcuts
        failed={request.answer?.status === "failed"}
        onDecide={(decision, keyName) => void answerPermission(requestRef(agent.paneId, pending), decision, keyName, "desktop")}
        onAnswerInTerminal={goToTerminal}
      />
    );
  } else if (request.answer && request.answer.status !== "confirmed") {
    body = <PermissionAnswerNote answer={request.answer} onGoToTerminal={goToTerminal} />;
  } else if (request.visual === "input") {
    body = (
      <div className="flex flex-wrap items-center gap-2 text-small">
        <span className="min-w-0 flex-1 text-text-2">{strings.permission.asksQuestion}</span>
        <button type="button" onClick={goToTerminal} className="h-[30px] rounded-button border border-border bg-surface-5 px-2.5 font-medium text-text">
          {strings.permission.answerInTerminal}
        </button>
      </div>
    );
  } else if (latest?.status === "confirmed" && view.now - latest.statusAt < CONFIRMED_VISIBLE_MS) {
    return (
      <div className="px-2 pb-1 pl-7">
        <PermissionAnswerNote answer={latest} onGoToTerminal={goToTerminal} />
      </div>
    );
  }
  return body && <div className="mx-2 mb-2 mt-0.5 rounded-card border border-blocked/45 bg-surface-4 p-2">{body}</div>;
}

function AgentRow({ agent, view, depth = 0 }: { agent: Agent; view: PanelView; depth?: number }) {
  const strings = useStrings();
  const workspace = useWorkspaceStore((s) => s.workspaces.find((w) => w.id === agent.workspaceId));
  const paneCwd = useAgentStore((s) => s.paneCwds?.[agent.paneId]);
  const byWorkspace = useTerminalStore((s) => s.byWorkspace);
  // Only a title the user chose adds information; the default one would repeat the row.
  const definitions = useDefinitionsStore((s) => s.definitions);
  const tab = findTabByPaneIdInMap(byWorkspace, agent.paneId)?.tab;
  // As in the pane header: a bound hook session names the agent and its project, also when the
  // pane record is the OSC 7501 status the agent writes itself (Codex, OpenCode; D-089).
  const request = view.requests.get(agent.paneId)!;
  const { session } = request;
  const state = sectionState(agent, request);
  const adapterId = session?.agent ?? agent.adapterId;
  // A program that reports with OSC 7501 has no avatar of its own: its label names the row.
  const programName = adapterId === "program" ? agentRecordName(agent, definitions) : null;
  // A helper started with `kotilo-cli` shows its helper name unless the user renamed the tab.
  const helperName = depth > 0 ? tab?.helperName : undefined;
  const tabTitle = tab ? (tab.titleEdited ? tab.title : null) : strings.agents.noTab;
  const background =
    state === "working" && agent.backgroundTasks && agent.backgroundTasks.length > 0
      ? strings.workspace.background(agent.backgroundTasks.join(", "))
      : undefined;

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        className="flex h-6 shrink-0 items-center gap-1.5 px-2 text-label cursor-pointer"
        data-helper-depth={depth > 0 ? depth : undefined}
        style={depth > 0 ? { paddingLeft: `${0.5 + depth * 1}rem` } : undefined}
        // Keep focus from landing on the row on mousedown; the terminal takes it after the click.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => navigateToAgent(agent, { ack: true })}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            navigateToAgent(agent, { ack: true });
          }
        }}
      >
        <PaneStatusDot
          state={request.visual === "input" ? "input" : visualStateForAgent(state)}
          label={background ? `${strings.status.working} · ${background}` : undefined}
          background={!!background}
        />
        {/* The avatar alone names the agent (its tooltip and accessible name carry the full name). */}
        {depth > 0 && (
          <span className="-ml-1 text-muted" aria-hidden>
            &#x2514;
          </span>
        )}
        <AgentAvatar agent={adapterId ?? agent.kind} size={16} />
        {(programName || helperName) && <span className="min-w-0 max-w-[7rem] truncate text-text">{helperName ?? programName}</span>}
        <span className="min-w-0 flex-1 truncate text-muted">{session?.projectName || paneProjectName(paneCwd, workspace)}</span>
        {tabTitle && <span className="min-w-0 max-w-[8rem] truncate text-muted">{tabTitle}</span>}
        <span className="shrink-0 tabular-nums text-muted">
          {formatElapsed(view.now, request.open && request.pending ? Date.parse(request.pending.permission.since) : agent.sinceMs)}
        </span>
      </div>
      <RowWait agent={agent} view={view} tabId={tab?.id} directory={paneCwd ?? session?.projectRoot ?? workspace?.path ?? null} />
    </>
  );
}

function AgentTree({ agent, nested, view, depth = 0 }: { agent: Agent; nested: NestedAgents; view: PanelView; depth?: number }) {
  return (
    <>
      <AgentRow agent={agent} view={view} depth={depth} />
      {(nested.helpers.get(agent.paneId) ?? []).map((helper) => (
        <AgentTree key={helper.id} agent={helper} nested={nested} view={view} depth={depth + 1} />
      ))}
    </>
  );
}

/** The agent or a helper under it waits for permission: its row shows in a collapsed section too. */
function waitsForPermission(agent: Agent, nested: NestedAgents, view: PanelView): boolean {
  const request = view.requests.get(agent.paneId);
  if (request?.pending && request.answer?.status !== "confirmed") return true;
  return (nested.helpers.get(agent.paneId) ?? []).some((helper) => waitsForPermission(helper, nested, view));
}

function AgentSection({ group, nested, view }: { group: AgentGroup; nested: NestedAgents; view: PanelView }) {
  const strings = useStrings();
  const collapsed = useLayoutStore((s) => s.layout.collapsedAgentGroups.includes(group.state));
  const setCollapsed = useLayoutStore((s) => s.setAgentGroupCollapsed);
  const label = strings.agents.sectionLabel[group.state];
  return (
    <section data-testid={`agents-section-${group.state}`} data-collapsed={String(collapsed)}>
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed(group.state, !collapsed)}
        className={`flex h-6 w-full cursor-pointer items-center gap-1.5 bg-transparent px-2 text-left text-label uppercase tracking-wide hover:bg-surface-4 ${
          group.state === "blocked" ? "text-blocked" : "text-muted"
        }`}
      >
        <span aria-hidden className="w-3 shrink-0 text-center">
          {collapsed ? "▸" : "▾"}
        </span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="shrink-0 tabular-nums">{group.agents.length}</span>
      </button>
      {group.agents
        .filter((agent) => !collapsed || waitsForPermission(agent, nested, view))
        .map((agent) => (
          <AgentTree key={agent.id} agent={agent} nested={nested} view={view} />
        ))}
    </section>
  );
}

export function AgentsPanel() {
  const strings = useStrings();
  const init = useAgentStore((s) => s.init);
  const ready = useAgentStore((s) => s.ready);
  const agents = useAgentStore((s) => s.agents);
  // One 1 s "now" for the elapsed labels; paused while the workspace route is not shown or the
  // window is unfocused/hidden.
  const onWorkspace = useRouteStore((s) => s.route === "workspace");
  const now = useNow(1000, onWorkspace);
  const appActive = useAppActive();
  const leftVisible = useLayoutStore((s) => s.layout.leftVisible);

  useEffect(() => {
    void init();
  }, [init]);

  const sessions = useHubStore((s) => s.sessions);
  const definitions = useDefinitionsStore((s) => s.definitions);
  const answers = usePermissionAnswerStore((s) => s.answers);
  const gone = usePermissionAnswerStore((s) => s.gone);
  const requests = new Map(agents.map((a) => [a.paneId, paneRequest(a.paneId, a, sessions, definitions, answers, gone)]));
  const latest = new Map<string, PermissionAnswer>();
  let oldest: { paneId: string; since: number } | null = null;
  for (const request of requests.values()) {
    const answer = latestAnswerFor(answers, request.paneId);
    if (answer) latest.set(request.paneId, answer);
    if (!request.open || !request.pending) continue;
    const { since } = requestRef(request.paneId, request.pending);
    if (!oldest || since < oldest.since) oldest = { paneId: request.paneId, since };
  }
  const view: PanelView = { now, requests, answers: latest, shown: onWorkspace && leftVisible, oldestPane: appActive && document.hasFocus() ? (oldest?.paneId ?? null) : null };

  const byWorkspace = useTerminalStore((s) => s.byWorkspace);
  // Join: agent pane -> its tab -> parent tab -> parent's pane.
  const nested = nestHelpers(agents, (paneId) => {
    const found = findTabByPaneIdInMap(byWorkspace, paneId);
    const parentId = found?.tab.parentTabId;
    return parentId ? byWorkspace[found.workspaceId]?.tabs.find((t) => t.id === parentId)?.paneId : undefined;
  });
  const groups = groupAgents(nested.top, (a) => sectionState(a, requests.get(a.paneId)!));

  return (
    <div className="flex h-full flex-col">
      <PanelHeader title={strings.panels.agents} actions={ready ? <AgentsMenuButton /> : null} />

      <div className="min-h-0 flex-1 overflow-auto">
        {groups.length === 0 ? (
          <EmptyState icon={<Icon name="sessions" size={20} />} title={strings.empty.agents} />
        ) : (
          groups.map((group) => <AgentSection key={group.state} group={group} nested={nested} view={view} />)
        )}
      </div>

      {ready && <InstallBanner />}
    </div>
  );
}
