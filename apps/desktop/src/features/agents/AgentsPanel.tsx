/**
 * The agent inbox (left column, D-096): every agent once, own panes of all workspaces and
 * sessions outside Kotilo, in the sections Needs you, Working, Done and Idle (`inbox.ts`). A
 * waiting row carries the shared Allow / Deny actions (D-094). One 1 s timer for the elapsed
 * time (`useNow`, paused when not seen).
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { HeaderButton } from "../../app/HeaderButton";
import { PanelHeader } from "../../app/PanelHeader";
import { EmptyState } from "../../app/ui/EmptyState";
import { Icon } from "../../app/icons";
import { AgentAvatar } from "../../app/ui";
import { useI18nStore } from "../../app/i18n";
import { useStrings } from "../../app/strings";
import { useAppActive } from "../../app/ui/useAppActive";
import { useNow } from "../../app/ui/useNow";
import { useRouteStore } from "../../stores/routeStore";
import { useAgentStore } from "../../stores/agentStore";
import { useLayoutStore } from "../../stores/layoutStore";
import { useWorkspaceStore } from "../../stores/workspaceStore";
import { useTerminalStore, findTabByPaneIdInMap } from "../../stores/terminalStore";
import { useWorktreeStore } from "../../stores/worktreeStore";
import type { AgentState } from "../../lib/ipc";
import { agentDisplayName, agentRecordName } from "../../app/ui/agents";
import { useDefinitionsStore } from "../../stores/definitionsStore";
import { AGENT_GROUP_ORDER, formatElapsed, nestHelpers, type NestedAgents } from "./agentLogic";
import { ContextMenu, type ContextMenuItem } from "../workspaces/ContextMenu";
import { useGitHead } from "../workspaces/useGitHead";
import { PaneStatusDot } from "../workspace/PaneStatus";
import { paneProjectName } from "../workspace/paneSession";
import { foldForSearch } from "../settings/settingsSearch";
import { readBufferTail } from "../terminal/terminalRegistry";
import { badgeLabel, worktreeForCwd, worktreeFromSession } from "../worktrees/worktreeLogic";
import { latestAnswerFor, usePermissionAnswerStore, type PermissionAnswer } from "../../stores/permissionAnswerStore";
import { commandCount, countInbox, latestTool, outputLine, permissionSubject, sortInbox, type InboxItem } from "./inbox";
import { baseNameOf, turnFiles } from "../timeline/timelineLogic";
import { canOpenItem, openItem, openTurnFile, reviewItem } from "./openAgent";
import { PermissionAnswerNote } from "./PermissionActions";
import { useInbox, useSessionEntries } from "./useInbox";
import { hasWaitActions, WaitActions } from "./WaitActions";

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
/** Screen rows read for the last answer of a finished agent, and how often. */
const OUTPUT_ROWS = 60;
const OUTPUT_INTERVAL_MS = 2000;
/** File names on a finished row; the rest is counted. */
const MAX_FILE_NAMES = 2;

