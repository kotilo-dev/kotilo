# OpenCode bağlam yüzdesi ve Antigravity CLI desteği

**Durum:** TAMAMLANDI
**Tarih:** 2026-12-08 (son güncelleme: 2026-12-08)
**Etkilenen yer:** `hub/` (OpenCode kullanım kaynağı, bağlam hesabı, yeni Antigravity bağdaştırıcısı ve hook kurucusu), `crates/hook`, `adapters/antigravity/` (yeni), `apps/desktop` (ajan türü ve kimliği), `docs/DECISIONS.md`. SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
İki iş, kullanıcının "kalan maddelere devam" isteğiyle bu dosyada toplandı. Birincisi: OpenCode sekmelerinin şeridinde Bağlam yüzdesi "—" görünüyor; bu düzeltilecek. İkincisi: Gemini CLI'ın yerini Google'ın Antigravity CLI'ı (`agy`) aldı; Kotilo'ya Antigravity için yerleşik bir bağdaştırıcı eklenecek.

### Arka plan
- **Bağlam yüzdesi:** Hub (Kotilo'nun arka plan servisi) bir oturumun bağlam doluluğunu o oturumun en yeni kullanım satırından hesaplıyor (spec §18.4). OpenCode'un kullanım kaynağı ise tek tek çağrıları değil, iki okuma arasındaki büyümeyi yazıyor. Bu yüzden en yeni satır bağlam hakkında bir şey söylemiyor. Ayrıca `big-pickle` modelinin pencere boyutu hub'ın tablosunda yoktu.
- **Antigravity CLI:** Google'ın komut satırı ajanı (`agy`). Bu makinede 1.5.26 sürümü kurulu. Hook'ları `hooks.json` dosyasında tanımlanıyor; dosyada her üst düzey anahtar adlandırılmış bir hook. Kullanıcı düzeyindeki dosya `~/.gemini/config/hooks.json`, CLI ve IDE bu dosyayı ortak kullanıyor (kaynak: CLI'ın kendi değişiklik notu). Olaylar `SessionStart`, `PreToolUse`, `PostToolUse`, `PreInvocation`, `PostInvocation` ve `Stop`. Hook stdin'den camelCase JSON alıyor ve stdout'a JSON yazmak zorunda; yazmazsa hata günlüğe düşüyor ama ajan çalışmaya devam ediyor. Kaynak, kurulu programın içine gömülü "Lifecycle Hooks (`hooks.json`)" belgesi. Çevrimiçi kaynaklar ikincil ve birbiriyle çelişiyor.
- **Bağdaştırıcı:** Kotilo'nun bir ajanı tanımak için kullandığı veri ve kod (PRD §5.4): algılama, yedek alarak hook kurma ve kaldırma, durum eşlemesi, proje eşlemesi, kullanım verisi (ya da açıkça "veri yok"), örnek veriler ve testler.

### Kapsam / Kapsam dışı
**Kapsam:**
- OpenCode: oturumların son yanıtından bağlam okuması ve `big-pickle` için pencere boyutu (D-091).
- Antigravity: bağdaştırıcı tanımı, hub tarafında durum eşlemesi ve hook kurucusu, hook programında stdout yanıtı ve içerik temizliği, masaüstünde ajan türü ve avatar. Ayrıca bir karar kaydı (D-092).

**Kapsam dışı:**
- Antigravity kullanım ve token verisi. Konuşmalar SQLite içinde belgelenmemiş protobuf blob'ları olarak tutuluyor; çözmek tahmin gerektirir. İlk sürümde açıkça "veri yok".
- Antigravity izin kartı. İzin sorusu için bir hook olayı yok; ekrandaki metin canlı testte görüldükten sonra bir ekran kuralıyla eklenecek.
- `PreToolUse` kaydı. Bu olay stdout'ta bir `decision` bekliyor; nötr bir yanıt ajanın normal izin akışını değiştirebilir.

### Plan
- [x] 1. OpenCode bağlamı: `IUsageSource.ReportsContext`, `ScanResult.SessionContexts`, OpenCode okuyucusu, `big-pickle` penceresi, D-091; testler.
- [x] 2. `adapters/antigravity/adapter.json` ve örnek hook verileri.
- [x] 3. Hook programı: Antigravity için stdout'a `{}` yazmak; `lastUserInput`, araç argümanları ve hata metninin temizlenmesi; testler.
- [x] 4. Hub: `AgentIds.Antigravity`, `AntigravityAdapter` (olay ve durum eşlemesi), adlandırılmış hook biçimiyle kurucu, kayıt; testler.
- [x] 5. Masaüstü: ajan türü, avatar harfi ve tanım listesi testleri.
- [x] 6. D-092; derleme ve bütün testler.
- [x] 7. Canlı test: hook kurulumu, `agy` ile şeridin durumu ve projesi, izin sorusunun ekran görüntüsü.

### Riskler ve varsayımlar
- Adlandırılmış hook için Kotilo kendi anahtarını (`kotilo`) kullanıyor. Kullanıcının aynı adla bir hook'u varsa, kurucu yalnızca içindeki Kotilo komutlarına dokunuyor.
- Windows'ta komutlar `cmd /c` ile çalışıyor. Go'nun argüman tırnaklama kuralı nedeniyle Codex'teki tırnaksız biçim (`CmdUnquoted`) kullanılıyor.
- Durum eşlemesi belgeye dayanıyor ve canlı testte doğrulanacak.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Kodlama sürerken dev Kotilo'yu açma | Rust ya da arayüz dosyası değişince uygulama yeniden yükleniyor ve sekmeler kapanıyor | Hayır | |

### Kararlar
- 2026-12-08: Kullanıcı "tek commit at sonra kalan maddelere devam" dedi. Önceki iş `b1cfc30` olarak commit edildi. Kalan maddeler OpenCode bağlam yüzdesi ve Antigravity desteği.
- 2026-12-08: OpenCode bağlamı canlı veriyle doğrulandı. Gerçek veritabanındaki dört oturumda Kotilo'nun hesabı OpenCode'un kenar çubuğuyla birebir tuttu: 23.277, 38.658, 35.868 ve 70.156 token.

- 2026-12-08: Canlı test (kullanıcının ekran görüntüleri). Hook kurulunca Antigravity şeridi doğru projeyi (`todo-dock-cmdpal`), modeli ve "Working" durumunu gösterdi. `agy` bir soru sorup cevap beklerken şerit "Working" kaldı. Hook'larda soru için bir olay olmadığından ekran kuralı eklendi: ekranın en alt 4 satırında `Navigate · enter Select · esc Skip` satırı görününce durum "izin bekliyor" oluyor.
- 2026-12-08: OpenCode bağlamı Kotilo'da %5, OpenCode'da %9 göründü. Hata değil, gecikme: ekran görüntüsü 18:26:34'te alınmış, hub OpenCode veritabanını 30 saniyede bir okuyor ve tam toplamı (68.081 token, son yanıt 17.606 token) 18:26:35'te yazmış.
- 2026-12-08: İkinci canlı test. Antigravity soru kuralı çalıştı: şerit "Needs permission" gösterdi, kart "Answer in terminal" önerdi. OpenCode yine gecikmeli göründü (Kotilo %4, OpenCode %7, ekran görüntüsü turdan 9 saniye sonra). Düzeltme: hub, bir ajanın turu bittiğinde (Stop ya da Done olayı) o ajanın veritabanı okuyucusunu 30 saniyeyi beklemeden hemen çalıştırıyor (`UsageService.RequestPoll`, `AppHost`). Derleme geçti; canlı doğrulama hub yeniden başlatılınca yapılacak.
- 2026-12-08: Kullanıcı ajan listesindeki "kotilo" proje adını ve OpenCode'un "?" avatarını incelememi istedi. Neden: liste satırı hub oturumuna bakmıyordu. Proje sütununda Kotilo çalışma alanının adını gösteriyordu. OpenCode kendi OSC 7501 durumunu yazdığı için sekmesi D-086 "program" kaydı olarak görünüyordu ("?" avatar, küçük harfle "opencode"). Üst şerit bu durumu D-089'da bağlı oturumla çözmüştü; liste çözmemişti. Düzeltme: `AgentsPanel` satırı da bağlı hub oturumunu (`matchSession`) kullanıyor. Ajan adı ve avatarı bu oturumun ajanından, proje bu oturumun projesinden geliyor; oturum yoksa eskisi gibi çalışma alanı adı gösteriliyor. Test: `AgentsPanel.test.tsx` (eski kodda kalıyor, yenide geçiyor).
- 2026-12-08: Üçüncü canlı test. Liste ve şerit doğru projeyi gösterdi, soru kuralı çalıştı. Kalan tek sorun: `agy` açılır açılmaz şerit "kotilo" gösterdi, ilk mesajdan sonra düzeldi. Nedeni: agy, oturumunu (ve `SessionStart` hook'unu) ilk istemle birlikte oluşturuyor; o ana kadar hub oturumu yok ve şerit çalışma alanının adına düşüyordu. Düzeltme: oturum yokken şerit ve liste, sekmenin o anki klasörüne (D-090) bakıyor. Klasör çalışma alanının içindeyse ya da bilinmiyorsa çalışma alanının adı, dışındaysa klasörün adı gösteriliyor (`paneProjectName`). Testleri `paneSession.test.ts` ve `AgentsPanel.test.tsx` içinde.
- 2026-12-08: Son canlı test, kullanıcının ekran görüntüleriyle. `agy` ilk açılışta doğru klasörü (`session-dock-cmdpal`) gösterdi. OpenCode turu bittikten 7 saniye sonra Kotilo %22 gösterdi, OpenCode'un kendi kenar çubuğu da %22 (44.263 token). Ajan listesi iki satırda da doğru avatarı ve projeyi gösterdi. İş tamamlandı.

## B. RAPOR (iş bittikten sonra)
### Sonuç
OpenCode sekmelerinde Bağlam yüzdesi doğru ve tur bitince hemen güncelleniyor. Antigravity CLI (`agy`) yerleşik ajan olarak çalışıyor. Ajan listesi de üst şeritle aynı ajanı ve projeyi gösteriyor. Hepsi canlı olarak doğrulandı (Kararlar bölümündeki son kayıtlar).
### Yapılanlar
- **OpenCode bağlamı (D-091):** Hub, OpenCode oturumlarında bağlamı en yeni büyüme satırından değil, her oturumun son yanıtından okuyor. `big-pickle` modelinin pencere boyutu tabloya eklendi.
- **Antigravity bağdaştırıcısı (D-092):** `adapters/antigravity/adapter.json` dosyası `agy` programını algılıyor ve `agy --conversation <id>` ile oturumu sürdürüyor. Kullanım verisi açıkça "veri yok" olarak işaretli.
- **Hook programı:** Antigravity çıktıyı JSON beklediği için hook programı stdout'a `{}` yazıyor. Kullanıcının yazdığı metin (`lastUserInput`) yalnızca uzunluk olarak, hata metni de yalnızca "hata var" bilgisi olarak hub'a gidiyor. Araç argümanlarından yalnızca komut, klasör, dosya yolu ve adres alanları tutuluyor. Bu, AGENTS.md kural 5'in (diske içerik yazılmaz) gereği.
- **Hub:** `AntigravityAdapter` olayları Kotilo'nun durumlarına çeviriyor. İlk model çağrısı turun başlangıcı, sonraki çağrılar "çalışıyor", `Stop` boşta demek; kullanıcı iptali ve hata ayrı sayılıyor. `AntigravityHooksInstaller` dosyaya `kotilo` adında tek bir adlandırılmış hook ekliyor, önce yedek alıyor ve kullanıcının diğer hook'larına dokunmuyor. Kullanıcı hook'u `enabled: false` ile kapatmışsa Ayarlar bunu belirtiyor.
- **Masaüstü:** Ajan türü, "A" avatarı (koyu ve açık tema renkleri) ve Türkçe/İngilizce adlar eklendi.
- **Belgeler:** D-092 kararı ve README'deki ajan tablosu güncellendi.

### Nasıl doğrulandı
- Hub testleri geçti: 909, 271 ve 114. Bunlara Antigravity örnek verisi üzerinde baştan sona durum yürüyüşü ve kurucunun dört senaryosu dahil (yeni dosya, kullanıcının hook'larını koruma, eski kaydı onarma ve kapalı hook uyarısı, bozuk dosyaya dokunmama).
- Rust tarafında `cargo test --workspace` geçti (hook programının 88 testi dahil) ve `clippy -D warnings` temiz çıktı.
- Arayüz testlerinde 1228 testten biri ilk çalıştırmada kaldı. Test yerleşik ajan sayısının 8 olmasını bekliyordu; Antigravity ile sayı 9 oldu ve beklenti güncellendi. Test tekrar çalıştırıldı ve geçti. Arayüz derlemesi başarılı.
- OpenCode bağlam hesabı daha önce gerçek veritabanıyla karşılaştırıldı: dört oturumun dördünde OpenCode'un kendi gösterdiği sayıyla aynı.
- **Doğrulanmayan:** Antigravity'nin hook'ları gerçekten çağırıp çağırmadığı ve durum eşlemesinin gerçek oturumda doğru çalışıp çalışmadığı. Bu, canlı test gerektiriyor.

### Değişen nesneler / dosyalar
- Yeni: `adapters/antigravity/`, `hub/Hub.Core/Adapters/AntigravityAdapter.cs`, `hub/Hub.Infrastructure/Antigravity/AntigravityHooksInstaller.cs` ve bunların testleri.
- Sonradan eklenenler: `adapters/antigravity/adapter.json` (soru ekran kuralı), `apps/desktop/src-tauri/src/adapters/screen.rs` (testi), `hub/Hub.Service/Hosting/UsageService.cs` ve `AppHost.cs` (tur sonunda hemen okuma), `apps/desktop/src/features/agents/AgentsPanel.tsx` ve testi, `features/workspace/paneSession.ts` ve `AgentPane.tsx` (oturum yokken klasör adı), `permissionKeys.test.ts`, `agentIdentity.test.ts`.
- Değişen: `crates/hook/src/lib.rs`, `hub/Hub.Infrastructure/Hooks/JsonHooksMerger.cs` (adlandırılmış hook biçimi), `BuiltInAdapters.cs`, `AgentHomes.cs`, `IAgentAdapter.cs`, `HookEnvelope.cs`, OpenCode kullanım dosyaları (`OpenCodeUsageSource.cs`, `TranscriptScanner.cs`, `IUsageSource.cs`, `models.default.json`, `AppHost.cs`), masaüstündeki ajan türü/kimlik/renk dosyaları, `docs/DECISIONS.md`, `README.md`.

### Yapılmayanlar ve açık kalanlar
- Antigravity kullanım ve token verisi: konuşmalar belgelenmemiş protobuf blob'ları olarak tutuluyor; çözmek tahmin gerektirir.
- Antigravity komut izni ekranı: soru ekranı için kural eklendi ve çalışıyor, ama `agy` auto modda komut için izin sormadığı için o ekran hiç görülmedi. Farklı görünüyorsa ayrı bir kural gerekecek.
- Kotilo'da Ctrl+Enter ile mesajı hemen gönderme: xterm.js Ctrl+Enter'ı düz Enter olarak gönderiyor. Claude Code'un hangi diziyi kabul ettiği doğrulanmadan çözülmüyor; ayrı bir iş.

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | Commit isteyip istemediğini söyle | Commit yalnızca istek üzerine atılıyor | Düşük | Hayır |
### Sonraki oturum için not
Kod tamam ve testler geçiyor; değişiklikler commit edilmedi. Canlı testte `agy` sekmesinin durumu yanlışsa önce `AntigravityAdapter.Kind` eşlemesine ve hook programının günlüğüne bakılmalı. Ctrl+Enter konusu ayrı bir görev olarak açılabilir.