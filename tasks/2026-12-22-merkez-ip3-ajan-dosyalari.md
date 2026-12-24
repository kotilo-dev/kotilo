# Merkez İP3: ajanın ürettiği dosyalar Kotilo içinde

**Durum:** TAMAMLANDI
**Tarih:** 2026-12-22 (son güncelleme: 2026-12-24)
**Sıra:** adım 3 / 5 (ön koşul: İP1). Genel plan: [2026-12-22-merkez-genel-plan.md](2026-12-22-merkez-genel-plan.md)
**Etkilenen yer:** `apps/desktop` (arayüz ve Rust tarafı: yeni dosya okuma komutları). Hub değişmez. SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Ajanın yazdığı Markdown ya da başka türde bir dosya, başka uygulamaya geçmeden Kotilo içinde açılır, okunur ve düzenlenir. Görüntüleyici bugün birçok türü açıyor; eksik olan, ajanın çıktısından dosyaya giden yol ve çalışma alanı dışındaki dosyalar. Kullanıcının ve çevresinin en çok dile getirdiği eksik bu.

### Arka plan
- `apps/desktop/src/features/viewer/getRenderer.ts` ve `renderers/`: Markdown (`MarkdownView.tsx`: Edit, Preview, Split; varsayılan Preview), metin (`TextEditor.tsx`, Monaco), HTML, PDF, SVG, görsel, ses ve video açılıyor. Diğer ikili dosyalar `UnsupportedView.tsx` ekranına düşüyor.
- Terminaldeki dosya yolları tıklanabilir ve görüntüleyicide açılıyor (`features/terminal/linkResolve.ts`, Rust tarafında `fs_resolve_link`). "Files in this terminal" paneli (`Ctrl+Shift+O`, `stores/terminalFilesStore.ts`) bunları listeliyor. İkisi de yalnızca çalışma alanı içindeki dosyaları çözüyor.
- Bütün dosya erişimi `apps/desktop/src-tauri/src/fsguard/mod.rs` ile çalışma alanı köküne sınırlı (`resolve`, `rel_under_ci`). Mutlak yol ve `..` reddediliyor. Dosya komutları `src-tauri/src/commands/fs.rs` içinde.
- Zaman akışındaki değişen dosyaya tıklamak diff açıyor, dosyanın kendisini değil. Değişen yolları `features/timeline/timelineLogic.ts` içindeki `touchedPaths` veriyor: çalışma alanı içindekiler göreli, dışındakiler mutlak yol olarak geliyor.
- Markdown önizlemesi `react-markdown`, `remark-gfm` ve `rehype-highlight` ile çiziliyor. Mermaid ve başlık anahattı yok; Mermaid bağımlılıklarda da yok.
- İnceleme notu mekanizması var: `features/review/reviewNotes.ts` (`buildReviewPrompt`), diff üzerinde seçilen satırları mesaj kutusuna alıntı olarak ekliyor.
- Görüntüleyici terminalin yanında ayrı bir sütun; geniş okuma için terminal daraltılmak zorunda (`app/viewerRoom.ts` görüntüleyiciyi genişletiyor, terminal küçülüyor).
- Kimlik bilgisi yolu için hazır bir süzgeç yok. `src-tauri/src/context/` modülü yalnızca adaptörün bildirdiği dosyaları izin listesiyle okuyor ve MCP ayarlarındaki gizli alanların değerini gizliyor; genel bir yol süzgeci değil.

Mockup: ekran 2 (Done satırından dosya açma, Edit / Preview / Split, dış dosya sekmesi; tıklanabilir) ve ekran 6 (salt okunur ve düzenleme açık halleri, CSV, ajana not, geniş okuma, ajanı izle, Markdown).

### Kapsam / Kapsam dışı
- Kapsam: aşağıdaki sekiz madde.
- Kapsam dışı: Word ve Excel önizlemesi (bugünkü gibi varsayılan uygulamayla açılır); zengin (WYSIWYG) Markdown düzenleyici (Edit ve Split yeter); parça bazında kabul ve ret; mockup ekran 6'daki görsel yolu önizlemesi (onaylanmadı).