interface PanelView {
  now: number;
  items: ReadonlyMap<string, InboxItem>;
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

/** The last answer on the pane's screen; read while the row is shown, kept in this component only (rule 5). */
function useOutputLine(tabId: string | undefined, active: boolean): string | null {
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    if (!tabId || !active) return;
    const read = () => setLine(outputLine(readBufferTail(tabId, OUTPUT_ROWS)));
    read();
    const timer = setInterval(read, OUTPUT_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [tabId, active]);
  return line;
}

const samePath = (a: string, b: string) => a.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase() === b.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

/** The checked-out branch; its own component, so only waiting rows poll git. */
function MainBranch({ workspaceId }: { workspaceId: string }) {
  const head = useGitHead(workspaceId);
  return head?.kind === "branch" ? <> · {head.name}</> : null;
}

const TIME_CLASS: Record<AgentState, string> = { blocked: "text-blocked-ink", working: "text-working-ink", done: "text-done-ink", idle: "text-muted" };

function InboxRow({ item, view, depth = 0 }: { item: InboxItem; view: PanelView; depth?: number }) {
  const strings = useStrings();
  const { agent, session, request, group } = item;
  const workspace = useWorkspaceStore((s) => (agent ? s.workspaces.find((w) => w.id === agent.workspaceId) : undefined));
  const paneCwd = useAgentStore((s) => (agent ? s.paneCwds?.[agent.paneId] : undefined));
  const byWorkspace = useTerminalStore((s) => s.byWorkspace);
  const definitions = useDefinitionsStore((s) => s.definitions);
  const tab = agent ? findTabByPaneIdInMap(byWorkspace, agent.paneId)?.tab : undefined;
  const worktrees = useWorktreeStore((s) => (agent ? s.byWorkspace[agent.workspaceId]?.list?.worktrees : undefined));
  const entries = useSessionEntries(view.shown && session && session.agent !== "program" && (group === "working" || group === "done") ? session : null);
  const output = useOutputLine(tab?.id, view.shown && group === "done");

  // As in the pane header: a bound hook session names the agent and its project, also when the
  // pane record is the OSC 7501 status the agent writes itself (Codex, OpenCode; D-089).
  const adapterId = session?.agent ?? agent?.adapterId;
  const name = agent && (!adapterId || adapterId === "program") ? agentRecordName(agent, definitions) : agentDisplayName(adapterId ?? "", definitions);
  const project = session?.projectName || paneProjectName(paneCwd, workspace);
  // A helper started with `kotilo-cli` shows its helper name unless the user renamed the tab.
  const helperName = depth > 0 ? tab?.helperName : undefined;
  // Only a title the user chose adds information; the default one would repeat the row.
  const tabTitle = tab?.titleEdited ? tab.title : null;
  const worktree = (tab ? worktreeForCwd(tab.cwdRel, worktrees) : null) ?? worktreeFromSession(session, workspace?.path, worktrees);
  const onMainBranch = !worktree && agent && workspace && session && samePath(session.projectRoot, workspace.path);
  const backgroundTasks = group === "working" ? (agent?.backgroundTasks ?? session?.backgroundTasks ?? []) : [];
  const background = backgroundTasks.length > 0 ? strings.workspace.background(backgroundTasks.join(", ")) : undefined;
  const t = strings.inbox;

  const tool = group === "working" ? (latestTool(entries) ?? (session?.currentTool ? { tool: session.currentTool, target: null } : null)) : null;
  const files = group === "done" && agent && workspace ? turnFiles(entries, workspace.path, session?.projectRoot ?? null) : [];
  const commands = group === "done" && files.length === 0 ? commandCount(entries) : 0;
  const identity = [helperName ? project : null, name, tabTitle, worktree ? badgeLabel(worktree) : null].filter(Boolean).join(" · ");
  let detail: ReactNode = identity;
  if (item.visual === "error") detail = t.error(session?.error ? t.errors[session.error.kind] : null);
  else if (group === "blocked") detail = agent ? <>{identity}{onMainBranch && view.shown && <MainBranch workspaceId={agent.workspaceId} />}</> : t.outsideAnswer;
  else if (background) detail = background;
  else if (tool) detail = [tool.tool, tool.target].filter(Boolean).join(" · ");
  else if (group === "done" && agent) detail = output ?? session?.lastNotification ?? identity;
  else if (!agent) detail = `${name} · ${t.outside}`;
  // The second line may name something else than the agent; the tooltip always does.
  const title = [project, name, typeof detail === "string" && detail !== identity ? detail : null].filter(Boolean).join(" · ");

  const latest = agent ? view.answers.get(agent.paneId) : undefined;
  const confirmed = latest?.status === "confirmed" && view.now - latest.statusAt < CONFIRMED_VISIBLE_MS ? latest : null;
  const waits = view.shown && agent && request && hasWaitActions(request);
  const canOpen = canOpenItem(item);

  return (
    <div
      data-inbox-row={item.key}
      data-helper-depth={depth > 0 ? depth : undefined}
      style={depth > 0 ? { marginLeft: `${0.5 + depth}rem` } : undefined}
      className={`mx-2 mb-1.5 rounded-card border bg-surface-4 focus-within:border-accent ${group === "blocked" ? "border-blocked/45" : "border-border-subtle"}`}
    >
      <div
        role={canOpen ? "button" : undefined}
        tabIndex={canOpen ? 0 : -1}
        data-inbox-open
        title={title}
        aria-label={!agent && canOpen ? `${title} · ${t.markSeen}` : undefined}
        className={`flex min-w-0 items-center gap-2 rounded-card px-2 py-1.5 outline-none ${canOpen ? "cursor-pointer hover:bg-surface-5" : ""}`}
        // Keep focus from landing on the row on mousedown; the terminal takes it after the click.
        onMouseDown={(e) => e.preventDefault()}
        onClick={canOpen ? () => openItem(item) : undefined}
        onKeyDown={(e) => {
          if (canOpen && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            openItem(item);
          }
        }}
      >
        <AgentAvatar agent={adapterId ?? agent?.kind ?? "other"} size={22} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-small font-semibold text-text">{helperName ?? project}</span>
          <span data-testid="inbox-detail" className={`text-meta ${item.visual === "error" ? "line-clamp-2 text-blocked-ink" : !agent && group === "blocked" ? "line-clamp-2 text-muted" : "truncate text-muted"}`}>
            {detail}
          </span>
        </span>
        <span className={`shrink-0 font-mono text-meta tabular-nums ${TIME_CLASS[group]}`}>{formatElapsed(view.now, item.sinceMs)}</span>
        <PaneStatusDot state={item.visual} label={background ? `${strings.status.working} · ${background}` : undefined} background={!!background} />
      </div>
      {waits ? (
        <div className="px-2 pb-2">
          <WaitActions
            agent={agent}
            request={request}
            tabId={tab?.id}
            directory={paneCwd ?? session?.projectRoot ?? workspace?.path ?? null}
            focus={view.oldestPane === agent.paneId ? "free" : "none"}
            shortcuts
          />
        </div>
      ) : (
        confirmed &&
        agent && (
          <div className="px-2 pb-1.5">
            <PermissionAnswerNote answer={confirmed} onGoToTerminal={() => openItem(item)} />
          </div>
        )
      )}
      {group === "done" && agent && files.length + commands > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-2 pb-2 text-meta text-muted">
          {files.length > 0 ? (
            <>
              {files.slice(0, MAX_FILE_NAMES).map((file) => (
                <button
                  key={file.path}
                  type="button"
                  title={t.openFile(file.rel ?? file.path)}
                  onClick={() => openTurnFile(agent.workspaceId, file)}
                  className="h-6 max-w-full cursor-pointer truncate rounded-button border border-border bg-surface-5 px-1.5 font-mono text-text hover:border-accent"
                >
                  {baseNameOf(file.path)}
                </button>
              ))}
              {files.length > MAX_FILE_NAMES && (
                <span className="shrink-0" title={files.slice(MAX_FILE_NAMES).map((f) => f.rel ?? f.path).join("\n")}>
                  +{files.length - MAX_FILE_NAMES}
                </span>
              )}
            </>
          ) : (
            <span className="min-w-0 flex-1 truncate">{t.commandsRun(commands)}</span>
          )}
          <button
            type="button"
            title={t.reviewHint}
            onClick={() => reviewItem(item, files)}
            className="h-6 shrink-0 cursor-pointer rounded-button border border-border bg-surface-5 px-2 font-medium text-text"
          >
            {t.review}
          </button>
        </div>
      )}
    </div>
  );
}

