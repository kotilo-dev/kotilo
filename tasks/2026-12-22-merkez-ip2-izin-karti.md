# Merkez İP2: izin kartı kalkar, ortak izin bileşeni yazılır

**Durum:** TAMAMLANDI
**Tarih:** 2026-12-22 (son güncelleme: 2026-12-23)
**Sıra:** adım 1 / 5. Genel plan: [2026-12-22-merkez-genel-plan.md](2026-12-22-merkez-genel-plan.md)
**Etkilenen yer:** `apps/desktop` (arayüz). Rust tarafı, hub, hook ve adaptörler değişmez. SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Terminalin üstünde yüzen izin kartı kaldırılır. İzin iki yerden cevaplanır: terminalde ajanın kendi sorusundan ve sol sütundaki ajan satırından. Sol sütun kapalıyken bölme başlığındaki durum etiketi tıklanır ve aynı düğmeler küçük bir açılır pencerede gelir.

Bu paket tek başına yayımlanabilir: tam gelen kutusu (İP1) gelmeden önce, mevcut Agents panelindeki izin bekleyen satır aynı düğmeleri alır.

### Arka plan
- `apps/desktop/src/features/workspace/PermissionCard.tsx`: kart terminal kabının içinde `absolute bottom-[22px] left-[22px] right-[22px]` ile yüzüyor. Ajanın kendi sorusunun durduğu alt bölgeyi örtüyor ve aynı soruyu ikinci kez gösteriyor. Aynı dosyada `PermissionResult` balonu ve `FOCUS_GRACE_MS = 400` tuş koruması var.
- `apps/desktop/src/features/workspace/AgentPane.tsx`: kartı ve `PermissionResult`'ı çiziyor, cevabı `answerPermission(paneId, requestKey, decision, keyName, "desktop")` ile gönderiyor; cevaptan hemen sonra kartı `dismissed` durumuyla kapatıyor.
- `apps/desktop/src/stores/permissionAnswerStore.ts`: `answerPermission` ve cevap kaydı (`requestKey`, `by: "desktop" | "deck"`). Kotilo Deck aynı yolu kullanıyor (`features/companion/companionBridge.ts`).
- `apps/desktop/src/features/agents/promptOptions.ts`: `screenPermissionKeys` ajanın ekranda gerçekten sunduğu seçenekleri okuyor. `permissionKeys.ts` adaptörün tuş eşlemesini veriyor. İkisi de değişmez.
- 26 Kasım'da kartı terminalin altına sabitleme denemesi geri alındı: kart açılıp kapandıkça terminal iki üç kez yeniden boyutlanıyordu.
- Bölme durumu zaten gösteriyor: başlık şeridindeki durum etiketi (`AgentHeaderStrip.tsx`, `PaneStatus.tsx`) ve bölme çerçevesinin rengi.

Mockup: `docs/design/mockups/2026-12-merkez/` içinde ekran 1 (kart, ayrıntı, başlık penceresi; tıklanabilir) ve ekran 5 (bütün kart durumları).

### Kapsam / Kapsam dışı
- Kapsam: kartın kaldırılması, ortak izin bileşeni, Agents paneli satırında düğmeler, başlık etiketinde açılır pencere, cevap durumu, soru soran satırdan terminale geçiş, testlerin taşınması.
- Kapsam dışı: gelen kutusunun kendisi (İP1), izin tuş eşlemeleri, hook'tan karar döndürmek, sistem bildiriminde düğme.

