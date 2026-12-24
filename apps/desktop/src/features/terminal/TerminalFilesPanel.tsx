/**
 * "Files in this terminal" (Ctrl+Shift+O): the existing workspace files the open tab's output
 * mentions, newest first, with a light preview beside the list and the usual file actions
 * (viewer, default app, reveal, copy path). Mounted once in App.tsx; returns `null` while
 * closed. The tab is fixed when the panel opens (`terminalFilesStore`).
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useStrings } from "../../app/strings";
import { pushModalOpen } from "../../app/modalStack";
import { adfsUrl, clipboardWriteText, fsOpenDefault, fsReadText, fsReveal, fsStat } from "../../lib/ipc";
import { displayPath, isOutsideRel, outsidePathOf } from "../../lib/outsidePath";
import { openOutsideFile } from "../viewer/outsideFiles";
import { formatKeybinding, isModPressed } from "../../lib/keys";
import { useTerminalFilesStore } from "../../stores/terminalFilesStore";
import { useTerminalStore } from "../../stores/terminalStore";
import { useToastStore } from "../../stores/toastStore";
import { useViewerStore } from "../../stores/viewerStore";
import { useWorkspaceStore } from "../../stores/workspaceStore";
import { moveIndex, PAGE_STEP } from "../palette/listNav";
import { getRenderer } from "../viewer/getRenderer";
import { MediaView } from "../viewer/renderers/MediaView";
import { absolutePath } from "../workspaces/paths";
import { resolveLinkCached } from "./linkResolve";
import { readBufferTail } from "./terminalRegistry";
import { collectCandidates, resolveTerminalFiles, type TerminalFile } from "./terminalFiles";

/** Larger files are not read for the preview; "Open in viewer" still works. */
const PREVIEW_MAX_BYTES = 1024 * 1024;
const PREVIEW_MAX_LINES = 3000;

function baseName(rel: string): string {
  return rel.slice(rel.lastIndexOf("/") + 1);
}

function parentDir(rel: string): string {
  const i = rel.lastIndexOf("/");
  return i < 0 ? "" : rel.slice(0, i);
}

export function TerminalFilesPanel() {
  const target = useTerminalFilesStore((s) => s.target);
  if (!target) return null;
  // Keyed by tab so a reopen on another tab starts fresh.
  return <TerminalFilesDialog key={`${target.workspaceId}\0${target.tabId}`} workspaceId={target.workspaceId} tabId={target.tabId} />;
}

