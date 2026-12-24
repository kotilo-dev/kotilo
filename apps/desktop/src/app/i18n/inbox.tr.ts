/** Turkish `inbox` (same shape as `inbox.en.ts`). */
import { APP_NAME } from "../constants";
import type { inboxEn } from "./inbox.en";

export const inboxTr: typeof inboxEn = {
  counts: (blocked: number, working: number, done: number) => `${blocked} sizi bekliyor · ${working} çalışıyor · ${done} bitti`,
  short: { blocked: "bekliyor", working: "çalışıyor", done: "bitti" },
  listLabel: "Ajan gelen kutusu",
  filter: "Süz",
  filterLabel: "Gelen kutusunu süz",
  noMatch: "Süzgece uyan ajan yok",
  idle: (n: number) => `${n} boşta oturum`,
  show: "Göster",
  hide: "Gizle",
  outside: `${APP_NAME} dışında`,
  outsideAnswer: `${APP_NAME} dışında · kendi terminalinde cevapla`,
  answerInItsTerminal: "Kendi terminalinde cevapla",
  noPreviewOutside: `Önizleme yok: bu oturum ${APP_NAME} dışındaki bir terminalde çalışıyor.`,
  openFile: (path: string) => `Aç: ${path}`,
  commandsRun: (n: number) => `${n} komut çalıştı`,
  review: "İncele",
  reviewHint: "Ajanı zaman akışı ve ilk diff ile aç",
  open: "Aç",
  markSeen: "Görüldü say",
  errors: {
    apiError: "API hatası",
    usageLimit: "kullanım limiti doldu",
    rateLimited: "istek sınırına ulaşıldı",
    overloaded: "servis aşırı yüklü",
    authError: "oturum açma sorunu",
  },
  error: (reason: string | null) => (reason ? `Hata · ${reason}` : "Hatayla durdu"),
  liveSessions: "Canlı oturumlar",
  liveSessionsHint: "Sizi bekleyen oturumlar önce gelir",
};
