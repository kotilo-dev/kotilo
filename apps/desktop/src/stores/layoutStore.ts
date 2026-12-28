/**
 * Panel boyutları + görünürlük — tek kalıcılık kaynağı Rust `state.json`
 * (`%APPDATA%\kotilo\state.json`, bkz. `src/lib/ipc.ts`).
 *
 * `react-resizable-panels`'in kendi `autoSaveId`'si KULLANILMAZ (todo.md Faz 1):
 * boyutlar bu store'dan okunur/yazılır, böylece ileride başka store'lar aynı
 * `state.json`'a yazarken tek bir kaynağı bozma riski olmaz.
 *
 * Layout hazır olmadan (henüz `%APPDATA%`'dan yüklenmeden) paneller `defaultSize` ile
 * render edilirse önce varsayılan boyutla, sonra kaydedilmiş boyutla "zıplama" (flicker)
 * olur — bu yüzden `status` alanı `"loading"` iken `App.tsx` panelleri hiç render etmez.
 *
 * Kalıcılık düzeltmesi (faz2-spec §1): bu store artık yalnızca kendi `"layout"` slice'ını
 * `save_state_slice` ile yazar — `state.json`'daki diğer anahtarları (`workspaces` vb.)
 * tutmak için ham state'i kendi kopyasında saklamaz (o iş artık backend'in process-ömürlü
 * `StateStore`'unda).
 */
import { create } from "zustand";
import { loadState, saveStateSlice, type AgentState } from "../lib/ipc";

export interface ColumnSizes {
  left: number;
  terminal: number;
  viewer: number;
}

export interface LeftSplitSizes {
  workspaces: number;
  agents: number;
}

/** 0.3.2: the timeline rail's vertical split (session/plan/activity above, changed files below). */
export interface TimelineSplitSizes {
  activity: number;
  changes: number;
}

export interface LayoutSlice {
  leftVisible: boolean;
  terminalVisible: boolean;
  viewerVisible: boolean;
  columnSizes: ColumnSizes;
  leftSplitSizes: LeftSplitSizes;
  /** M4: the workspace timeline rail (right of the column group) and its width in px. */
  timelineVisible: boolean;
  timelineWidth: number;
  timelineSplitSizes: TimelineSplitSizes;
  /** D-080: ids of collapsed workspace groups (view state, so it lives here, not in Rust). */
  collapsedWorkspaceGroups: string[];
  /** D-080: collapsed state sections of the inbox (`blocked` and `idle` are ignored, D-096). */
  collapsedAgentGroups: AgentState[];
  /** D-096: the inbox lists idle agents too (closed by default). */
  idleAgentsShown: boolean;
  /** Nav rail with text labels beside the icons (off = icons only). */
  navExpanded: boolean;
  /** D-100: the hint that plain Ctrl+B / Ctrl+J now go to the terminal was shown (or is not needed). */
  movedShortcutsHintSeen: boolean;
}

/** A new install (D-100): the terminal gets the room; the viewer opens with a file. */
export const DEFAULT_LAYOUT: LayoutSlice = {
  leftVisible: true,
  terminalVisible: true,
  viewerVisible: false,
  columnSizes: { left: 24, terminal: 76, viewer: 36 },
  leftSplitSizes: { workspaces: 45, agents: 55 },
  timelineVisible: false,
  timelineWidth: 300,
  timelineSplitSizes: { activity: 60, changes: 40 },
  collapsedWorkspaceGroups: [],
  collapsedAgentGroups: [],
  idleAgentsShown: false,
  navExpanded: false,
  movedShortcutsHintSeen: true,
};

/** What installs from before D-100 started with; fills the gaps of their saved layout. */
export const LEGACY_LAYOUT: LayoutSlice = {
  ...DEFAULT_LAYOUT,
  viewerVisible: true,
  columnSizes: { left: 22, terminal: 46, viewer: 32 },
  timelineVisible: true,
  movedShortcutsHintSeen: false,
};

const AGENT_STATES: readonly AgentState[] = ["blocked", "working", "done", "idle"];

function stringList(v: unknown): string[] {
  return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x !== ""))] : [];
}

export const TIMELINE_MIN_WIDTH = 220;
export const TIMELINE_MAX_WIDTH = 560;

function clampTimelineWidth(width: number): number {
  return Math.round(Math.min(TIMELINE_MAX_WIDTH, Math.max(TIMELINE_MIN_WIDTH, width)));
}

const VISIBILITY_KEY = {
  left: "leftVisible",
  terminal: "terminalVisible",
  viewer: "viewerVisible",
} as const satisfies Record<keyof ColumnSizes, keyof LayoutSlice>;

