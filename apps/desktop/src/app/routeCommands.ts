/** Palette entries + Alt+n shortcuts for the app routes (M2 shell). */
import { registerCommand } from "./commands";
import { strings } from "./strings";
import { platformFeatures } from "../lib/platform";
import { isRouteOn, ROUTES, routeShortcut } from "./routes";
import { useRouteStore } from "../stores/routeStore";

/** Registers one command per route; returns the unregister functions. */
export function registerRouteCommands(): Array<() => void> {
  const features = platformFeatures();
  const routes = ROUTES.filter((def) => !def.needs || features[def.needs]).map((def) =>
    registerCommand({
      id: `navigate.${def.id}`,
      title: () => strings.nav[def.label],
      category: () => strings.commandCategories.navigate,
      keybinding: routeShortcut(def),
      available: () => isRouteOn(def.id),
      run: () => useRouteStore.getState().navigate(def.id),
    }),
  );
  // D-096: Mission control moved into Overview; its shortcut and palette entry lead there.
  const mission = registerCommand({
    id: "navigate.mission",
    title: () => strings.nav.mission,
    category: () => strings.commandCategories.navigate,
    keybinding: "Alt+3",
    run: () => useRouteStore.getState().navigate("overview"),
  });
  return [...routes, mission];
}
