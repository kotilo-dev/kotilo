/**
 * Settings sections stored by the desktop app (`settings_get/set`, applied immediately, as the
 * old Settings dialog did): appearance, editor, terminal, files, about. Agents lives in
 * `AgentsSection.tsx`.
 */
import { useState } from "react";
import { useStrings, useI18nStore, type LanguagePreference } from "../../app/i18n";
import { AboutPanel } from "../../app/AboutPanel";
import { openLogsFolder } from "../../app/diagnosticsActions";
import type { ShellKind, ThemeName } from "../../lib/ipc";
import { useHelpStore } from "../help/helpStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { platformFeatures } from "../../lib/platform";
import { useTerminalStore } from "../../stores/terminalStore";
import { effectiveTerminalFont, getTerminalFontSuggestion } from "../terminal/terminalRegistry";
import { applyWindowOpacity } from "../../app/theme/applyTheme";
import { DEFAULT_UI_SCALE, snapUiScale, UI_SCALES } from "../../app/ui/uiScale";
import { Button, Checkbox, DebouncedNumber, DebouncedText, Field, RangeSlider, Segmented, Select, SettingsGroup } from "./controls";
import { EditableList } from "./EditableList";
import { FontField } from "./FontField";
import { TerminalSchemePicker, ThemePicker, WtSchemeImport } from "./ThemeSettings";
import { DEFAULT_BRANCH_PREFIX } from "../worktrees/worktreeLogic";

/** D-065: the range of Settings → Appearance → Background opacity (the backend clamps the same). */
const MIN_WINDOW_OPACITY = 30;

export function AppearanceSection() {
  const s = useStrings();
  const t = s.settingsPage.groups;
  const features = platformFeatures();
  const theme = useSettingsStore((st) => st.settings.theme);
  const appearance = useSettingsStore((st) => st.settings.appearance);
  const checkUpdatesOnStart = useSettingsStore((st) => st.settings.updates?.checkOnStart !== false);
  const closeToTray = useSettingsStore((st) => st.settings.window?.closeToTray === true);
  const update = useSettingsStore((st) => st.update);
  const language = useI18nStore((st) => st.preference);
  const setLanguage = useI18nStore((st) => st.setPreference);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <SettingsGroup title={t.mode}>
        <div className="flex w-fit max-w-full flex-col gap-1.5">
          <Segmented<ThemeName>
            ariaLabel={s.settings.appearance.mode}
            value={theme}
            onChange={(v) => update({ theme: v })}
            options={[
              { value: "dark", label: s.settings.appearance.themeDark },
              { value: "light", label: s.settings.appearance.themeLight },
              { value: "system", label: s.settings.appearance.themeSystem },
            ]}
          />
          {theme === "system" && <span className="text-meta text-muted">{s.settings.appearance.themeSystemHint}</span>}
        </div>
        {theme !== "light" && (
          <ThemePicker
            label={s.settings.appearance.darkTheme}
            kind="dark"
            value={appearance?.darkTheme ?? ""}
            onChange={(id) => update({ appearance: { darkTheme: id } })}
          />
        )}
        {theme !== "dark" && (
          <ThemePicker
            label={s.settings.appearance.lightTheme}
            kind="light"
            value={appearance?.lightTheme ?? ""}
            onChange={(id) => update({ appearance: { lightTheme: id } })}
          />
        )}
      </SettingsGroup>

      <SettingsGroup title={t.text}>
        <div className="flex max-w-md flex-col gap-5">
          <Field label={s.settings.appearance.language}>
            {(ids) => (
              <Select<LanguagePreference>
                {...ids}
                value={language}
                onChange={setLanguage}
                options={[
                  { value: "system", label: s.settings.appearance.languageSystem },
                  { value: "en", label: s.settings.appearance.languageEnglish },
                  { value: "tr", label: s.settings.appearance.languageTurkish },
                ]}
              />
            )}
          </Field>
          <Field label={s.settings.appearance.uiScale} hint={s.settings.appearance.uiScaleHint}>
            {(ids) => (
              <Select<string>
                {...ids}
                value={String(snapUiScale(appearance?.uiScale ?? DEFAULT_UI_SCALE))}
                onChange={(v) => update({ appearance: { uiScale: Number(v) } })}
                options={UI_SCALES.map((p) => ({ value: String(p), label: `${p}%` }))}
              />
            )}
          </Field>
          <Field label={s.settings.appearance.uiFontFamily}>
            {({ id }) => (
              <FontField
                id={id}
                value={appearance?.uiFontFamily ?? ""}
                placeholder={s.settings.appearance.uiFontFamilyPlaceholder}
                onCommit={(v) => update({ appearance: { uiFontFamily: v.trim() } })}
                trailing={
                  (appearance?.uiFontFamily ?? "") !== "" ? (
                    <Button small onClick={() => update({ appearance: { uiFontFamily: "" } })}>
                      {s.settings.appearance.uiFontFamilyReset}
                    </Button>
                  ) : undefined
                }
              />
            )}
          </Field>
        </div>
      </SettingsGroup>

      <SettingsGroup title={t.window}>
        <div className="flex max-w-md flex-col gap-5">
          <Field label={s.settings.appearance.windowOpacity} hint={s.settings.appearance.windowOpacityHint}>
            {({ id }) => (
              <RangeSlider
                id={id}
                value={appearance?.windowOpacity ?? 100}
                min={MIN_WINDOW_OPACITY}
                max={100}
                format={(v) => `${v}%`}
                onPreview={(v) => applyWindowOpacity(v)}
                onCommit={(v) => update({ appearance: { windowOpacity: v } })}
              />
            )}
          </Field>
          {features.windowAcrylic && (
            <Checkbox
              checked={appearance?.acrylic ?? false}
              onChange={(v) => update({ appearance: { acrylic: v } })}
              label={s.settings.appearance.acrylic}
              hint={s.settings.appearance.acrylicHint}
            />
          )}
        </div>
      </SettingsGroup>

      <SettingsGroup title={t.general}>
        <div className="flex max-w-md flex-col gap-5">
          <Checkbox
            checked={closeToTray}
            onChange={(v) => update({ window: { closeToTray: v } })}
            label={s.settings.about.closeToTray}
            hint={s.settings.about.closeToTrayHint}
          />
          <Checkbox checked={checkUpdatesOnStart} onChange={(v) => update({ updates: { checkOnStart: v } })} label={s.update.checkOnStart} />
        </div>
      </SettingsGroup>
    </div>
  );
}

