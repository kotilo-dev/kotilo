/**
 * Overview (M2, CCC spec §12.1): active 5-hour block, today / this week, plan limits for every
 * agent, the live session cards (D-096, `SessionGrid`), recent project progress.
 * Live data comes from the hub stream (`hubStore`); projects are loaded once per visit.
 */
import { useStrings, formatNumber } from "../../app/i18n";
import {
  AgentAvatar,
  Button,
  Card,
  EmptyState,
  LimitMeter,
  Page,
  PageHeader,
  ProgressBar,
  SectionLabel,
  agentDisplayName,
  formatClock,
  formatCost,
  formatDuration,
  formatPercent100,
  formatTokenCount,
  useHubQuery,
  useNow,
} from "../../app/ui";
import type { LimitDto, ProjectDto, UsageCurrent } from "../../lib/hubTypes";
import { useHubStore } from "../../stores/hubStore";
import { useRouteStore } from "../../stores/routeStore";
import { countInbox } from "../agents/inbox";
import { useInbox } from "../agents/useInbox";
import { SessionGrid } from "../mission/SessionGrid";
import { blockProgress, recentProjects } from "./overviewLogic";

export function OverviewPage() {
  const s = useStrings();
  const connected = useHubStore((st) => st.connected);
  const sessions = useHubStore((st) => st.sessions);
  const usage = useHubStore((st) => st.usage);
  const limits = useHubStore((st) => st.limits);
  const projects = useHubQuery<ProjectDto[]>("/v1/projects");
  const now = useNow(1000);

  const items = useInbox();
  const counts = countInbox(items);
  const unavailable = !connected && usage === null && sessions.length === 0;

  return (
    <Page wide>
      <PageHeader
        title={s.nav.overview}
        subtitle={unavailable ? undefined : s.mission.summary(items.length, counts.blocked, counts.working, counts.done)}
      />

      {unavailable ? (
        <Card>
          <EmptyState title={s.ui.hubUnavailableTitle} body={s.ui.hubUnavailableBody} />
        </Card>
      ) : (
        <>
          <UsageRow usage={usage} now={now} />
          <LimitStrip limits={limits} />

          <SessionGrid items={items} now={now} />

          <ProjectsCard projects={projects.data} loading={projects.loading} />
        </>
      )}
    </Page>
  );
}

function UsageRow({ usage, now }: { usage: UsageCurrent | null; now: number }) {
  const s = useStrings();
  const navigate = useRouteStore((st) => st.navigate);
  const block = usage?.activeBlock ?? null;
  const progress = block ? blockProgress(block.start, block.end, now) : 0;
  const blockSeconds = block ? (Date.parse(block.end) - Date.parse(block.start)) / 1000 : 0;
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[2fr_1fr]">
      <div className="flex min-w-0 flex-col gap-2.5 rounded-card border border-border-subtle bg-surface-2 px-4 py-3.5">
        <div className="flex items-center gap-2 text-small text-text-3">
          <span>{s.overview.activeBlock}</span>
          {block && (
            <span className="num text-muted">
              {formatClock(block.start)}–{formatClock(block.end)}
            </span>
          )}
          <div className="flex-1" />
          {block && <span className="text-text-2">{s.overview.remaining(formatDuration(block.remainingMinutes * 60))}</span>}
        </div>
        {block ? (
          <>
            <div className="flex items-baseline gap-2">
              <span className="num text-[22px] font-semibold text-text">{formatTokenCount(block.tokens)}</span>
              <span className="text-muted">{s.overview.tokens}</span>
              <span className="font-mono text-text-2">≈ {formatCost(block.costUsd)}</span>
              <div className="flex-1" />
              <span className="text-small text-muted">
                {s.overview.burnRate(formatNumber(Math.round(block.tokensPerMinute)))}
              </span>
            </div>
            <ProgressBar value={progress} label={s.overview.blockElapsed(formatDuration(progress * blockSeconds), formatDuration(blockSeconds))} />
            <div className="flex flex-wrap items-center gap-x-3 text-small text-muted">
              <span>{s.overview.blockElapsed(formatDuration(progress * blockSeconds), formatDuration(blockSeconds))}</span>
              <span>{s.overview.projected(formatTokenCount(block.projectedTokens), formatCost(block.projectedCostUsd))}</span>
            </div>
          </>
        ) : (
          <span className="text-muted">{s.overview.noActiveBlock}</span>
        )}
        <span className="mt-auto text-meta text-muted">{s.overview.blockEstimateNote}</span>
      </div>
      <Card
        title={s.overview.totals}
        labelledBy="overview-totals"
        bodyClassName="p-0"
        actions={
          <Button className="h-7 text-small" onClick={() => navigate("usage")}>
            {s.overview.usageDetails}
          </Button>
        }
      >
        <div className="grid grid-cols-2">
          <TotalsRow
            label={s.overview.today}
            value={formatTokenCount(usage?.today.tokens ?? null)}
            detail={`${formatCost(usage?.today.costUsd ?? null)}${usage?.today.sessions != null ? ` · ${s.overview.sessionsCount(usage.today.sessions)}` : ""}`}
          />
          <TotalsRow
            border
            label={s.overview.thisWeek}
            value={formatTokenCount(usage?.week.tokens ?? null)}
            detail={formatCost(usage?.week.costUsd ?? null)}
          />
        </div>
      </Card>
    </div>
  );
}

