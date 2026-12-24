/**
 * Terminal sekme yönetimi (faz4-spec §2.2, §4 revizyonu bağlayıcı). Workspace başına
 * `{ tabs, activeTabId }` — xterm örneklerinin kendisi burada değil, `terminalRegistry`'de
 * (React dışı, bkz. o dosyanın başlığı). Bu store yalnızca sekme metadata'sını ve PTY yaşam
 * döngüsünü (spawn/exit/restart/close) yönetir.
 *
 * Kalıcılık `"terminals"` state slice'ında (500ms debounce), Faz 3'ün `viewerStore`'undaki
 * desenin aynısı: `init()` yeniden giriş korumalı, `workspaces:changed` ile prune edilir.
 */
import { create } from "zustand";
import {
  appInfo,
  terminalFontSuggestion,
  loadState,
  onPtyExit,
  onWorkspacesChanged,
  ptyKill,
  ptyProfiles,
  ptySpawn,
  saveStateSlice,
  toAppError,
  workspaceList,
  type ShellKind,
  type ShellProfile,
} from "../lib/ipc";
import { strings } from "../app/strings";
import * as registry from "../features/terminal/terminalRegistry";
import { ownerOf, pairTabs, restorePairs, serializePairs, withoutTab, type SplitPairs } from "../features/terminal/splitLayout";
import { useLeftoverStore } from "./leftoverStore";
import { isExecutablePathTitle } from "../features/terminal/terminalExtras";

export type TabStatus = "idle" | "starting" | "running" | "exited";

export interface TerminalTab {
  id: string;
  title: string;
  profileId: ShellKind | null;
  cwdRel: string;
  agentCommand: string | null;
  status: TabStatus;
  exitCode?: number;
  paneId?: string;
  pid?: number;
  titleEdited: boolean;
  /** `starting` sırasında `closeTab` çağrıldı — spawn çözülünce pane hemen kill edilir (§4.7). */
  closing?: boolean;
  /**
   * Geçici (KALICI DEĞİL, `serialize()`'a hiç girmez — LOW #3): `newTerminal` ile oluşturulan
   * her sekmede (shell + agent) `true`. D21 yalnızca RESTORE edilen agent sekmelerinin otomatik
   * başlamasını yasaklar — yeni "New agent ▶" ile oluşturulanlar otomatik başlamalı. Restore
   * edilen sekmelerde bu alan yok (`undefined`).
   */
  autoStart?: boolean;
  /**
   * `kotilo-cli run`: the tab this one is a helper of. Session only (helper tabs are never
   * persisted); cleared when the parent tab closes, after which the helper is a normal tab.
   */
  parentTabId?: string;
  /** The helper's name (the CLI's `--name`), shown in the tab strip. */
  helperName?: string;
}

export interface WorkspaceTerminalState {
  tabs: TerminalTab[];
  activeTabId: string | null;
  /**
   * M4 split pane (§7.3): the right half of the active tab (`splits[activeTabId]`), kept in sync by
   * `withSplits`; the left half is `activeTabId`.
   */
  splitTabId?: string | null;
  /** Per-tab split pairs (owner tab id → right-half tab id); see `splitLayout.ts`. */
  splits?: SplitPairs;
  /** The split half that last had focus (session only, not persisted); drives the timeline rail. */
  focusedTabId?: string | null;
}

interface PersistedTab {
  title: string;
  titleEdited: boolean;
  profileId: ShellKind | null;
  cwdRel: string;
  agentCommand: string | null;
}

interface PersistedWorkspaceTerminals {
  tabs: PersistedTab[];
  activeIndex: number;
  /** Split pairs as `[ownerIndex, rightIndex]`; absent when no tab is split. */
  splits?: [number, number][];
  /** Older single split (right half of the active tab); read on restore, no longer written. */
  splitIndex?: number;
}

type PersistedTerminalState = Record<string, PersistedWorkspaceTerminals>;

const STATE_KEY = "terminals";
const SAVE_DEBOUNCE_MS = 500;

export interface NewTerminalOptions {
  profileId?: ShellKind | null;
  cwdRel?: string;
  agentCommand?: string | null;
  /** `false` keeps the current active tab (helpers started in the background); default true. */
  activate?: boolean;
  /** Makes the tab a helper of this tab (same workspace): placed after it and its other helpers. */
  parentTabId?: string;
  helperName?: string;
}

