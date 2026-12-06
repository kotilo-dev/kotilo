/**
 * Terminal panel (faz4-spec §2.3, §2.5, §2.7, §4). Tab strip + the hosts of every tab of every
 * workspace (hidden ones `display:none`) – the xterm instances live in `terminalRegistry`, so
 * they survive workspace switches and panel collapse (see `TerminalView.tsx`). M4 split pane
 * (§7.3): every tab can have its own split partner (`splits`); the active tab shows on the left
 * and its partner (`splitTabId`) on the right, each with its own pane
 * chrome; split via the tab menu, the header split button or dragging a tab (pointer events) to the right half.
 * Right-half tabs have no button of their own in the strip: their owner shows "left / right", and
 * each half's × closes that half's terminal.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { HeaderButton } from "../../app/HeaderButton";
import { formatKeybinding } from "../../lib/keys";
import { PanelHeader } from "../../app/PanelHeader";
import { ConfirmModal } from "../../app/ConfirmModal";
import { useStrings } from "../../app/strings";
import { ptyBusy, type SavedPrompt, type ShellProfile } from "../../lib/ipc";
import { useSettingsStore } from "../../stores/settingsStore";
import { useWorkspaceStore } from "../../stores/workspaceStore";
import { useTerminalStore, type TerminalTab } from "../../stores/terminalStore";
import { useAgentStore } from "../../stores/agentStore";
import { useLaunchOptions } from "../agents/launch";
import type { LaunchOption } from "../agents/launchOptions";
import { stateForPane } from "../agents/agentLogic";
import { AgentBadge } from "../agents/AgentBadge";
import { ContextMenu, type ContextMenuItem } from "../workspaces/ContextMenu";
import { InlineInput } from "../workspaces/InlineInput";
import { spawnTerminal } from "./defaultShell";
import { splitBeside, splitTabToRight, stripTabIds } from "./splitLayout";
import { focusTabWhenShown } from "./focusTab";
import { copyOutputWithToast, resetWithToast, showTerminalFiles } from "./terminalActions";
import { AgentPane } from "../workspace/AgentPane";
import { WorktreeBadge, useWorktreeMatch } from "../worktrees/WorktreeBadge";
import { openCreateWorktreeDialog } from "../worktrees/worktreeActions";
import { quickCommandsFor } from "../quickCommands/quickCommandLogic";
import { agentTabFor, openQuickCommandSettings, runQuickCommand } from "../quickCommands/quickCommandActions";
import { openAgentContext, paneAgentId } from "../context/contextActions";
import { AgentAvatar } from "../../app/ui";
import { useTabLabels, type TabLabel } from "./tabLabel";

const NO_QUICK_COMMANDS: SavedPrompt[] = [];
const NO_TABS: TerminalTab[] = [];

// faz4-spec §4.21 / LOW #8c: `windowsPty.buildNumber` is now read in `terminalStore.init()`,
// BEFORE restored tabs become a `Terminal` in `terminalRegistry` – fetching it here as well
// caused a race (a fetch still pending while `ready` turned true) and restored terminals were
// created without a build number.

interface PendingBusyClose {
  workspaceId: string;
  tabId: string;
  processes: string[];
}

/**
 * Pointer movement (px) before a press on a tab becomes a drag (M4: drop on the right half to
 * split). The drag uses pointer events, not HTML5 drag and drop: on Windows the webview's native
 * file-drop handler (`onDragDropEvent`, used for folder drops) swallows HTML5 `drop` events.
 */
const TAB_DRAG_THRESHOLD = 5;