interface TreeProps {
  item: InboxItem;
  nested: NestedAgents;
  view: PanelView;
  depth?: number;
}

function InboxTree({ item, nested, view, depth = 0 }: TreeProps) {
  return (
    <>
      <InboxRow item={item} view={view} depth={depth} />
      {helpersOf(item, nested, view).map((helper) => (
        <InboxTree key={helper.key} item={helper} nested={nested} view={view} depth={depth + 1} />
      ))}
    </>
  );
}

function helpersOf(item: InboxItem, nested: NestedAgents, view: PanelView): InboxItem[] {
  return (item.agent ? (nested.helpers.get(item.agent.paneId) ?? []) : []).flatMap((h) => view.items.get(h.paneId) ?? []);
}

/** The agent or a helper under it needs the user: its row shows in a closed section too. */
function treeWaits(item: InboxItem, nested: NestedAgents, view: PanelView): boolean {
  return item.group === "blocked" || helpersOf(item, nested, view).some((h) => treeWaits(h, nested, view));
}

const SECTION_CLASS: Record<AgentState, string> = { blocked: "text-blocked-ink", working: "text-working-ink", done: "text-done-ink", idle: "text-muted" };

interface SectionProps {
  state: AgentState;
  items: InboxItem[];
  nested: NestedAgents;
  view: PanelView;
  /** A filter is typed: every match shows, also in a closed section. */
  filtering: boolean;
}

