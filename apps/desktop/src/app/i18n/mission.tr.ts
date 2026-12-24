/** Turkish `mission` (same shape as `mission.en.ts`). */
import type { missionEn } from "./mission.en";

export const missionTr: typeof missionEn = {
  summary: (total: number, attention: number, working: number, done: number) =>
    `${total} ajan · ${attention} sizi bekliyor · ${working} çalışıyor · ${done} bitti`,
  filterLabel: "Gösterilen oturumlar",
  filters: { all: "Tümü", blocked: "Sizi bekliyor", working: "Çalışıyor", done: "Bitti" },
  noSessions: "Henüz ajan oturumu yok",
  noSessionsBody: "Bir terminalde ajan başlatın. Entegrasyonu kurulduğunda oturumlar burada görünür (Ayarlar).",
  noMatch: "Bu grupta şu an oturum yok",
  noOutput: "Henüz çıktı yok",
  permission: (tool: string | null) => `İzin istiyor${tool ? `: ${tool}` : ""}`,
  tool: (tool: string) => `Çalıştırıyor: ${tool}`,
  context: (percent: string) => `bağlam ${percent}`,
  subagents: (n: number) => `${n} alt ajan`,
  tokens: (count: string) => `${count} token`,
  markAllSeen: "Tümünü görüldü say",
  markSeen: "Görüldü say",
};
