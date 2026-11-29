# Kotilo için resimli GitHub wiki ve README güncellemesi

**Durum:** TAMAMLANDI
**Tarih:** 2026-11-29 (son güncelleme: 2026-11-29)
**Etkilenen yer:** github.com/kotilo-dev/kotilo wiki (ayrı git deposu `kotilo.wiki.git`), `README.md`, `docs/images/`, uygulama içi kılavuz (`apps/desktop/docs/`). SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Diğer Kotilo araçlarında (New Tab, Zebar Pack, Kit) olduğu gibi Kotilo Desktop için de GitHub'da İngilizce, ekran görüntülü ve ayrıntılı bir wiki hazırlanacak. README'de eskimiş bilgiler (0.3 dönemi ekran görüntüleri, eksik özellikler, imzalama notu) güncellenecek. Web sitesi işi bundan sonraya kalıyor.

### Arka plan
- **GitHub wiki:** her deponun yanında ayrı bir git deposu (`<repo>.wiki.git`). Sayfalar Markdown dosyalarıdır; `_Sidebar.md` yan menüyü, `_Footer.md` alt bilgiyi verir. Wiki depoda kapalıysa önce açılmalı. GitHub, wiki deposunu ancak ilk sayfa web arayüzünden oluşturulunca yaratır.
- **Kardeş wikiler:** `kotilo-newtab` ve `kotilo-zebar-pack` wikileri örnek alındı: Home'da tanıtım + sayfa tablosu, konu başına bir sayfa, `images/` klasöründe görseller, kısa sidebar ve footer.
- **Kaynak:** uygulama içi kullanım kılavuzu `apps/desktop/docs/user-guide.md`, `keybindings.md` ve `troubleshooting.md` (F1 ile açılan yardım). Wiki bu metinlerden konu sayfalarına bölünerek yazılır.
- **Ekran görüntüleri:** Playwright e2e testleri (sahte IPC ve sahte hub, uydurma demo verisiyle) `apps/desktop/test-results/screens/` altına 1440×900 görüntüler üretir. Wiki ve README görselleri buradan seçilir; gerçek kullanıcı verisi içermez.

### Kapsam / Kapsam dışı
- Kapsam: Kotilo Desktop wikisi (İngilizce), README güncellemesi, README görsellerinin yenilenmesi, kılavuzda fark edilen eski bilgilerin düzeltilmesi.
- Kapsam dışı: web sitesi (kotilo-site), Türkçe wiki, uygulama kodu.