### Plan
- [x] 1. Güncel dalda doğrula; farkları "Bulgular" başlığına yaz.
- [x] 2. **Biten turun dosyaları:** ajan durduğunda gelen kutusu satırı, o turda dokunulan dosyaları ad olarak gösterir (en çok iki ad ve "+N"). Ada tıklamak dosyayı açar (Markdown önizlemede, diğerleri düzenleyicide); Review diff'i açar. Veri etkinlik kayıtlarındaki edit ve write girdilerinden gelir (`touchedPaths`); tur sınırı için son kullanıcı mesajından sonraki girdiler süzülür.
- [x] 3. **Çalışma alanı dışındaki dosyalar:** terminalde geçen ve var olan mutlak yollar da bağlantı olur; Done satırındaki dış dosyalar da açılır. Dosya görüntüleyicide salt okunur açılır; sekmede "Outside workspace · read-only" etiketi, başlıkta uyarı şeridi ve "Enable editing" düğmesi durur. Düzenleme dosya başına açılır ve Kotilo kapanana kadar geçerlidir; "Lock again" ile geri alınır.
- [x] 4. **Dış dosya güvenliği (kural 3):**
  - Erişim yalnızca kullanıcının tıkladığı tek dosyaya verilir, klasöre değil. İzin listesi bellekte tutulur, diske yazılmaz.
  - Yeni Rust komutları `fsguard`'ı gevşetmez; ayrı komut ve ayrı izin listesi kullanır (örnek ad: `fs_read_outside`, `fs_write_outside`).
  - Ret listesi: aşağıdaki "Senden beklenenler" tablosundaki 2 numaralı satır. Ret listesindeki yol ne bağlantı olur ne açılır.
  - Dış dosyada HTML işlenmez, kaynak metin olarak açılır. Boyut sınırı çalışma alanı içindeki dosyalarla aynıdır.
- [x] 5. **Geniş okuma:** görüntüleyici terminal sütununun üstüne genişleyebilir. Terminal gizlenir ama boyutu değişmez; "Back to terminal" ya da `Esc` ile aynen geri gelir.
- [x] 6. **Markdown önizlemesi:** Mermaid blokları çizilir, GitHub uyarı kutuları (`> [!NOTE]`) biçimlenir, başlık anahattı eklenir (Preview'da solda; Split'te gizlenir). Mermaid yeni bağımlılıktır: tembel yüklenir, katı güvenlik düzeyinde çalışır (HTML etiketleri ve tıklama kapalı), lisansı `THIRD_PARTY_NOTICES` dosyasına eklenir.
- [x] 7. **Önizlemeden ajana not:** önizlemede seçilen metin, mevcut inceleme notu mekanizmasıyla (`reviewNotes.ts`) mesaj kutusuna alıntı olarak eklenir. Mesaj kutusunda not sayısı görünür.
- [x] 8. **CSV ve TSV:** tablo olarak görünür; Table | Source ile kaynak görünümüne geçilir. Büyük dosyada satırlar sanallaştırılır (`@tanstack/react-virtual` zaten var).
- [x] 9. **Ajanı izle** (isteğe bağlı düğme, varsayılan kapalı): açıkken görüntüleyici, ajanın o an düzenlediği dosyaya geçer; sekme "Following <ajan>" yazar. Kullanıcı bir sekmeye elle geçince izleme durur.
- [x] 10. Testler: ret listesi, dış dosya izin listesi, tur sınırı süzgeci, CSV ayrıştırma, geniş okumada `pty_resize` olmaması; e2e ekran görüntüleri; İngilizce ve Türkçe metinler; yardım belgeleri; `docs/DECISIONS.md`.
- [x] 11. Kullanıcıyla canlı test: ajana çalışma alanına bir plan dosyası (`.md`) ve çalışma alanı dışına bir not dosyası yazdır; ikisini de Kotilo içinde aç, ilkini düzenleyip kaydet.

