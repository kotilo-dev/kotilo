/**
 * Live sessions on Overview (D-096; the former Mission control page, D-040): one card per agent
 * of the inbox list, those that need you first, with the shared Allow / Deny actions.
 *
 * Preview: for agents running in one of our panes, the last 5 non-blank lines of that pane's
 * xterm buffer (`readBufferTail`), read about once a second while this page is mounted and the
 * window is visible. Plain text only; it stays in this component's state (rule 5: never logged
 * or persisted). Sessions outside the app have none; the card names what the hub knows.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useStrings } from "../../app/i18n";
import {
  AgentAvatar,
  Button,
  Card,
  EmptyState,
  SectionLabel,
  Segmented,
  agentDisplayName,
  formatCost,
  formatDuration,
  formatPercent100,
  formatTokenCount,
} from "../../app/ui";
import { agentRecordName } from "../../app/ui/agents";
import { useAgentStore } from "../../stores/agentStore";
import { useDefinitionsStore } from "../../stores/definitionsStore";
import { markAllSessionsSeen } from "../../stores/hubStore";
import { findTabByPaneIdInMap, useTerminalStore } from "../../stores/terminalStore";
import { useWorkspaceStore } from "../../stores/workspaceStore";
import { useWorktreeStore } from "../../stores/worktreeStore";
import { countInbox, sortInbox, type InboxItem } from "../agents/inbox";
import { openItem, reviewItem } from "../agents/openAgent";
import { hasWaitActions, WaitActions } from "../agents/WaitActions";
import { readBufferTail } from "../terminal/terminalRegistry";
import { PaneStatePill } from "../workspace/PaneStatus";
import { paneProjectName } from "../workspace/paneSession";
import { WorktreeBadge } from "../worktrees/WorktreeBadge";
import { worktreeForCwd, worktreeFromSession } from "../worktrees/worktreeLogic";
import {
  PREVIEW_LINES,
  PREVIEW_SCAN_ROWS,
  fallbackLines,
  filterItems,
  hasUnseen,
  lastNonBlankLines,
  sameLines,
  type FallbackLine,
  type MissionFilter,
} from "./missionLogic";

const PREVIEW_INTERVAL_MS = 1000;

/**
 * Last lines of each target's xterm buffer (item key → tab id), refreshed every second while
 * mounted and the document is visible. State only changes when a preview's text changed.
 */
function usePanePreviews(targets: ReadonlyMap<string, string>): Record<string, string[]> {
  const [previews, setPreviews] = useState<Record<string, string[]>>({});
  const targetsRef = useRef(targets);
  targetsRef.current = targets;
  const targetKey = Array.from(targets, ([key, tabId]) => `${key}=${tabId}`).join("|");

  useEffect(() => {
    const read = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      setPreviews((prev) => {
        const next: Record<string, string[]> = {};
        let changed = Object.keys(prev).length !== targetsRef.current.size;
        for (const [key, tabId] of targetsRef.current) {
          const lines = lastNonBlankLines(readBufferTail(tabId, PREVIEW_SCAN_ROWS), PREVIEW_LINES);
          const old = prev[key];
          next[key] = old && sameLines(old, lines) ? old : lines;
          if (next[key] !== old) changed = true;
        }
        return changed ? next : prev;
      });
    };
    read();
    const id = setInterval(read, PREVIEW_INTERVAL_MS);
    document.addEventListener("visibilitychange", read);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", read);
    };
  }, [targetKey]);

  return previews;
}

export function SessionGrid({ items, now }: { items: readonly InboxItem[]; now: number }) {
  const s = useStrings();
  const byWorkspace = useTerminalStore((st) => st.byWorkspace);
  const [filter, setFilter] = useState<MissionFilter>("all");
  const counts = countInbox(items);
  const shown = sortInbox(filterItems(items, filter));

  const targets = useMemo(() => {
    const map = new Map<string, string>();
    for (const { key, agent } of items) {
      const tab = agent && findTabByPaneIdInMap(byWorkspace, agent.paneId)?.tab;
      if (tab) map.set(key, tab.id);
    }
    return map;
  }, [items, byWorkspace]);
  const previews = usePanePreviews(targets);

  const options = (["all", "blocked", "working", "done"] as const).map((value) => ({
    value,
    label: value === "all" ? s.mission.filters.all : `${s.mission.filters[value]} · ${counts[value]}`,
  }));

  return (
    <section aria-labelledby="overview-live" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <SectionLabel id="overview-live">{s.inbox.liveSessions}</SectionLabel>
        <span className="text-small text-muted">{s.inbox.liveSessionsHint}</span>
        <div className="flex-1" />
        {hasUnseen(items) && (
          <Button variant="ghost" onClick={() => void markAllSessionsSeen()}>
            {s.mission.markAllSeen}
          </Button>
        )}
        <Segmented options={options} value={filter} onChange={setFilter} ariaLabel={s.mission.filterLabel} />
      </div>
      {shown.length > 0 ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((item) => (
            <SessionCard key={item.key} item={item} now={now} tabId={targets.get(item.key)} preview={previews[item.key] ?? []} />
          ))}
        </div>
      ) : (
        <Card>
          {items.length === 0 ? <EmptyState title={s.mission.noSessions} body={s.mission.noSessionsBody} /> : <EmptyState title={s.mission.noMatch} />}
        </Card>
      )}
    </section>
  );
}