### Plan
- [x] 1. Güncel dalda doğrula: yukarıdaki dosyalar ve davranışlar hâlâ geçerli mi? Fark varsa "Bulgular" başlığı açıp yaz.
- [x] 2. **Ortak bileşen:** izin eylemlerini tek bileşende topla (`PermissionActions`, önerilen ad; yeri `features/agents/`). Girdi: bekleyen istek, `screenPermissionKeys` sonucu, risk ve izleme kuralı bilgisi. Çıktı: `answerPermission` çağrısı. Agents satırı, başlık penceresi, sonra İP1'deki gelen kutusu kartı ve Overview kartı aynı bileşeni kullanır.
- [x] 3. **Kartın içeriği** (mockup ekran 1 ve 5): komutun tek satırı, risk ya da izleme kuralı etiketi, Allow ve Deny. Details düğmesi kartın içinde aşağı açılır: tam komut, çalışma dizini, eşleşen izleme kuralı, kalıcı izin seçeneği.
- [x] 4. **Agents paneli satırı:** izin bekleyen satır ortak bileşeni gösterir (`features/agents/AgentsPanel.tsx`).
- [x] 5. **Başlık penceresi:** bölme başlığındaki durum etiketi izin beklerken tıklanabilir olur ve aynı düğmeleri küçük bir açılır pencerede getirir. Pencere yalnızca kullanıcı tıklayınca açılır.
- [x] 6. **Yüzen kartı kaldır:** `PermissionCard`'ın terminal içindeki kullanımı ve `PermissionResult` balonu kalkar. Kart bileşeninden işe yarayan parçalar (risk etiketi, izleme kuralı rozeti, odak koruması) ortak bileşene taşınır.
- [x] 7. **Cevap durumu:** cevaptan sonra satır kısa süre sonucu gösterir: gönderildi; oturum bekleme durumundan çıkınca ya da onay penceresi terminal ekranından kalkınca doğrulandı; pencere 4 saniye sonra hâlâ ekrandaysa "ajan kabul etmedi, terminalde cevapla" ve terminale götüren düğme.
- [x] 8. **Seçenekli sorular:** satır "soru soruyor" der ve terminale götüren düğmeyi gösterir; terminalin üstüne hiçbir şey çıkmaz. Soru metni ve seçenek düğmeleri bu işte yok (2026-12-23 kararı; genel planda "Sonraya bırakılanlar").
- [x] 9. Testler: mevcut izin testlerini yeni yüzeylere taşı; aynı isteğin iki yüzeyden cevaplanması, riskli istekte `Enter`, sol sütun kapalıyken başlık penceresi için yeni testler. e2e ekran görüntülerini yenile.
- [x] 10. İngilizce ve Türkçe metinler, `docs/DECISIONS.md` kaydı, yardım belgeleri.
- [x] 11. Kullanıcıyla canlı test (kural 6: tuş gönderimi yalnızca gerçek ajanla doğrulanır):
  - Claude Code ile izin iste: satırdan Allow, satırdan Deny, başlık penceresinden Allow, terminalden cevap.
  - Aynısını Codex ile dene (soruları numarayla cevaplanıyor, D-093); izleme kuralına takılan bir komutta `Enter`'ın izin vermediğini kontrol et.
  - Kotilo Deck'ten bir izin cevapla.

**Kurallar**
1. Hiçbir izin yüzeyi kendiliğinden terminalin üstüne çıkmaz.
2. İzin gelince sol sütun kendiliğinden açılmaz; bu terminali yeniden boyutlandırır.
3. Odak: satırdaki kart, odak terminalde değilse odağı alır. Odak terminaldeyse terminalde kalır. Bugünkü 400 ms'lik tuş koruması korunur.
4. İzleme kuralına takılan riskli istekte Allow otomatik odaklanmaz ve `Enter` izin vermez; tıklama gerekir. Allow bu durumda ikincil düğme olarak çizilir ve kart nedenini yazar (mockup: "Matched the database write rule. Click to allow; Enter is off.").
5. Kalıcı izin (Always) kartın ayrıntı bölümünde durur ve yalnızca ajan o seçeneği gerçekten sunuyorsa görünür. Bugünkü ekran okuma mantığı (`screenPermissionKeys`) korunur.
6. Aynı istek hangi yüzeyden cevaplanırsa cevaplansın yalnızca bir kez gönderilir (`requestKey` eşleşmesi).

