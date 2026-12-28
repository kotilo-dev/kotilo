import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearCommands, installGlobalKeydownListener, listCommands } from "../../app/commands";
import { registerRouteCommands } from "../../app/routeCommands";
import { visibleRoutes } from "../../app/routes";
import type { HubSettings } from "../../lib/hubTypes";
import { useRouteStore } from "../../stores/routeStore";
import { DEFAULT_SETTINGS, hydrateSettingsStore, resetSettingsStoreForTest } from "../../stores/settingsStore";
import { filterCommands } from "../palette/quickPickLogic";
import { installDocsCommands } from "../docs/docsActions";
import { useMascotSettingsStore } from "../settings/mascotSettings";
import { useWorkspaceStore } from "../../stores/workspaceStore";
import { installModuleCache, isModuleOn, moduleStates, withHubModules } from "./modules";

function hub(on: boolean, extra: object = {}): HubSettings {
  return {
    tasks: { enabled: on, hotkey: "Ctrl+Alt+N", reminders: true },
    dictation: { enabled: on, hotkey: "Ctrl+Alt+D" },
    buddy: { enabled: on, mascotEnabled: on, mascotOffered: false, hotkey: "Ctrl+Alt+Space" },
    ...extra,
  } as unknown as HubSettings;
}
const setHub = (settings: HubSettings | null) => useMascotSettingsStore.setState({ settings });
const press = (digit: number) => window.dispatchEvent(new KeyboardEvent("keydown", { key: String(digit), code: `Digit${digit}`, altKey: true }));

describe("modules (D-099)", () => {
  beforeEach(() => {
    localStorage.clear();
    resetSettingsStoreForTest();
    setHub(null);
    useRouteStore.setState({ route: "workspace" });
  });
  afterEach(() => clearCommands());

  it("an off module has no route, no palette entry and no shortcut; turning it on brings them back", () => {
    const uninstall = installGlobalKeydownListener();
    registerRouteCommands();
    const palette = () => filterCommands(listCommands(), "").map((c) => c.command.id);
    setHub(hub(false));
    expect(visibleRoutes().map((r) => r.id)).toEqual(["workspace", "overview", "usage", "reports", "projects", "sessions", "settings"]);
    expect(palette()).not.toContain("navigate.tasks");
    press(7);
    expect(useRouteStore.getState().route).toBe("workspace");

    setHub(hub(true));
    expect(palette()).toEqual(expect.arrayContaining(["navigate.tasks", "navigate.dictation"]));
    press(7);
    expect(useRouteStore.getState().route).toBe("tasks");
    uninstall();
  });

  it("the docs command goes with the docs module", () => {
    useWorkspaceStore.setState({ activeId: "ws" });
    installDocsCommands();
    const listed = () => filterCommands(listCommands(), "").some((c) => c.command.id === "docs.check");
    expect(listed()).toBe(true);
    hydrateSettingsStore({ ...DEFAULT_SETTINGS, docs: { enabled: false, treeBadges: true } });
    expect(listed()).toBe(false);
  });

  it("files and hubs from before the switches count as on", () => {
    setHub(hub(true, { tasks: { hotkey: "Ctrl+Alt+N", reminders: true } }));
    hydrateSettingsStore({ ...DEFAULT_SETTINGS, docs: { treeBadges: false }, companion: undefined });
    expect(moduleStates()).toMatchObject({ tasks: true, docs: true, deck: true });
  });

  it("until the hub answers, the last known switches apply", () => {
    const uninstall = installModuleCache();
    expect(isModuleOn("tasks")).toBe(true);
    setHub(hub(false));
    setHub(null);
    expect(moduleStates()).toMatchObject({ tasks: false, dictation: false, assistant: false, mascot: false });
    localStorage.setItem("modules.hub", "broken");
    expect(isModuleOn("tasks")).toBe(true);
    uninstall();
  });

  it("copies the switches without the options", () => {
    const target = hub(true, { buddy: { enabled: true, mascotEnabled: true, mascotOffered: true, hotkey: "Ctrl+Alt+K" } });
    const next = withHubModules(target, hub(false));
    expect(next.buddy).toMatchObject({ enabled: false, mascotEnabled: false, hotkey: "Ctrl+Alt+K" });
    expect(next.tasks.enabled).toBe(false);
  });
});