const STATE_KEY = "layout";
const SAVE_DEBOUNCE_MS = 500;

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Diskten okunan (eksik/kısmi/bozuk olabilecek) veriyi varsayılanlarla birleştirir.
 * Her alan ayrı ayrı doğrulanır ki eski/eksik bir `state.json` uygulamayı bozmasın.
 */
export function mergeWithDefaults(partial: unknown, defaults: LayoutSlice = LEGACY_LAYOUT): LayoutSlice {
  const p = (partial ?? {}) as Partial<Record<keyof LayoutSlice, unknown>>;

  const columnSizesRaw = (p.columnSizes ?? {}) as Partial<ColumnSizes>;
  const columnSizes: ColumnSizes = {
    left: isFiniteNumber(columnSizesRaw.left) ? columnSizesRaw.left : defaults.columnSizes.left,
    terminal: isFiniteNumber(columnSizesRaw.terminal)
      ? columnSizesRaw.terminal
      : defaults.columnSizes.terminal,
    viewer: isFiniteNumber(columnSizesRaw.viewer) ? columnSizesRaw.viewer : defaults.columnSizes.viewer,
  };

  const leftSplitRaw = (p.leftSplitSizes ?? {}) as Partial<LeftSplitSizes>;
  const leftSplitSizes: LeftSplitSizes = {
    workspaces: isFiniteNumber(leftSplitRaw.workspaces)
      ? leftSplitRaw.workspaces
      : defaults.leftSplitSizes.workspaces,
    agents: isFiniteNumber(leftSplitRaw.agents) ? leftSplitRaw.agents : defaults.leftSplitSizes.agents,
  };

  const timelineSplitRaw = (p.timelineSplitSizes ?? {}) as Partial<TimelineSplitSizes>;
  const timelineSplitSizes: TimelineSplitSizes =
    isFiniteNumber(timelineSplitRaw.activity) && isFiniteNumber(timelineSplitRaw.changes)
      ? { activity: timelineSplitRaw.activity, changes: timelineSplitRaw.changes }
      : defaults.timelineSplitSizes;

  return {
    leftVisible: typeof p.leftVisible === "boolean" ? p.leftVisible : defaults.leftVisible,
    terminalVisible: typeof p.terminalVisible === "boolean" ? p.terminalVisible : defaults.terminalVisible,
    viewerVisible: typeof p.viewerVisible === "boolean" ? p.viewerVisible : defaults.viewerVisible,
    columnSizes,
    leftSplitSizes,
    timelineVisible: typeof p.timelineVisible === "boolean" ? p.timelineVisible : defaults.timelineVisible,
    timelineWidth: isFiniteNumber(p.timelineWidth) ? clampTimelineWidth(p.timelineWidth) : defaults.timelineWidth,
    timelineSplitSizes,
    collapsedWorkspaceGroups: stringList(p.collapsedWorkspaceGroups),
    collapsedAgentGroups: stringList(p.collapsedAgentGroups).filter((x): x is AgentState => AGENT_STATES.includes(x as AgentState)),
    idleAgentsShown: typeof p.idleAgentsShown === "boolean" ? p.idleAgentsShown : defaults.idleAgentsShown,
    navExpanded: typeof p.navExpanded === "boolean" ? p.navExpanded : defaults.navExpanded,
    movedShortcutsHintSeen: typeof p.movedShortcutsHintSeen === "boolean" ? p.movedShortcutsHintSeen : defaults.movedShortcutsHintSeen,
  };
}

/** `list` with `item` added (`on`) or removed. */
function toggled<T>(list: T[], item: T, on: boolean): T[] {
  const rest = list.filter((x) => x !== item);
  return on ? [...rest, item] : rest;
}

interface LayoutStore {
  status: "loading" | "ready";
  layout: LayoutSlice;

  init: () => Promise<void>;
  toggleLeft: () => void;
  toggleTerminal: () => void;
  toggleViewer: () => void;
  /** Panel sürüklenerek kapatıldığında/açıldığında görünürlüğü store'a yansıtır (değişiklik yoksa no-op). */
  setVisible: (slot: keyof ColumnSizes, visible: boolean) => void;
  /** Yalnızca görünen panellerin boyutu güncellenir; gizli panellerin son bilinen boyutu korunur. */
  setColumnSizes: (sizes: Partial<ColumnSizes>) => void;
  setLeftSplitSizes: (sizes: Partial<LeftSplitSizes>) => void;
  setTimelineSplitSizes: (sizes: TimelineSplitSizes) => void;
  toggleTimeline: () => void;
  /** Clamped to `TIMELINE_MIN_WIDTH`…`TIMELINE_MAX_WIDTH`. */
  setTimelineWidth: (width: number) => void;
  /** D-080: collapse/expand a workspace group or an inbox state section. */
  setWorkspaceGroupCollapsed: (groupId: string, collapsed: boolean) => void;
  setAgentGroupCollapsed: (state: AgentState, collapsed: boolean) => void;
  setIdleAgentsShown: (shown: boolean) => void;
  toggleNavExpanded: () => void;
  setMovedShortcutsHintSeen: () => void;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;

function scheduleSave(layout: LayoutSlice) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = undefined;
    // Fire-and-forget: `saveStateSlice`'s `invoke` wrapper already logs a failure
    // (faz7-spec §9.5); `.catch` here only silences the resulting unhandled rejection.
    void saveStateSlice(STATE_KEY, layout).catch(() => {});
  }, SAVE_DEBOUNCE_MS);
}

