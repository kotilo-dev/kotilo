# Merkez İP5: panel ayrımı, varsayılan yerleşim, kısayollar

**Durum:** TAMAMLANDI
**Tarih:** 2026-12-22 (son güncelleme: 2026-12-28)
**Sıra:** paralel (ön koşul yok; diğer adımlarla aynı anda yürüyebilir). Genel plan: [2026-12-22-merkez-genel-plan.md](2026-12-22-merkez-genel-plan.md)
**Etkilenen yer:** `apps/desktop` (tema türetimi, yerleşim varsayılanı, tuş yönlendirme). Rust tarafı, hub ve PTY değişmez. SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Paneller bugün birbirine karışıyor, çünkü yüzey seviyeleri arasındaki fark çok küçük. Üç net düzlem ve paneller arasında boşluk bunu çözer. Aynı pakette yeni kurulumun varsayılan yerleşimi terminale yer açar ve terminalle çakışan iki kısayol düzeltilir.

### Arka plan
- `apps/desktop/src/app/theme/derive.ts`: koyu temada pencere zemini tema zemininin çeyrek koyusu; yüzeyler zemine metin rengini %1,8, %3, %4,5, %6,5 ve %8 karıştırarak üretiliyor (`step(0.018)` … `step(0.08)`). Metin renkleri `readable()` ile `grounds = [bg, surface.s2, surface.s4]` üzerinde 4,5:1'e çekiliyor.
- Kotilo Dark'ta pencere zemini (`#0b0c0f`) ile panel gövdesi arasındaki kontrast yaklaşık 1,05:1; panel ile yükseltilmiş kart arasında 1,07:1. Göz bu farkı zor ayırır.
- Kenarlıklar %6 beyaz. 26 Kasım'daki "katmanlı derinlik" turu (`apps/desktop/src/index.css`, "Surface depth" bölümü) geçiş ve ışık ekledi, ama seviyelerin kendisi yakın kaldı.
- Varsayılan yerleşim (`apps/desktop/src/stores/layoutStore.ts`, `DEFAULT_LAYOUT`): sol %22, terminal %46, görüntüleyici %32, zaman akışı 300 px, hepsi açık. 1440 px genişlikte terminale yaklaşık 499 px kalıyor. Görüntüleyici yalnızca son sekmesi kapatılınca gizleniyor (`viewer.autoHide`); ilk açılışta boş duruyor.
- `Ctrl+B` (sol sütun) ve `Ctrl+J` (terminal sütunu) terminal odaktayken de uygulamada kalıyor: `features/terminal/keyRouting.ts`, `GLOBAL_BINDINGS` içinde `Mod+B` ve `Mod+J`. Bu, 2026-09-27 tarihli kullanıcı kararı ("VS Code düzeni"; `app/App.tsx` içindeki not). Sonuç: tmux ön eki (`Ctrl+B`) ve Claude Code'un yeni satır tuşu (`Ctrl+J`) Kotilo terminalinde çalışmıyor.
- Kısayol kapsamları belgede tanımlı: Global, Not-terminal, Terminal-local (`apps/desktop/docs/keybindings.md`). `Ctrl+P` bugün Not-terminal kapsamında.
- WebView2 tarayıcı kısayolları kapalı (`platform::webview::disable_browser_accelerator_keys`), yani `Ctrl+Shift+J` DevTools'u açmaz.