### Kabul kriterleri
- İzin isteği gelip cevaplanırken terminale hiç `pty_resize` gitmez ve terminalin hiçbir bölgesi örtülmez.
- Sol sütun kapalıyken başlık etiketine tıklayıp izin verilebilir.
- Aynı istek satırdan, başlık penceresinden ve Kotilo Deck'ten yalnızca bir kez cevaplanır.
- Riskli istekte `Enter` izin vermez.
- Mevcut izin testleri yeni yüzeylerde geçer; Kotilo Deck onayı çalışmaya devam eder.

### Riskler ve varsayımlar
- Cevap tuş göndererek veriliyor; ajan tuşu yutmazsa satır "kabul edilmedi" durumuna düşmeli. Sürenin kaç saniye olacağı canlı denemeyle belirlenir (öneri: 4 saniye).
- Cursor, Codex ve OpenCode'un soru biçimleri farklı (D-089, D-093). Ortak bileşen bu ayrımı bugünkü `screenPermissionKeys` üzerinden almalı; yeni bir ayrıştırıcı yazılmaz.
- Agents paneli dar (varsayılan sol sütun %22). Düğmeler dar genişlikte alt satıra kayabilmeli; mockup'taki riskli kart bunu gösteriyor.
- Odak kuralı yanlış uygulanırsa kullanıcı terminalde yazarken `Enter` yanlışlıkla izin verebilir. Odak terminaldeyken kart odağı almamalı; bunun testi olmalı.

### Bulgular
2026-12-23'te `main` dalında (`eb2db89`) kod okunarak yazıldı. Planın yazıldığı commit'ten sonra yeni commit yok. Canlı ajanla deneme yapılmadı. İlgili birim testleri değişiklik öncesinde geçiyor (9 dosya, 106 test).

**Doğrulanan varsayımlar**
- Kart terminal kabının içinde, planda yazan konumda yüzüyor; `PermissionResult` balonu ve 400 ms'lik tuş koruması `PermissionCard.tsx` içinde.
- Masaüstü ve Kotilo Deck aynı `answerPermission` yolunu kullanıyor.
- `screenPermissionKeys` "her zaman" seçeneğini ekrandan okuyor. Terminal arabelleği görünmeyen sekmelerde de güncellendiği için (`terminalRegistry.ts`, `getChannel`) sol satır başka çalışma alanındaki ajanın seçeneklerini de okuyabilir.
- Kartı terminalin altına sabitleme denemesi 26 Kasım'da yeniden boyutlanma yüzünden geri alınmış (`2026-11-26-ux-gozden-gecirme.md`, P3-2).

