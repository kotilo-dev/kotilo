/** D-072: Settings → Agents, the Kotilo Deck connection status. Switched in Settings → Modules (D-099). */
import { useStrings } from "../../app/i18n";
import type { CompanionStatus } from "../../lib/ipc";
import { useCompanionStore } from "../../stores/companionStore";

export function companionStatusText(status: CompanionStatus, t: ReturnType<typeof useStrings>["companion"]["status"]): string {
  switch (status.state) {
    case "connected":
      return t.connected(status.serverVersion);
    case "off":
      return t.off;
    case "rejected":
      return t.rejected;
    case "untrusted":
      return t.untrusted;
    case "tokenError":
      return t.tokenError;
    default:
      return t.notRunning;
  }
}

export function CompanionSettings() {
  const s = useStrings();
  const status = useCompanionStore((st) => st.status);
  const warn = status.state === "rejected" || status.state === "untrusted" || status.state === "tokenError";
  return (
    <div data-companion-settings className="flex max-w-lg flex-col gap-2">
      <span className="text-small text-muted">{s.companion.hint}</span>
      <span data-companion-status={status.state} role="status" className={`text-body ${warn ? "text-blocked-ink" : "text-text-2"}`}>
        {companionStatusText(status, s.companion.status)}
      </span>
    </div>
  );
}