Mockup: ekran 7 (bugünkü ve yeni yüzeyler ölçülen kontrastla, 1440 px'te sütun genişlikleri, kısayol tablosu). Diğer ekranların hepsi yeni yüzeylerle çizildi.

### Kapsam / Kapsam dışı
- Kapsam: yüzey seviyeleri, panel adaları, kenarlık, odak işareti, metin kontrastı, yeni kurulum yerleşimi, iki kısayol.
- Kapsam dışı: cam efekti, yeni marka rengi, yeni varsayılan tema. 28 tema ve açık tema korunur; yalnızca türetim kuralı değişir.

### Plan
- [x] 1. Güncel dalda doğrula; farkları "Bulgular" başlığına yaz.
- [x] 2. **Üç yapısal düzlem:** zemin (pencere ve raylar), panel, yükseltilmiş (kart, seçili öğe, açılır pencere). Komşu düzlemler arasında en az 1,13:1 kontrast hedeflenir. Kotilo Dark için başlangıç değerleri: panel %7 (`#1a1b1f`), yükseltilmiş %12 (`#25272a`).
- [x] 3. **Terminal ve önizleme içe gömük kalır:** en koyu yüzey onlardır, böylece ana içerik çerçeveden ayrılır.
- [x] 4. **Panel adaları:** paneller arasında 6 px boşluk ve 10 px köşe. Ayrımı kıl kenarlık değil, boşluktan görünen zemin yapar.
- [x] 5. **Kenarlık** yalnızca aynı düzlemdeki bölmeler arasında kalır ve %10'a çıkar.
- [x] 6. **Odak:** odaktaki panelin başlığı vurgu rengiyle işaretlenir (mockup'ta başlığın solundaki dikey çizgi); klavye odağının hangi panelde olduğu görülür.
- [x] 7. **Metin renkleri** yeni yüzeylere göre yeniden türetilir. Yardımcı metin yükseltilmiş yüzeyde 4,5:1'in altına düşüyor (bugünkü renkle 3,8:1); `readable()` zemin listesine yeni düzlemler eklenir.
- [x] 8. **Tek noktadan değişiklik:** `derive.ts` ve `index.css` içindeki "Surface depth" bölümü. 28 tema ve açık tema aynı kuralı izler; `designRules.test.ts` ve `DESIGN_SYSTEM.md` (§2.1 yüzey tablosu, §4) güncellenir.
- [x] 9. **Yeni varsayılan yerleşim:** görüntüleyici ve zaman akışı kapalı başlar, sol sütun %24, terminal kalanı alır (1440 px'te ray 56, sol 332, terminal 1052). Görüntüleyici bir dosya açılınca, zaman akışı düğmesine basılınca açılır. Kayıtlı kullanıcı yerleşimine dokunulmaz.
- [x] 10. **Kısayollar** (genel plandaki 1 numaralı karar onaylanınca):
  - `Ctrl+B` ve `Ctrl+J` Not-terminal kapsamına geçer: terminal odaktayken kabuğa gider, terminal dışında bugünkü gibi çalışır.
  - Yeni Global kısayollar: `Ctrl+Shift+B` sol sütun, `Ctrl+Shift+J` terminal sütunu. Görüntüleyici `Ctrl+Shift+U` olarak kalır.
  - `keybindings.md` (iki dil), komut paletindeki kısayol etiketleri ve yardım belgeleri güncellenir.
- [x] 11. Testler: `designRules.test.ts` (kontrast), `keyRouting` testleri (iki tuşun terminalde kabuğa gitmesi, yeni iki kısayolun global olması), yerleşim göçü; koyu ve açık temada e2e ekran görüntüleri; `docs/DECISIONS.md`.
- [x] 12. Kullanıcıyla canlı test: Kotilo terminalinde tmux aç ve `Ctrl+B` ön ekini dene; Claude Code'da `Ctrl+J` ile yeni satır aç; `Ctrl+Shift+B` ve `Ctrl+Shift+J` ile sütunları aç kapa.

### Bulgular (2026-12-28, kod ile karşılaştırma)
1. Planın varsayımları güncel kodda geçerli. `--surface-1` hem rayda hem menü, diyalog ve bildirimlerde kullanılıyordu; her biri ait olduğu düzleme taşındı.
2. Bazı koyu temalarda terminal zemini pencere zemininden açık (Nord, Frappé gibi). Yalnızca zemine göre %7 almak paneli terminalle aynı renge getiriyordu. Panel bu yüzden terminalden de en az 1,08:1 açık seçiliyor.
3. Saydam pencere ayarı (D-065) dolu panel adalarıyla çalışmaz hale gelirdi. Bu ayar açıkken adaların dolgusu yok, ince çerçevesi var.
4. `Cmd+B` ve `Cmd+J` macOS'ta kabuğa hiç gitmez; orada genel kısayol olarak kaldılar.
5. Yerleşim kaydı olmayan ama başka kaydı olan kurulum eski varsayılanı alıyor (`LEGACY_LAYOUT`).

### Kabul kriterleri
- Kotilo Dark, Kotilo Light ve en az üç katalog temasında panel sınırları ekran görüntüsünde kenarlık olmadan ayırt edilir.
- Bütün metin renkleri üzerinde durdukları yüzeyde 4,5:1'i korur (`designRules.test.ts`).
- Yeni kurulumda 1440 px genişlikte terminal en az 950 px alır.
- tmux ön eki ve Claude Code'un yeni satır tuşu Kotilo terminalinde çalışır.
- Güncelleyen kullanıcının yerleşimi değişmez.

### Riskler ve varsayımlar
- Yüzey değişikliği bütün temaları ve bütün ekranları etkiler. Tek türetim noktası dışında yapılan elle düzeltme tutarsızlık üretir.
- "Kayıtlı yerleşim" yalnızca kullanıcı bir şeyi değiştirdiyse diskte olabilir. Hiç değiştirmemiş mevcut kullanıcı, güncellemeden sonra yeni varsayılanı (görüntüleyici ve zaman akışı kapalı) görebilir. Kontrol et: yerleşim dosyası yoksa ama başka ayar ya da veri varsa kurulum "mevcut" sayılsın ve eski varsayılanı alsın.
- `Ctrl+B` alışkanlığı olan kullanıcı terminal odaktayken sol sütunu kapatamadığını fark edecek. Sürüm notunda ve ilk kullanımda kısa bir ipucu gerekir.
- macOS'ta karşılıkları `Cmd+B` ve `Cmd+J`; kabukla çakışmıyorlar. Değişiklik yalnızca Windows ve Linux için gerekli olabilir; `lib/keys.ts` içindeki `Mod` eşlemesine göre karar ver.
- Açık temada düzlem sırası ters işler (panel zeminden açık). Kontrast hedefi aynı, yön farklı.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Planı onaylamak | Bütün temaların görünümü değişiyor | Evet | Onaylandı: "son paketi bitirelim" (2026-12-28) |
| 2 | `Ctrl+B` ve `Ctrl+J` değişikliğini onayla (genel plandaki 1 numaralı karar) | 2026-09-27 tarihli kendi kararını değiştiriyor | Madde 10 için Evet | Aynı mesajla onaylandı sayıldı; değişiklik bir önceki mesajda açıkça yazılmıştı (2026-12-28) |
| 3 | Yüzey değerlerini üç temada ekran görüntüsüyle gör ve onayla | Değerler başlangıç önerisi; göz kararı gerekir | Madde 2–8'in kapanması için Evet | Onaylandı (2026-12-28) |

### Kararlar
- 2026-12-20: Paneller görsel olarak ayrışır; düz geçiş yerine üç net seviye (kullanıcı, B ajanının bulgusu üzerine).
- 2026-12-20: Görüntüleyici ve zaman akışı yeni kurulumda kapalı başlar.
- 2026-12-22: Yeni kısayol önerisi `Ctrl+Shift+B` ve `Ctrl+Shift+J`. Kodda ve belgede çakışma bulunmadı; WebView2 tarayıcı kısayolları kapalı.

## B. RAPOR (iş bittikten sonra)
### Sonuç
Paneller artık aralarındaki boşlukla ayrılıyor, yeni kurulumda terminal geniş açılıyor, `Ctrl+B` ve `Ctrl+J` terminale ulaşıyor. Kullanıcı renkleri onayladı ve canlı testi geçti (2026-12-28).

### Yapılanlar
- Üç düzlem (zemin, panel, yükseltilmiş) `derive.ts` ve `index.css` içinde tanımlandı; 26 türetilmiş temada ve iki Kotilo temasında komşu düzlemler en az 1,13:1.
- Panel adaları, 6 px boşluk, odak çizgisi. Terminal panelin içinde gömük duruyor.
- Yeni kurulum: görüntüleyici ve zaman akışı kapalı. Mevcut kurulumun yerleşimi değişmiyor.
- `Ctrl+Shift+B` ve `Ctrl+Shift+J` her yerde çalışıyor. Eski tuşa terminalde ilk kez basan mevcut kullanıcıya bir kez kısa not çıkıyor.
- Belgeler: kılavuz ve kısayollar (iki dil), `DESIGN_SYSTEM.md`, D-100, elle testler PN-1..PN-4.

### Nasıl doğrulandı
- Son sürümde: birim testleri 1308/1308, uçtan uca testler 201 geçti ve 1 atlandı (tanıtım videosu), UI derlemesi ve tip denetimi temiz. Rust ve hub değişmediği için onların testleri yeniden çalıştırılmadı.
- Yeni testler: 28 temanın düzlem ve metin kontrastı, 1440 px'te terminal genişliği (en az 950 px), iki tuşun terminale ulaşması, `Shift` biçimlerinin sütunları açıp kapatması, eski kurulumun yerleşimini koruması.
- Koyu, açık, Tokyo Night ve saydam pencere ekran görüntülerine bakıldı.
- `agent-files` testinin penceresi genişletildi, çünkü yol artık tek satıra sığmıyordu.
- Canlı test (PN-1..PN-3): kullanıcı geçtiğini bildirdi (2026-12-28).
- Doğrulanmadı: gerçek güncelleme (PN-4), macOS ve Linux'ta görünüm.

### Değişen nesneler / dosyalar
`app/theme/*`, `index.css`, `App.tsx`, `NavRail`, `StatusBar`, `PanelHeader`, `TimelineRail`, `AgentPane`, `layoutStore.ts`, `keyRouting.ts`, yeni `terminal/movedShortcuts.ts`, yeni `e2e/layout.spec.ts`; Rust ve hub değişmedi.

### Yapılmayanlar ve açık kalanlar
- Panel boşlukları terminalden 5 sütun alıyor: eski yerleşimde 1440 px'te 55 yerine 50 sütun.
- İki satıra bölünen dosya yolu terminalde bağlantı olmuyor. Eskiden de böyleydi; ayrı iş.
- Açık temaların çoğunda terminal ile panel aynı renk; ayrımı terminalin çerçevesi yapıyor.
- `--text-faint` kural gereği 3:1'de kaldı (yalnızca bölüm başlığı ve ipucu); diğer metinler 4,5:1.

### ⚠ Senden beklenenler (şimdi)
Senden beklenen bir şey yok.

### Sonraki oturum için not
Merkez planının beş paketi de bitti. Sıradaki karar numarası D-101.