function InboxSection({ state, items, nested, view, filtering }: SectionProps) {
  const strings = useStrings();
  const closedByUser = useLayoutStore((s) => (state === "idle" ? !s.layout.idleAgentsShown : s.layout.collapsedAgentGroups.includes(state)));
  const setCollapsed = useLayoutStore((s) => s.setAgentGroupCollapsed);
  const setIdleShown = useLayoutStore((s) => s.setIdleAgentsShown);
  // What needs the user cannot be put away.
  const collapsed = closedByUser && state !== "blocked" && !filtering;
  const heading = "flex h-7 w-full items-center gap-1.5 bg-transparent px-2.5 text-left text-label font-semibold uppercase tracking-wide";
  const title = (
    <>
      <span className="min-w-0 truncate">{strings.agents.sectionLabel[state]}</span>
      <span className="shrink-0 tabular-nums">{items.length}</span>
    </>
  );
  return (
    <section data-testid={`agents-section-${state}`} data-collapsed={String(collapsed)}>
      {state === "blocked" ? (
        <h3 className={`m-0 ${heading} ${SECTION_CLASS[state]}`}>{title}</h3>
      ) : state === "idle" ? (
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={() => setIdleShown(collapsed)}
          className="mx-2 mb-1.5 mt-1 flex h-7 w-[calc(100%-1rem)] cursor-pointer items-center justify-between gap-2 rounded-card border border-dashed border-border bg-transparent px-2.5 text-meta text-muted hover:bg-surface-4"
        >
          <span className="truncate">{strings.inbox.idle(items.length)}</span>
          <span>{collapsed ? strings.inbox.show : strings.inbox.hide}</span>
        </button>
      ) : (
        <button type="button" aria-expanded={!collapsed} onClick={() => setCollapsed(state, !collapsed)} className={`${heading} cursor-pointer hover:bg-surface-4 ${SECTION_CLASS[state]}`}>
          {title}
          <span aria-hidden className="ml-auto text-muted">
            {collapsed ? "▸" : "▾"}
          </span>
        </button>
      )}
      {items
        .filter((item) => !collapsed || treeWaits(item, nested, view))
        .map((item) => (
          <InboxTree key={item.key} item={item} nested={nested} view={view} />
        ))}
    </section>
  );
}

/** Text a row is found by. */
function useFilterText(): (item: InboxItem) => string {
  const definitions = useDefinitionsStore((s) => s.definitions);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const paneCwds = useAgentStore((s) => s.paneCwds);
  const byWorkspace = useTerminalStore((s) => s.byWorkspace);
  return ({ agent, session }) => {
    const workspace = agent ? workspaces.find((w) => w.id === agent.workspaceId) : undefined;
    const tab = agent ? findTabByPaneIdInMap(byWorkspace, agent.paneId)?.tab : undefined;
    const name = session ? agentDisplayName(session.agent, definitions) : agent && agentRecordName(agent, definitions);
    return [
      session?.projectName ?? paneProjectName(agent ? paneCwds?.[agent.paneId] : undefined, workspace),
      workspace?.name,
      name,
      tab?.helperName,
      tab?.titleEdited ? tab.title : null,
      session?.worktreeBranch,
      permissionSubject(session?.pendingPermission ?? null),
    ]
      .filter(Boolean)
      .join("\n");
  };
}

/** J/K: the next or previous row; a waiting row hands the focus to its answer buttons. */
function moveFocus(list: HTMLElement, step: 1 | -1): void {
  const rows = [...list.querySelectorAll<HTMLElement>("[data-inbox-row]")];
  const at = rows.findIndex((row) => row.contains(document.activeElement));
  const row = rows[at === -1 ? (step === 1 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, at + step))];
  const target = row?.querySelector<HTMLElement>("[data-inbox-focus]") ?? row?.querySelector<HTMLElement>("[data-inbox-open]");
  target?.focus();
  row?.scrollIntoView?.({ block: "nearest" });
}

function onListKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  const step = e.key === "j" || e.key === "J" || e.key === "ArrowDown" ? 1 : e.key === "k" || e.key === "K" || e.key === "ArrowUp" ? -1 : null;
  if (step === null) return;
  e.preventDefault();
  e.stopPropagation();
  moveFocus(e.currentTarget, step);
}

/** Palette command "Go to the inbox": shows the left column and focuses the first row. */
export function focusInbox(): void {
  useRouteStore.getState().navigate("workspace");
  useLayoutStore.getState().setVisible("left", true);
  // After the column is laid out; the palette gives its focus back first.
  setTimeout(() => {
    const list = document.querySelector<HTMLElement>("[data-inbox-list]");
    if (!list) return;
    list.focus();
    moveFocus(list, 1);
  }, 50);
}