function TerminalFilesDialog({ workspaceId, tabId }: { workspaceId: string; tabId: string }) {
  const strings = useStrings();
  const t = strings.terminal;
  const close = useTerminalFilesStore((s) => s.close);
  const showToast = useToastStore((s) => s.show);
  const workspace = useWorkspaceStore((s) => s.workspaces.find((w) => w.id === workspaceId));

  const [files, setFiles] = useState<TerminalFile[] | null>(null);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => pushModalOpen(), []);
  useEffect(() => {
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  // The buffer is read once on open; the list is a snapshot of what the tab showed then.
  useEffect(() => {
    let cancelled = false;
    const cwdRel = useTerminalStore.getState().byWorkspace[workspaceId]?.tabs.find((x) => x.id === tabId)?.cwdRel ?? "";
    const candidates = collectCandidates(readBufferTail(tabId, Number.POSITIVE_INFINITY));
    void resolveTerminalFiles(candidates, (c) => resolveLinkCached(workspaceId, cwdRel, c)).then((found) => {
      if (!cancelled) setFiles(found);
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, tabId]);

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (files ?? []).filter((f) => q === "" || f.rel.toLowerCase().includes(q));
  }, [files, filter]);

  useEffect(() => setSelected(0), [filter]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-row-index="${selected}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const current = shown[selected] ?? null;

  const openInViewer = (file: TerminalFile) => {
    close();
    if (isOutsideRel(file.rel)) return void openOutsideFile(workspaceId, outsidePathOf(file.rel), file);
    void useWorkspaceStore.getState().expandAncestors(workspaceId, file.rel);
    useViewerStore.getState().openFile(workspaceId, file.rel, { pinned: true, line: file.line ?? undefined, column: file.column });
  };
  const openInOs = (file: TerminalFile) => {
    void fsOpenDefault(workspaceId, file.rel).catch(() => showToast(strings.toast.genericError));
  };
  const reveal = (file: TerminalFile) => {
    void fsReveal(workspaceId, file.rel).catch(() => showToast(strings.toast.genericError));
  };
  const copy = (text: string) => {
    void clipboardWriteText(text).then(
      () => showToast(t.filesPathCopied),
      () => showToast(strings.toast.genericError),
    );
  };

  function handleKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    const count = shown.length;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((i) => moveIndex(i, count, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((i) => moveIndex(i, count, -1));
    } else if (e.key === "PageDown") {
      e.preventDefault();
      setSelected((i) => moveIndex(i, count, PAGE_STEP));
    } else if (e.key === "PageUp") {
      e.preventDefault();
      setSelected((i) => moveIndex(i, count, -PAGE_STEP));
    } else if (e.key === "Enter" && current) {
      e.preventDefault();
      if (isModPressed(e) && !isOutsideRel(current.rel)) openInOs(current);
      else openInViewer(current);
    }
  }

  // Clicks keep the focus in the filter box, so the arrow keys and Enter keep working.
  const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault();
  const actionClass = "rounded-control border border-border bg-surface-2 px-2 py-0.5 text-label text-text hover:bg-surface-4";

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-scrim pt-16"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.filesTitle}
        className="flex h-[min(560px,calc(100vh-8rem))] w-[960px] max-w-[94vw] flex-col overflow-hidden rounded border border-border bg-surface-1 shadow-lg"
      >
        <div className="flex items-center gap-3 border-b border-border px-3 py-2">
          <span className="shrink-0 text-xs font-semibold text-text">{t.filesTitle}</span>
          <input
            ref={inputRef}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t.filesFilter}
            aria-label={t.filesFilter}
            className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none"
          />
          {files && <span className="shrink-0 text-label text-muted">{t.filesCount(shown.length)}</span>}
        </div>

        <div className="flex min-h-0 flex-1">
          <div ref={listRef} role="listbox" aria-label={t.filesTitle} className="w-[340px] shrink-0 overflow-auto border-r border-border py-1">
            {files === null && <div className="px-3 py-2 text-xs text-muted">{t.filesLoading}</div>}
            {files !== null && files.length === 0 && <div className="px-3 py-2 text-xs text-muted">{t.filesEmpty}</div>}
            {files !== null && files.length > 0 && shown.length === 0 && <div className="px-3 py-2 text-xs text-muted">{t.filesNoMatch}</div>}
            {shown.map((file, i) => (
              <button
                key={file.rel}
                type="button"
                role="option"
                aria-selected={i === selected}
                data-row-index={i}
                onMouseDown={keepFocus}
                onClick={() => setSelected(i)}
                onDoubleClick={() => openInViewer(file)}
                className={`flex w-full flex-col items-start px-3 py-1 text-left ${i === selected ? "bg-surface-4" : "bg-transparent hover:bg-surface-3"}`}
              >
                <span className="w-full truncate text-xs text-text">
                  {baseName(file.rel)}
                  {file.line !== null && <span className="text-muted">:{file.line}</span>}
                </span>
                <span className="w-full truncate text-label text-muted">{parentDir(displayPath(file.rel)) || "/"}</span>
              </button>
            ))}
          </div>

          <div className="flex min-w-0 flex-1 flex-col">
            {current && (
              <>
                <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-1.5">
                  <span className="mr-auto min-w-0 truncate text-label text-muted" title={displayPath(current.rel)}>
                    {displayPath(current.rel)}
                  </span>
                  <button type="button" className={actionClass} onMouseDown={keepFocus} onClick={() => openInViewer(current)}>
                    {t.filesOpenInViewer}
                  </button>
                  {!isOutsideRel(current.rel) && (
                    <>
                      <button type="button" className={actionClass} onMouseDown={keepFocus} onClick={() => openInOs(current)}>
                        {t.filesOpenInOs}
                      </button>
                      <button type="button" className={actionClass} onMouseDown={keepFocus} onClick={() => reveal(current)}>
                        {strings.contextMenu.revealInExplorer}
                      </button>
                    </>
                  )}
                  <button type="button" className={actionClass} onMouseDown={keepFocus} onClick={() => copy(isOutsideRel(current.rel) ? outsidePathOf(current.rel) : workspace ? absolutePath(workspace, current.rel) : current.rel)}>
                    {t.fileCopyPath}
                  </button>
                  {!isOutsideRel(current.rel) && (
                    <button type="button" className={actionClass} onMouseDown={keepFocus} onClick={() => copy(current.rel)}>
                      {t.filesCopyRelative}
                    </button>
                  )}
                </div>
                {/* Selecting a row is not opening the file: nothing outside is read yet (D-098). */}
                {isOutsideRel(current.rel) ? (
                  <div className="p-3 text-xs text-muted">{t.filesOutside}</div>
                ) : (
                  <FilePreview key={current.rel} workspaceId={workspaceId} file={current} />
                )}
              </>
            )}
          </div>
        </div>

        <div className="border-t border-border px-3 py-1 text-label text-muted">{t.filesFooter(formatKeybinding("Mod+Enter"))}</div>
      </div>
    </div>
  );
}

