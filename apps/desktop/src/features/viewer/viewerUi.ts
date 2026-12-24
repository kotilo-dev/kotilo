/** How the viewer is shown right now (in memory only): wide reading, the outline, following an agent. */
import { create } from "zustand";

export interface FollowTarget {
  workspaceId: string;
  paneId: string;
  name: string;
}

interface ViewerUi {
  /** The viewer covers the terminal column. The terminal keeps its size, so its program is not redrawn. */
  wide: boolean;
  /** `null`: the outline shows when the preview is wide enough. */
  outline: boolean | null;
  /** What the preview decided; the toolbar button mirrors it. */
  outlineShown: boolean;
  follow: FollowTarget | null;
}

export const useViewerUi = create<ViewerUi>(() => ({ wide: false, outline: null, outlineShown: false, follow: null }));

/** Leaves wide reading; true when it was on (the terminal can take focus after the next frame). */
export function leaveWideReading(): boolean {
  if (!useViewerUi.getState().wide) return false;
  useViewerUi.setState({ wide: false });
  return true;
}