**Planla kod arasındaki farklar**
1. **"Oturum bekleme durumundan çıkınca doğrulandı" kuralı uzun komutlarda yanlış uyarı verir (madde 7).** "İzin verildi" anını bildiren bir olay yok. Hub, `WaitingPermission` durumundan bir sonraki olayla çıkıyor (`SessionStateMachine.cs`; örneğin `PostToolUse`). Claude Code'da bu olay komut bitince gelir; bir dakikalık test komutunda satır 4 saniye sonra haksız yere "ajan kabul etmedi" derdi. Gemini reddedilince hiç olay göndermiyor (`GeminiAdapter.cs`, bilinen eksik). Öneri: onay penceresinin terminal ekranından kalkması da doğrulama sayılsın. Bunun için mevcut `parseDialogOptions` yeter, Rust ve hub değişmez. Uyarı yalnızca pencere süre sonunda hâlâ ekrandaysa çıkar; penceresi okunamayan ajanda (örneğin OpenCode) satır "gönderildi"de kalır ve uyarı vermez.
2. **Tek gönderim koruması ortak yolda yok (kural 6).** `answerPermission` her çağrıda tuş gönderiyor. Bugün korumayı kartın gizlenmesi ve Deck köprüsündeki `reported` listesi sağlıyor. Yüzey sayısı arttığı için denetim `answerPermission` içine taşınmalı. Fonksiyon gönderim hatasını da yutuyor; hata satırda "gönderilemedi" olarak görünmeli.
3. **Seçenekli soruların metni arayüze gelmiyor (madde 8).** Hub, `AskUserQuestion` ve `ExitPlanMode` için yalnızca `WaitingInput` durumunu bildiriyor; soru metni ve seçenekler `SessionDto` içinde yok. Seçenekler ekrandan okunabilir, ama ayrıştırıcı girintili açıklama satırlarını etikete ekliyor ve çoklu seçimi ya da art arda soruları tanımıyor. Depoda gerçek bir soru ekranı örneği de yok. Mockup'taki soru metni ve düğmeler, "hub değişmez" ve "yeni ayrıştırıcı yazılmaz" sınırlarıyla güvenilir biçimde yapılamaz.
4. **Odak kuralı bugünkü davranışın tersi (kural 3).** Bugün kart, odak kendi bölmesinin terminalindeyken odağı alıyor (`PermissionCard.tsx`; `AgentPane.test.tsx` bunu bekliyor). Yeni kuralda terminal odağı korur. Plan birden çok bekleyen satırı tanımlamıyor. Uygulama: odak yalnızca hiçbir yerde değilse en uzun bekleyen satıra gider; mesaj kutusu, düzenleyici ve diğer girişlerden alınmaz.
5. **İzleme kuralına takılan istekte `Enter` bugün izin veriyor (kural 4).** Kart yalnızca rozet gösteriyor. Ayrıca kodda iki ayrı işaret var: izleme kuralı (`watch`) ve komut türünden gelen risk etiketi (`risk`: ağ erişimi, paket kurma, veritabanına yazma, dosya silme, uzak depoya gönderme). Plan "riskli istek" derken hangisini kastettiğini her yerde söylemiyor.
6. **Agents paneli başka bir kaynaktan gruplanıyor (madde 4).** Panel masaüstü izleyicisinin durumuna (`agent.state`), kart ise hub oturumuna bakıyor. Hub izin beklerken satır başka grupta kalabilir, kullanıcı "blocked" grubunu kapatmış olabilir ve `kotilo-cli` yardımcıları ebeveyn satırının altında duruyor. Uygulama: bekleyen isteği `pendingPermissionOf` belirler; isteği olan satır "blocked" grubunda sayılır ve grup kapalıyken de görünür.
7. **Satır bugün bütünüyle bir düğme (`role="button"`, 24 px).** İçine Allow ve Deny konursa iç içe düğme oluşur; satırdaki `Enter` de ajana gitme eylemini çalıştırır. Kart, gezinme satırının altında kardeş öğe olmalı.
8. **Cevaptan sonra odak terminale gidiyor (`AgentPane.decide`).** Satırdan cevap verilince bu yapılmamalı; kullanıcı başka çalışma alanında olabilir.
9. **Ayrıntıdaki çalışma dizini `SessionDto` içinde yok.** Kaynak `agentStore.paneCwds`, yoksa `projectRoot` olur.
10. **`STRICT_SCREEN_KEYS` ve `useScreenOptions` `AgentPane.tsx` içinde.** Her yüzey aynı tuşları görsün diye ortak bileşenin yanına taşınmalı.
11. **"Terminalde cevapla" yolu korunmalı.** Tuşları doğrulanmamış ajanlarda (Droid, Antigravity) tek seçenek bu; ayrıntısız isteklerde de (Cursor) `Enter` ve `Esc` kapalı kalmalı. Mockup bu iki durumu göstermiyor.
12. **Başlık penceresi terminalin üst bölümünü örter (mockup ekran 5).** Kabul ölçütündeki "hiçbir bölge örtülmez" ifadesi, kullanıcının kendi açtığı pencere dışında geçerli sayılacak.
13. **Belgeler zaten eskimiş.** `user-guide.md` ve `keybindings.md` (iki dilde) Codex için `y` yazıyor, doğrusu `1` (D-093); kılavuzun iki dildeki tablosunda Cursor reddi `n`, doğrusu `Esc` (D-089). Madde 10'da düzeltilecek. README'deki izin görseli ve demo kaydı da eski kartı gösteriyor.
14. **Etkilenen e2e dosyaları:** `screens`, `panes`, `watch`, `companion` ve tanıtım kaydı `promo/desktop-video`.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Planı onaylamak | İzin akışının yüzeyi değişiyor; bütün ajanları etkiler | Evet | Onaylandı (2026-12-23) |
| 2 | "Kabul edilmedi" süresi: 4 saniye uygun mu? | Kısa olursa yavaş ajanlarda yanlış uyarı çıkar | Hayır | Evet, 4 saniye |
| 3 | Doğrulama ölçütü: onay penceresinin ekrandan kalkması da "doğrulandı" sayılsın mı? Öneri: evet | Bulgu 1: yalnızca oturum durumuna bakılırsa uzun komutlarda yanlış uyarı çıkar | Madde 7 için Evet | Evet; etkin olmayan çalışma alanında da çalışmalı ve testi olmalı |
| 4 | Seçenekli sorular: bu adımda satır yalnızca "soru soruyor" deyip terminale mi götürsün? Öneri: evet; düğmeler gerçek ekran örnekleri toplanınca İP1'de yapılır | Bulgu 3: soru metni ve seçenekler arayüze gelmiyor | Madde 8 için Evet | Evet; düğmeler İP1'e değil, ayrı onay isteyen maddeye bırakıldı |
| 5 | `Enter` yalnızca izleme kuralına takılan istekte mi kapansın, risk etiketi taşıyan her istekte mi? Öneri: yalnızca izleme kuralında | Bulgu 5: risk etiketi paket kurma ve ağ erişimi gibi sık komutlarda da çıkıyor | Kural 4 için Evet | Yalnızca izleme kuralında; risk etiketi görsel kalır |