function TabButton({
  workspaceId,
  tab,
  label,
  splitLabel,
  active,
  onActivate,
  onRequestClose,
  onRename,
  onMenu,
  onDragPointerDown,
}: {
  workspaceId: string;
  tab: TerminalTab;
  label: TabLabel;
  /** Label of this tab's split partner: shown after its name as "left / right". */
  splitLabel?: TabLabel;
  /** The active tab (the left half while split). */
  active: boolean;
  onActivate: () => void;
  onRequestClose: () => void;
  onRename: (title: string) => void;
  onMenu: (x: number, y: number) => void;
  /** Primary-button press on the tab; the panel turns it into a drag after a few pixels. */
  onDragPointerDown: (e: ReactPointerEvent) => void;
}) {
  const strings = useStrings();
  const [editing, setEditing] = useState(false);
  // faz5-spec §2.3: the pane's agent status dot left of the tab title (none without an agent).
  const agentState = useAgentStore((s) => (tab.paneId ? stateForPane(s.agents, tab.paneId) : null));
  // 0.6: the worktree the tab runs in.
  const worktree = useWorktreeMatch(workspaceId, tab.cwdRel);

  return (
    <div
      className={`flex h-7 shrink-0 select-none items-center gap-1.5 border-r border-border px-2 text-xs ${active ? "bg-surface-4" : ""} ${tab.status === "exited" ? "opacity-60" : "opacity-100"}`}
      data-tab-id={tab.id}
      data-helper={tab.parentTabId ? "true" : undefined}
      onPointerDown={(e) => {
        if (!editing && e.button === 0) onDragPointerDown(e);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(e.clientX, e.clientY);
      }}
      // While renaming, clicks (also inside the input) must not activate or take the focus.
      onClick={() => {
        if (!editing) onActivate();
      }}
      onAuxClick={(e) => {
        if (e.button === 1) onRequestClose(); // middle click closes
      }}
      onDoubleClick={() => setEditing(true)}
      title={tab.status === "exited" ? strings.terminal.exitTooltip(tab.exitCode ?? 0) : undefined}
    >
      {tab.parentTabId && (
        <span className="-mr-0.5 ml-1.5 text-muted" aria-hidden>
          &#x2514;
        </span>
      )}
      <AgentBadge state={agentState} />
      {label.agent && !editing && <AgentAvatar agent={label.agent} size={16} />}
      {editing ? (
        <InlineInput
          initialValue={tab.title}
          onSubmit={(value) => {
            onRename(value);
            setEditing(false);
            return Promise.resolve(null);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <span className="max-w-[10rem] truncate" title={tab.status === "exited" ? undefined : label.text}>
          {tab.parentTabId && tab.helperName ? tab.helperName : label.name}
        </span>
      )}
      {splitLabel && !editing && (
        <>
          <span className="text-muted" aria-hidden>
            /
          </span>
          <span className="max-w-[10rem] truncate" title={splitLabel.text}>
            {splitLabel.name}
          </span>
        </>
      )}
      {worktree && !editing && <WorktreeBadge match={worktree} />}
      <button
        type="button"
        title={strings.terminal.closeTooltip}
        aria-label={strings.terminal.closeTab(label.text)}
        className="rounded px-0.5 leading-none text-muted"
        onClick={(e) => {
          e.stopPropagation();
          onRequestClose();
        }}
      >
        ×
      </button>
    </div>
  );
}

function NewMenuButton({
  workspaceId,
  profiles,
  launch,
}: {
  workspaceId: string;
  profiles: ShellProfile[];
  launch: LaunchOption[];
}) {
  const strings = useStrings();
  const [menu, setMenu] = useState<"profile" | "agent" | "quick" | null>(null);
  const btnRef = useRef<HTMLDivElement>(null);
  const quickList = useSettingsStore((st) => st.settings.composer?.savedPrompts ?? NO_QUICK_COMMANDS);
  const workspacePath = useWorkspaceStore((st) => st.workspaces.find((w) => w.id === workspaceId)?.path ?? null);

  function openMenu(kind: "profile" | "agent" | "quick") {
    setMenu((m) => (m === kind ? null : kind));
  }

  /** D-069: commands first, then prompts (disabled while no agent runs), then "Manage…". */
  function quickItems(): ContextMenuItem[] {
    const commands = quickCommandsFor(quickList, workspacePath, "command");
    const prompts = quickCommandsFor(quickList, workspacePath, "prompt");
    const hasAgent = agentTabFor(workspaceId) !== null;
    const run = (entry: SavedPrompt) => () => void runQuickCommand(entry, workspaceId);
    return [
      ...commands.map((e) => ({ label: e.title, onClick: run(e) })),
      ...prompts.map((e, i) => ({ label: e.title, onClick: run(e), disabled: !hasAgent, hint: hasAgent ? undefined : strings.quickCommands.noAgent, separatorBefore: i === 0 && commands.length > 0 })),
      { label: strings.quickCommands.manage, onClick: openQuickCommandSettings, separatorBefore: commands.length + prompts.length > 0 },
    ];
  }

  function itemsFor(kind: "profile" | "agent" | "quick"): ContextMenuItem[] {
    if (kind === "quick") return quickItems();
    if (kind === "profile") {
      return profiles.map((p) => ({
        label: p.name,
        onClick: () => useTerminalStore.getState().newTerminal(workspaceId, { profileId: p.id }),
      }));
    }
    return [
      ...launch.map((o) => ({
        label: o.label,
        onClick: () => spawnTerminal(workspaceId, o.command),
      })),
      { label: strings.worktrees.newAgent, onClick: () => openCreateWorktreeDialog(workspaceId), separatorBefore: true },
    ];
  }

  const rect = btnRef.current?.getBoundingClientRect();
  // faz6-spec §10.19: "New agent ▶" is hidden when settings have no agent commands.
  const hasAgentCommands = launch.length > 0;

  return (
    <div ref={btnRef} className="flex items-center gap-1.5">
      <div className="flex">
        <HeaderButton joined="left" title={strings.terminal.newTerminal} aria-label={strings.terminal.newTerminal} onClick={() => spawnTerminal(workspaceId)}>
          +
        </HeaderButton>
        <HeaderButton joined="right" title={strings.terminal.chooseShell} aria-label={strings.terminal.chooseShell} aria-haspopup="menu" onClick={() => openMenu("profile")}>
          ▾
        </HeaderButton>
      </div>
      {hasAgentCommands && (
        <HeaderButton aria-haspopup="menu" onClick={() => openMenu("agent")}>
          {strings.terminal.newAgent} ▾
        </HeaderButton>
      )}
      <HeaderButton title={strings.quickCommands.button} aria-label={strings.quickCommands.button} aria-haspopup="menu" onClick={() => openMenu("quick")}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
        </svg>
      </HeaderButton>
      <HeaderButton title={`${strings.terminal.filesButton} (${formatKeybinding("Mod+Shift+O")})`} aria-label={strings.terminal.filesButton} onClick={() => showTerminalFiles()}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
          <path d="M14 3v6h6M8 13h8M8 17h5" />
        </svg>
      </HeaderButton>
      {menu && rect && (
        <ContextMenu
          state={{ x: rect.left, y: rect.bottom, items: itemsFor(menu) }}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}

/**
 * "New agent ▶" in the empty panel: same behaviour as the header button above – asks in a menu
 * which agent to start (does not start the first command directly).
 */
function EmptyNewAgentButton({ workspaceId, launch }: { workspaceId: string; launch: LaunchOption[] }) {
  const strings = useStrings();
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="rounded border border-border px-2 py-1 text-text"
        onClick={() => {
          const rect = btnRef.current?.getBoundingClientRect();
          setMenuAt((m) => (m || !rect ? null : { x: rect.left, y: rect.bottom }));
        }}
      >
        {strings.terminal.newAgent} ▾
      </button>
      {menuAt && (
        <ContextMenu
          state={{
            ...menuAt,
            items: [
              ...launch.map((o) => ({ label: o.label, onClick: () => spawnTerminal(workspaceId, o.command) })),
              { label: strings.worktrees.newAgent, onClick: () => openCreateWorktreeDialog(workspaceId), separatorBefore: true },
            ],
          }}
          onClose={() => setMenuAt(null)}
        />
      )}
    </>
  );
}

/** Sub-header of one half of a split: the tab label and a button that closes the half's terminal. */
function SplitHeader({ label, onClose }: { label: TabLabel; onClose: () => void }) {
  const strings = useStrings();
  return (
    <div className="flex h-6 shrink-0 items-center gap-2 border-b border-border-subtle bg-surface-2 pl-2.5 pr-1 text-meta text-muted">
      <span className="min-w-0 flex-1 truncate">{label.text}</span>
      <button
        type="button"
        aria-label={strings.composer.split.closeHalf(label.text)}
        title={strings.composer.split.closeHalf(label.text)}
        className="rounded px-1 leading-none hover:text-text"
        onClick={onClose}
      >
        ×
      </button>
    </div>
  );
}

export function TerminalPanel() {
  const strings = useStrings();
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeId);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const byWorkspace = useTerminalStore((s) => s.byWorkspace);
  const profiles = useTerminalStore((s) => s.profiles);
  const terminalReady = useTerminalStore((s) => s.ready);
  const initTerminal = useTerminalStore((s) => s.init);
  const launch = useLaunchOptions();

  const [pendingBusyClose, setPendingBusyClose] = useState<PendingBusyClose | null>(null);
  const [tabMenu, setTabMenu] = useState<{ workspaceId: string; tabId: string; x: number; y: number } | null>(null);
  const [dragTabId, setDragTabId] = useState<string | null>(null);
  const [dropOver, setDropOver] = useState(false);
  const dropZoneRef = useRef<HTMLDivElement>(null);
  /** Removes the window listeners of a tab drag in progress (also on unmount). */
  const endDragRef = useRef<(() => void) | null>(null);
  const stripTabs = activeWorkspaceId ? (byWorkspace[activeWorkspaceId]?.tabs ?? NO_TABS) : NO_TABS;
  const labels = useTabLabels(stripTabs);
  const labelOf = (tabId: string): TabLabel => labels[stripTabs.findIndex((t) => t.id === tabId)] ?? { text: "", name: "", agent: null };

  useEffect(() => {
    void initTerminal();
  }, [initTerminal]);

  useEffect(() => () => endDragRef.current?.(), []);

  /** Tab press: past `TAB_DRAG_THRESHOLD` it becomes a drag; release over the drop zone splits. */
  function startTabDrag(e: ReactPointerEvent, workspaceId: string, tabId: string) {
    endDragRef.current?.();
    const startX = e.clientX;
    const startY = e.clientY;
    let dragging = false;
    const overZone = (x: number, y: number) => {
      const r = dropZoneRef.current?.getBoundingClientRect();
      return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    const end = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", end);
      endDragRef.current = null;
      setDragTabId(null);
      setDropOver(false);
    };
    function onMove(ev: PointerEvent) {
      if (!dragging) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < TAB_DRAG_THRESHOLD) return;
        dragging = true;
        setDragTabId(tabId);
      }
      setDropOver(overZone(ev.clientX, ev.clientY));
    }
    function onUp(ev: PointerEvent) {
      const drop = dragging && overZone(ev.clientX, ev.clientY);
      end();
      if (drop) splitRight(workspaceId, tabId);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", end);
    endDragRef.current = end;
  }

  /** Tabs with a strip button (right halves excluded): the candidates for a new split. */
  function stripIdsOf(workspaceId: string): string[] {
    const ws = useTerminalStore.getState().byWorkspace[workspaceId];
    return ws ? stripTabIds(ws.tabs.map((t) => t.id), ws.splits ?? {}) : [];
  }

  /** "Split right" (tab menu, drag onto the right half): the tab opens on the right. */
  function splitRight(workspaceId: string, tabId: string) {
    const ws = useTerminalStore.getState().byWorkspace[workspaceId];
    const targets = ws ? splitTabToRight(stripIdsOf(workspaceId), ws.activeTabId, tabId) : null;
    if (targets) useTerminalStore.getState().setSplit(workspaceId, targets.left, targets.right);
  }

  /**
   * Header split button: splits with the pane on the left (its neighbour, or a new terminal
   * when it is the only tab, on the right); when already split it closes this pane's half.
   */
  function toggleSplitBeside(workspaceId: string, tabId: string) {
    const store = useTerminalStore.getState();
    const ws = store.byWorkspace[workspaceId];
    if (!ws) return;
    if (ws.splitTabId) {
      store.closeSplit(workspaceId, tabId === ws.splitTabId ? "left" : "right");
      return;
    }
    const targets = splitBeside(stripIdsOf(workspaceId), tabId);
    const right = targets?.right ?? spawnTerminal(workspaceId);
    useTerminalStore.getState().setSplit(workspaceId, tabId, right);
  }

  function tabMenuItems(workspaceId: string, tabId: string): ContextMenuItem[] {
    const ws = byWorkspace[workspaceId];
    const canSplit = ws ? splitTabToRight(stripIdsOf(workspaceId), ws.activeTabId, tabId) !== null : false;
    const hasSplit = !!ws?.splits?.[tabId];
    const items: ContextMenuItem[] = [
      { label: strings.composer.split.splitRight, onClick: () => splitRight(workspaceId, tabId), disabled: !canSplit || hasSplit, hint: !canSplit && !hasSplit ? strings.composer.split.splitRightHint : undefined },
    ];
    if (hasSplit) {
      items.push({
        label: strings.composer.split.closeSplit,
        onClick: () => {
          useTerminalStore.getState().activate(workspaceId, tabId);
          useTerminalStore.getState().closeSplit(workspaceId, "left");
        },
      });
    }
    const tab = ws?.tabs.find((t) => t.id === tabId);
    const running = tab?.status === "running";
    const agentId = running && tab?.paneId ? paneAgentId(tab.paneId) : null;
    if (agentId) {
      items.push({ label: strings.agentContext.paneButton, onClick: () => openAgentContext(workspaceId, agentId), separatorBefore: true });
    }
    items.push(
      { label: strings.terminal.copyRecentOutput, onClick: () => void copyOutputWithToast(tabId), separatorBefore: true },
      { label: strings.terminal.resetTerminal, onClick: () => resetWithToast(tabId), disabled: !running },
    );
    items.push({ label: strings.terminal.close, onClick: () => void requestClose(workspaceId, tabId), separatorBefore: true });
    return items;
  }

  async function requestClose(workspaceId: string, tabId: string) {
    const tab = byWorkspace[workspaceId]?.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    if (tab.status !== "running" || !tab.paneId) {
      void useTerminalStore.getState().closeTab(workspaceId, tabId);
      return;
    }
    try {
      const busy = await ptyBusy(tab.paneId);
      if (busy.busy) {
        setPendingBusyClose({ workspaceId, tabId, processes: busy.processes });
        return;
      }
    } catch {
      // If ptyBusy failed, close directly as well – nothing blocks.
    }
    void useTerminalStore.getState().closeTab(workspaceId, tabId);
  }

  if (!terminalReady) {
    return (
      <div className="flex h-full flex-col">
        <PanelHeader title={strings.panels.terminal} />
      </div>
    );
  }

  const activeWs = activeWorkspaceId ? byWorkspace[activeWorkspaceId] : undefined;
  const tabs = activeWs?.tabs ?? [];
  const hiddenTabIds = new Set(Object.values(activeWs?.splits ?? {}));

  return (
    <div className="flex h-full flex-col">
      <PanelHeader
        title={strings.panels.terminal}
        actions={
          activeWorkspaceId ? (
            <NewMenuButton workspaceId={activeWorkspaceId} profiles={profiles} launch={launch} />
          ) : null
        }
      />

      {activeWorkspaceId && tabs.length > 0 && (
        <div className="flex shrink-0 overflow-x-auto border-b border-border">
          {tabs.filter((tab) => !hiddenTabIds.has(tab.id)).map((tab) => (
            <TabButton
              key={tab.id}
              workspaceId={activeWorkspaceId}
              tab={tab}
              label={labelOf(tab.id)}
              splitLabel={activeWs?.splits?.[tab.id] ? labelOf(activeWs.splits[tab.id]!) : undefined}
              active={tab.id === activeWs?.activeTabId}
              onActivate={() => {
                useTerminalStore.getState().activate(activeWorkspaceId, tab.id);
                focusTabWhenShown(tab.id);
              }}
              onRequestClose={() => void requestClose(activeWorkspaceId, tab.id)}
              onRename={(title) => useTerminalStore.getState().rename(activeWorkspaceId, tab.id, title)}
              onMenu={(x, y) => setTabMenu({ workspaceId: activeWorkspaceId, tabId: tab.id, x, y })}
              onDragPointerDown={(e) => startTabDrag(e, activeWorkspaceId, tab.id)}
            />
          ))}
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        {(!activeWorkspaceId || tabs.length === 0) && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-muted">
            <span>{strings.terminal.emptyTitle}</span>
            {activeWorkspaceId && (
              <div className="flex gap-2">
                <button
                  type="button"
                  className="rounded bg-accent px-2 py-1 text-on-accent"
                  onClick={() => spawnTerminal(activeWorkspaceId)}
                >
                  {strings.terminal.newTerminal}
                </button>
                {launch.length > 0 && (
                  <EmptyNewAgentButton workspaceId={activeWorkspaceId} launch={launch} />
                )}
              </div>
            )}
          </div>
        )}

        {workspaces.map((ws) => {
          const wsState = byWorkspace[ws.id];
          const splitId = wsState?.splitTabId ?? null;
          return (wsState?.tabs ?? []).map((tab) => {
            const shown = ws.id === activeWorkspaceId;
            const side = !shown ? null : tab.id === wsState?.activeTabId ? (splitId ? "left" : "single") : tab.id === splitId ? "right" : null;
            const visible = side !== null;
            const placement =
              side === "left" ? "inset-y-0 left-0 w-1/2 border-r-[3px] border-border" : side === "right" ? "inset-y-0 right-0 w-1/2" : "inset-0";
            return (
              <div
                key={tab.id}
                data-split-side={side ?? undefined}
                onFocusCapture={() => useTerminalStore.getState().setFocusedTab(ws.id, tab.id)}
                className={`absolute ${placement} ${visible ? "flex flex-col" : "hidden"}`}
              >
                {(side === "left" || side === "right") && (
                  <SplitHeader label={labelOf(tab.id)} onClose={() => void requestClose(ws.id, tab.id)} />
                )}
                <AgentPane
                  workspaceId={ws.id}
                  tab={tab}
                  visible={visible}
                  split={{ open: splitId !== null, onToggle: () => toggleSplitBeside(ws.id, tab.id) }}
                />
              </div>
            );
          });
        })}

        {dragTabId && activeWorkspaceId && tabs.length - hiddenTabIds.size > 1 && (
          <div
            ref={dropZoneRef}
            data-testid="split-drop-zone"
            className={`pointer-events-none absolute inset-y-0 right-0 z-20 flex w-1/2 items-center justify-center border-2 border-dashed ${dropOver ? "border-accent bg-accent-soft" : "border-border"}`}
          >
            <span className="rounded-control bg-surface-2 px-3 py-1.5 text-body text-text shadow-float">{strings.composer.split.dropRight}</span>
          </div>
        )}
      </div>

      {tabMenu && (
        <ContextMenu
          state={{
            x: tabMenu.x,
            y: tabMenu.y,
            items: tabMenuItems(tabMenu.workspaceId, tabMenu.tabId),
          }}
          onClose={() => setTabMenu(null)}
        />
      )}

      {pendingBusyClose && (
        <ConfirmModal
          tone="danger"
          title={strings.terminal.busyCloseTitle}
          body={strings.terminal.busyCloseBody(pendingBusyClose.processes)}
          confirmLabel={strings.terminal.closeAnyway}
          onCancel={() => setPendingBusyClose(null)}
          onConfirm={() => {
            void useTerminalStore.getState().closeTab(pendingBusyClose.workspaceId, pendingBusyClose.tabId);
            setPendingBusyClose(null);
          }}
        />
      )}
    </div>
  );
}
