/**
 * D-098: opening a file outside the workspace. The click is what grants access, so this is
 * called from click handlers only, never while listing or previewing.
 */
import { strings } from "../../app/strings";
import { fsOutsideOpen, toAppError } from "../../lib/ipc";
import { outsideRel } from "../../lib/outsidePath";
import { useToastStore } from "../../stores/toastStore";
import { useViewerStore } from "../../stores/viewerStore";

export async function openOutsideFile(workspaceId: string, path: string, opts?: { line?: number | null; column?: number | null }): Promise<void> {
  try {
    const file = await fsOutsideOpen(path);
    useViewerStore.getState().openFile(workspaceId, outsideRel(file.path), { pinned: true, line: opts?.line ?? undefined, column: opts?.column });
  } catch (e) {
    useToastStore.getState().show(strings.errors.forCode(toAppError(e).code));
  }
}