### Kararlar
- 2026-12-20: Terminalin üstünde ya da altında izin yüzeyi yok. Altta bir bağlam satırı da yok; ajan penceresinde ve terminalde zaten soru var (kullanıcı).
- 2026-12-20: Sol sütun kapalıyken yol, başlık etiketine tıklayınca açılan pencere (kullanıcı, seçenek A).
- 2026-12-23: Kullanıcı planı ve önerileri onayladı; dört ek istedi. (1) "Doğrulandı" sinyali etkin olmayan çalışma alanındaki bölmede de çalışmalı, testi yazılmalı; çalışmazsa satır "gönderildi"de kalmalı. (2) Çift cevap denetimi Kotilo Deck yolunu da kapsamalı, testi yazılmalı. (3) Soru düğmeleri ayrı madde olarak "Sonraya bırakılanlar" listesine girmeli. (4) `Enter` yalnızca izleme kuralında kapanmalı; gerekçesi `docs/DECISIONS.md` içine yazılmalı.
- 2026-12-23: Bulgulardaki 14 farktan yalnızca 3 numaralı olan (soru metni) arayüz dışına taşıyor: hub, büyük olasılıkla hook da değişmeli. Bu iş o yüzden kapsam dışı. Kalan 13 fark yalnızca arayüzde ve belgelerde.

## B. RAPOR (iş bittikten sonra)
### Sonuç
Terminalin üstündeki izin kartı kalktı. İzin artık Ajanlar panelindeki satırdan ya da başlıktaki durum etiketinden açılan pencereden cevaplanıyor ve satır cevabın sonucunu izliyor. Kod, testler ve belgeler hazır; gerçek ajanlarla canlı test (madde 11) 2026-12-23'te kullanıcıyla yapıldı ve bulunan bir hata düzeltildi.