export interface StartOptions {
  /** "Start shell only" (D21): agentCommand'ı bu spawn için görmezden gel, tab'da tutulur. */
  shellOnly?: boolean;
}

interface TerminalStore {
  ready: boolean;
  byWorkspace: Record<string, WorkspaceTerminalState>;
  profiles: ShellProfile[];

  init: () => Promise<void>;
  newTerminal: (workspaceId: string, opts?: NewTerminalOptions) => string;
  activate: (workspaceId: string, tabId: string) => void;
  rename: (workspaceId: string, tabId: string, title: string) => void;
  /** xterm `onTitleChange` — yalnızca `titleEdited===false` iken uygulanır (§2.2). */
  setAutoTitle: (workspaceId: string, tabId: string, title: string) => void;
  closeTab: (workspaceId: string, tabId: string) => Promise<void>;
  start: (workspaceId: string, tabId: string, opts?: StartOptions) => Promise<void>;
  restart: (workspaceId: string, tabId: string) => Promise<void>;
  onExit: (paneId: string, exitCode: number) => void;
  /** Kaldırma onayı metni için: o workspace'in `running|starting` sekme sayısı (§4.11). */
  runningCount: (workspaceId: string) => number;
  /** Faz 5 (agents paneli): bir `paneId`'nin şu an hangi sekmeye ait olduğu — pane bir sekmeden
   * yeniden başlatılmış (yeni paneId) olabilir, bu durumda bulunamaz (`undefined`, hata değil). */
  findTabByPaneId: (paneId: string) => { workspaceId: string; tab: TerminalTab } | undefined;
  /** M4 split pane: shows `left` (becomes active) and `right` side by side. */
  setSplit: (workspaceId: string, left: string, right: string) => void;
  /** Back to a single pane; `keep` is the half that stays (both tabs stay open). */
  closeSplit: (workspaceId: string, keep: "left" | "right") => void;
  /** Records which pane of the workspace has focus (only matters while split). */
  setFocusedTab: (workspaceId: string, tabId: string) => void;
}

let nextTabId = 1;
function makeTabId(): string {
  return `term-${nextTabId++}`;
}

/** Sekme çıktı bilgisi için `starting`/spawn çözülmeden gelen `pty:exit`ler (§4.7). */
const earlyExits = new Map<string, number>();

/**
 * `ptyKill` ile bilerek öldürülen (sekme zaten kaldırılmış/kaldırılacak) pane'lerin id'leri —
 * bunlar için gelecek `pty:exit` hiçbir sekmeyle eşleşmeyecek ve aksi halde sonsuza dek
 * `earlyExits`'te birikirdi (LOW #6). Eşleşen olay gelince tüketilir (`delete`); olay hiç
 * gelmezse (beklenmez ama savunma amaçlı) boyut sınırlanır.
 */
/** Kept after the pane's exit too: the hub may report its session for seconds more (`isPaneClosed`). Pane ids are never reused. */
const killedPanes = new Set<string>();
const KILLED_PANES_LIMIT = 200;

function markPaneKilled(paneId: string | undefined): void {
  if (!paneId) return;
  killedPanes.add(paneId);
  if (killedPanes.size > KILLED_PANES_LIMIT) {
    const oldest = killedPanes.values().next().value;
    if (oldest !== undefined) killedPanes.delete(oldest);
  }
}

/** The user closed this pane's tab (or removed its workspace); the agent in it may take seconds to exit. */
export function isPaneClosed(paneId: string): boolean {
  return killedPanes.has(paneId);
}

function profileNameFor(profiles: ShellProfile[], profileId: ShellKind | null): string {
  if (profileId) {
    const found = profiles.find((p) => p.id === profileId);
    if (found) return found.name;
  }
  return profiles[0]?.name ?? "Terminal";
}

function defaultTitleFor(profiles: ShellProfile[], profileId: ShellKind | null, agentCommand: string | null): string {
  return agentCommand ?? profileNameFor(profiles, profileId);
}

/**
 * Helper tabs (`parentTabId`) are session-only: the persisted tab record holds the agent command,
 * and a helper's task could end up in it (rule 5); pane ids are renewed on restart anyway.
 */
