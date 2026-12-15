/**
 * Audio/video renderer: the web view's own `<audio>`/`<video controls>` on the `adfs` URL (which
 * answers `Range` requests, needed for seeking and for WKWebView to play video at all). Which
 * codecs play depends on the OS web view, so a load error shows "can't play here" with the
 * "Open with default app" button instead of a dead player. Also used by the terminal's file list.
 */
import { useState } from "react";
import { useStrings } from "../../../app/strings";
import { adfsUrl, fsOpenDefault } from "../../../lib/ipc";
import { useToastStore } from "../../../stores/toastStore";

export function MediaView({ workspaceId, rel, kind }: { workspaceId: string; rel: string; kind: "audio" | "video" }) {
  const strings = useStrings();
  const showToast = useToastStore((s) => s.show);
  const [failed, setFailed] = useState(false);
  const src = adfsUrl(workspaceId, rel);

  if (failed) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-xs text-muted">
        <div>{strings.viewer.media.cantPlay}</div>
        <button
          type="button"
          onClick={() => {
            void fsOpenDefault(workspaceId, rel).catch(() => showToast(strings.toast.genericError));
          }}
          className="rounded border border-border px-2 py-1 text-text"
        >
          {strings.viewer.unsupported.openWithDefault}
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 items-center justify-center p-3">
      {kind === "video" ? (
        <video data-testid="media-player" src={src} controls preload="metadata" onError={() => setFailed(true)} className="max-h-full max-w-full" />
      ) : (
        <audio data-testid="media-player" src={src} controls preload="metadata" onError={() => setFailed(true)} className="w-full max-w-xl" />
      )}
    </div>
  );
}