### Yapılanlar
- **Ortak bileşen:** `PermissionActions` hem panel satırında hem başlık penceresinde kullanılıyor. Details tam komutu, çalışma dizinini, izleme kuralını ve ajan sunuyorsa kalıcı izni gösteriyor.
- **Panel:** bütün çalışma alanlarındaki bekleyen ajanlar "Waiting" bölümünde; bölüm kapalıyken de görünüyorlar. Soru soran satır yalnızca terminale götürüyor.
- **Başlık penceresi:** yalnızca tıklayınca açılıyor. `Esc` ve dışarı tıklama cevap göndermeden kapatıyor.
- **Cevap durumu:** gönderildi, doğrulandı, kabul edilmedi ya da gönderilemedi. Doğrulama hub'ın bekleme durumundan çıkmasıyla ya da onay penceresinin ekrandan kalkmasıyla oluyor (D-094).
- **Tek cevap:** denetim `answerPermission` içinde; Kotilo Deck de aynı denetimden geçiyor. Aynı soru başka bir anahtarla yeniden görünse de ikinci tuş gitmiyor.
- **`Enter`:** yalnızca izleme kuralında kapalı; gerekçesi D-095'te.
- **Uygulama sırasında bulunan ve düzeltilen sorun:** gizlenen sol sütun sıfır genişlikte açık kalıyor. İçindeki kart görünmeden odak alıp `Enter` ile izin verebilirdi. Sütun gizliyken kart artık hiç çizilmiyor; testi var.

