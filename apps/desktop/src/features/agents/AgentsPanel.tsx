/**
 * Agents panel (faz5-spec §2.2, §2.3). The list is derived from `agentStore.agents` with
 * `sortAgents` (the pure ordering is tested in `agentLogic.ts`) – this component only renders
 * and wires clicks. One 1 s timer for the elapsed time (`useNow`, paused when not seen).
 */
import { useEffect, useRef, useState } from "react";
import { HeaderButton } from "../../app/HeaderButton";
import { PanelHeader } from "../../app/PanelHeader";
import { EmptyState } from "../../app/ui/EmptyState";
import { Icon } from "../../app/icons";
import { AgentAvatar } from "../../app/ui";
import { useStrings } from "../../app/strings";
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
import { matchSession, paneProjectName, visualStateForAgent } from "../workspace/paneSession";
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

function AgentRow({ agent, now, depth = 0 }: { agent: Agent; now: number; depth?: number }) {
  const strings = useStrings();
  const workspace = useWorkspaceStore((s) => s.workspaces.find((w) => w.id === agent.workspaceId));
  const paneCwd = useAgentStore((s) => s.paneCwds?.[agent.paneId]);
  const byWorkspace = useTerminalStore((s) => s.byWorkspace);
  // Only a title the user chose adds information; the default one would repeat the row.
  const definitions = useDefinitionsStore((s) => s.definitions);
  const tab = findTabByPaneIdInMap(byWorkspace, agent.paneId)?.tab;
  // As in the pane header: a bound hook session names the agent and its project, also when the
  // pane record is the OSC 7501 status the agent writes itself (Codex, OpenCode; D-089).
  const session = useHubStore((s) => matchSession(s.sessions, agent.paneId, agent));
  const adapterId = session?.agent ?? agent.adapterId;
  // A program that reports with OSC 7501 has no avatar of its own: its label names the row.
  const programName = adapterId === "program" ? agentRecordName(agent, definitions) : null;
  // A helper started with `kotilo-cli` shows its helper name unless the user renamed the tab.
  const helperName = depth > 0 ? tab?.helperName : undefined;
  const tabTitle = tab ? (tab.titleEdited ? tab.title : null) : strings.agents.noTab;
  const background =
    agent.state === "working" && agent.backgroundTasks && agent.backgroundTasks.length > 0
      ? strings.workspace.background(agent.backgroundTasks.join(", "))
      : undefined;

  return (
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
          state={visualStateForAgent(agent.state)}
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
          {formatElapsed(now, agent.sinceMs)}
        </span>
    </div>
  );
}

function AgentTree({ agent, nested, now, depth = 0 }: { agent: Agent; nested: NestedAgents; now: number; depth?: number }) {
  return (
    <>
      <AgentRow agent={agent} now={now} depth={depth} />
      {(nested.helpers.get(agent.paneId) ?? []).map((helper) => (
        <AgentTree key={helper.id} agent={helper} nested={nested} now={now} depth={depth + 1} />
      ))}
    </>
  );
}

function AgentSection({ group, nested, now }: { group: AgentGroup; nested: NestedAgents; now: number }) {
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
      {!collapsed && group.agents.map((agent) => <AgentTree key={agent.id} agent={agent} nested={nested} now={now} />)}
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

  useEffect(() => {
    void init();
  }, [init]);

  const byWorkspace = useTerminalStore((s) => s.byWorkspace);
  // Join: agent pane -> its tab -> parent tab -> parent's pane.
  const nested = nestHelpers(agents, (paneId) => {
    const found = findTabByPaneIdInMap(byWorkspace, paneId);
    const parentId = found?.tab.parentTabId;
    return parentId ? byWorkspace[found.workspaceId]?.tabs.find((t) => t.id === parentId)?.paneId : undefined;
  });
  const groups = groupAgents(nested.top);

  return (
    <div className="flex h-full flex-col">
      <PanelHeader title={strings.panels.agents} actions={ready ? <AgentsMenuButton /> : null} />

      <div className="min-h-0 flex-1 overflow-auto">
        {groups.length === 0 ? (
          <EmptyState icon={<Icon name="sessions" size={20} />} title={strings.empty.agents} />
        ) : (
          groups.map((group) => <AgentSection key={group.state} group={group} nested={nested} now={now} />)
        )}
      </div>

      {ready && <InstallBanner />}
    </div>
  );
}