export function EditorSection() {
  const s = useStrings();
  const editor = useSettingsStore((st) => st.settings.editor);
  const viewerAutoHide = useSettingsStore((st) => st.settings.viewer?.autoHide !== false);
  const update = useSettingsStore((st) => st.update);
  return (
    <div className="flex max-w-md flex-col gap-5">
      <Field label={s.settings.appearance.editorFontFamily}>
        {({ id }) => <FontField id={id} value={editor.fontFamily} fallback="monospace" onCommit={(v) => update({ editor: { fontFamily: v } })} />}
      </Field>
      <Field label={s.settings.appearance.editorFontSize}>
        {({ id }) => <DebouncedNumber id={id} value={editor.fontSize} onCommit={(v) => update({ editor: { fontSize: v } })} />}
      </Field>
      <Checkbox
        checked={viewerAutoHide}
        onChange={(v) => update({ viewer: { autoHide: v } })}
        label={s.settings.appearance.viewerAutoHide}
        hint={s.settings.appearance.viewerAutoHideHint}
      />
    </div>
  );
}

export function TerminalSection() {
  const s = useStrings();
  const terminal = useSettingsStore((st) => st.settings.terminal);
  const update = useSettingsStore((st) => st.update);
  const profiles = useTerminalStore((st) => st.profiles);
  const worktreePrefix = useSettingsStore((st) => st.settings.worktrees?.branchPrefix ?? DEFAULT_BRANCH_PREFIX);
  const lastError = useSettingsStore((st) => st.lastError);
  const detected = getTerminalFontSuggestion();
  const usesDetected = detected !== null && effectiveTerminalFont(terminal.fontFamily) !== terminal.fontFamily;
  const features = platformFeatures();

  return (
    <div className="flex max-w-md flex-col gap-5">
      <Field label={s.settings.terminal.fontFamily} hint={usesDetected ? s.settings.terminal.fontDetected(detected) : undefined}>
        {({ id }) => <FontField id={id} value={terminal.fontFamily} fallback="monospace" onCommit={(v) => update({ terminal: { fontFamily: v } })} />}
      </Field>
      <Field label={s.settings.terminal.fontSize}>
        {({ id }) => <DebouncedNumber id={id} value={terminal.fontSize} onCommit={(v) => update({ terminal: { fontSize: v } })} />}
      </Field>
      <Field label={s.settings.terminal.defaultShell}>
        {(ids) => (
          <Select<string>
            {...ids}
            value={terminal.defaultShell ?? ""}
            onChange={(v) => update({ terminal: { defaultShell: (v || null) as ShellKind | null } })}
            options={[{ value: "", label: s.settings.terminal.automatic }, ...profiles.map((p) => ({ value: p.id, label: p.name }))]}
          />
        )}
      </Field>
      <Checkbox checked={terminal.copyOnSelect} onChange={(v) => update({ terminal: { copyOnSelect: v } })} label={s.settings.terminal.copyOnSelect} />
      <Checkbox checked={terminal.warnMultilinePaste} onChange={(v) => update({ terminal: { warnMultilinePaste: v } })} label={s.settings.terminal.warnMultilinePaste} />
      <Checkbox
        checked={terminal.osc52Clipboard ?? true}
        onChange={(v) => update({ terminal: { osc52Clipboard: v } })}
        label={s.settings.terminal.osc52Clipboard}
        hint={s.settings.terminal.osc52ClipboardHint}
      />
      <Checkbox
        checked={terminal.programStatus ?? true}
        onChange={(v) => update({ terminal: { programStatus: v } })}
        label={s.settings.terminal.programStatus}
        hint={s.settings.terminal.programStatusHint}
      />
      {features.bundledConpty && (
        <Checkbox
          checked={terminal.bundledConpty}
          onChange={(v) => update({ terminal: { bundledConpty: v } })}
          label={s.settings.terminal.bundledConpty}
          hint={s.settings.terminal.bundledConptyHint}
        />
      )}
      <TerminalSchemePicker />
      {features.windowsTerminalSchemes && <WtSchemeImport />}
      <Field
        label={s.worktrees.settings.branchPrefix}
        hint={s.worktrees.settings.branchPrefixHint}
        error={lastError?.code === "invalid_argument" && /prefix/i.test(lastError.message) ? lastError.message : null}
      >
        {({ id }) => (
          <DebouncedText
            id={id}
            value={worktreePrefix}
            onCommit={(v) => update({ worktrees: { branchPrefix: v.trim() } })}
          />
        )}
      </Field>
    </div>
  );
}

