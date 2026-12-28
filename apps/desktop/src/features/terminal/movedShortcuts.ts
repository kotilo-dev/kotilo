/**
 * D-100: Ctrl+B and Ctrl+J used to toggle panels from a focused terminal. The first time someone with
 * an older layout presses one there, a toast names the new shortcut. The key itself goes to the shell.
 */
import { normalizeKeybinding } from "../../app/commands";
import { strings } from "../../app/i18n";
import { formatKeybinding, isMac } from "../../lib/keys";
import { useLayoutStore } from "../../stores/layoutStore";
import { useToastStore } from "../../stores/toastStore";

const HINT_MS = 8000;

export function hintMovedShortcut(e: KeyboardEvent): void {
  const { layout, setMovedShortcutsHintSeen } = useLayoutStore.getState();
  if (layout.movedShortcutsHintSeen || isMac()) return;
  const combo = normalizeKeybinding(e);
  if (combo !== "Ctrl+B" && combo !== "Ctrl+J") return;
  setMovedShortcutsHintSeen();
  const t = strings.terminal;
  const moved = formatKeybinding(combo === "Ctrl+B" ? "Mod+Shift+B" : "Mod+Shift+J");
  useToastStore.getState().show(combo === "Ctrl+B" ? t.movedLeftShortcut(combo, moved) : t.movedTerminalShortcut(combo, moved), HINT_MS);
}
