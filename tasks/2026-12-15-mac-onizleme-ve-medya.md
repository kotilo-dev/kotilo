# Mac'te dosya önizlemesinin görünmemesi ve ses/video önizlemesi

**Durum:** KISMEN TAMAMLANDI
**Tarih:** 2026-12-15 (son güncelleme: 2026-12-15)
**Etkilenen yer:** `apps/desktop` (React arayüzü ve Rust tarafındaki `adfs` dosya sunucusu); SAP'a yazma yok

## A. BRIEF (işe başlamadan önce)

### Özet
Mac'te terminalin dosya listesindeki önizleme görünmüyor. Bunun nedeni, uygulamanın dosyaları webview'e sunduğu adresin yalnızca Windows biçiminde yazılmış olması. Bu adresi her platformda doğru biçimde üreteceğiz. Ardından görüntüleyici paneline ve terminal dosya listesine ses ve video önizlemesini ekleyeceğiz.

### Arka plan
- **Görüntüleyici paneli (viewer):** Dosyaları sekme olarak açan sağ panel. Dosya türüne göre bir "renderer" seçilir (`getRenderer.ts`): markdown, metin, html, pdf, resim, svg. Bunların dışında kalan ikili dosyalar "desteklenmiyor" olarak gösterilir.
- **Terminal dosya listesi:** Ctrl+Shift+O ile açılan, terminal çıktısında geçen dosyaları listeleyen pencere (`TerminalFilesPanel.tsx`). Sağ tarafında hafif bir önizleme alanı var.
- **`adfs` protokolü:** Rust tarafındaki küçük dosya sunucusu (`src-tauri/src/adfs.rs`). Resim ve HTML dosyaları webview'e IPC (uygulama içi komut kanalı) yerine bir URL üzerinden verilir. Tauri bu özel protokolü Windows'ta `http://adfs.localhost/...`, macOS ve Linux'ta ise `adfs://localhost/...` adresiyle sunar.
- **Bulunan kök neden:** `lib/ipc.ts` içindeki `adfsUrl` fonksiyonu adresi her zaman Windows biçiminde (`http://adfs.localhost`) üretiyor. Uygulamanın CSP'si (Content Security Policy, yani webview'in hangi adreslerden içerik yükleyebileceğini sınırlayan kural) da yalnızca bu adrese izin veriyor. Bu yüzden Mac'te `adfs` üzerinden yüklenen her şey bozuk. Kodu okuyarak çıkardığım etkiler şunlar:
  - Terminal dosya listesinde resim ve svg önizlemesi görünmez.
  - Görüntüleyici panelinde resim ve svg, HTML önizlemesi ve markdown içindeki resimler de aynı nedenle bozuk olmalı.
  - Metin önizlemesi ve PDF etkilenmez, çünkü bunlar IPC üzerinden okunuyor.
- **Ses ve video için gereken:** Webview'in kendi `<audio>` ve `<video>` oynatıcısı `adfs` adresinden çalabilir. Ancak bugünkü sunucu her isteğe dosyanın tamamını belleğe okuyup gönderiyor ve HTTP Range isteklerini (dosyanın yalnızca bir parçasını isteme) desteklemiyor. Bu iki nedenle bugünkü haliyle video çalmaz:
  - macOS'taki WKWebView, video için 206 Partial Content (Range) yanıtı bekliyor. Bu yanıt gelmezse video hiç oynamıyor.
  - Windows'ta Range desteği yokken ileri sarma çalışmaz, büyük bir videoda ise tüm dosya belleğe yüklenir.
- **Format desteği:** Hangi formatların çalacağı platforma göre değişir. Windows'ta Chromium tabanlı WebView2 mp4 (H.264), webm, mp3, wav, ogg, m4a ve flac dosyalarını çalar. macOS'ta WKWebView mp4, mov, m4a, mp3 ve wav dosyalarını kesin çalar, webm ve ogg desteği ise macOS sürümüne bağlı. Çalınamayan bir dosyada kullanıcıya "Bu dosya burada oynatılamıyor, varsayılan uygulamada aç" seçeneği gösterilecek.

### Kapsam / Kapsam dışı
**Kapsam:**
- `adfsUrl` adresinin her platformda doğru biçimde üretilmesi.
- Uygulamanın CSP'sine ve `adfs` yanıtlarının CSP başlığına Mac ve Linux adresinin eklenmesi.
- `adfs` sunucusuna Range desteğinin eklenmesi: büyük dosyanın tamamı belleğe okunmayacak, yalnızca istenen parça okunacak.
- Yeni `audio` ve `video` renderer türleri: görüntüleyici panelinde ve terminal dosya listesinde oynatıcı gösterilecek.
- İngilizce ve Türkçe arayüz metinleri ile testler.

**Kapsam dışı:**
- Format dönüştürme. ffmpeg gibi bir araç eklemiyoruz; yalnızca webview'in kendi çalabildiği formatlar oynatılacak.
- Ses dosyası için dalga biçimi (waveform) gösterimi.

