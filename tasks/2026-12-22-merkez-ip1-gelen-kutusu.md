# Merkez İP1: ajan gelen kutusu ve Overview birleşimi

**Durum:** TAMAMLANDI
**Tarih:** 2026-12-22 (son güncelleme: 2026-12-24)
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
- [x] 1. Güncel dalda doğrula; farkları "Bulgular" başlığına yaz.
- [x] 2. **Tek liste:** panel ajanları ile hub oturumlarını birleştiren bir seçici yaz; aynı oturum iki kez görünmesin (`matchSession`). Gruplar sırayla: Needs you (izin, soru, hata), Working, Done ve görülmedi, Idle (kapalı gelir). Liste bütün çalışma alanlarını kapsar.
- [x] 3. **Satır içeriği** (mockup ekran 5): avatar, proje, ajan ve dal, süre.
  - İzin bekleyen: komutun tek satırı, risk etiketi, Allow / Deny (İP2'deki ortak bileşen).
  - Soru soran: "soru soruyor" metni ve terminale götüren düğme. Soru metni ve seçenek düğmeleri bu pakette yok; ayrı onay ister (genel plan, "Sonraya bırakılanlar").
  - Hata: hata özeti.
  - Çalışan: son araç ve hedefi (`currentTool`).
  - Biten ve görülmemiş: son çıktının tek satırlık önizlemesi, değişen dosya sayısı, Review.
  - Kotilo dışındaki oturum: düğme yok; "kendi terminalinde cevapla" metni.
  - Boşta olanlar: kapalı grup, sayı ve Show.
- [x] 4. **Önizleme kaynağı:** Kotilo bölmesinde xterm arabelleğinden (Mission control'ün bugünkü yöntemi), bölmesiz oturumda `lastNotification`. Hub'a alan eklenmez; önizleme bellekte kalır, diske ve loglara yazılmaz (kural 5).
- [x] 5. **Başlık ve süzgeç:** panel başlığı "Inbox", altında sayaç satırı (örnek: "3 need you · 1 working · 1 done") ve süzgeç kutusu. Durum çubuğunda da aynı üç sayaç durur (mockup ekran 1).
- [x] 6. **Davranış:** Needs you satırı kapatılamaz. Done satırı açılınca görüldü olur (`unseen`). Satıra tıklamak o ajanın çalışma alanına ve bölmesine götürür; cevap vermek için geçmek gerekmez.
- [x] 7. **Yerleşim:** sol sütunda gelen kutusu üste, Workspaces | Files alta geçer. Oran kullanıcı ayarında kalır; kayıtlı oran varsa korunur.
- [x] 8. **Worktrees:** alttaki panelde üçüncü sekme olur: Workspaces | Files | Worktrees (`PanelTab`'e eklenir).
- [x] 9. **Overview ile Mission control birleşir:** canlı önizleme ızgarası Overview'a taşınır (mockup ekran 4): bekleyen oturumlar önce gelir, kart ortak izin bileşenini kullanır, dış oturumda önizleme ve düğme yoktur. `mission` rotası rayda görünmez ve Overview'a yönlenir; komut paleti girdisi ve tepsi menüsü Overview'u açar.
- [x] 10. **`Alt+numara`:** numaralar sabit kalır (D-067 ilkesi). `Alt+3` Overview'u açar, `Alt+4…9` bugünkü ekranlarını korur. Bunun için kısayol sıradan değil sabit numaradan türetilir. Genel plandaki 2 numaralı karar onaylanmadan bu maddeye başlama.
- [x] 11. **Klavye:** gelen kutusu odaktayken `J` / `K` gezinir, `Enter` izin verir (riskli istekte vermez), `Esc` reddeder. `Ctrl+Shift+A` sıradaki bekleyene gitmeye devam eder.
- [x] 12. Testler (seçici, gruplama, yinelenen oturum, dış oturum, klavye), e2e ekran görüntüleri, İngilizce ve Türkçe metinler, `keybindings.md` (iki dil), `docs/DECISIONS.md`.
- [x] 13. Kullanıcıyla canlı test: iki çalışma alanında iki ajan; birinde izin bekleyen isteği diğer alandayken gelen kutusundan cevapla. Kotilo dışında başlatılan bir oturumun listede düğmesiz göründüğünü kontrol et.

### Bulgular (2026-12-24, commit 69a98bf üzerinde kod okunarak)
- Brief'teki rota, panel, önizleme ve yerleşim varsayımları güncel kodla uyuşuyor.
- Ajan kaydı ile hub oturumunu birleştiren bir fonksiyon zaten var: `features/mascot/mascotLogic.ts`, `mergeEntries` (maskot ve görülmemiş iş sayacı kullanıyor). Ancak `matchSession`'dan farklı eşleştiriyor. Yeni seçici yazılırken üçüncü bir eşleştirme kuralı doğmamalı.
- Mission control'e giden, brief'te sayılmayan yerler: `features/mascot/useMascotBridge.ts` (rota ve `goToSession`) ve `OverviewPage.tsx` içindeki iki düğme. Madde 9 bunları da kapsar.
- İzin satırı (madde 3'ün ilk alt maddesi) İP2'de `PermissionActions` ile yapıldı; burada yeniden yazılmaz.
- İP2 raporu, `Ctrl+Shift+A`'nın yalnızca hub'ın bildiği bekleyişi atlayabildiğini ve bunun İP1'de düzeleceğini söylüyor. Madde 11'e dahil edilir: kısayol yeni birleşik listeyi kullanır.
- Kısayol numarası görünen rotaların sırasından geliyor. Diktenin olmadığı sistemde Ayarlar bugün `Alt+9` alıyor; sabit numarada bu kalkar, `Ctrl+,` kalır.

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
| 1 | Planı onaylamak | Sol sütunun düzeni ve bir rota değişiyor | Evet | Onaylandı, planın tamamı (2026-12-24) |
| 2 | `Alt+numara` sabit mi kalsın, ray sırasına göre mi kaysın? (genel plandaki 2 numaralı karar) | Madde 10'un uygulanışını belirler | Madde 10 için Evet | Sabit kalsın (2026-12-24) |

### Kararlar
- 2026-12-20: Sol sütun gelen kutusudur; izin buradan cevaplanır (kullanıcı: "ajan penceresi" ile kastedilen sol taraftaki ajan listesiydi).
- 2026-12-20: Needs you kapatılamaz; Done satırı açılınca görüldü olur (Orca'dan alınan kural).
- 2026-12-22: Worktrees sol alttaki panelde üçüncü sekme (mockup).
- 2026-12-23: Seçenekli soruların metni ve düğmeleri bu paketten çıkarıldı; kapsamı ayrıca onaylanacak (kullanıcı).
- 2026-12-24: Plan onaylandı. `Alt+numara` sabit kalır: `Alt+3` Overview'u açar, `Alt+4…9` yerinde kalır (kullanıcı).

## B. RAPOR (iş bittikten sonra)
### Sonuç
Ajanlar paneli, bütün ajanları tek listede gösteren gelen kutusu oldu; Mission control sayfası Overview'a taşındı. Otomatik testler ve gerçek Claude Code ve Codex ile canlı test geçti.

### Yapılanlar
- **Tek liste:** `inbox.ts` Kotilo terminallerini ve hub oturumlarını birleştiriyor. Panel, Overview kartları, durum çubuğu sayaçları ve `Ctrl+Shift+A` aynı listeyi okuyor; böylece bir ajan bir yerde "bekliyor", başka yerde "çalışıyor" görünmüyor.
- **Gelen kutusu:** sol sütunun üstünde. Sizi bekleyenler kapatılamıyor, boştakiler kapalı geliyor. Çalışan satır araç ve hedefini, biten satır son yanıttan bir satırı ve değişen dosya sayısını, hatalı satır nedeni gösteriyor. Kotilo dışındaki oturumda düğme yok.
- **Süzgeç ve klavye:** süzgeç kutusu, `J` / `K`, `Enter`, `Esc`. Terminal bütün tuşları aldığı için klavyeyle gelen kutusuna geçmenin yolu yoktu; palete "Gelen kutusuna git" komutu eklendi (planda yoktu).
- **Review düğmesi:** ajanın sekmesini zaman akışıyla açıyor. Dosyayı doğrudan açması İP3'te.
- **Overview:** canlı oturum kartları burada, ortak izin düğmeleriyle. `Alt+3`, palet girdisi, tepsi ve maskot Overview'a gidiyor. Süzgeç ve "Tümünü görüldü say" mockup'ta yoktu, işlev kaybolmasın diye korundu.
- **Kısayollar:** her ekranın numarası sabit.
- **Worktrees:** sol alt panelde üçüncü sekme; satırlar dar sütuna göre yeniden düzenlendi.

### Nasıl doğrulandı
- Tip denetimi ve `npm run build` hatasız.
- Birim testleri: 1277 testin tamamı geçti (canlı testte çıkan düzeltmelerden sonra).
- e2e (sahte IPC ve sahte hub ile): 186 test geçti (düzeltmelerden sonra, parçalar halinde). Tanıtım kaydı testi varsayılan olarak kapalı; ayrıca, canlı test düzeltmelerinden önce çalıştırıldı ve geçti.
- Önizleme metninin IPC çağrılarına, konsola ve yerel depoya gitmediğinin birim testi var (kural 5).
- Overview'da cevaplanan isteğin gelen kutusunda yeniden sorulmadığının ve tek tuş gönderildiğinin e2e testi var.
- Ekran görüntülerine koyu ve açık temada, iki dilde örnek alınarak gözle bakıldı.
- Canlı test: IN-1…IN-10 kullanıcı tarafından denendi, ayrıntılar aşağıda.
- **Doğrulanmayan:** macOS'ta çalıştırılmadı. Tepsideki "+n more" satırı için ayrı bir sonuç bildirilmedi.

### Değişen nesneler / dosyalar
- Yeni (`apps/desktop/src`): `features/agents/inbox.ts`, `useInbox.ts`, `openAgent.ts`, `WaitActions.tsx`, `features/mission/SessionGrid.tsx`, `app/i18n/inbox.en.ts`, `inbox.tr.ts` ve testleri.
- Silinen: `features/mission/MissionControlPage.tsx` (testi `SessionGrid.test.tsx` oldu).
- Değişen: `AgentsPanel.tsx`, `App.tsx`, `routes.ts`, `routeCommands.ts`, `NavRail.tsx`, `StatusBar.tsx`, `AppTray.tsx`, `OverviewPage.tsx`, `WorkspacesPanel.tsx`, `WorktreesPanel.tsx`, `layoutStore.ts`, `useMascotBridge.ts` ve ilgili testler.
- Belgeler: `DECISIONS.md` (D-096), `DESIGN_SYSTEM.md`, `ARCHITECTURE.md`, `docs/manual-tests.md` (IN-1…IN-9), iki dilde kullanım kılavuzu, kısayollar ve sorun giderme.
- Hub, hook, adaptör ve Rust değişmedi.

### Yapılmayanlar ve açık kalanlar
- **Arkada kalan ajan süreci:** Kotilo temiz kapanmadığında bir `claude.exe` çalışmaya devam etti. Nedeni araştırılmadı, ayrı iş olarak önerildi.
- **Dar sol sütun:** 1440 px genişlikte alttaki sekme adları kısalıyor (tam ad ipucunda). Varsayılan sütun genişliği İP5'in konusu.
- **Aynı klasörde birden çok boşta Codex ya da OpenCode sekmesi:** hangi oturumun hangi sekmeye ait olduğu bilinemezse oturum bir de "Kotilo dışında" diye görünür. Eski Mission control'de de böyleydi.
- **Kayıtlı oran:** daha önce sol sütunu olan kullanıcıda gelen kutusu, eski Ajanlar panelinin yüksekliğiyle açılır (bilerek korundu).
- **README ve wiki:** ekran görüntüleri ve "Mission control" metni eski düzeni gösteriyor; yayımlanan sürümle uyumlu kalsın diye sonraki sürümde değişecek.
- **CI, `macos-smoke`:** 69a98bf için üçüncü denemede de GitHub Mac makinesi ayıramadığı için iptal oldu. Sonraki sürümden önce geçmeli.
- **Kapatılan Codex oturumu, yeniden başlatmadan sonra:** bilgi yalnızca bellekte. Kotilo yeniden açılınca, arka plandaki Codex süreci hâlâ çalışıyorsa oturum boştakiler arasında "Outside Kotilo" diye görünebilir. Kalıcı çözüm oturumu hub'da kapatmaktır; ayrı iş.

### Canlı test sonuçları
- 2026-12-24: IN-1, IN-2 ve IN-3 kullanıcı tarafından denendi, üçü de tamam.
- 2026-12-24, bulgu: Kotilo dışındaki oturum bitince satırda "Outside Kotilo" ibaresi yok (`AgentsPanel.tsx`, `InboxRow`). Düzeltildi, birim testi eklendi.
- 2026-12-24: IN-7, IN-8 ve IN-9 tamam (IN-8'deki tepsi satırı "+n more" için ayrı bir sonuç bildirilmedi).
- 2026-12-24, IN-4: Codex'in satırı çıktı, **Review** çıkmadı. Neden: Codex dosyaları kabuk komutuyla yazdı, hook dosya adı bildirmedi (hub kaydında yalnızca bir `Bash` çağrısı var). Düzeltildi: dosya adı yoksa satır "n commands run" ve **Review** gösterir.
- 2026-12-24, IN-5: `Enter` ile izin çalıştı. İzleme kuralına takılan `git push --force --dry-run` için karttan cevap gitmedi (`kotilo.log`), kullanıcı terminalden devam etti. `Enter` bu durumda bilerek kapalı (D-095); kullanıcı `Enter`'a bastığını, fareyle tıklayınca iznin çalıştığını doğruladı: hata değil. `Esc` ile reddetme hub kaydında görünmüyor.
- 2026-12-24, IN-6: Overview'dan verilen izin doğru terminale gitti ve komut çalıştı. Kullanıcı kartı "alakasız başka bir ajan kartı altında" gördü; nedeni bulunamadı, yeniden denemede sorun çıkmadı.
- 2026-12-24, bulgu: izin bekleyen sekme × ile kapatılınca satır kaldı. Neden: Claude'un kapanması yaklaşık 4 saniye sürdü, hub bunu birkaç saniye daha geç fark etti. Düzeltildi: sekme kapanınca satır ve sayaçlar hemen gider (IN-10 eklendi).
- 2026-12-24, bulgu: kapalı sanılan `windows-issues` oturumu listede kaldı. Satır doğru: 14:33'te Kotilo'da açılan `claude.exe` (süreç 2188) hâlâ çalışıyor. Önceki geliştirme penceresi temiz kapanmamış (`previous session ended without clean exit`), süreç arkada kalmış. Kullanıcının onayıyla sonlandırıldı, hub oturumu "Ended" yaptı. Neden ölmediği araştırılmadı; bu adımın kodu değil, ayrı iş.
- 2026-12-24: kullanıcı IN-6'yı, Codex'te **Review**'u, × ile kapatmayı ve `Esc` ile reddetmeyi yeniden denedi; hepsi tamam. Commit ve push onayı verildi.
- 2026-12-24, bulgu: × ile kapatılan Codex sekmesi listede "Outside Kotilo" diye kaldı. Neden: Codex oturumu sekmenin değil, arka plandaki ortak Codex sürecinin altında çalışıyor; süreç yaşadıkça hub oturumu açık sayıyor. Düzeltildi: kapatılan sekmenin oturumu, yeni bir tur başlamadıkça listelenmiyor (`keepClosedPanes`). Birim testi var; kullanıcı canlı denedi, tamam.
- 2026-12-24, bulgu (commit'ten sonra): hiçbir şey sormayan bir Claude oturumu "Needs you" altında göründü. Neden: arka planda komut çalışırken Kotilo yeniden başlatıldı, hub bu bilgiyi yalnızca bellekte tuttuğu için unuttu ve Claude'un 60 saniyelik hatırlatmasını soru saydı. Hub'da düzeltildi (D-097), hub testleri geçti; canlı denenmedi.
- 2026-12-24: deneme dosyaları kullanıcının onayıyla silindi.

### ⚠ Senden beklenenler (şimdi)
Senden beklenen bir şey yok.

### Sonraki oturum için not
Biten satırdaki önizleme garip çıkarsa düzeltme yeri `inbox.ts`, `outputLine`. Sonraki iş paketi İP3; biten turun dosya adlarını gösterirken Codex'in dosyaları komutla yazdığında ad bildirmediğini hesaba kat.
