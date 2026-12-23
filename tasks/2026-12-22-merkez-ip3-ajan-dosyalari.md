# Merkez İP3: ajanın ürettiği dosyalar Kotilo içinde

**Durum:** BAŞLAMADI
**Tarih:** 2026-12-22 (son güncelleme: 2026-12-22)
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
- [ ] 1. Güncel dalda doğrula; farkları "Bulgular" başlığına yaz.
- [ ] 2. **Biten turun dosyaları:** ajan durduğunda gelen kutusu satırı, o turda dokunulan dosyaları ad olarak gösterir (en çok iki ad ve "+N"). Ada tıklamak dosyayı açar (Markdown önizlemede, diğerleri düzenleyicide); Review diff'i açar. Veri etkinlik kayıtlarındaki edit ve write girdilerinden gelir (`touchedPaths`); tur sınırı için son kullanıcı mesajından sonraki girdiler süzülür.
- [ ] 3. **Çalışma alanı dışındaki dosyalar:** terminalde geçen ve var olan mutlak yollar da bağlantı olur; Done satırındaki dış dosyalar da açılır. Dosya görüntüleyicide salt okunur açılır; sekmede "Outside workspace · read-only" etiketi, başlıkta uyarı şeridi ve "Enable editing" düğmesi durur. Düzenleme dosya başına açılır ve Kotilo kapanana kadar geçerlidir; "Lock again" ile geri alınır.
- [ ] 4. **Dış dosya güvenliği (kural 3):**
  - Erişim yalnızca kullanıcının tıkladığı tek dosyaya verilir, klasöre değil. İzin listesi bellekte tutulur, diske yazılmaz.
  - Yeni Rust komutları `fsguard`'ı gevşetmez; ayrı komut ve ayrı izin listesi kullanır (örnek ad: `fs_read_outside`, `fs_write_outside`).
  - Ret listesi: aşağıdaki "Senden beklenenler" tablosundaki 2 numaralı satır. Ret listesindeki yol ne bağlantı olur ne açılır.
  - Dış dosyada HTML işlenmez, kaynak metin olarak açılır. Boyut sınırı çalışma alanı içindeki dosyalarla aynıdır.
- [ ] 5. **Geniş okuma:** görüntüleyici terminal sütununun üstüne genişleyebilir. Terminal gizlenir ama boyutu değişmez; "Back to terminal" ya da `Esc` ile aynen geri gelir.
- [ ] 6. **Markdown önizlemesi:** Mermaid blokları çizilir, GitHub uyarı kutuları (`> [!NOTE]`) biçimlenir, başlık anahattı eklenir (Preview'da solda; Split'te gizlenir). Mermaid yeni bağımlılıktır: tembel yüklenir, katı güvenlik düzeyinde çalışır (HTML etiketleri ve tıklama kapalı), lisansı `THIRD_PARTY_NOTICES` dosyasına eklenir.
- [ ] 7. **Önizlemeden ajana not:** önizlemede seçilen metin, mevcut inceleme notu mekanizmasıyla (`reviewNotes.ts`) mesaj kutusuna alıntı olarak eklenir. Mesaj kutusunda not sayısı görünür.
- [ ] 8. **CSV ve TSV:** tablo olarak görünür; Table | Source ile kaynak görünümüne geçilir. Büyük dosyada satırlar sanallaştırılır (`@tanstack/react-virtual` zaten var).
- [ ] 9. **Ajanı izle** (isteğe bağlı düğme, varsayılan kapalı): açıkken görüntüleyici, ajanın o an düzenlediği dosyaya geçer; sekme "Following <ajan>" yazar. Kullanıcı bir sekmeye elle geçince izleme durur.
- [ ] 10. Testler: ret listesi, dış dosya izin listesi, tur sınırı süzgeci, CSV ayrıştırma, geniş okumada `pty_resize` olmaması; e2e ekran görüntüleri; İngilizce ve Türkçe metinler; yardım belgeleri; `docs/DECISIONS.md`.
- [ ] 11. Kullanıcıyla canlı test: ajana çalışma alanına bir plan dosyası (`.md`) ve çalışma alanı dışına bir not dosyası yazdır; ikisini de Kotilo içinde aç, ilkini düzenleyip kaydet.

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
| 1 | Planı onaylamak | `fsguard` dışında yeni bir dosya erişim yolu açılıyor | Evet | |
| 2 | Ret listesini onayla. Öneri: ajanların giriş ve belirteç dosyaları (`.credentials.json`, `credentials.json`, `auth.json`, `token.json`, `oauth*.json`), `.env` ve `.env.*`, `.netrc`, `.npmrc`, `.pypirc`, `.git-credentials`, `.ssh/` altı, `id_rsa*` ve `id_ed25519*`, `*.pem`, `*.key`, `*.pfx`, `*.p12`, `.aws/credentials`, `.azure/` ve `.config/gcloud/` altı. Kalıp geniş tutulmaz: `design-tokens.md` gibi adlar açılabilmeli | Kural 3; liste eksik kalırsa kimlik bilgisi dosyası açılabilir | Evet | |
| 3 | Dış dosyada açılabilir türleri onayla. Öneri: Markdown, düz metin, log, JSON, YAML, TOML, CSV, TSV, görsel, PDF. Diğerleri "çalışma alanı dışında açılamaz" der | İkinci savunma hattı | Evet | |
| 4 | Mermaid bağımlılığını onayla | Paket boyutu ve yeni üçüncü taraf lisansı | Madde 6 için Evet | |

### Kararlar
- 2026-12-20: Çalışma alanı dışındaki dosya salt okunur açılır; düzenleme dosya başına elle açılır ve oturum boyunca geçerlidir (kullanıcı, seçenek A).
- 2026-12-20: Kimlik bilgisi görünümlü yollar hiç açılmaz; erişim tıklanan tek dosyaya verilir, klasöre değil.
- 2026-12-20: Zengin Markdown düzenleyici alınmaz; Edit ve Split yeter. Parça bazında kabul ve ret alınmaz; CLI ajanları dosyayı doğrudan yazıyor.
- 2026-12-22: Planın ilk halindeki "`context` modülündeki yol süzgeci yeniden kullanılır" cümlesi kodla uyuşmuyor; öyle bir süzgeç yok. Ret listesi bu işte yazılır.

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