### Plan
- [x] 1. `adfsUrl` fonksiyonunu `platformId()` değerine göre yazmak: Windows'ta `http://adfs.localhost`, macOS ve Linux'ta `adfs://localhost`. Birim testleri iki biçim için de güncellenecek.
- [x] 2. CSP'yi güncellemek: `tauri.conf.json` içindeki `img-src`, `frame-src` ve yeni `media-src` kurallarına ve `adfs.rs` içindeki `CSP` sabitine `adfs://localhost` eklenecek.
- [x] 3. `adfs.rs` sunucusuna Range desteği eklemek: `Range` başlığına 206 yanıtı ve `Content-Range` başlığı dönülecek, `Accept-Ranges` başlığı eklenecek, dosyanın yalnızca istenen kısmı okunacak. Rust birim testleri yazılacak.
- [x] 4. `getRenderer` fonksiyonuna `audio` (mp3, wav, ogg, oga, m4a, aac, flac, opus) ve `video` (mp4, m4v, webm, mov, ogv) türlerini eklemek. Yeni bir `MediaView` renderer'ı, oynatma hatasında "varsayılan uygulamada aç" seçeneğini gösterecek.
- [x] 5. Terminal dosya listesindeki `FilePreview` bileşenine aynı oynatıcıyı eklemek. Bugün pdf için gösterilen "önizleme yok" mesajı da yerinde kalacak.
- [ ] 6. Doğrulama: UI, Rust ve Clippy testleri ile e2e ekran görüntüsü alınacak. Mac'te gerçek bir test gerekiyor (aşağıdaki tabloya bak).

### Riskler ve varsayımlar
- **Mac'te doğrulama:** Bu bilgisayar Windows. Mac adres biçimini Tauri'nin belgelenmiş davranışına ve kodun incelenmesine dayanarak düzeltebilirim, ama Mac'te çalıştığını burada kanıtlayamam. Mac'teki son kontrol sende olacak. CI'daki macOS derlemesi yalnızca kodun derlendiğini ve testlerin geçtiğini gösterir.
- **Range desteğinin etkisi:** Range eklemek resim ve HTML davranışını değiştirmemeli, çünkü `Range` başlığı olmayan istekler bugünkü gibi tam yanıt alacak. Var olan testler bu durumu korumalı.
- **Varsayım:** Mac'te görmediğin şeyin resim veya svg önizlemesi olduğunu varsayıyorum. Metin dosyalarının önizlemesi de görünmüyorsa ayrı bir neden daha var demektir. Bu yüzden aşağıda soruyorum.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Mac'te hangi dosyaların önizlemesi görünmüyor: yalnızca resim veya svg mi, yoksa metin ve md dosyaları da mı? | Kod incelemesi yalnızca resim, svg ve HTML'i açıklıyor. Metin önizlemesi de yoksa başka bir neden aranmalı. | Hayır (1. ve 2. adımlar her durumda gerekli) | |
| 2 | Ses ve video planı (3., 4. ve 5. adımlar) uygun mu? | Bu kısım yeni bir özellik ve dosya sunucusunda değişiklik içeriyor. | Evet | |
| 3 | Mac'te son kontrol: resim, ses ve video önizlemesini denemek | Bu bilgisayarda Mac yok. | Hayır (iş bitince) | |

### Kararlar
- 2026-12-15: Kök neden kod okunarak bulundu. `adfsUrl` ve CSP yalnızca Windows biçimini kullanıyor.
- 2026-12-15: Kullanıcı cevapları: Mac'te görünmeyen yalnızca resim önizlemesi (metin çalışıyor, bu kök nedenle uyumlu). Ses ve video planı onaylandı.
- 2026-12-15: Range yanıtı en çok 4 MiB ile sınırlandı. Tauri'nin kendi `asset` protokolü de benzer bir sınır kullanıyor. Oynatıcı devamını kendisi istiyor, böylece uzun bir video belleğe tamamen alınmıyor.

## B. RAPOR (iş bittikten sonra)
### Sonuç
Kod tamamlandı ve Windows tarafında testlerle doğrulandı. Mac'te resim önizlemesi kod düzeyinde düzeltildi. Ses ve video önizlemesi hem görüntüleyici panelinde hem terminal dosya listesinde var. Mac'te ve gerçek uygulamada canlı deneme henüz yapılmadı.