export function serialize(byWorkspace: Record<string, WorkspaceTerminalState>): PersistedTerminalState {
  const out: PersistedTerminalState = {};
  for (const [workspaceId, ws] of Object.entries(byWorkspace)) {
    const kept = ws.tabs.filter((t) => !t.parentTabId);
    const active = ws.tabs.find((t) => t.id === ws.activeTabId);
    // An active helper is remembered as its parent.
    const activeId = active?.parentTabId ?? ws.activeTabId;
    const activeIndex = Math.max(0, kept.findIndex((t) => t.id === activeId));
    const splits = serializePairs(kept.map((t) => t.id), ws.splits ?? {});
    out[workspaceId] = {
      tabs: kept.map((t) => ({
        title: t.title,
        titleEdited: t.titleEdited,
        profileId: t.profileId,
        cwdRel: t.cwdRel,
        agentCommand: t.agentCommand,
      })),
      activeIndex,
      ...(splits.length > 0 ? { splits } : {}),
    };
  }
  return out;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function schedulePersist(byWorkspace: Record<string, WorkspaceTerminalState>): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = undefined;
    // Fire-and-forget: `saveStateSlice`'s `invoke` wrapper already logs a failure
    // (faz7-spec §9.5); `.catch` here only silences the resulting unhandled rejection.
    void saveStateSlice(STATE_KEY, serialize(byWorkspace)).catch(() => {});
  }, SAVE_DEBOUNCE_MS);
}

type Getter = () => TerminalStore;
type Setter = (partial: Partial<TerminalStore> | ((s: TerminalStore) => Partial<TerminalStore>)) => void;

function findTab(get: Getter, workspaceId: string, tabId: string): TerminalTab | undefined {
  return get().byWorkspace[workspaceId]?.tabs.find((t) => t.id === tabId);
}

/**
 * Saf arama (bir `byWorkspace` anlık görüntüsü üzerinde) — Faz 5 (agents paneli) reaktif bir
 * selector içinde de kullanabilsin diye `get()`'e bağlı değil; store'daki `findTabByPaneId`
 * bunu sarmalar.
 */
export function findTabByPaneIdInMap(
  byWorkspace: Record<string, WorkspaceTerminalState>,
  paneId: string,
): { workspaceId: string; tab: TerminalTab } | undefined {
  for (const [workspaceId, ws] of Object.entries(byWorkspace)) {
    const tab = ws.tabs.find((t) => t.paneId === paneId);
    if (tab) return { workspaceId, tab };
  }
  return undefined;
}

function findTabByPaneId(get: Getter, paneId: string): { workspaceId: string; tab: TerminalTab } | undefined {
  return findTabByPaneIdInMap(get().byWorkspace, paneId);
}

function updateTab(set: Setter, workspaceId: string, tabId: string, patch: Partial<TerminalTab>): void {
  set((s) => {
    const ws = s.byWorkspace[workspaceId];
    if (!ws) return {};
    const tabs = ws.tabs.map((t) => (t.id === tabId ? { ...t, ...patch } : t));
    return { byWorkspace: { ...s.byWorkspace, [workspaceId]: { ...ws, tabs } } };
  });
}

/** `ws` with a new active tab and split pairs; `splitTabId` follows the active tab's pair. */
function withSplits(ws: WorkspaceTerminalState, activeTabId: string | null, splits: SplitPairs): WorkspaceTerminalState {
  return { ...ws, activeTabId, splits, splitTabId: activeTabId ? (splits[activeTabId] ?? null) : null };
}

/** `tab` right after `parentId` and its helper subtree (helpers of helpers too). */
function insertAfterHelpers(tabs: TerminalTab[], parentId: string, tab: TerminalTab): TerminalTab[] {
  let at = tabs.findIndex((t) => t.id === parentId);
  const subtree = new Set([parentId]);
  for (let next = tabs[at + 1]; next?.parentTabId && subtree.has(next.parentTabId); next = tabs[at + 1]) {
    subtree.add(next.id);
    at++;
  }
  return [...tabs.slice(0, at + 1), tab, ...tabs.slice(at + 1)];
}

