# Kotilo terminalinde Ctrl+Enter ve Shift+Enter'ın ayırt edilmesi

**Durum:** BLOKE (kullanıcı kenara aldı)
**Tarih:** 2026-12-08 (son güncelleme: 2026-12-08)
**Etkilenen yer:** `apps/desktop` (xterm.js sürümü ve terminal ayarları). SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Claude Code çalışırken yazılan bir mesaj kuyruğa giriyor. Diğer terminallerde Claude Code bu mesajı hemen göndermek için Ctrl+Enter öneriyor, Kotilo'da ise Ctrl+X ardından Ctrl+S istiyor. Bunun nedeni, Kotilo'nun terminal bileşeninin Ctrl+Enter'ı düz Enter olarak göndermesi. Çözüm, terminalin kitty klavye protokolünü desteklemesi; Ctrl+Enter ve Shift+Enter o zaman ayrı tuşlar olarak programa ulaşır.

### Arka plan
- **Kitty klavye protokolü:** Bir programın terminalden "tuşları ayırt edilebilir biçimde gönder" isteyebildiği yaygın bir standart. Program `ESC[>1u` ile protokolü açar, `ESC[?u` ile desteği sorar. Terminal Ctrl+Enter'ı `ESC[13;5u`, Shift+Enter'ı `ESC[13;2u` olarak gönderir.
- **Claude Code'un belgesi** (code.claude.com/docs/en/keybindings ve terminal-config): "hemen gönder" eyleminin (`chat:sendNow`) varsayılan tuşları "Ctrl+Enter, Ctrl+X Ctrl+S". Belge şunu da söylüyor: genişletilmiş tuş bildirmeyen terminaller Ctrl+Enter'ı düz Enter olarak gönderiyor; Ctrl+X Ctrl+S her terminalde çalışan yedek. Kitty protokolünü destekleyen terminallerde Shift+Enter ayarsız çalışıyor (Claude Code 2.1.269 ve sonrası). Belge hangi kaçış dizilerini kabul ettiğini ve ipucunu neye göre seçtiğini yazmıyor.
- **ConPTY:** Windows'ta terminal ile program arasındaki katman. Kotilo, Windows Terminal 1.25 ile aynı ConPTY paketini getiriyor (D-055).
- **xterm.js:** Kotilo'nun terminal bileşeni. Kullanılan sürüm 6.0.0 (Aralık 2025'ten beri son kararlı sürüm). Bu sürümde kitty protokolü yok. 6.1 beta serisinde (beta.340, 27 Kasım 2026) `vtExtensions.kittyKeyboard` ve `vtExtensions.win32InputMode` seçenekleri var.

**Deney (2026-12-08):** Küçük bir Rust programı, Kotilo'nun ConPTY'si üzerinden bir Node betiği çalıştırdı. Betik kitty protokolünü istedi ve aldığı baytları yazdı. Program ConPTY'ye bir terminal gibi tuş gönderdi.

| Ölçüm | Sonuç |
|---|---|
| ConPTY açılışta terminale ne gönderiyor? | `ESC[?9001h` (win32-input-mode isteği). Windows'un kendi ConPTY'si bu isteği göndermiyor. |
| Programın kitty isteği (`ESC[>1u`, `ESC[?u`) nereye gidiyor? | ConPTY değiştirmeden terminale iletiyor. Protokolü terminal uygulamalı. |
| Ctrl+Enter win32-input-mode ile gönderilirse | Program `0a` (Ctrl+J) alıyor. Ayırt ediliyor ama "yeni satır" tuşu olarak. İşe yaramaz. |
| Ctrl+Enter kitty biçiminde (`ESC[13;5u`) gönderilirse | Program tam olarak `ESC[13;5u` alıyor. |
| Shift+Enter kitty biçiminde (`ESC[13;2u`) gönderilirse | Program tam olarak `ESC[13;2u` alıyor. |

Sonuç: Kotilo'nun terminali kitty protokolünü uygularsa, Ctrl+Enter ve Shift+Enter Claude Code'a değişmeden ulaşıyor.

