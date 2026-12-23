# Merkez İP1: ajan gelen kutusu ve Overview birleşimi

**Durum:** BAŞLAMADI
**Tarih:** 2026-12-22 (son güncelleme: 2026-12-22)
**Sıra:** adım 2 / 5 (ön koşul: İP2). Genel plan: [2026-12-22-merkez-genel-plan.md](2026-12-22-merkez-genel-plan.md)
**Etkilenen yer:** `apps/desktop` (arayüz). Hub API'sine yeni alan eklenmez. SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Sol sütundaki Agents paneli, bütün ajanları tek listede gösteren ve satırından cevap verilebilen bir gelen kutusuna dönüşür. Kotilo dışında başlayan oturumlar da listeye girer. Mission control sayfası kalkar; canlı oturum ızgarası Overview'a taşınır.

### Arka plan
- `apps/desktop/src/features/agents/AgentsPanel.tsx` yalnızca Kotilo terminallerindeki ajanları listeliyor (`agentStore`), duruma göre gruplu (`agentLogic.ts`, `groupAgents`). Satırda eylem yok. Kapalı gruplar `layout.collapsedAgentGroups` içinde tutuluyor.
- Kotilo dışında başlayan oturumlar yalnızca Mission control sayfasında görünüyor (`features/mission/MissionControlPage.tsx`, `missionLogic.ts`). Kart bilinçli olarak Allow / Deny sunmuyor ("answer path lives in the agent's own pane").
- Mission control önizlemesi Kotilo bölmelerinde xterm arabelleğinin son beş dolu satırını okuyor (`lastNonBlankLines`); bölmesi olmayan oturumda `fallbackLines` (izin, `lastNotification`, `currentTool`) kullanıyor.
- Aynı oturumun bölme kaydı ile hub kaydını eşleştiren fonksiyon var: `features/workspace/paneSession.ts`, `matchSession`.
- Görülmemiş iş: `SessionDto.unseen` ve `features/agents/unseenWork.ts` (`sessionsToMarkSeen`).
- Sol sütunda Workspaces | Files üstte, Agents altta: `stores/layoutStore.ts`, `leftSplitSizes: { workspaces: 55, agents: 45 }`. Üst panelin sekmeleri `stores/workspacePanelStore.ts` içinde (`PanelTab = "files" | "workspaces"`).
- Worktrees paneli (`features/worktrees/WorktreesPanel.tsx`) bugün Mission control sayfasında duruyor.
- Rotalar ve `Alt+1…9`: `app/routes.ts`. Kısayol, görünen rotanın sırasından türetiliyor (`routeShortcut(index)`). Tepsi menüsü `mission` rotasına gidiyor ve `goToSession`'ı Mission control dosyasından alıyor (`app/AppTray.tsx`).
- `Ctrl+Shift+A` sıradaki bekleyen ajana gidiyor (`app/App.tsx`, `agents.nextBlocked`).

Mockup: ekran 1 (çalışma ekranı; tıklanabilir), ekran 4 (Overview), ekran 5 (bütün satır türleri, sol sütun kapalıyken pencere, klavye).

### Kapsam / Kapsam dışı
- Kapsam: tek liste, satır türleri, süzgeç, klavye, sol sütun yerleşimi, Worktrees sekmesi, Overview ile Mission control birleşimi.
- Kapsam dışı: sistem bildiriminde Allow / Deny (ayrı pencere gerektirir); Done satırındaki dosya adları ve Review'ın dosyayı açması (İP3); Done satırında görsel küçük resmi (onaylanmadı).

