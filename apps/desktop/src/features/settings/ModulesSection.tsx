/** Settings → Modules (D-099): one row per optional module, its switch saved at once. */
import { BRAND } from "../../app/constants";
import { useStrings } from "../../app/i18n";
import { visibleRoutes } from "../../app/routes";
import { openExternalUrl } from "../../lib/ipc";
import { formatKeybinding } from "../../lib/keys";
import { platformFeatures } from "../../lib/platform";
import { useHubStore } from "../../stores/hubStore";
import { availableModules, MODULES, setModuleOn, useModules, type ModuleDef } from "../modules/modules";
import { Button, Card, Notice, SectionLabel, Switch } from "./controls";
import { useMascotSettingsStore } from "./mascotSettings";
import { useSettingsPageStore } from "./SettingsPage";

const DECK_URL = BRAND.deckRepository;

export function ModulesSection() {
  const s = useStrings();
  const t = s.modules;
  const on = useModules();
  const hub = useMascotSettingsStore((st) => st.settings);
  const connected = useHubStore((st) => st.connected);
  const modules = availableModules();

  /** The system-wide shortcut, where this OS has them and the hub told us which it is. */
  const hotkeyOf = (m: ModuleDef) => (m.hotkey && hub && platformFeatures().globalHotkeys ? formatKeybinding(m.hotkey(hub)) : null);
  const shortcuts = modules.flatMap((m) => (on[m.id] ? (hotkeyOf(m) ?? []) : []));

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 max-w-2xl text-body text-text-3">{t.intro}</p>
      {!hub && !connected && <Notice tone="warning">{s.settingsPage.hubUnavailable}</Notice>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <ul className="m-0 flex min-w-0 list-none flex-col gap-2 p-0">
          {modules.map((m) => {
            const name = t.names[m.id];
            const hotkey = hotkeyOf(m);
            // A module's own section stays reachable while it is off; a block inside another section is hidden then.
            const section = m.section && (m.section.own || on[m.id]) ? m.section.id : null;
            return (
              <li key={m.id} data-module={m.id}>
                <Card className="flex items-center gap-4 px-4 py-3">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-ui font-semibold text-text">{name}</span>
                    <span className="text-body text-text-2">{t.descriptions[m.id]}</span>
                    <span className="text-small text-muted">
                      {t.adds[m.id]}
                      {hotkey && (
                        <>
                          {" · "}
                          <span className="font-mono">{hotkey}</span>
                        </>
                      )}
                    </span>
                    {m.id === "deck" && (
                      <button
                        type="button"
                        onClick={() => void openExternalUrl(DECK_URL)}
                        className="cursor-pointer self-start border-0 bg-transparent p-0 text-small text-accent underline focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        {t.getDeck}
                      </button>
                    )}
                  </div>
                  {section && (
                    <Button small variant="ghost" ariaLabel={t.optionsOf(name)} onClick={() => useSettingsPageStore.getState().setSection(section)}>
                      {t.options}
                    </Button>
                  )}
                  <span aria-hidden="true" className={`w-12 shrink-0 text-right text-small font-medium ${on[m.id] ? "text-text" : "text-muted"}`}>
                    {on[m.id] ? t.on : t.off}
                  </span>
                  <Switch checked={on[m.id]} disabled={m.store === "hub" && !hub} onChange={(v) => void setModuleOn(m.id, v)} ariaLabel={name} />
                </Card>
              </li>
            );
          })}
        </ul>
        <aside aria-labelledby="modules-summary" className="hidden flex-col gap-2 rounded-card border border-border-subtle bg-surface-1 p-4 xl:flex">
          <SectionLabel id="modules-summary">{t.summary.title}</SectionLabel>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {visibleRoutes(on)
              .filter((r) => !r.bottom)
              .map((r) => {
                const optional = MODULES.some((m) => m.route === r.id);
                return (
                  <li key={r.id} className="flex justify-between gap-3 text-body">
                    <span className={optional ? "text-accent" : "text-text"}>{s.nav[r.label]}</span>
                    <span className="text-small text-muted">{optional ? t.summary.module : t.summary.core}</span>
                  </li>
                );
              })}
          </ul>
          <div className="mt-1 flex flex-col gap-1 border-t border-border-subtle pt-3 text-small text-muted">
            {t.summary.shortcuts}
            <span className="font-mono text-text-2">{shortcuts.length > 0 ? shortcuts.join(", ") : t.summary.noShortcuts}</span>
          </div>
        </aside>
      </div>
      <p className="m-0 text-small text-muted">{t.note}</p>
    </div>
  );
}
