/**
 * App routes (M2 shell). Each non-workspace route renders its page from
 * `src/features/<screen>/<Screen>Page.tsx`; wave 2 fills those files in without touching the
 * shell. Order here is the nav rail order. Each screen keeps its own Alt+number (D-096): when one
 * goes away its number is not given to the next.
 */
import type { PlatformFeatures } from "../lib/ipc";
import { platformFeatures } from "../lib/platform";
import { MODULES, moduleStates, type ModuleStates } from "../features/modules/modules";
import type { IconName } from "./icons";
import type { Strings } from "./i18n";

export type RouteId = "workspace" | "overview" | "usage" | "reports" | "projects" | "tasks" | "sessions" | "dictation" | "settings";

export interface RouteDef {
  id: RouteId;
  icon: IconName;
  /** Key of the label in `strings.nav`. */
  label: keyof Omit<Strings["nav"], "label" | "mission" | "tasksDue" | "expand" | "collapse">;
  /** Alt+1…Alt+9. Alt, not Ctrl: Ctrl+1…9 switch workspaces. */
  digit?: number;
  /** Shown at the bottom of the rail rather than in the main group. */
  bottom?: boolean;
  /** U-2: shown only where this OS feature exists. */
  needs?: keyof PlatformFeatures;
}

export const ROUTES: readonly RouteDef[] = [
  { id: "workspace", icon: "workspace", label: "workspace", digit: 1 },
  { id: "overview", icon: "overview", label: "overview", digit: 2 },
  // Alt+3 was Mission control, now part of Overview (`routeCommands.ts`).
  { id: "usage", icon: "usage", label: "usage", digit: 4 },
  { id: "reports", icon: "reports", label: "reports", digit: 5 },
  { id: "projects", icon: "projects", label: "projects", digit: 6 },
  { id: "tasks", icon: "tasks", label: "tasks", digit: 7 },
  { id: "sessions", icon: "sessions", label: "sessions", digit: 8 },
  { id: "dictation", icon: "dictation", label: "dictation", digit: 9, needs: "dictation" },
  { id: "settings", icon: "settings", label: "settings", bottom: true },
];

/** Whether the route's module (D-099) is on; core routes always are. */
export function isRouteOn(id: RouteId, modules: ModuleStates = moduleStates()): boolean {
  return MODULES.every((m) => m.route !== id || modules[m.id]);
}

/** The routes this OS offers (U-2) whose module is on, in rail order. */
export function visibleRoutes(modules: ModuleStates = moduleStates()): readonly RouteDef[] {
  const features = platformFeatures();
  return ROUTES.filter((def) => (!def.needs || features[def.needs]) && isRouteOn(def.id, modules));
}

/** The route's global shortcut, if it has a number. */
export function routeShortcut(def: RouteDef): string | undefined {
  return def.digit ? `Alt+${def.digit}` : undefined;
}