export function FilesSection() {
  const s = useStrings();
  const settings = useSettingsStore((st) => st.settings);
  const update = useSettingsStore((st) => st.update);
  const lastError = useSettingsStore((st) => st.lastError);
  return (
    <div className="flex max-w-lg flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <span className="text-small font-medium text-text-3">{s.settings.files.hiddenPatterns}</span>
        <EditableList
          items={settings.files.hiddenPatterns}
          onChange={(next) => update({ files: { hiddenPatterns: next } })}
          addPlaceholder={s.settings.files.addPatternPlaceholder}
          addLabel={s.settings.files.addPattern}
          removeLabel={s.settings.files.removePattern}
          emptyLabel=""
          listLabel={s.settings.files.hiddenPatterns}
        />
        {lastError?.code === "invalid_argument" && (
          <span role="alert" className="text-meta text-blocked-ink">
            {lastError.message}
          </span>
        )}
      </div>
      <Checkbox checked={settings.files.respectGitignore} onChange={(v) => update({ files: { respectGitignore: v } })} label={s.settings.files.respectGitignore} />
      <Checkbox
        checked={settings.clipboard.copyPathAfterImageSave}
        onChange={(v) => update({ clipboard: { copyPathAfterImageSave: v } })}
        label={s.settings.clipboard.copyPathAfterImageSave}
      />
      {(settings.docs?.enabled ?? true) && (
        <Checkbox
          checked={settings.docs?.treeBadges ?? true}
          onChange={(v) => update({ docs: { treeBadges: v } })}
          label={s.docs.settings.treeBadges}
          hint={s.docs.settings.treeBadgesHint}
        />
      )}
    </div>
  );
}

export { AgentsSection } from "./AgentsSection";

export function AboutSection() {
  const s = useStrings();
  const verbose = useSettingsStore((st) => st.settings.diagnostics.verboseLogging);
  const update = useSettingsStore((st) => st.update);
  const [openingLogs, setOpeningLogs] = useState(false);

  return (
    <div className="flex flex-col gap-5">
      <AboutPanel />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => useHelpStore.getState().openHelp()}>{s.settings.about.openHelp}</Button>
        <Button
          disabled={openingLogs}
          onClick={() => {
            setOpeningLogs(true);
            void openLogsFolder().finally(() => setOpeningLogs(false));
          }}
        >
          {s.settings.about.openLogsFolder}
        </Button>
      </div>
      <Checkbox checked={verbose} onChange={(v) => update({ diagnostics: { verboseLogging: v } })} label={s.settings.about.verboseLogging} />
      <span className="text-small text-muted">{s.settings.about.privacyNote}</span>
    </div>
  );
}
