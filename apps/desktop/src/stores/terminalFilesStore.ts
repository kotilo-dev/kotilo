/**
 * Open state of the "Files in this terminal" panel (Ctrl+Shift+O). The tab is fixed when the
 * panel opens, so switching tabs underneath does not change its list. A zustand store so that
 * the command's `run()` (outside React) can open it.
 */
import { create } from "zustand";

interface TerminalFilesTarget {
  workspaceId: string;
  tabId: string;
}

interface TerminalFilesStore {
  target: TerminalFilesTarget | null;
  /** Element that had focus before opening; focus returns there on close. */
  previouslyFocused: HTMLElement | null;
  open: (target: TerminalFilesTarget) => void;
  close: () => void;
}

export const useTerminalFilesStore = create<TerminalFilesStore>((set, get) => ({
  target: null,
  previouslyFocused: null,
  open: (target) => {
    const s = get();
    set({ target, previouslyFocused: s.target ? s.previouslyFocused : (document.activeElement as HTMLElement | null) });
  },
  close: () => {
    const { previouslyFocused } = get();
    set({ target: null, previouslyFocused: null });
    previouslyFocused?.focus?.();
  },
}));