### Bulgular
2026-12-24'te `8625351` commit'i okunarak yazıldı; kod değişmedi.
- **Dış dosyalar bugün listeden düşüyor.** Arka plandaki "dışındakiler mutlak yol olarak geliyor" cümlesi yalnızca hub'dan gelen ham veri için doğru. `touchedPaths` çalışma alanı dışındaki yolu atıyor ve kalanları küçük harfe çeviriyor. Dosya adı göstermek ve dış dosya açmak için ayrı bir işlev gerekir.
- **Tur sınırı süzgeci hazır.** `features/agents/inbox.ts` içindeki `changedFileCount` son turun dosyalarını zaten sayıyor; madde 2 bunu ad döndürecek biçimde genişletir.
- **Codex sınırı.** Codex dosyayı çoğu zaman kabuk komutuyla yazıyor ve hiçbir hook dosya adını bildirmiyor. O durumda satır bugünkü gibi çalışan komut sayısını gösterir, dosya adı göstermez. Dosya yolu terminalde geçiyorsa madde 3'teki bağlantıyla açılır.
- **Ret listesi önerisinde eksik var.** JSON, YAML ve TOML açılabilir türlerde olduğu için, adı listede geçmeyen ama giriş bilgisi ya da anahtar taşıyabilen ayar dosyaları açılırdı: `.claude.json`, `.claude/settings*.json`, `.codex/config.toml`, `.docker/config.json`, `.kube/` altı, GitHub CLI `hosts.yml`, `secrets.*`. 2 numaralı satıra ek olarak önerildi.
- **Sembolik bağlantı.** Ret ve tür denetimi hem tıklanan yola hem çözülmüş gerçek yola uygulanmalı; yoksa masum adlı bir bağlantı ret listesindeki dosyayı açar.
- **Mermaid.** Güncel sürüm 13.0.0, lisansı MIT, npm paketi açılmış halde yaklaşık 17 MB (uygulamaya giren kısım daha küçük olur, ölçülmedi). Uygulamanın içerik güvenlik kuralı (CSP) altında çalıştığı 2026-12-24'te denendi: `eval` kapalıyken diyagram hatasız çizildi. Uygulamaya eklediği ayrı yüklenen parçalar yaklaşık 2,5 MB.

### Kabul kriterleri
- Ajan bir Markdown dosyası yazıp durduğunda, dosya tek tıkla önizlemede açılır ve aynı yerde düzenlenip kaydedilir.
- Ajanın çalışma alanı dışına yazdığı bir plan dosyası (örneğin kullanıcı klasöründeki bir `.md`) Kotilo içinde okunur.
- Kimlik bilgisi dosyaları ne bağlantı olur ne açılır; bunun testi vardır.
- Geniş okumaya geçip dönmek terminale `pty_resize` göndermez.
- Dış dosya, "Enable editing" tıklanmadan kaydedilemez.