type PreviewState =
  | { kind: "loading" }
  | { kind: "text"; lines: string[]; truncated: boolean }
  | { kind: "message"; text: string };

function FilePreview({ workspaceId, file }: { workspaceId: string; file: TerminalFile }) {
  const strings = useStrings();
  const t = strings.terminal;
  const render = getRenderer(file.rel);
  const isImage = render === "image" || render === "svg";
  const isMedia = render === "audio" || render === "video";
  const [state, setState] = useState<PreviewState>({ kind: "loading" });
  const targetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isImage || isMedia) return;
    if (render === "pdf") {
      setState({ kind: "message", text: t.filesPreviewNone });
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const stat = await fsStat(workspaceId, file.rel);
        if (stat.size > PREVIEW_MAX_BYTES) {
          if (!cancelled) setState({ kind: "message", text: t.filesPreviewTooLarge });
          return;
        }
        const text = (await fsReadText(workspaceId, file.rel)).text;
        const lines = text.split(/\r?\n/);
        if (!cancelled) setState({ kind: "text", lines: lines.slice(0, PREVIEW_MAX_LINES), truncated: lines.length > PREVIEW_MAX_LINES });
      } catch {
        // `binary_file` and read errors alike: nothing to show as text.
        if (!cancelled) setState({ kind: "message", text: t.filesPreviewNone });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, file.rel, render, isImage, isMedia, t]);

  useEffect(() => {
    if (state.kind === "text") targetRef.current?.scrollIntoView({ block: "center" });
  }, [state]);

  if (isImage) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-3">
        <img src={adfsUrl(workspaceId, file.rel)} alt={baseName(file.rel)} className="max-h-full max-w-full object-contain" />
      </div>
    );
  }
  if (render === "audio" || render === "video") {
    return (
      <div className="min-h-0 flex-1">
        <MediaView workspaceId={workspaceId} rel={file.rel} kind={render} />
      </div>
    );
  }
  if (state.kind === "loading") return <div className="p-3 text-xs text-muted">{t.filesLoading}</div>;
  if (state.kind === "message") return <div className="p-3 text-xs text-muted">{state.text}</div>;

  const width = String(state.lines.length).length;
  return (
    <div data-testid="terminal-file-preview" className="min-h-0 flex-1 overflow-auto py-1 font-mono text-xs text-text">
      {state.lines.map((line, i) => {
        const isTarget = file.line === i + 1;
        return (
          <div key={i} ref={isTarget ? targetRef : undefined} className={`flex whitespace-pre ${isTarget ? "bg-accent-soft" : ""}`}>
            <span className="shrink-0 select-none pl-2 pr-3 text-right text-muted" style={{ minWidth: `${width + 3}ch` }}>
              {i + 1}
            </span>
            <span>{line}</span>
          </div>
        );
      })}
      {state.truncated && <div className="px-3 py-1 text-label text-muted">…</div>}
    </div>
  );
}
