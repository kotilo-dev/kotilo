# Programların kendi durumunu bildirmesi (OSC 7501) ve yardımcı ajanlar (kotilo-cli)

**Durum:** TAMAMLANDI (kod ve otomatik testler; gerçek uygulamada manuel test bekliyor)
**Tarih:** 2026-12-06 (son güncelleme: 2026-12-06)
**Etkilenen yer:** `apps/desktop` (Rust + React), `crates/proto`, yeni `crates/cli`, `hub/` (bir yerleşik adaptör kaydı), belgeler. SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)

### Özet
Herdr incelemesinden iki özellik alınıyor. **(1)** Terminalde çalışan herhangi bir program, terminale özel bir kaçış dizisi yazarak durumunu (çalışıyor, seni bekliyor, bitti…) Kotilo'ya bildirebilecek. Böylece hook'u olmayan betik ve araçlar da sekmede ve ajan listesinde durum gösterecek. **(2)** Bir ajan, `kotilo-cli` komutuyla aynı çalışma alanında yardımcı bir ajan başlatabilecek, ona metin gönderebilecek, bitmesini bekleyebilecek ve çıktısını okuyabilecek. Yardımcılar sekme şeridinde ve ajan listesinde ana ajanın altında görünecek.

### Arka plan
- **OSC dizisi:** Terminale yazılan ve ekranda görünmeyen kontrol metni (`ESC ] <sayı> ; <veri> ESC \`). Kotilo bugün yalnız OSC 52'yi (pano) işliyor (D-068).
- **OSC 7501 / "Program Status Protocol":** Herdr'ın biçimi. Örnek: `printf '\e]7501;state=blocked:app=my-agent\e\\'`. Anahtar–değer çiftleri `:` ile ayrılıyor. Herdr'da yazılı bir şartname yok, yalnız bu örnek ve durum listesi var (working, blocked, done, idle, error). Bu yüzden Kotilo'nun yorumunu `docs/agent-protocol.md`'ye yazacağız. Claude Code ve Codex bu diziyi kendiliğinden yazmıyor; onlar Kotilo'da zaten hook'larla durum gösteriyor.
- **İki durum modeli:** Hub (.NET, oturum bazlı, bildirimleri o karar veriyor) ve masaüstü izleyicisi (Rust `AgentTracker`, panel bazlı, sekme noktasını o besliyor). `kotilo-hook` ikisine birden yazıyor; yeni kanal da öyle yapacak.
- **Hub bilinmeyen ajan kimliğini reddediyor** (`HookEventParser`, `UnknownAgent`). Bu yüzden hook'u olmayan programlar için yerleşik bir `program` kimliği gerekiyor.
- **Panel ortam değişkenleri:** Her panelde `AGENTHUB_PANE_ID`, `AGENTHUB_WORKSPACE_ID`, `AGENTHUB_ENDPOINT` var (`pty/mod.rs` `pane_env_overrides`). CLI hangi panelden çağrıldığını bunlardan bilecek.
- **Bugün dışarıdan panel yönetmenin yolu yok:** Hook kanalı yalnız tek yönlü hook mesajı alıyor (bağlantının sonuna kadar okuyor). Sekme açmak, panele yazmak (bracketed paste bilgisi) ve tamponu okumak yalnız webview'da yapılabiliyor.
- **Kural 5 (konuşma içeriği diske yazılmaz):** Durum dizisi içerik değil, yalnız durum. `read` ile okunan çıktı bellekte isteyen ajana gider; log'a ve veritabanına yazılmaz.

### Kapsam / Kapsam dışı
**Kapsam**
- OSC 7501'i Rust PTY okuyucusunda yakalamak, iki modele iletmek, açma/kapama ayarı.
- `kotilo-cli` komutları: `run`, `send`, `wait`, `read`, `ls`, `--help` (ajanlar için kılavuz).
- Yardımcıların ana ajanın altında gösterilmesi (sekme şeridi + ajan listesi); yardımcı sekmeler oturumla sınırlı, kalıcı değil.
- Belgeler: D-086, D-087, `agent-protocol.md`, kullanıcı rehberi EN/TR, manuel testler.

**Kapsam dışı**
- Terminallerin uygulamadan bağımsız yaşaması (ayrı oturum, büyük iş).
- OSC 7577 (yeniden başlatma komutu), uzak makineler, telefon uygulaması.
- Ana ajan kapanınca yardımcıları otomatik kapatmak (yıkıcı; yardımcılar normal sekme olarak kalır, iç içe görünüm kalkar).
- Ajanların talimat dosyalarına (CLAUDE.md vb.) `kotilo-cli` tanıtımı yazmak (kural 4).

### Tasarım

**Bölüm 1: OSC 7501**
- Yeni saf modül `src-tauri/src/agents/program_status.rs`: parçalara bölünmüş akışta da çalışan küçük bir tarayıcı. BEL ve ST sonlandırıcılarını kabul eder, veri en fazla 256 bayt. Anahtarlar `state` ve `app`; bilinmeyenler yok sayılır. `state=` boş değer durumu temizler.
- Tarayıcı `spawn_reader_and_batcher` içinde, `lock_screen(...).process` çağrısının yanında çalışır. Bulunan durum bir kanal üzerinden izleyiciye gider. Okuyucu iş parçacığı bloke olmaz.
- **Durum eşlemesi:**

  | Program yazdı | Masaüstü (`AgentState`) | Hub olayı |
  |---|---|---|
  | `working` | Working | `working` |
  | `blocked` | Blocked (`question_pending`, izin kartı değil "seni bekliyor") | `waiting-input` |
  | `done` | görüldüyse Idle, değilse Done | `done` |
  | `idle` | Idle | `session-start` ("tamamlandı" bildirimi üretmez) |
  | `error` | Idle | `error` |
  | boş | kayıt silinir | `session-end` |

- **Yeni kaynak türü `Source::Program`:** Mevcut `Hook` ve `Heuristic` kaynakları bu kayıtları birkaç saniyede siler ya da çıktı zamanlamasıyla ezer (`agents/heuristic.rs:99-107`, `agents/mod.rs:1174-1188`, `:1316-1355`). `Program` kayıtları varlık kontrolünden, iptal geri dönüşünden, çıktı sezgisinden ve ekran kurallarından muaf olur. Yalnız `state=` boş değeri, panelin ölümü ya da gerçek bir hook'un devralmasıyla kalkar.
- **Ajan kimliği:** Hub'a her zaman yerleşik `program` kimliği gider; `app` değeri yalnız temizlenmiş bir etikettir (`Agent.label`, en fazla 32 karakter, panel başlığında görünür). Böylece bir program `claude-code` kimliğine bürünemez, hub'ın oturum kimliği isteyen yerleşik adaptörleri de devreye girmez. Hub'da `program`, `AdapterCatalog` içinde koddan bir `GenericAdapter` olarak ve **gizli** işaretiyle kaydedilir; Ayarlar → Ajanlar listesinde görünmez.
- **Hook'la çakışma:** Panelde `Program` dışında bir kayıt varken (Claude Code, Codex…) OSC tamamen yok sayılır; hub'a da gönderilmez. Gerçek bir hook geldiğinde `Program` kaydı devredilir, etiket temizlenir.
- **İletim:** Masaüstü izleyicide yeni `apply_program_status`; kayıt `session_id = pane:<paneId>`, `adapter_id = program` alır, böylece arayüz hub oturumuyla eşleşir. Hub'a gönderim okuyucu iş parçacığından değil, sıralı tek bir işçiden yapılır. İşçi `receivedAt` değerini tarama anında damgalar, aynı durumu tekrar göndermez ve kabuğun pid'ini ana süreç olarak koyar. Panel ölünce, durum temizlenince ya da hook devralınca `session-end` gönderir. "working"/"blocked" sürerken 5 dakikada bir durumu yeniler, böylece hub oturumu sessiz bir betikte "stale" olmaz. Bildirim, ses ve ntfy hub kurallarıyla kendiliğinden çalışır.
- **Ayar:** `terminal.programStatus` (varsayılan açık), OSC 52 ayarının 5 dosyalık kalıbıyla.

**Bölüm 2: kotilo-cli**
- **İkili:** Yeni crate `crates/cli` (bin `agenthub-cli`), paketlenmiş adı `kotilo-cli` (`build.rs` `SIDECARS` + `tauri.conf.json` `externalBin`). Yalnız `agenthub-proto` ve serde'ye bağımlı.
- **Bulunabilirlik:** Uygulama açılışta `kotilo-cli` ikilisini yalnız onu içeren bir klasöre kopyalar (`<veri klasörü>/bin`, değişmişse). `pane_env_overrides` bu klasörü panelin `PATH`'inin **sonuna** ekler ve `AGENTHUB_CLI_ENDPOINT` değişkenini koyar. Uygulama klasörünün tamamı PATH'e eklenmez, çünkü o zaman `kotilo.exe`, diğer yardımcı ikililer ve DLL'ler de görünür olurdu. WSL panelleri bu sürümde desteklenmez. `build.rs`'deki `externalBin` sıra kontrolü güncellenir.
- **Kanal:** Hook kanalından ayrı ikinci bir uç: Windows'ta `\\.\pipe\kotilo-cli-<pid>`, macOS/Linux'ta yalnız kullanıcıya açık (0700) bir klasörün içinde bir soket. `/tmp` altında tahmin edilebilir bir ad kullanılmaz, çünkü bu kanal çıktı okuyor ve ajanlara yazıyor. Satır sonuyla ayrılmış JSON istek/yanıt. Hook kanalının biçimi değişmez. Yeni modül `src-tauri/src/cli_server/`; platforma özgü kod `src-tauri/src/platform/` altında kalır (kural 7).
- **Çağıranın kimliği iddiaya dayanmaz:** Sunucu, bağlanan sürecin pid'ini işletim sisteminden alır (Windows `GetNamedPipeClientProcessId`, Unix `peer_cred`). Sonra mevcut `pane_for_chain` ile üst süreçlerden hangi panele ait olduğunu bulur. Ortam değişkenindeki panel kimliği yalnız yedektir. Böylece bir program başka bir panelmiş gibi davranamaz, ortam değişkenlerini silen ajan kabuklarında da çalışır.
- **Komutlar:**
  - `kotilo-cli run <ajan> [--name N] [--task "metin"]`: Keyfi komut çalıştırmaz. Yalnız Kotilo'da tanımlı bir ajanı (yerleşik ya da kullanıcı adaptörü, ör. `codex`, `claude-code`) kendi `launch` komutuyla başlatır; ek argüman kabul etmez. Bu sayede kısıtlı bir ajan, izin sormayan bir ajan başlatarak yetkisini aşamaz. `--task` verildiyse ajan hazır olunca (ilk durum bildirimi ya da en çok 20 sn) metin `send` yoluyla gönderilir. Sekme çağıranın çalışma alanında açılır, odağı çalmaz, yardımcı olarak işaretlenir. Ad ve panel kimliği yazdırılıp hemen dönülür.
  - `kotilo-cli send <ad|parent> <metin> [--force]`: Composer'ın gönderim yolunu kullanır (bracketed paste, kısa bekleme, Enter). Hedef "seni bekliyor" durumundaysa `--force` olmadan reddeder, böylece bir izin sorusuna yanlışlıkla cevap verilmez. `parent` hedefinde metnin başına `[helper <ad>]` eklenir.
  - `kotilo-cli wait <ad> [--timeout S]`: Yardımcı bitene, seni bekleyene ya da kapanana kadar bekler. Yalnız hook ya da OSC ile gelen durumlara güvenir; sezgisel "3 sn sessiz kaldı, boşta" durumu bitti sayılmaz. Rust, her yardımcı için "son gönderimden beri çalıştı mı" bilgisini tutar; önceki turdan kalan "bitti" ya da açılıştaki "boşta" hemen dönüş yaptırmaz. Çıkış kodları: 0 bitti, 2 seni bekliyor, 3 kapandı, 4 durum bildirmeyen ajan, 124 zaman aşımı. Varsayılan süre 100 sn, çünkü Claude Code'un komut zaman aşımı varsayılan olarak 120 sn; zaman aşımında yardımcı çalışmaya devam eder ve `wait` tekrar çağrılabilir.
  - `kotilo-cli read <ad> [--lines N]`: Son N satır (varsayılan 40, en fazla 1000), xterm tamponundan.
  - `kotilo-cli ls`: Çağıranın yardımcıları (ad, durum, komut).
  - `kotilo-cli --help`: Ajanların okuyacağı kısa kılavuz ve örnek akış.
- **Güvenlik sınırı:** Hedefler yalnız çağıranın kendi yardımcıları ya da kendi ana ajanıdır; başka sekmelere yazılamaz ve okunamaz. Kanalın parolası yok; aynı kullanıcının programları güven sınırının içinde sayılır, Herdr'da ve mevcut hook kanalında da durum böyle. Bu karar D-087'ye yazılacak. Ayar `agents.helperCli` (varsayılan açık) kanalı tamamen kapatır.
- **Webview köprüsü:** `run`, `send` ve `read` webview gerektiriyor (sekme açma, bracketed paste, tampon). Rust `cli:request` olayı yayar; yeni `features/helpers/cliBridge.ts` işi yapıp `cli_reply` komutuyla cevap döner (5 sn zaman aşımı). `wait` ve `ls` Rust'ta izleyiciden yanıtlanır.
- **Arka planda başlatma:** `start()` zaten görünmeden çalışabiliyor; engel yalnız `TerminalView`'daki görünürlük koşulu. `newTerminal`'a "etkinleştirme" seçeneği eklenir; yardımcı, başlatılmadan önce ana ajanın sütun ve satır sayısına boyutlanır.
- **İç içe görünüm:** `TerminalTab`'a `parentTabId` ve `helperName` eklenir. Yardımcı sekmeler **kalıcı değildir**: uygulama yeniden açılınca geri gelmezler. Sebep kural 5: kalıcı sekme kaydı ajan komutunu diske yazıyor, yardımcının görevi de bu komuta girebilirdi. Yeniden başlatmada panel kimlikleri zaten yenilendiği için ilişkiyi saklamak da işe yaramazdı. Sekme şeridinde yardımcılar ana ajanın hemen sağında, küçük bir girintiyle durur. `AgentsPanel`'de yardımcı satırları ana satırın altında görünür. Ana sekme kapanınca yardımcılar normal sekmeye döner.

### Plan
- [x] 1. Görev dosyasını oluştur, `tasks/todo.md` dizinine ekle.
- [x] 2. **OSC 7501 (Rust):** tarayıcı + testler, okuyucu iş parçacığı bağlantısı, `Source::Program` ve muafiyetleri, `apply_program_status`, sıralı hub işçisi (`session-end`, yenileme), çakışma kuralı, `Agent.label`.
- [x] 3. **Hub:** yerleşik `program` adaptörü + `HookEventParser`/pipeline testi.
- [x] 4. **Ayarlar:** `terminal.programStatus`, `agents.helperCli` (Rust, TS, Ayarlar ekranı, arama, EN/TR).
- [x] 5. **CLI:** `crates/proto`'ya istek/yanıt türleri, `crates/cli` (argümanlar, pipe istemcisi, kılavuz), `build.rs`/`externalBin`, PATH ve uç değişkeni.
- [x] 6. **CLI sunucusu (Rust):** `cli_server` dinleyicisi, yetki kontrolü (yalnız kendi yardımcıları), `wait`/`ls`, `cli:request`/`cli_reply` köprüsü.
- [x] 7. **Webview:** `cliBridge.ts`, arka planda başlatma, `parentTabId`/`helperName`, sekme şeridi ve ajan listesinde iç içe görünüm, e2e sahte IPC desteği.
- [x] 8. **Belgeler:** D-086 (OSC 7501), D-087 (kotilo-cli ve güven sınırı), `agent-protocol.md`, kullanıcı rehberi EN/TR, manuel testler PS-x / HC-x.
- [x] 9. **Doğrulama:** cargo test + clippy, hub testleri, vitest + build, ilgili e2e'ler ve ekran görüntüleri; son diff'e bağımsız hata incelemesi.
- [x] 10. Rapor bölümünü doldur; commit yalnız istenince.

**Çalışma biçimi:** Adım 2–3 (OSC) ve adım 5–6 (CLI Rust) ile 7 (webview) birbirinden bağımsız. Sonnet alt ajanlar paralel yürütür, bütünleştirmeyi ve son kararı ben veririm. Kod incelemesini ucuz bir modelle yaptırırım. Uzun testler arka planda koşar.

### Doğrulama
- **Birim testleri:** OSC tarayıcısı (parçalanmış akış, BEL/ST, uzun veri, bozuk değer), durum eşlemesi, çakışma kuralı; CLI argümanları ve çıkış kodları; yetki kontrolü (başka sekmeye `send` reddi); `wait`'in "açılıştaki boşta sayılmaz" kuralı.
- **Rust tümleşik testi:** Gerçek bir pipe üzerinden `ls`/`wait` gidiş-dönüşü (sahte panel kaydıyla).
- **Hub:** `program` kimliğiyle gelen olayın kabul edilip oturum oluşturduğu testi.
- **e2e (Playwright, sahte IPC):** `cli:request run` → yeni sekme ana sekmenin yanında, girintili, odak değişmeden; `send` → `pty_write` çağrıları (bracketed + Enter); `read` → tampon metni; ajan listesinde iç içe satır; ekran görüntüleri.
- **Gerçek uygulamada (senin yapacağın manuel test):** PowerShell/bash'te `printf` ile OSC yazınca sekme noktasının değişmesi ve "blocked"ta bildirim gelmesi; Claude Code'a "kotilo-cli ile bir Codex yardımcısı başlat, diff'i incelesin, bitince bana yaz" dedirtmek.

### Riskler ve varsayımlar
- **OSC 7501 şartnamesi yok:** Herdr biçimi değiştirirse uyum bozulur. Kotilo'nun yorumunu belgeleyip sürüm ekini yok sayarak ilerliyoruz.
- **Takılı kalan durum:** "working" yazıp çöken bir betik, panel kapanana ya da program durumu temizleyene kadar o durumda kalır. Belgelere yazılacak. Hub tarafında oturum, kabuğun kapanmasıyla ve `session-end` ile kapanır.
- **Arka planda başlatma:** xterm açılmadan yazılan çıktı tamponda birikir. İlk görünüşte boyut değişir ve kabuk yeniden çizer. e2e ile kontrol edilecek.
- **Güven sınırı:** Aynı kullanıcı hesabındaki bir program, bir ajanın yardımcısına yazabilir (yalnız yardımcılarına). Mevcut hook kanalıyla aynı düzey. `run` yalnız tanımlı ajanları başlatır ve ek argüman almaz.
- **Yalnız durum bildiren ajanlarda `wait` çalışır:** Hook'u ya da OSC'si olmayan bir yardımcıda `wait` 4 koduyla hemen döner. Kılavuza yazılır.
- **Çağıran pid'i:** Bazı ajanlar komutlarını kendi kabuklarından ayrık süreçlerde çalıştırır. Üst süreç zinciri panele ulaşmazsa ortam değişkenindeki panel kimliği kullanılır, o da yoksa istek reddedilir.
- **macOS:** Pipe yerine Unix soketi. Mac'te gerçek deneme yeni sürümle senin tarafında yapılacak.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Planı onayla | Yeni bir dış arayüz (CLI kanalı) ekleniyor | Evet | Onaylandı (2026-12-06) |
| 2 | Komut adı `kotilo-cli` uygun mu? (`kotilo` adı ana uygulamanın ikilisiyle çakışıyor) | Ajanlara öğretilecek ad sonradan zor değişir | Hayır (aksi söylenmezse `kotilo-cli`) | Varsayılan uygulanıyor: `kotilo-cli` |
| 3 | `agents.helperCli` varsayılanı açık mı olsun? Önerim: açık; yetki yalnız kendi yardımcılarıyla sınırlı ve `run` yalnız tanımlı ajanları ek argümansız başlatıyor | Özellik kapalıyken kimse keşfetmez; açıkken aynı kullanıcı programları yardımcılara yazabilir | Hayır (aksi söylenmezse açık) | Varsayılan uygulanıyor: açık |

### Kararlar
- 2026-12-06 (manuel tur, kurulu 0.12.0): **PS-1 kaldı:** program kaydı, betik çalışırken 2–3 sn içinde "boşta"ya düştü. Sebep: varlık kontrolü kabukla aynı adlı süreçleri (pwsh içinde pwsh, bash içinde `bash script.sh`) kabuk sayıyordu. Düzeltme: `pty::program_still_running` yalnız kabuğun pid'ini, konsol sunucusunu ve Git Bash'in doğrudan alt `bash.exe`'sini yok sayıyor (2 test). PS-2 (bildirim geldi), PS-3, PS-5, PS-6 geçti. PS-4: araç çıktısını Claude Code yakaladı; `CONOUT$` ile doğrudan yazınca da durum değişmedi (geçti sayıldı). **HC-1 ilk deneme:** Codex açılışta kendini güncelleyip kapandı. `--task` ve `send`, sekmede ajan olup olmadığına bakmadan yazıyordu; metni kabuğa yazıp Enter'la çalıştırabilirdi. Düzeltme: sekmede izleyici kaydı (sezgisel dahil) yoksa hiçbir şey yazılmıyor; `send` 3 koduyla, `run --task` hata mesajıyla dönüyor (2 test). `wait`'in 4 dönmesi doğru: bu makinede Codex hook'ları kurulu değil; Codex ayrıca oturum açmamış, bu yüzden HC testleri Claude Code yardımcısıyla yapıldı. HC-1 (sağda "└", odak ana sekmede, ajan listesinde iç içe, `[helper rev]` önekli cevap), HC-2 (`ls`, `wait` 0, `read`), HC-3, HC-4 (`wait` 2, `send` 2 ve hiçbir şey yazılmadı), HC-6 (yardımcı açık kaldı), HC-7 ve HC-9 geçti. Yardımcının (Claude Code) incelemesinin 1. bulgusu düzeltildi: kalan program kaydı, korumanın ajan var sanmasına yol açıyordu; artık yalnız hook ya da sezgisel kayıt sayılıyor (`AgentView.agent`, 1 test). 2. bulgu zaten karşılanıyordu (hook kaydı süreç kalmayınca siliniyor). 3. bulgu (Git Bash dışı `bash.exe` kabuğunda `bash script.sh` sayılmıyor) bilinen sınır olarak D-086'ya not edilecek. Rust çalışma alanının tamamı 990/990, clippy temiz. Kalan: HC-5 (yeniden başlatma), HC-8 (Mac).
- 2026-12-06: Manuel test turu imzalı 0.12.0 taslak kurulum dosyasıyla başladı. PS-6 geçti (sistem ConPTY, `conpty_osc_7501_reaches_the_reader` ok). Kullanıcı kurulum yapıp `claude --continue` ile dönecek; sıradaki: kurulu sürümü ve `kotilo-cli`nin PATH içinde olduğunu doğrula, sonra PS-1…PS-5 (kullanıcı ayrı sekmede), HC-1…HC-4 ve HC-7 (ben `kotilo-cli` çalıştırırım, kullanıcı ekrana bakar), HC-6, HC-9 (ben), en son HC-5.
- 2026-12-06: Kullanıcı ara verdi; manuel testler dönüşte birlikte tek tek yapılacak.
- 2026-12-06: Son diff'in bağımsız incelemesi engelleyici bulgu çıkarmadı; 5 önemli ve 4 küçük bulgu düzeltildi (aşağıda). Çöken betik kuralı eklendi: alt süreç kalmayınca "çalışıyor/bekliyor" durumu "boşta"ya döner.
- 2026-12-06: Yardımcı sekme, çağıranın klasöründe (`cwdRel`) açılacak şekilde düzeltildi; arayüz ajanı onu çalışma alanının kökünde açıyordu.
- 2026-12-06: Kullanıcı planı onayladı. 2. ve 3. satırlarda cevap verilmediği için varsayılanlar uygulanıyor.
- 2026-12-06: Planın taslağı bağımsız bir eleştiriden geçti; düzeltmeler plana işlendi: yeni `Program` kaynak türü, hub'a her zaman `program` kimliği, `session-end` ve durum yenileme, yardımcı sekmelerin kalıcı olmaması (kural 5), çağıran kimliğinin işletim sisteminden alınması, `run`'ın yalnız tanımlı ajanları başlatması, `wait` düzeltmeleri, ayrı `bin` klasörü, 0700 soket klasörü, `program` adaptörünün gizlenmesi.
- 2026-12-06: Kullanıcı Herdr incelemesinden 1. (OSC 7501) ve 2. (yardımcı ajanlar) maddeleri seçti. 3. madde (terminallerin uygulamadan bağımsız yaşaması) ayrı bir oturuma bırakıldı.

## B. RAPOR (iş bittikten sonra)
### Sonuç
İki özellik de yazıldı ve otomatik testlerden geçti. Programlar OSC 7501 ile durum bildirebiliyor; ajanlar `kotilo-cli` ile yardımcı ajan başlatıp onlarla konuşabiliyor. Gerçek uygulamada uçtan uca deneme henüz yapılmadı.

### Yapılanlar
- **OSC 7501:** Rust PTY okuyucusunda akış tarayıcısı (`agents/program_status.rs`); yeni `Source::Program` kayıt türü ve muafiyetleri; sıralı işçi (`agents/program_hub.rs`): izleyiciyi hemen günceller, hub gönderimlerini panel başına en son olaya indirger, `session-end` ve 5 dakikalık yenileme yapar; çöken betik kuralı; hub'da gizli yerleşik `program` adaptörü; ayar `terminal.programStatus`.
- **kotilo-cli:** `crates/cli` (run, send, wait, read, ls, help); `crates/proto/src/cli.rs`; ikinci uç (`platform/cli_endpoint.rs`: Windows pipe, uzak istemci reddi, ilk örnek bayrağı; Unix'te 0700 klasörde soket, eş kullanıcı denetimi); çağıranın paneli işletim sisteminden alınan pid ile bulunuyor; `cli_server` (kayıt defteri, yetki, bekleme kararları, gözlemci, bağlantı kopunca bekleme biter, en çok 3600 sn); paketleme (`build.rs`, `externalBin`); ikilinin `<yerel veri>/kotilo/bin` klasörüne kopyalanması ve PATH'in sonuna eklenmesi; ayar `agents.helperCli`.
- **Arayüz:** `cliBridge.ts` (sekme açma, yazma, okuma; başarısız açılışta sekmeyi kapatır), Composer gönderim sırası `sendToPane.ts`'e taşındı (davranış aynı), sekme şeridinde "└" işaretli yardımcılar, ajan listesinde iç içe satırlar, `program` kayıtları için etiket, iki ayar düğmesi EN/TR.
- **İnceleme düzeltmeleri:** yetim yardımcı sekme, hub gönderimlerinin izleyiciyi geciktirmesi, biten yardımcının adının yeniden kullanılamaması, çöken betikte takılı durum, sınırsız bekleme ve kopuk bağlantı, tarayıcıda ESC ESC durumu, pipe ilk örnek sahipliği, iç içe yardımcının sekme sırası, büyük istekte yanlış hata.
- **Belgeler:** D-086, D-087, `docs/agent-protocol.md` §8, kullanıcı rehberi EN/TR ("Program status and helper agents"), manuel testler PS-1…PS-6, HC-1…HC-9.

### Nasıl doğrulandı
- Düzeltmelerden önceki tam koşu: UI derlemesi, `cargo test --workspace` 977 geçti / 0 hata, clippy temiz, hub 895 + 265 + 114 geçti, vitest 1204 geçti.
- Düzeltmelerden sonra: `cargo test --workspace` yeşil (masaüstü kütüphanesi 835 geçti, 3 yok sayılan), clippy temiz, vitest 1208 geçti, `npm run build` geçti, e2e `helpers`, `composer`, `terminal-extras` 13/13 geçti. Hub düzeltmelerden etkilenmedi, tekrar koşulmadı.
- ConPTY ölçümü: sistem ConPTY'si ve uygulamayla gelen ConPTY, OSC 7501'i BEL ve ST sonlandırıcılarıyla değiştirmeden okuyucuya iletiyor (`conpty_osc_7501_reaches_the_reader`, `#[ignore]`, elle çalıştırıldı).
- Gerçek bir named pipe üzerinden gerçek `kotilo-cli` istemcisiyle `ls`/`run` gidiş-dönüşü test edildi (sahte uygulama ana makinesiyle).
- **Doğrulanmayanlar:** Çalışan uygulamada uçtan uca akış (Claude Code'un yardımcı başlatması, gerçek bildirim); Unix kodu (soket, istemci) bu Windows makinede derlenmedi ve çalıştırılmadı; macOS paketinde ikilinin PATH'e girmesi.

### Değişen nesneler / dosyalar
- Yeni: `crates/cli/`, `crates/proto/src/cli.rs`, `apps/desktop/src-tauri/src/cli_server/`, `src-tauri/src/platform/cli_endpoint.rs`, `src-tauri/src/agents/program_status.rs`, `src-tauri/src/agents/program_hub.rs`, `apps/desktop/src/features/helpers/` (köprü + test), `src/features/composer/sendToPane.ts`, `apps/desktop/e2e/helpers.spec.ts`.
- Değişen (başlıcaları): `src-tauri/src/agents/mod.rs`, `agents/heuristic.rs`, `pty/mod.rs`, `settings/mod.rs`, `lib.rs`, `build.rs`, `tauri.conf.json`, `stores/terminalStore.ts`, `features/terminal/TerminalPanel.tsx`, `features/agents/AgentsPanel.tsx`, `lib/ipc.ts`, ayar ekranları ve EN/TR metinleri, hub `BuiltInAdapters.cs`, `AdapterCatalog.cs`, `AdapterEndpoints.cs` + test, belgeler.
- Bu oturumda ayrıca: macOS terminal linki düzeltmesi (`TerminalView.tsx`, `linkCandidates.ts` + test).

### Yapılmayanlar ve açık kalanlar
- Ana sekme yeniden başlatılınca arayüz yardımcıları hâlâ iç içe gösterir, ama CLI artık onlara ulaşamaz (ilişki panel kimliğine bağlı). Küçük bir tutarsızlık; sık olmayan bir durum olduğu için bırakıldı.
- Kabuk içinde çalışan (alt süreç açmayan) bir program, durum bildirdikten yaklaşık 2 sn sonra "boşta"ya düşer. Belgelendi.
- `ls` bir kez "exited" gösterdikten sonra o yardımcı listeden düşer; sonraki komutlar "böyle bir yardımcı yok" der.
- Ortam değişkenindeki panel kimliği yedeği, pid zinciri panele ulaşmayan bir süreç için taklit edilebilir; güven sınırı aynı kullanıcı olduğu için kabul edildi (D-087).
- WSL panellerinde `kotilo-cli` yok.
- Terminallerin uygulamadan bağımsız yaşaması ayrı bir oturuma bırakıldı.

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | `tauri dev` ile manuel testleri çalıştır: PS-1…PS-5 ve HC-1…HC-7, HC-9 (`docs/manual-tests.md`) | Gerçek uygulamada uçtan uca akış ve bildirimler otomatik testlerle kanıtlanamadı; kural 6 gereği masaüstüne girdi gönderemiyorum | Yüksek, sürümden önce | Hayır |
| 2 | Yeni sürümle Mac'te HC-8'i ve terminal linki düzeltmesini dene | Unix soketi ve macOS yolu bu makinede derlenmedi | Sürümden sonra | Hayır |
| 3 | Uygunsa commit iste | Kural gereği sormadan commit atmıyorum | Normal | Hayır |

### Sonraki oturum için not
- **2026-12-06, kullanıcı ara verdi:** Dönüşte manuel testler kullanıcıyla birlikte, tek tek yapılacak: önce PS-1…PS-6, sonra HC-1…HC-9 (`docs/manual-tests.md`, "Program status and helper agents"). Her adımda kullanıcıya komutu ver, sonucu sor, bulguyu bu dosyanın Kararlar bölümüne yaz. Ondan önce: `npm --prefix apps/desktop run build` ve `dotnet build hub/AgentHub.sln` (dev uygulaması kapalıyken), sonra `npm --prefix apps/desktop run tauri dev`. Commit, testlerden sonra ve yalnız istenince.
- Sözleşme ve sahiplik bölümü bu dosyanın "Tasarım" kısmında; tel biçimi `crates/proto/src/cli.rs`'de.
- ConPTY ölçüm testi: `cargo test -p agenthub --lib -- --ignored --nocapture conpty_osc_7501`; uygulamayla gelen ConPTY için `KOTILO_PROBE_CONPTY_DIR`.
- Linux test sanal makinesinde `cargo test --workspace` ile Unix dalları (soket, istemci) derlenmeli.
- Açık kalan büyük iş: terminallerin uygulamadan bağımsız yaşaması (Herdr incelemesinin 3. maddesi).