### Plan
- [x] 1. e2e takımını çalıştırıp 0.11.1 ekran görüntülerini tazelemek
- [x] 2. Wiki sayfa yapısını ve sayfa başına görselleri seçmek
- [x] 3. Wiki sayfalarını yazmak (scratchpad'de)
- [x] 4. README'yi ve `docs/images/` görsellerini güncellemek
- [x] 5. Wikiyi depoda açıp yayınlamak (ilk sayfa web arayüzünden, sonra git push)
- [x] 6. Yayındaki wikiyi kontrol etmek (bağlantılar, görseller)

### Riskler ve varsayımlar
- Wiki yayını dışa dönük bir işlemdir; kullanıcı isteği ("git de wiki sayfasını hazırla") bunun onayı sayıldı.
- README değişikliği commit edilmeden bırakılır; commit kullanıcı isteyince yapılır (AGENTS.md kuralı).
- Gemini, Qwen, Droid ve Cursor desteği canlı kurulumda doğrulanmadı; wiki de bunu açıkça söyler.

### ⚠ Senden beklenenler (başlamadan önce)
Senden beklenen bir şey yok.

### Kararlar
- 2026-11-29: Kapsam yalnız Kotilo Desktop, dil İngilizce, kaynak uygulama içi kılavuz (kullanıcı isteği: "git de wiki sayfasını hazırla, ingilizce olsun").
- 2026-11-29: Görseller varsayılan Kotilo Dark temasıyla (kullanıcının ilk gördüğü tema); tema sayfasında başka temalar da gösterilir.

## B. RAPOR (iş bittikten sonra)
### Sonuç
Kotilo Desktop'un İngilizce, 68 ekran görüntülü, 20 konu sayfalı GitHub wikisi yayında: https://github.com/kotilo-dev/kotilo/wiki . README ve uygulama içi kılavuzdaki eskimiş bilgiler düzeltildi; bu değişiklikler commit edilmeyi bekliyor.

### Yapılanlar
- Depoda wiki açıldı (`gh repo edit --enable-wiki`). İlk "Home" sayfası, GitHub'ın wiki deposunu oluşturması için Chrome üzerinden web arayüzünden kaydedildi ("Initial Home page", kardeş wikilerle aynı).
- 20 sayfa + `_Sidebar.md` + `_Footer.md` yazıldı ve wiki deposuna push edildi (commit `abebcc1`). Kaynak: uygulama içi `user-guide.md`, `keybindings.md`, `troubleshooting.md` ve 0.9–0.11.1 sürüm notları.
- Görseller e2e testlerinden (0.11.1, Kotilo Dark, uydurma demo verisi) seçildi, anlamlı adlarla `images/` altına kondu; çok uzun watch rules ayar ekranı kırpıldı.
- README: wiki bağlantısı; eksik özellikler eklendi (workspace grupları, watch rules, agent context, Claude plan limitleri, haftalık görünüm ve tray, Kotilo Deck, arayüz ölçeği); imzalama notu "v0.1.0" yerine "0.11.1 dahil bütün sürümler imzasız" oldu; 0.3 döneminden kalan 6 README görseli 0.11.1 görüntüleriyle değiştirildi.
- Uygulama içi kılavuz (EN + TR): kurulum dosyası örneği `agent-hub_0.1.0…` → `Kotilo_0.11.1…`; Claude Code satırındaki "plan limitleri henüz gösterilmiyor" (0.10'dan beri yanlış) düzeltildi; sorun gidermede "Development builds" ve "Restart agent-hub" ifadeleri güncellendi.
- Wiki deposuna yerel git ayarı olarak GitHub noreply e-postası tanımlandı (ilk push e-posta gizliliği nedeniyle reddedilmişti).

### Nasıl doğrulandı
- e2e: 172 testin 171'i ilk turda geçti; düşen `assistant.spec.ts` tek başına tekrar çalıştırılınca 13/13 geçti (zamanlama kaynaklı flake).
- Birim testleri: 126 dosya, 1182 test geçti.
- Yerel kontrol: bütün sayfa içi bağlantıların hedef sayfası var, her görsel en az bir sayfada kullanılıyor, eksik görsel yok.
- Yayında: 20 sayfanın hepsi HTTP 200 (Home 301 ile `/wiki`'ye yönleniyor), 68 görselin hepsi `raw.githubusercontent.com/wiki/...` üzerinden 200. Ana sayfa tarayıcıda açılıp görsel, tablo ve yan menünün düzgün göründüğüne bakıldı.
- Doğrulanmayan: diğer 19 sayfa tarayıcıda tek tek gözle incelenmedi (yalnız HTTP kontrolü yapıldı).

### Değişen nesneler / dosyalar
- Wiki deposu `kotilo.wiki.git`: 20 sayfa, `_Sidebar.md`, `_Footer.md`, `images/` (68 PNG).
- `README.md`, `docs/images/{permission,mission-control,timeline-diff,themed-terminal,themes,usage}.png`.
- `apps/desktop/docs/{user-guide,troubleshooting}.md`, `apps/desktop/docs/tr/{user-guide,troubleshooting}.md`.
- `tasks/todo.md`, bu dosya.

### Yapılmayanlar ve açık kalanlar
- Ana depodaki değişiklikler commit edilmedi: AGENTS.md kuralına göre commit yalnız istek üzerine yapılıyor.
- Türkçe wiki yok: istek İngilizce wikiydi.
- Web sitesi (kotilo.dev) güncellemesi: kullanıcı "sonrasında web sitesini ayarlarız" dedi; sıradaki iş.

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | README, görseller ve kılavuz düzeltmelerinin commit + push'una onay | Commit yalnız istek üzerine yapılıyor; README'deki wiki bağlantısı push'tan sonra görünür | Orta | Hayır |
| 2 | Wikiye göz atmak (https://github.com/kotilo-dev/kotilo/wiki) | Metin ve görsel seçimi senin beğenine uygun mu | Düşük | Hayır |

### Sonraki oturum için not
Wiki yayında; içerik değişikliği için `git clone https://github.com/kotilo-dev/kotilo.wiki.git`, yerel `user.email` olarak `16223719+xmsadik@users.noreply.github.com` ayarla (yoksa push reddediliyor). Görseller `apps/desktop/test-results/screens/` içindeki e2e çıktılarından geliyor. Sıradaki iş: kotilo-site (stüdyo ana sayfası hâlâ commit bekliyor) ve sitede wikiye bağlantı.