export const useLayoutStore = create<LayoutStore>((set, get) => ({
  status: "loading",
  layout: DEFAULT_LAYOUT,

  init: async () => {
    try {
      const raw = await loadState();
      // An empty state file is a new install. Its layout is saved at once: other slices follow
      // soon, and without a layout beside them the next start would take it for an old install.
      const isNew = Object.keys(raw).length === 0;
      const layout = mergeWithDefaults(raw[STATE_KEY], isNew ? DEFAULT_LAYOUT : LEGACY_LAYOUT);
      set({ layout, status: "ready" });
      if (isNew) scheduleSave(layout);
    } catch {
      // Yükleme başarısız olsa bile uygulama varsayılanlarla açılabilmeli.
      set({ layout: DEFAULT_LAYOUT, status: "ready" });
    }
  },

  toggleLeft: () => {
    const layout = { ...get().layout, leftVisible: !get().layout.leftVisible };
    set({ layout });
    scheduleSave(layout);
  },

  toggleTerminal: () => {
    const layout = { ...get().layout, terminalVisible: !get().layout.terminalVisible };
    set({ layout });
    scheduleSave(layout);
  },

  toggleViewer: () => {
    const layout = { ...get().layout, viewerVisible: !get().layout.viewerVisible };
    set({ layout });
    scheduleSave(layout);
  },

  setVisible: (slot, visible) => {
    const key = VISIBILITY_KEY[slot];
    if (get().layout[key] === visible) return;
    const layout = { ...get().layout, [key]: visible };
    set({ layout });
    scheduleSave(layout);
  },

  setColumnSizes: (partial) => {
    const layout = { ...get().layout, columnSizes: { ...get().layout.columnSizes, ...partial } };
    set({ layout });
    scheduleSave(layout);
  },

  setLeftSplitSizes: (partial) => {
    const layout = {
      ...get().layout,
      leftSplitSizes: { ...get().layout.leftSplitSizes, ...partial },
    };
    set({ layout });
    scheduleSave(layout);
  },

  setTimelineSplitSizes: (sizes) => {
    const current = get().layout.timelineSplitSizes;
    if (current.activity === sizes.activity && current.changes === sizes.changes) return;
    const layout = { ...get().layout, timelineSplitSizes: sizes };
    set({ layout });
    scheduleSave(layout);
  },

  toggleNavExpanded: () => {
    const layout = { ...get().layout, navExpanded: !get().layout.navExpanded };
    set({ layout });
    scheduleSave(layout);
  },

  setMovedShortcutsHintSeen: () => {
    const layout = { ...get().layout, movedShortcutsHintSeen: true };
    set({ layout });
    scheduleSave(layout);
  },

  setIdleAgentsShown: (idleAgentsShown) => {
    if (get().layout.idleAgentsShown === idleAgentsShown) return;
    const layout = { ...get().layout, idleAgentsShown };
    set({ layout });
    scheduleSave(layout);
  },

  toggleTimeline: () => {
    const layout = { ...get().layout, timelineVisible: !get().layout.timelineVisible };
    set({ layout });
    scheduleSave(layout);
  },

  setTimelineWidth: (width) => {
    const timelineWidth = clampTimelineWidth(width);
    if (get().layout.timelineWidth === timelineWidth) return;
    const layout = { ...get().layout, timelineWidth };
    set({ layout });
    scheduleSave(layout);
  },

  setWorkspaceGroupCollapsed: (groupId, collapsed) => {
    const current = get().layout.collapsedWorkspaceGroups;
    if (current.includes(groupId) === collapsed) return;
    const layout = { ...get().layout, collapsedWorkspaceGroups: toggled(current, groupId, collapsed) };
    set({ layout });
    scheduleSave(layout);
  },

  setAgentGroupCollapsed: (state, collapsed) => {
    const current = get().layout.collapsedAgentGroups;
    if (current.includes(state) === collapsed) return;
    const layout = { ...get().layout, collapsedAgentGroups: toggled(current, state, collapsed) };
    set({ layout });
    scheduleSave(layout);
  },
}));
