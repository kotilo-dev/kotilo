/**
 * D-098: above a file outside the workspace. Read-only until "Enable editing"; that holds for
 * this file until Kotilo closes or "Lock again".
 */
import { useEffect } from "react";
import { useStrings } from "../../app/strings";
import { fsOutsideSetEditing, toAppError } from "../../lib/ipc";
import { outsidePathOf } from "../../lib/outsidePath";
import { useDocument, useDocumentStore } from "../../stores/documentStore";
import { useToastStore } from "../../stores/toastStore";

/** No watcher runs outside the workspaces: the file on screen is compared with the disk this often. */
const RECHECK_MS = 3000;

export function OutsideBanner({ workspaceId, rel, onEditing }: { workspaceId: string; rel: string; onEditing: () => void }) {
  const strings = useStrings();
  const t = strings.viewer.outside;
  const doc = useDocument(workspaceId, rel);
  const ready = doc?.status === "ready";

  useEffect(() => {
    if (!ready) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void useDocumentStore.getState().recheck(workspaceId, rel);
    }, RECHECK_MS);
    return () => clearInterval(timer);
  }, [ready, workspaceId, rel]);

  const editing = ready && !doc.readOnly;
  // Images, PDFs and files that stay read-only for another reason have nothing to switch on.
  const canEnable = ready && doc.readOnlyReason === "outside_workspace";

  async function setEditing(on: boolean) {
    try {
      await fsOutsideSetEditing(outsidePathOf(rel), on);
      await useDocumentStore.getState().reload(workspaceId, rel);
      if (on) onEditing();
    } catch (e) {
      useToastStore.getState().show(strings.errors.forCode(toAppError(e).code));
    }
  }

  return (
    <div
      data-testid="outside-banner"
      title={outsidePathOf(rel)}
      className={`flex shrink-0 items-center justify-between gap-3 px-3 py-1.5 text-label ${editing ? "bg-accent-soft text-text" : "bg-working-bg text-working-ink"}`}
    >
      <span className="min-w-0 truncate">{editing ? t.editing : t.readOnly}</span>
      {editing ? (
        <button type="button" className="header-btn shrink-0" disabled={doc.dirty} title={doc.dirty ? t.lockDirty : undefined} onClick={() => void setEditing(false)}>
          {t.lock}
        </button>
      ) : (
        canEnable && (
          <button type="button" className="header-btn shrink-0" onClick={() => void setEditing(true)}>
            {t.enable}
          </button>
        )
      )}
    </div>
  );
}