### Nasıl doğrulandı
- Tip denetimi ve `npm run build` hatasız.
- Birim testleri: 133 dosyada 1257 testin tamamı geçti. Daha önce e2e ile aynı anda yapılan çalıştırmada 4 test düşmüştü. Üçü yük altında zaman aşımıydı; biri yeni testin gerçek saate bağlı olmasıydı ve düzeltildi.
- e2e (sahte IPC ve sahte hub ile): 191 testin tamamı geçti (7'si yeni `permission.spec.ts`), tanıtım kaydı testi de geçti. Belge testlerinde Monaco'nun "TextModel got disposed" konsol hatası görünüyor; testleri düşürmüyor, bu işle ilgisi görünmüyor ama değişiklikten önce de çıkıp çıkmadığına bakılmadı.
- **Etkin olmayan çalışma alanı (1. ek):** çalışıyor. Birim testi hiç açılmamış gerçek bir xterm arabelleğiyle, e2e testi iki çalışma alanıyla geçti.
- **Deck yolu (2. ek):** önce masaüstü, önce Deck, iki kez Deck ve farklı anahtar durumlarının dördünde de tek tuş gönderildi.
- `pty_resize`: istek görünürken, cevaplanırken ve başlık penceresi açılırken hiç gönderilmedi; terminalin konumu ve boyutu değişmedi.
- Ekran görüntüleri açık ve koyu temada üretildi; dördüne gözle bakıldı (satır ayrıntısı, izleme kuralı, kabul edilmeyen cevap, başlık penceresi).
- **Canlı test (2026-12-23, kullanıcıyla birlikte, tamamlandı): PA-1…PA-9 geçti.**
  - PA-1: ana akış çalıştı (izin panelden verildi, komut çalıştı, terminalin üstü örtülmedi).
  - PA-2: geçti (uzun komutta panelden izin; kullanıcı beyanı).
  - PA-3: geçti (panelden ret; kullanıcı beyanı, klasör oluşmadı).
  - PA-4: geçti (sol sütun gizliyken başlık penceresi; kullanıcı beyanı).
  - PA-6: geçti (Codex 0.177.4 ile izin ve ret; kullanıcı beyanı, reddedilen klasör oluşmadı).
  - PA-7: geçti (zorla gönderme kuralında `Enter` izin vermedi, tıklama verdi; kullanıcı beyanı).
  - PA-8: geçti (başka çalışma alanındayken panelden cevap; ayrıca terminalden cevap sonrası kart gizli sekmede de kapandı; kullanıcı beyanı).
  - PA-9: geçti (Deck'ten izin; terminalden cevap sonrası istek Deck'ten de kalktı; kullanıcı beyanı).
- **Düzeltmeden sonra otomatik testler:** 1261 birim testi ve 185 e2e testi geçti; tanıtım kaydı testi atlandı (bu çalıştırmada kapalı). Monaco'nun "TextModel got disposed" konsol hatası yine göründü, testleri düşürmedi.
  - PA-5: **hata bulundu.** İzin terminalde verilince paneldeki kart komut bitene kadar açık kaldı. Neden: yalnızca Kotilo'dan gönderilen cevaplar izleniyordu. Düzeltme: `answerWatch.ts` içindeki `installDialogWatch`, sorunun ekrandan kalktığını görünce isteği bütün yüzeylerde kapatıyor (D-094, madde 7). Birim ve e2e testleri eklendi. Düzeltmeden sonra canlı yinelemede geçti (kullanıcı beyanı).
  - Terminalde yazarken izin gelince odak terminalde kaldı (beklenen davranış).
- **Doğrulanmayan:** Claude Code ve Codex dışındaki ajanlar. Sorusu ekrandan okunamayan ajanlarda (OpenCode) terminalde cevaplanan kart, hub'ın sonraki olayına kadar açık kalır.

### Değişen nesneler / dosyalar
- Yeni (`apps/desktop/src`): `features/agents/PermissionActions.tsx`, `paneRequest.ts`, `answerWatch.ts`, `features/workspace/PermissionPopover.tsx`; testleri ve `e2e/permission.spec.ts`.
- Değişen: `AgentsPanel.tsx`, `agentLogic.ts`, `AgentPane.tsx`, `AgentHeaderStrip.tsx`, `PaneStatus.tsx`, `permissionAnswerStore.ts`, `companionBridge.ts`, `companionSnapshot.ts`, `App.tsx`, iki dil dosyası, ilgili testler.
- Silinen: `PermissionCard.tsx` ve testi.
- Belgeler: `DECISIONS.md` (D-094, D-095), `DESIGN_SYSTEM.md`, `ARCHITECTURE.md`, `docs/manual-tests.md` (PA-1…PA-9), iki dilde kullanım kılavuzu ve kısayollar. Codex ve Cursor için eskimiş tuşlar düzeltildi.
- Hub, hook, adaptör ve Rust değişmedi.

### Yapılmayanlar ve açık kalanlar
- **Diğer göstergeler gecikebilir:** tepsi, maskot, durum çubuğu, hatırlatmalar ve Deck'teki ajan durumu hub'ı izliyor. İzin verilen uzun bir komut bitene kadar "bekliyor" diyebilirler; düzeltmek hub değişikliği ister.
- **`Ctrl+Shift+A`** masaüstü izleyicisinin durumuna bakıyor; yalnızca hub'ın bildiği bir bekleyişi atlayabilir. İP1'de birleşecek.
- **Aynı anda gelen iki izin sorusu** aynı anahtarı paylaşırsa ikincisi "kabul edilmedi, terminale git" durumuna düşebilir. Yanlış tuş gönderilmez.
- **Gönderilemeyen Deck cevabı** Deck'e "çözüldü" olarak bildirilmiş olur; masaüstünden yeniden cevaplanabilir.
- **README görseli ve demo kaydı** eski kartı gösteriyor. Kayıt müzik dosyası ve yayın kararı istediği için yenilenmedi.
- **Soru düğmeleri** genel plandaki "Sonraya bırakılanlar" listesinde.

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | README görseli ve demo kaydı ne zaman yenilensin? | Eski kartı gösteriyorlar | Sürümden önce | Hayır |

### Sonraki oturum için not
Canlı test bitti; sıradaki iş İP1 ([dosya](2026-12-22-merkez-ip1-gelen-kutusu.md)). İP1, `PermissionActions`, `paneRequest` ve `answerWatch`'ı olduğu gibi kullanmalı. Terminalde cevaplanan istekler `permissionAnswerStore` içindeki `gone` listesinde durur; yeni yüzeyler bu listeyi `paneRequest`'e vermeli. "Kabul edilmedi" süresi `answerWatch.ts` içinde `ACCEPT_TIMEOUT_MS`. `tasks/2026-12-15-surum-0-14-0.md` ve `tasks/2026-12-14-kisisel-pc-tasinma.md` bu işten önce de commit edilmemişti.