### Plan
- [ ] 1. Güncel dalda doğrula; farkları "Bulgular" başlığına yaz.
- [ ] 2. **Tek liste:** panel ajanları ile hub oturumlarını birleştiren bir seçici yaz; aynı oturum iki kez görünmesin (`matchSession`). Gruplar sırayla: Needs you (izin, soru, hata), Working, Done ve görülmedi, Idle (kapalı gelir). Liste bütün çalışma alanlarını kapsar.
- [ ] 3. **Satır içeriği** (mockup ekran 5): avatar, proje, ajan ve dal, süre.
  - İzin bekleyen: komutun tek satırı, risk etiketi, Allow / Deny (İP2'deki ortak bileşen).
  - Soru soran: "soru soruyor" metni ve terminale götüren düğme. Soru metni ve seçenek düğmeleri bu pakette yok; ayrı onay ister (genel plan, "Sonraya bırakılanlar").
  - Hata: hata özeti.
  - Çalışan: son araç ve hedefi (`currentTool`).
  - Biten ve görülmemiş: son çıktının tek satırlık önizlemesi, değişen dosya sayısı, Review.
  - Kotilo dışındaki oturum: düğme yok; "kendi terminalinde cevapla" metni.
  - Boşta olanlar: kapalı grup, sayı ve Show.
- [ ] 4. **Önizleme kaynağı:** Kotilo bölmesinde xterm arabelleğinden (Mission control'ün bugünkü yöntemi), bölmesiz oturumda `lastNotification`. Hub'a alan eklenmez; önizleme bellekte kalır, diske ve loglara yazılmaz (kural 5).
- [ ] 5. **Başlık ve süzgeç:** panel başlığı "Inbox", altında sayaç satırı (örnek: "3 need you · 1 working · 1 done") ve süzgeç kutusu. Durum çubuğunda da aynı üç sayaç durur (mockup ekran 1).
- [ ] 6. **Davranış:** Needs you satırı kapatılamaz. Done satırı açılınca görüldü olur (`unseen`). Satıra tıklamak o ajanın çalışma alanına ve bölmesine götürür; cevap vermek için geçmek gerekmez.
- [ ] 7. **Yerleşim:** sol sütunda gelen kutusu üste, Workspaces | Files alta geçer. Oran kullanıcı ayarında kalır; kayıtlı oran varsa korunur.
- [ ] 8. **Worktrees:** alttaki panelde üçüncü sekme olur: Workspaces | Files | Worktrees (`PanelTab`'e eklenir).
- [ ] 9. **Overview ile Mission control birleşir:** canlı önizleme ızgarası Overview'a taşınır (mockup ekran 4): bekleyen oturumlar önce gelir, kart ortak izin bileşenini kullanır, dış oturumda önizleme ve düğme yoktur. `mission` rotası rayda görünmez ve Overview'a yönlenir; komut paleti girdisi ve tepsi menüsü Overview'u açar.
- [ ] 10. **`Alt+numara`:** numaralar sabit kalır (D-067 ilkesi). `Alt+3` Overview'u açar, `Alt+4…9` bugünkü ekranlarını korur. Bunun için kısayol sıradan değil sabit numaradan türetilir. Genel plandaki 2 numaralı karar onaylanmadan bu maddeye başlama.
- [ ] 11. **Klavye:** gelen kutusu odaktayken `J` / `K` gezinir, `Enter` izin verir (riskli istekte vermez), `Esc` reddeder. `Ctrl+Shift+A` sıradaki bekleyene gitmeye devam eder.
- [ ] 12. Testler (seçici, gruplama, yinelenen oturum, dış oturum, klavye), e2e ekran görüntüleri, İngilizce ve Türkçe metinler, `keybindings.md` (iki dil), `docs/DECISIONS.md`.
- [ ] 13. Kullanıcıyla canlı test: iki çalışma alanında iki ajan; birinde izin bekleyen isteği diğer alandayken gelen kutusundan cevapla. Kotilo dışında başlatılan bir oturumun listede düğmesiz göründüğünü kontrol et.

### Kabul kriterleri
- Başka çalışma alanında izin bekleyen bir ajana, o alana geçmeden gelen kutusundan cevap verilir.
- Aynı istek iki yüzeyden cevaplanırsa ikinci cevap gönderilmez (`requestKey` eşleşmesi).
- Dış oturum listede görünür, cevap düğmesi taşımaz.
- Mission control'e giden eski kısayol (`Alt+3`), komut paleti girdisi ve tepsi menüsü Overview'u açar.
- Önizleme metni veritabanına ve loglara yazılmaz; bunun testi vardır.

### Riskler ve varsayımlar
- Liste bütün çalışma alanlarını kapsadığı için önizleme, etkin olmayan çalışma alanlarının terminal arabelleğini de okumalı. Arabellek bellekte değilse o satır önizlemesiz gösterilir; bunun için terminal yeniden bağlanmaz.
- Mission control'ün önizleme döngüsü (tile başına tick) çok sayıda satırda pahalı olabilir. Gelen kutusunda yalnızca görünen satırlar güncellenir.
- Sol sütunda gelen kutusu üste geçince dosya ağacının yüksekliği azalır. Oran ayarlanabilir kalmalı.
- `Alt+numara` sabitlenince İP4'te kapatılan modülün numarası boş kalır (örnek: Görevler kapalıysa `Alt+7` hiçbir şey yapmaz).

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Planı onaylamak | Sol sütunun düzeni ve bir rota değişiyor | Evet | |
| 2 | `Alt+numara` sabit mi kalsın, ray sırasına göre mi kaysın? (genel plandaki 2 numaralı karar) | Madde 10'un uygulanışını belirler | Madde 10 için Evet | |

### Kararlar
- 2026-12-20: Sol sütun gelen kutusudur; izin buradan cevaplanır (kullanıcı: "ajan penceresi" ile kastedilen sol taraftaki ajan listesiydi).
- 2026-12-20: Needs you kapatılamaz; Done satırı açılınca görüldü olur (Orca'dan alınan kural).
- 2026-12-22: Worktrees sol alttaki panelde üçüncü sekme (mockup).
- 2026-12-23: Seçenekli soruların metni ve düğmeleri bu paketten çıkarıldı; kapsamı ayrıca onaylanacak (kullanıcı).

## B. RAPOR (iş bittikten sonra)
### Sonuç

### Yapılanlar

### Nasıl doğrulandı

### Değişen nesneler / dosyalar

### Yapılmayanlar ve açık kalanlar

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|

### Sonraki oturum için not