### Kapsam / Kapsam dışı
**Kapsam:** Terminalde kitty klavye protokolünün açılması, testler ve canlı doğrulama (Claude Code'da Ctrl+Enter ile hemen gönderme, Shift+Enter ile yeni satır, ipucunun Ctrl+Enter göstermesi).
**Kapsam dışı:** Windows'un kendi ConPTY'si ile kullanım (Ayarlar'da paketle gelen ConPTY kapatılırsa). Kitty dizilerinin oradan geçip geçmediği ayrıca denenmedi.

### Plan
- [ ] 1. Seçenek kararı (aşağıdaki tablo).
- [ ] 2. Seçenek 1 ise: `@xterm/xterm` ve kullanılan eklentileri aynı beta serisine yükseltmek, `vtExtensions: { kittyKeyboard: true }` açmak.
- [ ] 3. Bütün arayüz testleri, derleme ve Playwright e2e testleri; terminal davranışında (yapıştırma, kısayollar, resimler, arama) gerileme olmadığını görmek.
- [ ] 4. Kitty protokolü için birim testi: `ESC[?u` sorgusuna cevap ve Ctrl+Enter / Shift+Enter kodlaması.
- [ ] 5. Canlı test (kullanıcı): Claude Code'da ipucu, Ctrl+Enter ile hemen gönderme, Shift+Enter ile yeni satır. Ayrıca PowerShell, Codex ve OpenCode'da normal yazmanın bozulmadığı.
- [ ] 6. Karar kaydı (D-093), THIRD_PARTY_NOTICES sürüm satırları.

**Seçenekler**

| # | Seçenek | Artısı | Eksisi |
|---|---|---|---|
| 1 | xterm.js 6.1 beta'ya geçip `kittyKeyboard` seçeneğini açmak | Protokolün tamamı, xterm.js ekibinin bakımında. VS Code de xterm.js beta sürümlerini kullanıyor. | Beta bağımlılığı. Eklentilerin (webgl, image, search, fit, unicode11, web-links) de beta sürümlerine geçmesi gerekiyor. Gerileme riski e2e ve canlı testle karşılanmalı. |
| 2 | xterm.js 6.0'da kalıp protokolün küçük bir bölümünü Kotilo'da yazmak (sorguya cevap, aç/kapat, yalnızca Enter tuşlarının kodlanması) | Bağımlılık değişmiyor, değişiklik küçük. | Protokolü destekliyor gibi görünüp yalnızca birkaç tuşu kodluyor. Protokolün diğer tuşlarını bekleyen programlar tutarsız davranabilir. Bakımı bizde kalıyor. |

Önerim 1. Nedeni: protokolün yarım bir kopyasını yazmak, Claude Code dışındaki programlarda bulunması zor hatalar doğurabilir. Beta riski de testlerle ölçülebilir. 6.1 kararlı sürümü çıkınca beta'dan ona geçilir.

### Riskler ve varsayımlar
- Claude Code'un ipucunu kitty desteğine göre seçtiği varsayılıyor; belge bunu açıkça yazmıyor. Canlı testte görülecek.
- Kitty protokolü açıkken program istediği sürece bütün tuşlar yeni biçimde gidiyor. Bu, protokolün doğru davranışı. Protokolü istemeyen programlar (PowerShell, cmd) etkilenmiyor.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Seçenek 1 (xterm.js 6.1 beta) mi, seçenek 2 (küçük, kendi yazdığımız destek) mi? | Bağımlılık değişikliği ürünün bütün terminallerini etkiliyor | Evet | |
| 2 | Çalışma sırasında dev Kotilo'yu açmamak | Arayüz dosyaları değişince uygulama yeniden yükleniyor ve sekmeler kapanıyor | Hayır | |

### Kararlar
- 2026-12-08: Kullanıcı "ctrl+enter konusuna geçelim" dedi. Deney yapıldı (Arka plan bölümündeki tablo); seçenek kararı bekleniyor.
- 2026-12-08: Kullanıcı "şimdilik bunu kenarda tutalım" dedi. Kod değişikliği yapılmadı. Geri dönüldüğünde ilk adım seçenek kararı (1: xterm.js 6.1 beta, 2: küçük kendi desteğimiz); o zamana kadar xterm.js 6.1 kararlı sürümü çıkmışsa seçenek 1 beta riski olmadan uygulanabilir. Deney programı geçici klasördeydi (scratchpad/conprobe), saklanmadı.

## B. RAPOR (iş bittikten sonra)