function removeTabFromState(set: Setter, workspaceId: string, tabId: string): void {
  set((s) => {
    const ws = s.byWorkspace[workspaceId];
    if (!ws) return {};
    const idx = ws.tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return {};
    // Helpers of the closed tab become normal tabs.
    const tabs = ws.tabs
      .filter((t) => t.id !== tabId)
      .map((t) => (t.parentTabId === tabId ? { ...t, parentTabId: undefined, helperName: undefined } : t));
    // M4: closing either half of a split dissolves that pair; the other half stays on its own.
    const splits = withoutTab(ws.splits ?? {}, tabId);
    let activeTabId = ws.activeTabId;
    if (activeTabId === tabId) {
      const neighbor = ws.splitTabId ?? (tabs[idx] ?? tabs[idx - 1])?.id ?? null;
      activeTabId = neighbor ? (ownerOf(splits, neighbor) ?? neighbor) : null;
    }
    return { byWorkspace: { ...s.byWorkspace, [workspaceId]: withSplits({ ...ws, tabs }, activeTabId, splits) } };
  });
}

/** Sekme "düz shell" mi (agent komutu yok) — çıkış 0 otomatik kapanma kuralı için (§2.2). */
function isPlainShellTab(tab: TerminalTab): boolean {
  return tab.agentCommand === null;
}

function applyExit(set: Setter, get: Getter, workspaceId: string, tabId: string, exitCode: number): void {
  const tab = findTab(get, workspaceId, tabId);
  // Kullanıcının `closeTab`'ından sonra gelen bir `pty:exit` için sekme zaten yok — no-op (§4.7).
  if (!tab) return;
  if (tab.paneId) useLeftoverStore.getState().clear(tab.paneId);

  if (isPlainShellTab(tab) && exitCode === 0) {
    registry.disposeTerminal(tabId);
    removeTabFromState(set, workspaceId, tabId);
    schedulePersist(get().byWorkspace);
    return;
  }

  updateTab(set, workspaceId, tabId, { status: "exited", exitCode, paneId: undefined });
  registry.writeInfoLine(tabId, strings.terminal.exitedWithCode(exitCode));
}

let listenersInstalled = false;
function installListeners(get: Getter, set: Setter): void {
  if (listenersInstalled) return;
  listenersInstalled = true;

  void onPtyExit(({ paneId, exitCode }) => {
    if (killedPanes.has(paneId)) return; // bilerek öldürüldü — sekme zaten gitti, yok say
    const found = findTabByPaneId(get, paneId);
    if (!found) {
      earlyExits.set(paneId, exitCode);
      return;
    }
    applyExit(set, get, found.workspaceId, found.tab.id, exitCode);
  });

  void onWorkspacesChanged((next) => {
    const validIds = new Set(next.workspaces.map((w) => w.id));
    const removedIds = Object.keys(get().byWorkspace).filter((id) => !validIds.has(id));
    if (removedIds.length === 0) return;

    for (const workspaceId of removedIds) {
      const ws = get().byWorkspace[workspaceId];
      for (const tab of ws?.tabs ?? []) {
        registry.disposeTerminal(tab.id);
        if (tab.paneId) {
          markPaneKilled(tab.paneId);
          void ptyKill(tab.paneId).catch(() => {});
        }
      }
    }

    set((s) => {
      const byWorkspace = { ...s.byWorkspace };
      for (const id of removedIds) delete byWorkspace[id];
      return { byWorkspace };
    });
  });
}

let initPromise: Promise<void> | null = null;