function TotalsRow({ label, value, detail, border = false }: { label: string; value: string; detail: string; border?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 px-4 py-3.5 ${border ? "border-l border-border-subtle" : ""}`}>
      <span className="text-small text-text-3">{label}</span>
      <span className="num text-[22px] font-semibold leading-tight text-text">{value}</span>
      <span className="text-small text-muted">{detail}</span>
    </div>
  );
}

/** Plan limits per agent (§7.9). */
function LimitStrip({ limits }: { limits: LimitDto[] }) {
  const s = useStrings();
  if (limits.length === 0) {
    return <p className="m-0 text-small text-muted">{s.overview.noLimits}</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      <SectionLabel>{s.overview.limits}</SectionLabel>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {limits.map((l) => (
          <LimitMeter
            key={`${l.agent}-${l.window}`}
            leading={<AgentAvatar agent={l.agent} size={20} />}
            label={`${agentDisplayName(l.agent)} · ${s.ui.windows[l.window]}`}
            percent={l.usedPercent}
            note={s.ui.resetsAt(formatClock(l.resetsAt))}
          />
        ))}
      </div>
    </div>
  );
}

function ProjectsCard({ projects, loading }: { projects: ProjectDto[] | null; loading: boolean }) {
  const s = useStrings();
  const navigate = useRouteStore((st) => st.navigate);
  const list = projects ? recentProjects(projects) : [];
  return (
    <Card
      title={s.overview.projects}
      labelledBy="overview-projects"
      actions={
        <Button className="h-7 text-small" onClick={() => navigate("projects")}>
          {s.overview.allProjects}
        </Button>
      }
    >
      {loading && !projects ? (
        <p className="m-0 text-muted">{s.ui.loading}</p>
      ) : list.length === 0 ? (
        <EmptyState title={s.overview.noProjects} />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {list.map((p) => (
            <li key={p.root} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-medium text-text">{p.name}</span>
                <span className="font-mono text-small text-text-2">{s.overview.tasksDone(p.done, p.total)}</span>
                <span className="w-10 text-right font-mono text-small text-muted">{formatPercent100(p.percent)}</span>
              </div>
              <ProgressBar value={p.percent / 100} tone={p.percent >= 100 ? "idle" : "accent"} label={p.name} />
              {p.next && (
                <span className="truncate text-meta text-muted">
                  {s.overview.next}: {p.next.text}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