### Riskler ve varsayımlar
- Ret listesi ad kalıbına dayanır ve eksik kalabilir. Bu yüzden ikinci savunma hattı tür listesidir: dış dosyalarda yalnızca belge ve görsel türleri açılır.
- Tur sınırı etkinlik kayıtlarından çıkarılıyor; hook'u olmayan ajanda (sezgisel durum) dosya listesi boş kalabilir. O durumda satır yalnızca Review gösterir.
- Mermaid paketi büyük. Tembel yüklenmezse açılış süresini etkiler.
- Windows'ta yol karşılaştırması büyük küçük harfe duyarsız olmalı (`rel_under_ci` örnek); macOS ve Linux'ta sembolik bağlantılar çözülerek karşılaştırılmalı.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Planı onaylamak | `fsguard` dışında yeni bir dosya erişim yolu açılıyor | Evet | Onaylandı (2026-12-24) |
| 2 | Ret listesini onayla (2026-12-24'te genişletildi: "Bulgular" bölümündeki ayar dosyaları da eklenir). Öneri: ajanların giriş ve belirteç dosyaları (`.credentials.json`, `credentials.json`, `auth.json`, `token.json`, `oauth*.json`), `.env` ve `.env.*`, `.netrc`, `.npmrc`, `.pypirc`, `.git-credentials`, `.ssh/` altı, `id_rsa*` ve `id_ed25519*`, `*.pem`, `*.key`, `*.pfx`, `*.p12`, `.aws/credentials`, `.azure/` ve `.config/gcloud/` altı. Kalıp geniş tutulmaz: `design-tokens.md` gibi adlar açılabilmeli | Kural 3; liste eksik kalırsa kimlik bilgisi dosyası açılabilir | Evet | Genişletilmiş haliyle onaylandı (2026-12-24) |
| 3 | Dış dosyada açılabilir türleri onayla. Öneri: Markdown, düz metin, log, JSON, YAML, TOML, CSV, TSV, görsel, PDF. Diğerleri "çalışma alanı dışında açılamaz" der | İkinci savunma hattı | Evet | Onaylandı (2026-12-24) |
| 4 | Mermaid bağımlılığını onayla | Paket boyutu ve yeni üçüncü taraf lisansı | Madde 6 için Evet | Onaylandı (2026-12-24) |

### Kararlar
- 2026-12-20: Çalışma alanı dışındaki dosya salt okunur açılır; düzenleme dosya başına elle açılır ve oturum boyunca geçerlidir (kullanıcı, seçenek A).
- 2026-12-20: Kimlik bilgisi görünümlü yollar hiç açılmaz; erişim tıklanan tek dosyaya verilir, klasöre değil.
- 2026-12-20: Zengin Markdown düzenleyici alınmaz; Edit ve Split yeter. Parça bazında kabul ve ret alınmaz; CLI ajanları dosyayı doğrudan yazıyor.
- 2026-12-22: Planın ilk halindeki "`context` modülündeki yol süzgeci yeniden kullanılır" cümlesi kodla uyuşmuyor; öyle bir süzgeç yok. Ret listesi bu işte yazılır.
- 2026-12-24: Kullanıcı planı, genişletilmiş ret listesini, açılabilir tür listesini ve Mermaid bağımlılığını onayladı.

## B. RAPOR (iş bittikten sonra)
### Sonuç
Ajanın yazdığı dosya artık gelen kutusundaki biten satırdan ya da terminaldeki yolundan Kotilo içinde açılıyor, okunuyor ve düzenleniyor; çalışma alanı dışındaki dosya önce salt okunur geliyor. Kod ve otomatik testler bitti. Kullanıcı, Windows'ta Claude Code ve Codex ile canlı testi tamamladı.

### Yapılanlar
- **Biten satır:** son turda yazılan dosyaların adları düğme olarak duruyor (iki ad ve "+n"). Ada tıklamak dosyayı açar, satır listede kalır; böylece ikinci dosya da açılabilir. Review, zaman akışıyla birlikte ilk dosyanın farkını açar.
- **Dış dosya:** yeni `outside.rs` modülü ve `fs_outside_*` komutları. İzin tıklanan tek dosyaya verilir, bellekte durur. Ret listesi ve tür listesi hem tıklanan yola hem çözülmüş gerçek yola uygulanır. Ağ yolları (`\\sunucu\paylaşım`) diske bakılmadan reddedilir, çünkü bakmak bile Windows oturum bilgisini o sunucuya gönderir. Yazma komutu, düzenleme anahtarını Rust tarafında ayrıca denetler.
- **`~/` ile başlayan yollar** da terminalde bağlantı oluyor; ajanlar plan dosyalarını çoğu zaman böyle yazıyor.
- **Geniş okuma, anahat, Mermaid, uyarı kutuları, CSV ve TSV tablosu, önizlemeden ajana not, ajanı izleme** plandaki gibi yapıldı.
- **Lisans betiği:** `scripts/notices` iki eksik taşıyordu: `THIRD_PARTY_NOTICES` adlı dosyaları toplamıyordu (beş Mermaid paketi BSD bildirimlerini orada taşıyor) ve projenin kendi `agenthub-cli` paketini tanımıyordu. İkisi düzeltildi, lisans dosyası yeniden üretildi.

### Nasıl doğrulandı
- Rust: çalışma alanının bütün testleri geçti (masaüstü paketinde 860), `clippy` uyarısız.
- Arayüz birim testleri: 1295 test geçti. Tip denetimi ve üretim derlemesi hatasız.
- Uçtan uca testler (sahte IPC): tam tur 194 geçti, 1 atlandı. Bu turdan sonra yalnızca terminal bağlantı önbelleği değişti; ilgili dört test dosyası yeniden koştu. O koşuda `review.spec.ts` içindeki bir test, aynı anda çalışan derlemenin yükü altında düştü; yalnız başına sekiz yinelemede geçti.
- Geniş okumaya geçip dönerken `pty_resize` sayısı sıfır (test ölçüyor).
- Ekran görüntüleri koyu ve açık temada mockup 2 ve 6 ile karşılaştırıldı.
- CI: önceki commit `8625351` için koşu 51619044158 yedi işte de yeşil; `macos-smoke` dahil.
- Canlı test (2026-12-24, kullanıcı, Windows): AF-1 … AF-9 geçti. AF-9'da Codex'in biten satırında dosya adı (`codex-plan.md`) göründü; AF-2 ve AF-4'ün kayıtları diskte ayrıca denetlendi.
- **Doğrulanmayan:** macOS ve Linux'ta dış dosya yolları (kod ve bir sembolik bağlantı testi var, bu bilgisayarda koşmadı).

### Değişen nesneler / dosyalar
- Rust: `src-tauri/src/outside.rs` ve `commands/outside.rs` (yeni); `commands/fs.rs`, `adfs.rs`, `error.rs`, `lib.rs`.
- Arayüz: `lib/outsidePath.ts`, `features/viewer/` (`OutsideBanner`, `followAgent`, `viewerUi`, `outsideFiles`, `CsvView`, `MermaidBlock`, `PreviewNotes`, `mdPlugins`), `features/agents/`, `features/review/`, `features/composer/`, `features/terminal/`, `app/App.tsx`, metin dosyaları.
- Test: `e2e/agent-files.spec.ts`, `src/e2e/agentFilesFixtures.ts` ve birim testleri.
- Belge: kullanım kılavuzu ve kısayollar (İngilizce, Türkçe), `DESIGN_SYSTEM.md`, `docs/DECISIONS.md` (D-098), `docs/manual-tests.md` (AF-1 … AF-9), `THIRD_PARTY_NOTICES`.

### Yapılmayanlar ve açık kalanlar
- **İzlemede değişen satırların yeşil vurgusu** (mockup ekran 6) yok: hook'lar hangi satırın değiştiğini bildirmiyor. Fark için Review kullanılır.
- **İzleme dış dosyaları atlar:** dış dosyaya erişim yalnızca tıklamayla verilir.
- **Çalışma alanı dışındaki kod dosyaları açılmaz** (onaylanan tür listesi). Başka bir klasördeki worktree'de çalışan ajanın `.ts` dosyası buna takılır.
- **Ret listesi ada bakar:** izin verilen türde ve başka adla duran bir kimlik dosyası, kullanıcı tıklarsa açılır.
- **`review.spec.ts` yük altında kararsız:** test fareyi editör hazır olmadan gezdirebiliyor. Bu işin parçası olmadığı için dokunulmadı.

### ⚠ Senden beklenenler (şimdi)
Senden beklenen bir şey yok.

### Sonraki oturum için not
Canlı test: `npm --prefix apps/desktop run tauri dev`, Kotilo dışındaki bir terminalden. Hub değişmedi, yeniden derlemek gerekmez. Rust tarafı değişti, ilk açılış derleme bekletir. Sorun çıkarsa dış dosya kuralları `outside.rs`, biten satırın dosya listesi `timelineLogic.ts` içindeki `turnFiles`.