export const useTerminalStore = create<TerminalStore>((set, get) => ({
  ready: false,
  byWorkspace: {},
  profiles: [],

  init: () => {
    if (get().ready) return Promise.resolve();
    if (initPromise) return initPromise;

    initPromise = (async () => {
      let persisted: PersistedTerminalState = {};
      try {
        const raw = await loadState();
        const rawTerminals = raw[STATE_KEY];
        if (rawTerminals && typeof rawTerminals === "object") persisted = rawTerminals as PersistedTerminalState;
      } catch {
        persisted = {};
      }

      let profiles: ShellProfile[] = [];
      try {
        profiles = await ptyProfiles();
      } catch {
        profiles = [];
      }

      // LOW #8c: build number, sekmeler (hatta restore edilenler) `terminalRegistry`'de bir
      // `Terminal` örneğine dönüşmeden ÖNCE okunmalı — `defaultCreateTerminal()` bunu yalnızca
      // oluşturma anında okur, sonradan `setWindowsPtyBuildNumber` çağırmak halihazırda
      // oluşturulmuş bir örneği güncellemez. Başarısızsa sessizce atlanır (conpty'siz devam).
      try {
        const info = await appInfo();
        registry.setWindowsPtyBuildNumber(info.osBuild);
      } catch {
        // yut — build number olmadan devam (conpty resize/imleç sezgileri devreye girmez)
      }
      // D-055: like the build number, read before the first terminal is created.
      try {
        registry.setTerminalFontSuggestion(await terminalFontSuggestion());
      } catch {
        // no suggestion: the default font stays as it is
      }

      let validWorkspaceIds: Set<string>;
      try {
        const wsState = await workspaceList();
        validWorkspaceIds = new Set(wsState.workspaces.map((w) => w.id));
      } catch {
        validWorkspaceIds = new Set(Object.keys(persisted));
      }

      const byWorkspace: Record<string, WorkspaceTerminalState> = {};
      for (const [workspaceId, entry] of Object.entries(persisted)) {
        if (!validWorkspaceIds.has(workspaceId)) continue;
        const tabs: TerminalTab[] = (entry.tabs ?? []).map((t) => ({
          id: makeTabId(),
          // §4.12: geri yüklemede title yalnızca titleEdited ise kaydedilen; aksi halde
          // profil adı/agent komutundan yeniden türetilir (OSC başlığı yeniden türetilmez).
          title: t.titleEdited ? t.title : defaultTitleFor(profiles, t.profileId, t.agentCommand),
          profileId: t.profileId,
          cwdRel: t.cwdRel,
          agentCommand: t.agentCommand,
          status: "idle",
          titleEdited: t.titleEdited,
        }));
        if (tabs.length === 0) continue;
        const active = tabs[entry.activeIndex] ?? tabs[tabs.length - 1]!;
        const splits = restorePairs(tabs.map((t) => t.id), tabs.indexOf(active), entry.splits, entry.splitIndex);
        // A restored active tab that is someone's right half shows its owner (with the split).
        byWorkspace[workspaceId] = withSplits({ tabs, activeTabId: null }, ownerOf(splits, active.id) ?? active.id, splits);
      }

      set({ byWorkspace, profiles, ready: true });
      installListeners(get, set);
    })().finally(() => {
      initPromise = null;
    });

    return initPromise;
  },

  newTerminal: (workspaceId, opts) => {
    const id = makeTabId();
    const profileId = opts?.profileId ?? null;
    const cwdRel = opts?.cwdRel ?? "";
    const agentCommand = opts?.agentCommand ?? null;
    const tab: TerminalTab = {
      id,
      title: defaultTitleFor(get().profiles, profileId, agentCommand),
      profileId,
      cwdRel,
      agentCommand,
      status: "idle",
      titleEdited: false,
      autoStart: true, // LOW #3: yeni oluşturulan sekme (shell veya agent) — restore'da yok
    };
    set((s) => {
      const ws = s.byWorkspace[workspaceId] ?? { tabs: [], activeTabId: null };
      const parentId = opts?.parentTabId && ws.tabs.some((t) => t.id === opts.parentTabId) ? opts.parentTabId : undefined;
      if (parentId) {
        tab.parentTabId = parentId;
        tab.helperName = opts?.helperName;
      }
      const tabs = parentId ? insertAfterHelpers(ws.tabs, parentId, tab) : [...ws.tabs, tab];
      // A new tab has no split of its own: it opens alone.
      const activeTabId = opts?.activate === false ? ws.activeTabId : id;
      return { byWorkspace: { ...s.byWorkspace, [workspaceId]: withSplits({ ...ws, tabs }, activeTabId, ws.splits ?? {}) } };
    });
    schedulePersist(get().byWorkspace);
    return id;
  },

  activate: (workspaceId, tabId) => {
    set((s) => {
      const ws = s.byWorkspace[workspaceId];
      if (!ws || !ws.tabs.some((t) => t.id === tabId)) return {};
      // M4: a right-half tab is shown through its owner; every tab brings back its own split.
      const splits = ws.splits ?? {};
      const target = ownerOf(splits, tabId) ?? tabId;
      if (ws.activeTabId === target) return {};
      return { byWorkspace: { ...s.byWorkspace, [workspaceId]: withSplits(ws, target, splits) } };
    });
    schedulePersist(get().byWorkspace);
  },

  rename: (workspaceId, tabId, title) => {
    if (title.trim() === "") return;
    updateTab(set, workspaceId, tabId, { title, titleEdited: true });
    schedulePersist(get().byWorkspace);
  },

  setAutoTitle: (workspaceId, tabId, title) => {
    const tab = findTab(get, workspaceId, tabId);
    if (!tab || tab.titleEdited) return;
    // A bare executable path (pwsh reports its own exe) says nothing: keep the default label.
    const next = isExecutablePathTitle(title) ? defaultTitleFor(get().profiles, tab.profileId, tab.agentCommand) : title;
    updateTab(set, workspaceId, tabId, { title: next });
  },

  closeTab: async (workspaceId, tabId) => {
    const tab = findTab(get, workspaceId, tabId);
    if (!tab) return;

    if (tab.status === "starting") {
      // Spawn çözülünce pane hemen kill edilir (§4.7) — burada sekmeyi kaldırmıyoruz, aksi
      // halde `start()` çözüldüğünde artık var olmayan bir sekmeye yazmaya çalışır.
      updateTab(set, workspaceId, tabId, { closing: true });
      return;
    }

    const paneId = tab.paneId;
    if (paneId) useLeftoverStore.getState().clear(paneId);
    // Before the tab goes: the inbox is rebuilt on that change and must already see the pane as closed.
    markPaneKilled(paneId);
    registry.disposeTerminal(tabId);
    removeTabFromState(set, workspaceId, tabId);
    schedulePersist(get().byWorkspace);
    if (paneId) await ptyKill(paneId).catch(() => {});
  },

  start: async (workspaceId, tabId, opts) => {
    const tab = findTab(get, workspaceId, tabId);
    if (!tab) return;
    if (tab.status === "starting" || tab.status === "running") return; // idempotent (§2.2)

    // MEDIUM #5: `closing` burada TEMİZLENMEZ. `start()` bu retry (aşağıda, hatalı cwd
    // sonrası) ile kendini yeniden çağırabilir; o çağrıda `closing` zaten `true` olabilir
    // (kullanıcı ilk deneme sürerken sekmeyi kapattı) — burada `false`'a sıfırlarsak kapanış
    // isteği kaybolur ve retry, kullanıcının kapatmak istediği bir sekme için spawn'a devam eder.
    updateTab(set, workspaceId, tabId, { status: "starting" });
    const entry = registry.getOrCreateEntry(tabId);
    registry.dropChannel(tabId);
    const channel = registry.getChannel(tabId);

    const agentCommand = opts?.shellOnly ? null : tab.agentCommand;
    try {
      const { paneId, pid } = await ptySpawn({
        workspaceId,
        cwdRel: tab.cwdRel,
        profileId: tab.profileId,
        agentCommand,
        cols: entry.term.cols || 80,
        rows: entry.term.rows || 24,
        onData: channel,
      });
      entry.paneId = paneId;

      const latest = findTab(get, workspaceId, tabId);
      if (!latest) {
        // Workspace prune sırasında sekme kaldırılmış olabilir — pane'i öksüz bırakma.
        markPaneKilled(paneId);
        await ptyKill(paneId).catch(() => {});
        return;
      }
      if (latest.closing) {
        markPaneKilled(paneId);
        await ptyKill(paneId).catch(() => {});
        registry.disposeTerminal(tabId);
        removeTabFromState(set, workspaceId, tabId);
        schedulePersist(get().byWorkspace);
        return;
      }

      const earlyCode = earlyExits.get(paneId);
      if (earlyCode !== undefined) {
        earlyExits.delete(paneId);
        updateTab(set, workspaceId, tabId, { status: "running", paneId, pid });
        applyExit(set, get, workspaceId, tabId, earlyCode);
        return;
      }

      updateTab(set, workspaceId, tabId, { status: "running", paneId, pid });
    } catch (e) {
      // MEDIUM #5: spawn başarısız oldu (hiçbir pane yok, kill edilecek bir şey yok) — ama
      // kullanıcı bu arada sekmeyi kapatmış olabilir (`closeTab` "starting" iken `closing:true`
      // yazar). En güncel durumu oku: kapanıyorsa retry'a girme, sekmeyi sil ve çık.
      const latest = findTab(get, workspaceId, tabId);
      if (!latest) return; // sekme zaten (prune ile) kaldırılmış
      if (latest.closing) {
        registry.disposeTerminal(tabId);
        removeTabFromState(set, workspaceId, tabId);
        schedulePersist(get().byWorkspace);
        return;
      }

      const err = toAppError(e);
      if ((err.code === "not_found" || err.code === "not_a_directory") && latest.cwdRel !== "") {
        // §4.10: geçersiz cwd → workspace köküyle yeniden dene, tek satır bilgi yaz.
        registry.writeInfoLine(tabId, strings.terminal.cwdNotFoundNotice(latest.cwdRel));
        updateTab(set, workspaceId, tabId, { status: "idle", cwdRel: "" });
        schedulePersist(get().byWorkspace);
        return get().start(workspaceId, tabId, opts);
      }
      updateTab(set, workspaceId, tabId, { status: "exited", exitCode: -1 });
      registry.writeInfoLine(tabId, strings.errors.forCode(err.code));
    }
  },

  restart: async (workspaceId, tabId) => {
    const tab = findTab(get, workspaceId, tabId);
    if (!tab) return;
    const oldPaneId = tab.paneId;
    const entry = registry.getEntry(tabId);
    registry.dropChannel(tabId);
    entry?.term.reset();
    if (oldPaneId) {
      useLeftoverStore.getState().clear(oldPaneId);
      markPaneKilled(oldPaneId);
      await ptyKill(oldPaneId).catch(() => {});
    }
    updateTab(set, workspaceId, tabId, {
      status: "idle",
      exitCode: undefined,
      paneId: undefined,
      pid: undefined,
      closing: false,
    });
    await get().start(workspaceId, tabId);
  },

  onExit: (paneId, exitCode) => {
    if (killedPanes.has(paneId)) return;
    const found = findTabByPaneId(get, paneId);
    if (!found) {
      earlyExits.set(paneId, exitCode);
      return;
    }
    applyExit(set, get, found.workspaceId, found.tab.id, exitCode);
  },

  runningCount: (workspaceId) => {
    const ws = get().byWorkspace[workspaceId];
    if (!ws) return 0;
    return ws.tabs.filter((t) => t.status === "running" || t.status === "starting").length;
  },

  findTabByPaneId: (paneId) => findTabByPaneId(get, paneId),

  setSplit: (workspaceId, left, right) => {
    const ws = get().byWorkspace[workspaceId];
    if (!ws || left === right) return;
    if (!ws.tabs.some((t) => t.id === left) || !ws.tabs.some((t) => t.id === right)) return;
    set((s) => ({ byWorkspace: { ...s.byWorkspace, [workspaceId]: withSplits(ws, left, pairTabs(ws.splits ?? {}, left, right)) } }));
    schedulePersist(get().byWorkspace);
  },

  closeSplit: (workspaceId, keep) => {
    const ws = get().byWorkspace[workspaceId];
    const owner = ws?.activeTabId;
    if (!ws?.splitTabId || !owner) return;
    const activeTabId = keep === "right" ? ws.splitTabId : owner;
    set((s) => ({ byWorkspace: { ...s.byWorkspace, [workspaceId]: withSplits(ws, activeTabId, withoutTab(ws.splits ?? {}, owner)) } }));
    schedulePersist(get().byWorkspace);
  },

  setFocusedTab: (workspaceId, tabId) => {
    const ws = get().byWorkspace[workspaceId];
    if (!ws || ws.focusedTabId === tabId) return;
    set((s) => ({ byWorkspace: { ...s.byWorkspace, [workspaceId]: { ...ws, focusedTabId: tabId } } }));
  },
}));

/** Testler için (LOW #6): `earlyExits`/`killedPanes`'in sınırlı kaldığını doğrulamak için. */
export function earlyExitsSizeForTest(): number {
  return earlyExits.size;
}
export function killedPanesSizeForTest(): number {
  return killedPanes.size;
}