function SessionCard({ item, now, tabId, preview }: { item: InboxItem; now: number; tabId: string | undefined; preview: string[] }) {
  const s = useStrings();
  const { agent, session, request, group } = item;
  const workspace = useWorkspaceStore((st) => (agent ? st.workspaces.find((w) => w.id === agent.workspaceId) : undefined));
  const worktrees = useWorktreeStore((st) => (agent ? st.byWorkspace[agent.workspaceId]?.list?.worktrees : undefined));
  const cwdRel = useTerminalStore((st) => (agent ? findTabByPaneIdInMap(st.byWorkspace, agent.paneId)?.tab.cwdRel : undefined));
  const paneCwd = useAgentStore((st) => (agent ? st.paneCwds?.[agent.paneId] : undefined));
  const definitions = useDefinitionsStore((st) => st.definitions);

  const name = session ? agentDisplayName(session.agent, definitions) : agent ? agentRecordName(agent, definitions) : "";
  const project = session?.projectName || paneProjectName(paneCwd, workspace);
  const sub = [name, agent ? (workspace?.name ?? session?.model) : s.inbox.outside].filter(Boolean).join(" · ");
  const worktree = (cwdRel ? worktreeForCwd(cwdRel, worktrees) : null) ?? worktreeFromSession(session, workspace?.path, worktrees);
  const since = formatDuration(Math.max(0, (now - item.sinceMs) / 1000));
  const attention = group === "blocked";
  // 0.3.7: Working only for background work – a still ring and the task names instead of context.
  const backgroundTasks = group === "working" ? (session?.backgroundTasks ?? agent?.backgroundTasks ?? []) : [];
  const background = backgroundTasks.length > 0;
  const fallback = session && preview.length === 0 ? fallbackLines(session) : [];

  const metaLeft = [
    background
      ? s.workspace.background(backgroundTasks.join(", "))
      : session && session.contextUsedPercent !== null
        ? s.mission.context(formatPercent100(session.contextUsedPercent))
        : session?.currentTool
          ? s.mission.tool(session.currentTool)
          : "",
    session && session.activeSubagents > 0 ? s.mission.subagents(session.activeSubagents) : "",
    // No price for this agent (e.g. Codex): show its tokens, never a made-up cost.
    session ? (session.costUsd !== null ? formatCost(session.costUsd) : s.mission.tokens(formatTokenCount(session.tokens))) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const waits = agent && request && hasWaitActions(request);

  const body = (
    <>
      <div className="flex items-center gap-2.5 px-3.5 pb-2 pt-3">
        <AgentAvatar agent={session?.agent ?? agent?.adapterId ?? agent?.kind ?? "other"} size={30} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold text-text">{project}</span>
            {worktree && <WorktreeBadge match={worktree} />}
          </span>
          <span className="truncate text-meta text-muted">{sub}</span>
        </div>
        <PaneStatePill state={item.visual} suffix={since} background={background} />
      </div>
      {/* Not a live region: a once-a-second terminal echo would flood screen readers. */}
      <div
        data-testid="mission-preview"
        className="mx-3.5 flex min-h-[104px] flex-1 flex-col justify-end gap-0.5 overflow-hidden rounded-control bg-terminal px-3 py-2 font-mono text-meta leading-[1.6]"
      >
        {!agent && <span className="whitespace-normal font-sans text-muted">{s.inbox.noPreviewOutside}</span>}
        {preview.length > 0
          ? preview.map((line, i) => (
              <span key={i} className="truncate whitespace-pre text-text-2">
                {line}
              </span>
            ))
          : fallback.map((line, i) => <FallbackRow key={i} line={line} />)}
        {agent && preview.length === 0 && fallback.length === 0 && <span className="text-muted">{s.mission.noOutput}</span>}
      </div>
    </>
  );

  return (
    <div
      data-session-card={item.key}
      className={`flex min-w-0 flex-col overflow-hidden rounded-sheet border bg-surface-2 ${attention ? "border-blocked/50 shadow-[var(--halo-blocked)]" : "border-border-subtle"}`}
    >
      {agent ? (
        // The footer has the same action as a labelled button, so the Tab order skips this one.
        <button
          type="button"
          tabIndex={-1}
          aria-label={`${project} · ${sub}`}
          className="flex w-full flex-1 cursor-pointer flex-col text-left hover:bg-surface-4"
          onClick={() => openItem(item)}
        >
          {body}
        </button>
      ) : (
        <div className="flex flex-1 flex-col">{body}</div>
      )}
      <div data-testid="mission-actions" className="flex flex-col gap-2 px-3.5 py-2.5 text-meta">
        {waits && (
          <WaitActions
            agent={agent}
            request={request}
            tabId={tabId}
            directory={paneCwd ?? session?.projectRoot ?? workspace?.path ?? null}
            focus="none"
            shortcuts={false}
          />
        )}
        <div className="flex min-h-7 items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-muted">{!agent && attention ? s.inbox.answerInItsTerminal : metaLeft}</span>
          {agent && group === "done" && (
            <Button className="h-7 text-small" title={s.inbox.reviewHint} onClick={() => reviewItem(item)}>
              {s.inbox.review}
            </Button>
          )}
          {agent ? (
            <Button className="h-7 text-small" onClick={() => openItem(item)}>
              {s.inbox.open}
            </Button>
          ) : (
            group === "done" && (
              <Button className="h-7 text-small" onClick={() => openItem(item)}>
                {s.mission.markSeen}
              </Button>
            )
          )}
        </div>
      </div>
    </div>
  );
}

function FallbackRow({ line }: { line: FallbackLine }) {
  const s = useStrings();
  switch (line.kind) {
    case "permission":
      return (
        <>
          <span className="truncate text-blocked-ink">{s.mission.permission(line.tool)}</span>
          {line.target && <span className="truncate whitespace-pre text-text-2">{line.target}</span>}
        </>
      );
    case "notification":
      return <span className="line-clamp-2 text-text-2">{line.text}</span>;
    case "tool":
      return <span className="truncate text-working-ink">{s.mission.tool(line.tool)}</span>;
  }
}
