import { agentIdentity } from "../../app/agentIdentity";
import { agentDisplayName, agentRecordName } from "../../app/ui/agents";
import type { Agent } from "../../lib/ipc";
import type { SessionDto } from "../../lib/hubTypes";
import { useAgentStore } from "../../stores/agentStore";
import { useHubStore } from "../../stores/hubStore";
import { matchSession } from "../workspace/paneSession";
import { useDefinitionsStore } from "../../stores/definitionsStore";
import { useTerminalStore, type TerminalTab } from "../../stores/terminalStore";

export interface TabLabel {
  /** Plain-text title: "C Claude Code" for an agent tab, the tab's own title otherwise. */
  text: string;
  /** The title without the agent letter (what follows the avatar in the tab strip). */
  name: string;
  /** Avatar key (adapter id or pane kind) when an agent runs in the tab and the title was not edited. */
  agent: string | null;
}

type LabelTab = Pick<TerminalTab, "title" | "titleEdited" | "agentCommand">;

/**
 * Pure part of {@link useTabLabels}: a user-edited title always wins; plain shells keep theirs. An agent
 * tab shows its avatar plus the live (OSC) title when that is more than the shell/profile default, else the
 * agent's display name.
 */
export function tabLabelFor(tab: LabelTab, agent: string | null, agentName: string, defaultTitles: readonly string[]): TabLabel {
  if (tab.titleEdited || !agent) return { text: tab.title, name: tab.title, agent: null };
  const live = tab.title.trim();
  const isDefault = live === "" || live === tab.agentCommand || defaultTitles.some((d) => d.toLowerCase() === live.toLowerCase());
  const name = isDefault ? agentName : live;
  return { text: `${agentIdentity(agent).letter} ${name}`, name, agent };
}

/** Appends " 2", " 3" (in tab order) to agent labels that would otherwise read the same. Shells are left alone. */
export function dedupeTabLabels(labels: readonly TabLabel[]): TabLabel[] {
  const seen = new Map<string, number>();
  return labels.map((l) => {
    if (!l.agent) return l;
    const n = (seen.get(l.text) ?? 0) + 1;
    seen.set(l.text, n);
    return n === 1 ? l : { ...l, text: `${l.text} ${n}`, name: `${l.name} ${n}` };
  });
}

/**
 * The agent a tab shows: the hub session bound to its pane names it, as in the pane header, so a
 * pane whose record is the agent's own OSC 7501 status shows that agent, not "?" (D-089).
 */
export function tabAgentId(agent: Agent | undefined, session: SessionDto | null): string | null {
  if (session && session.agent !== "program") return session.agent;
  return agent ? (agent.adapterId ?? agent.kind) : null;
}

/** One label per tab of a strip, de-duplicated across the strip. */
export function useTabLabels(tabs: readonly TerminalTab[]): TabLabel[] {
  const agents = useAgentStore((s) => s.agents);
  const sessions = useHubStore((s) => s.sessions);
  const definitions = useDefinitionsStore((s) => s.definitions);
  const profiles = useTerminalStore((s) => s.profiles);
  const defaults = profiles.map((p) => p.name);
  return dedupeTabLabels(
    tabs.map((tab) => {
      const paneId = tab.status === "running" ? tab.paneId : null;
      const a = paneId ? agents.find((x) => x.paneId === paneId) : undefined;
      const id = tabAgentId(a, a && paneId ? matchSession(sessions, paneId, a) : null);
      return tabLabelFor(tab, id, a && id === "program" ? agentRecordName(a, definitions) : id ? agentDisplayName(id, definitions) : "", defaults);
    }),
  );
}

/** The label of a single tab (no strip-wide de-duplication), e.g. for a split header. */
export function useTabLabel(tab: TerminalTab): TabLabel {
  return useTabLabels([tab])[0]!;
}
