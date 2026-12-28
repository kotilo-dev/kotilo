import { useStrings, type Strings } from "../../app/strings";
import { Icon, type IconName } from "../../app/icons";
import { displayPath, isOutsideRel } from "../../lib/outsidePath";
import { useFollowCandidate } from "./followAgent";
import { leaveWideReading, useViewerUi } from "./viewerUi";
import { baseName } from "../workspaces/paths";
import { useDocument } from "../../stores/documentStore";
import { getRenderer } from "./getRenderer";
import { isFileTab, type ViewerMode, type ViewerTab } from "../../stores/viewerStore";

interface ViewerTabItemProps {
  workspaceId: string;
  tab: ViewerTab;
  active: boolean;
  onActivate: () => void;
  onRequestClose: () => void;
}

function ViewerTabItem({ workspaceId, tab, active, onActivate, onRequestClose }: ViewerTabItemProps) {
  const strings = useStrings();
  const doc = useDocument(workspaceId, tab.rel);
  const dirty = isFileTab(tab) && (doc?.dirty ?? false);
  const base = baseName(tab.rel) || tab.rel;
  const name = tab.context ? strings.agentContext.tabTitle : tab.docs ? strings.docs.tabTitle : tab.diff ? (tab.diffRev ? strings.timeline.diffTabRev(base, tab.diffRev.slice(0, 8)) : strings.timeline.diffTab(base)) : base;

  return (
    <div
      className={`flex h-full shrink-0 items-center gap-1 border-r border-border px-2 text-xs ${active ? "bg-terminal" : "bg-transparent"} ${
        tab.missing ? "text-blocked" : "text-text"
      } ${tab.pinned ? "not-italic" : "italic"}`}
      title={tab.context ? strings.agentContext.tabTitle : tab.docs ? strings.docs.tabTitle : tab.missing ? `${displayPath(tab.rel)} — ${strings.viewer.deletedOnDisk}` : displayPath(tab.rel)}
      onClick={onActivate}
      onMouseDown={(e) => {
        if (e.button === 1) {
          e.preventDefault();
          onRequestClose();
        }
      }}
    >
      <span className="max-w-[160px] truncate">{name}</span>
      {isFileTab(tab) && isOutsideRel(tab.rel) && (
        <span className="shrink-0 rounded-badge bg-working-bg px-1.5 text-label not-italic text-working-ink">
          {doc?.status === "ready" && !doc.readOnly ? strings.viewer.outside.tag : strings.viewer.outside.tagReadOnly}
        </span>
      )}
      {dirty && <span className="text-accent">●</span>}
      <button
        type="button"
        title={strings.viewer.closeTabTooltip}
        onClick={(e) => {
          e.stopPropagation();
          onRequestClose();
        }}
        className="ml-1 rounded px-1 leading-none text-muted"
      >
        ×
      </button>
    </div>
  );
}

interface ViewerTabStripProps {
  workspaceId: string;
  tabs: ViewerTab[];
  activeTabId: string | null;
  onActivate: (tabId: string) => void;
  onRequestClose: (tabId: string) => void;
  onSetMode: (tabId: string, mode: ViewerMode) => void;
}

function modeOptions(kind: "markdown" | "html" | "svg" | "csv", strings: Strings): { value: ViewerMode; label: string }[] {
  if (kind === "markdown") {
    return [
      { value: "edit", label: strings.viewer.modeEdit },
      { value: "preview", label: strings.viewer.modePreview },
      { value: "split", label: strings.viewer.modeSplit },
    ];
  }
  if (kind === "csv") {
    return [
      { value: "preview", label: strings.viewer.modeTable },
      { value: "edit", label: strings.viewer.modeSource },
    ];
  }
  return [
    { value: "edit", label: strings.viewer.modeSource },
    { value: "preview", label: strings.viewer.modePreview },
  ];
}

function ToolButton({ icon, label, pressed, disabled, onClick }: { icon: IconName; label: string; pressed: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-button border disabled:opacity-40 ${pressed ? "border-accent bg-accent-soft text-accent" : "border-transparent text-muted hover:text-text"}`}
    >
      <Icon name={icon} size={14} />
    </button>
  );
}

/** Outline (Markdown preview), follow the agent, wide reading. */
function ViewerTools({ workspaceId, outline }: { workspaceId: string; outline: boolean }) {
  const t = useStrings().viewer.tools;
  const { wide, outlineShown, follow } = useViewerUi();
  const candidate = useFollowCandidate(workspaceId);
  return (
    <div className="ml-auto flex min-w-0 shrink items-center gap-1">
      {follow && <span className="min-w-0 truncate text-label text-muted">{t.following(follow.name)}</span>}
      {outline && <ToolButton icon="outline" label={t.outline} pressed={outlineShown} onClick={() => useViewerUi.setState({ outline: !outlineShown })} />}
      <ToolButton
        icon="follow"
        label={follow ? t.stopFollowing : candidate ? t.follow(candidate.label) : t.followNone}
        pressed={follow !== null}
        disabled={!follow && !candidate}
        onClick={() =>
          useViewerUi.setState({ follow: follow || !candidate ? null : { workspaceId, paneId: candidate.agent.paneId, name: candidate.label } })
        }
      />
      {wide ? (
        <button type="button" className="header-btn shrink-0" onClick={() => leaveWideReading()}>
          {t.backToTerminal}
        </button>
      ) : (
        <ToolButton icon="widen" label={t.wide} pressed={false} onClick={() => useViewerUi.setState({ wide: true })} />
      )}
    </div>
  );
}

export function ViewerTabStrip({ workspaceId, tabs, activeTabId, onActivate, onRequestClose, onSetMode }: ViewerTabStripProps) {
  const strings = useStrings();
  const activeTab = tabs.find((t) => t.id === activeTabId);
  const activeKind = activeTab && isFileTab(activeTab) ? getRenderer(activeTab.rel) : null;
  const options =
    activeTab && (activeKind === "markdown" || activeKind === "html" || activeKind === "svg" || activeKind === "csv") ? modeOptions(activeKind, strings) : null;

  return (
    <div className="flex shrink-0 flex-col bg-surface-3">
      <div className="flex h-7 items-stretch overflow-x-auto border-b border-border">
        {tabs.map((tab) => (
          <ViewerTabItem
            key={tab.id}
            workspaceId={workspaceId}
            tab={tab}
            active={tab.id === activeTabId}
            onActivate={() => onActivate(tab.id)}
            onRequestClose={() => onRequestClose(tab.id)}
          />
        ))}
      </div>
      {activeTab && (
        <div className="flex h-8 items-center gap-1 border-b border-border px-2">
          {options?.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSetMode(activeTab.id, opt.value)}
              aria-pressed={(activeTab.mode ?? "preview") === opt.value}
              className={`rounded px-1.5 py-0.5 text-label text-text ${
                (activeTab.mode ?? "preview") === opt.value ? "bg-surface-4" : "bg-transparent"
              }`}
            >
              {opt.label}
            </button>
          ))}
          <ViewerTools workspaceId={workspaceId} outline={activeKind === "markdown" && (activeTab.mode ?? "preview") === "preview"} />
        </div>
      )}
    </div>
  );
}
