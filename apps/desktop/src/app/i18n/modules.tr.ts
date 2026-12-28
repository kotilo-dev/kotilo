import { APP_NAME } from "../constants";
import type { modulesEn } from "./modules.en";

export const modulesTr: typeof modulesEn = {
  intro: `${APP_NAME} uygulamasının çekirdeği ajanlar, izinler ve dosyalardır. Buradaki her şey isteğe bağlıdır: kapalı modülün sayfası, kısayolu ve arka plan işi olmaz.`,
  note: "Modülü kapatmak verisini silmez. Mevcut kurulumlarda kullanılan modüller açık kalır.",
  on: "Açık",
  off: "Kapalı",
  options: "Seçenekler",
  optionsOf: (name) => `Seçenekler: ${name}`,
  names: {
    tasks: "Kişisel görevler",
    dictation: "Dikte",
    docs: "Doküman denetimi",
    assistant: "Asistan",
    mascot: "Maskot",
    deck: "Kotilo Deck ve Pomodoro",
  },
  descriptions: {
    tasks: "Öncelikli ve son tarihli bir görev listesi.",
    dictation: "Mesaj kutusunda ya da herhangi bir uygulamada yazmak yerine konuşun.",
    docs: "Koddan geri kalmış dokümanları işaretler.",
    assistant: "Kısa sorular için küçük, genel bir sohbet penceresi.",
    mascot: "Ajanların durumuna tepki veren masaüstü salyangozu.",
    deck: "Deck yardımcı uygulamasına bağlanır ve odak sayacını gösterir.",
  },
  adds: {
    tasks: "Görevler sayfasını ekler",
    dictation: "Dikte sayfasını ekler",
    docs: "Dosya ağacı işaretleri ve Dokümanlar sekmesi",
    assistant: "Ayrı pencere",
    mascot: "Ayrı pencere",
    deck: "Kotilo Deck'i kurduysanız açın",
  },
  getDeck: "Kotilo Deck'i edinin",
  summary: {
    title: "Bu modüllerle gezinme",
    core: "Çekirdek",
    module: "Modül",
    shortcuts: "Genel kısayollar:",
    noShortcuts: "yok",
  },
};