export function AgentsPanel() {
  const strings = useStrings();
  const language = useI18nStore((s) => s.language);
  const init = useAgentStore((s) => s.init);
  const ready = useAgentStore((s) => s.ready);
  // One 1 s "now" for the elapsed labels; paused while the workspace route is not shown or the
  // window is unfocused/hidden.
  const onWorkspace = useRouteStore((s) => s.route === "workspace");
  const now = useNow(1000, onWorkspace);
  const appActive = useAppActive();
  const leftVisible = useLayoutStore((s) => s.layout.leftVisible);
  const [filter, setFilter] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void init();
  }, [init]);

  const items = useInbox();
  const answers = usePermissionAnswerStore((s) => s.answers);
  const byPane = new Map(items.map((i) => [i.key, i]));
  const latest = new Map<string, PermissionAnswer>();
  let oldest: InboxItem | null = null;
  for (const item of items) {
    const answer = item.agent ? latestAnswerFor(answers, item.key) : null;
    if (answer) latest.set(item.key, answer);
    if (item.request?.open && item.request.pending && (!oldest || item.sinceMs < oldest.sinceMs)) oldest = item;
  }
  const view: PanelView = {
    now,
    items: byPane,
    answers: latest,
    shown: onWorkspace && leftVisible,
    oldestPane: appActive && document.hasFocus() ? (oldest?.key ?? null) : null,
  };

  const byWorkspace = useTerminalStore((s) => s.byWorkspace);
  // Join: agent pane -> its tab -> parent tab -> parent's pane.
  const nested = nestHelpers(items.flatMap((i) => i.agent ?? []), (paneId) => {
    const found = findTabByPaneIdInMap(byWorkspace, paneId);
    const parentId = found?.tab.parentTabId;
    return parentId ? byWorkspace[found.workspaceId]?.tabs.find((tab) => tab.id === parentId)?.paneId : undefined;
  });

  const filterText = useFilterText();
  const query = foldForSearch(filter.trim(), language);
  const matches = (item: InboxItem): boolean => foldForSearch(filterText(item), language).includes(query) || helpersOf(item, nested, view).some(matches);
  const topPanes = new Set(nested.top.map((a) => a.paneId));
  const top = sortInbox(items.filter((i) => !i.agent || topPanes.has(i.key))).filter((i) => query === "" || matches(i));
  const counts = countInbox(items);

  return (
    <div className="flex h-full flex-col">
      <PanelHeader
        title={strings.panels.agents}
        actions={
          <div className="flex shrink-0 items-center gap-1">
            <input
              type="text"
              aria-label={strings.inbox.filterLabel}
              placeholder={strings.inbox.filter}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") {
                  e.preventDefault();
                  setFilter("");
                } else if ((e.key === "Enter" || e.key === "ArrowDown") && listRef.current) {
                  e.preventDefault();
                  moveFocus(listRef.current, 1);
                }
              }}
              className="h-6 w-20 min-w-0 rounded-sm border border-border bg-bg px-2 text-small font-normal tracking-normal text-text outline-none focus:border-accent"
            />
            {ready && <AgentsMenuButton />}
          </div>
        }
      />
      {items.length > 0 && (
        <p data-testid="inbox-counts" className="m-0 shrink-0 truncate px-2.5 pt-1.5 text-meta text-muted">
          {strings.inbox.counts(counts.blocked, counts.working, counts.done)}
        </p>
      )}

      <div ref={listRef} data-inbox-list role="region" aria-label={strings.inbox.listLabel} tabIndex={-1} onKeyDown={onListKeyDown} className="min-h-0 flex-1 overflow-auto pb-1 outline-none">
        {items.length === 0 ? (
          <EmptyState icon={<Icon name="sessions" size={20} />} title={strings.empty.agents} />
        ) : top.length === 0 ? (
          <p className="m-0 p-3 text-small text-muted">{strings.inbox.noMatch}</p>
        ) : (
          AGENT_GROUP_ORDER.map((state) => ({ state, items: top.filter((i) => i.group === state) }))
            .filter((g) => g.items.length > 0)
            .map((g) => <InboxSection key={g.state} state={g.state} items={g.items} nested={nested} view={view} filtering={query !== ""} />)
        )}
      </div>

      {ready && <InstallBanner />}
    </div>
  );
}