### Yapılanlar
- `adfsUrl` artık adresi platforma göre üretiyor: Windows'ta `http://adfs.localhost`, macOS ve Linux'ta `adfs://localhost`. Bu iş için yeni `adfsOrigin` fonksiyonu eklendi. Mac'teki resim sorununun kök nedeni buydu.
- Uygulamanın CSP'sine ve `adfs` yanıtlarının CSP başlığına Mac adresi eklendi. Ses ve video için yeni `media-src` kuralı tanımlandı.
- `adfs` sunucusu artık Range isteklerine `206 Partial Content` ile cevap veriyor ve diskten yalnızca istenen parçayı okuyor (en çok 4 MiB). Geçersiz bir aralık için `416` döndürülüyor. Range başlığı olmayan istekler eskisi gibi dosyanın tamamını alıyor, bu yüzden resim ve HTML davranışı değişmedi.
- Yeni `audio` ve `video` dosya türleri eklendi. Ses uzantıları: mp3, wav, ogg, oga, opus, m4a, aac, flac. Video uzantıları: mp4, m4v, webm, mov, ogv.
- Yeni `MediaView` bileşeni webview'in kendi oynatıcısını gösteriyor. Dosya oynatılamazsa "Bu dosya burada oynatılamıyor" mesajını ve "Varsayılan uygulamayla aç" düğmesini gösteriyor. Bileşen görüntüleyici panelinde ve terminal dosya listesinde kullanılıyor.
- İngilizce ve Türkçe metinler eklendi. İki yorumdaki eski adres ifadesi düzeltildi.

### Nasıl doğrulandı
- **Rust:** `cargo test -p agenthub adfs` çalıştırıldı ve 12 testin hepsi geçti. Yeni testler Range başlığı biçimlerini, 4 MiB sınırını, kısmi okumayı ve 206/416 başlıklarını kapsıyor.
- **Clippy:** `cargo clippy --workspace --all-targets -- -D warnings` uyarısız tamamlandı.
- **UI derlemesi ve testleri:** `npm run build` başarılı oldu. Tüm birim testleri geçti: 130 dosyada 1240 test. Bunlara iki adres biçimi için `adfsUrl` testleri ve yeni dosya türü eşlemesi testleri de dahil.
- **e2e:** `terminal-extras.spec.ts` dosyasındaki 8 testin hepsi geçti. Yeni testte terminal dosya listesinde bir `.wav` dosyası seçiliyor. Oynatıcının göründüğü, dosyanın `adfs` adresinden yüklendiği ve süresinin 1 saniye olarak okunduğu kontrol ediliyor. Ses dosyası sessiz ve oynat düğmesine basılmıyor. Ekran görüntüsü `apps/desktop/test-results/screens/terminal-files-audio.png` dosyasında; oynatıcının düzgün göründüğüne kendim baktım.
- **Doğrulanamayanlar:**
  - Mac'te gerçek çalışma doğrulanmadı, çünkü bu bilgisayar Windows.
  - Gerçek Tauri uygulamasında (`tauri dev`) video oynatma ve ileri sarma denenmedi. e2e testinde `adfs` sunucusu Playwright ile taklit ediliyor; gerçek Range kodu yalnızca Rust birim testleriyle sınandı.

### Değişen nesneler / dosyalar
- `apps/desktop/src/lib/ipc.ts`, `ipc.test.ts`: `adfsOrigin`, platforma göre `adfsUrl`.
- `apps/desktop/src-tauri/tauri.conf.json`: CSP.
- `apps/desktop/src-tauri/src/adfs.rs`: CSP, Range desteği, testler.
- `apps/desktop/src/features/viewer/getRenderer.ts`, `getRenderer.test.ts`: ses ve video türleri.
- `apps/desktop/src/features/viewer/renderers/MediaView.tsx` (yeni dosya), `ViewerPanel.tsx`.
- `apps/desktop/src/features/terminal/TerminalFilesPanel.tsx`.
- `apps/desktop/src/app/i18n/en.ts`, `tr.ts`.
- `apps/desktop/src/e2e/setup.ts`, `apps/desktop/e2e/terminal-extras.spec.ts`.
- `apps/desktop/src/features/viewer/renderers/MarkdownView.tsx`, `mdLinks.ts`: yalnızca yorum değişti.

### Yapılmayanlar ve açık kalanlar
- Commit yapılmadı, çünkü yalnızca istendiğinde yapılıyor.
- `.mkv` ve `.avi` eklenmedi, çünkü iki webview de bu dosyaları genelde oynatamıyor. Bu dosyalar eskisi gibi "desteklenmiyor" görünümüne düşüyor.
- Format dönüştürme ve ses dalga biçimi kapsam dışı bırakıldı.

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | Mac'te bir resmi hem terminal dosya listesinde (Ctrl+Shift+O) hem görüntüleyici panelinde aç | Mac'te bu makineden doğrulama yapılamıyor | Sürümden önce | Hayır |
| 2 | Mac'te ve Windows'ta bir mp4 videoyu ve bir mp3 dosyasını aç: oynat, ileri sar | Gerçek Range davranışı yalnızca birim testleriyle sınandı | Sürümden önce | Hayır |
| 3 | İstersen commit iste | Commit yalnızca istendiğinde yapılıyor | Düşük | Hayır |

### Sonraki oturum için not
Kod yazıldı ve testler geçti; değişiklikler commit edilmedi. Mac'te ve canlı uygulamada medya oynatılamazsa ilk bakılacak yer `adfs.rs` içindeki Range yanıtı (`206` ve `Content-Range` başlığı) ile CSP'deki `media-src` kuralı.
