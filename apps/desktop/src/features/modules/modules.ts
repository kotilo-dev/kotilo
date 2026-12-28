/**
 * Optional modules (D-099): the one list of features the user can switch off in Settings →
 * Modules. The switches stay where they always were (hub settings or the app's own settings);
 * this file only reads and writes them, and the nav rail, commands, status bar and settings
 * sections ask it what to show. A module this OS does not have counts as off.
 */
import { useMemo } from "react";
import type { RouteId } from "../../app/routes";
import { dictationReload, type PlatformFeatures, type Settings } from "../../lib/ipc";
import type { HubSettings } from "../../lib/hubTypes";
import { platformFeatures } from "../../lib/platform";
import { useSettingsStore, type DeepPartial } from "../../stores/settingsStore";
import { useViewerStore } from "../../stores/viewerStore";
import type { SettingsSectionId } from "../settings/SettingsPage";
import { useMascotSettingsStore } from "../settings/mascotSettings";

export type ModuleId = "tasks" | "dictation" | "docs" | "assistant" | "mascot" | "deck";
type HubModuleId = "tasks" | "dictation" | "assistant" | "mascot";
export type ModuleStates = Record<ModuleId, boolean>;

interface ModuleBase {
  id: ModuleId;
  needs?: keyof PlatformFeatures;
  /** The page the module adds. */
  route?: RouteId;
  /** Where its options are. `own`: the whole section belongs to the module. */
  section?: { id: SettingsSectionId; own: boolean };
  /** The system-wide shortcut it registers. */
  hotkey?: (hub: HubSettings) => string;
}

interface HubModule extends ModuleBase {
  id: HubModuleId;
  store: "hub";
  read: (hub: HubSettings) => boolean;
  write: (hub: HubSettings, on: boolean) => HubSettings;
}

interface AppModule extends ModuleBase {
  store: "app";
  read: (app: Settings) => boolean;
  patch: (on: boolean) => DeepPartial<Settings>;
}

export type ModuleDef = HubModule | AppModule;

export const MODULES: readonly ModuleDef[] = [
  {
    id: "tasks",
    store: "hub",
    route: "tasks",
    // An older hub has no such field: tasks could not be turned off there.
    read: (hub) => hub.tasks.enabled ?? true,
    write: (hub, enabled) => ({ ...hub, tasks: { ...hub.tasks, enabled } }),
  },
  {
    id: "dictation",
    store: "hub",
    needs: "dictation",
    route: "dictation",
    section: { id: "dictation", own: true },
    hotkey: (hub) => hub.dictation.hotkey,
    read: (hub) => hub.dictation.enabled,
    write: (hub, enabled) => ({ ...hub, dictation: { ...hub.dictation, enabled } }),
  },
  {
    id: "docs",
    store: "app",
    section: { id: "files", own: false },
    read: (app) => app.docs?.enabled ?? true,
    patch: (enabled) => ({ docs: { enabled } }),
  },
  {
    id: "assistant",
    store: "hub",
    section: { id: "ai", own: false },
    hotkey: (hub) => hub.buddy.hotkey,
    read: (hub) => hub.buddy.enabled,
    write: (hub, enabled) => ({ ...hub, buddy: { ...hub.buddy, enabled } }),
  },
  {
    id: "mascot",
    store: "hub",
    needs: "mascot",
    section: { id: "mascot", own: true },
    read: (hub) => hub.buddy.mascotEnabled,
    write: (hub, mascotEnabled) => ({ ...hub, buddy: { ...hub.buddy, mascotEnabled, mascotOffered: true } }),
  },
  {
    id: "deck",
    store: "app",
    section: { id: "agents", own: false },
    read: (app) => app.companion?.enabled ?? true,
    patch: (enabled) => ({ companion: { enabled } }),
  },
];

/** Hub switches of the last run: used until the hub answers, so an off module does not flash up at every start. */
const CACHE_KEY = "modules.hub";
const HUB_DEFAULTS: Record<HubModuleId, boolean> = { tasks: true, dictation: true, assistant: true, mascot: false };

function cachedHubStates(): Record<HubModuleId, boolean> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return HUB_DEFAULTS;
    const saved = parsed as Record<string, unknown>;
    const pick = (id: HubModuleId) => (typeof saved[id] === "boolean" ? saved[id] : HUB_DEFAULTS[id]);
    return { tasks: pick("tasks"), dictation: pick("dictation"), assistant: pick("assistant"), mascot: pick("mascot") };
  } catch {
    return HUB_DEFAULTS;
  }
}

/** Remembers the hub's switches for the next start; returns the uninstaller. Mounted once in `App.tsx`. */
export function installModuleCache(): () => void {
  return useMascotSettingsStore.subscribe((s, prev) => {
    if (!s.settings || s.settings === prev.settings) return;
    const hub = s.settings;
    const states = Object.fromEntries(MODULES.flatMap((m) => (m.store === "hub" ? [[m.id, m.read(hub)]] : [])));
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(states));
    } catch {
      // Storage unavailable: the defaults show until the hub answers.
    }
  });
}

export function availableModules(): readonly ModuleDef[] {
  const features = platformFeatures();
  return MODULES.filter((m) => !m.needs || features[m.needs]);
}

function statesFrom(hub: HubSettings | null, app: Settings): ModuleStates {
  const cached = hub ? null : cachedHubStates();
  const states: ModuleStates = { tasks: false, dictation: false, docs: false, assistant: false, mascot: false, deck: false };
  for (const m of availableModules()) states[m.id] = m.store === "app" ? m.read(app) : hub ? m.read(hub) : cached![m.id];
  return states;
}

export function moduleStates(): ModuleStates {
  return statesFrom(useMascotSettingsStore.getState().settings, useSettingsStore.getState().settings);
}

export function isModuleOn(id: ModuleId): boolean {
  return moduleStates()[id];
}

export function useModules(): ModuleStates {
  const hub = useMascotSettingsStore((s) => s.settings);
  const app = useSettingsStore((s) => s.settings);
  return useMemo(() => statesFrom(hub, app), [hub, app]);
}

/** Copies the hub modules' switches (not their options) from one settings object to another. */
export function withHubModules(target: HubSettings, from: HubSettings): HubSettings {
  return MODULES.reduce((acc, m) => (m.store === "hub" && m.read(acc) !== m.read(from) ? m.write(acc, m.read(from)) : acc), target);
}

/** Saves a switch at once. The module's data and options stay as they are. */
export async function setModuleOn(id: ModuleId, on: boolean): Promise<void> {
  const def = MODULES.find((m) => m.id === id)!;
  if (def.store === "app") {
    useSettingsStore.getState().update(def.patch(on));
    if (id === "docs" && !on) closeDocsTabs();
    return;
  }
  await useMascotSettingsStore.getState().save((hub) => def.write(hub, on));
  // Registers or frees the dictation shortcuts without a restart.
  if (id === "dictation") await dictationReload().catch(() => {});
}

function closeDocsTabs(): void {
  const viewer = useViewerStore.getState();
  for (const [workspaceId, ws] of Object.entries(viewer.byWorkspace)) {
    for (const tab of ws?.tabs ?? []) if (tab.docs) viewer.closeTab(workspaceId, tab.id);
  }
}
