# Merkez: ajan gelen kutusu, izin, ajan dosyaları, modüller ve panel ayrımı (genel plan)

**Durum:** TAMAMLANDI
**Tarih:** 2026-12-22 (son güncelleme: 2026-12-24)
**Etkilenen yer:** `apps/desktop` (arayüz ve Rust tarafı), `hub` (ayar anahtarları). `crates/hook`, PTY katmanı ve adaptör şeması değişmez. SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Kotilo'nun amacı tek noktadan ajan takibi: hangi ajan ne yapıyor, hangisi beni bekliyor, ne üretti. Bu iş o merkezi işlevsel hale getirir ve yeni özellik eklemez. Beş iş paketi var; her biri ayrı görev dosyasında duruyor ve tek başına yayımlanabilir.

Bu dosya çatı dosyadır: kararları, sırayı, ortak kuralları ve mockup haritasını tutar. Uygulama ayrıntısı iş paketi dosyalarındadır.

### Arka plan
- Plan, 20 Aralık 2026'da üç ayrı incelemenin (iki ajan ve Claude) birleştirilmesiyle çıktı; kullanıcı kararları aynı gün verdi. Dosya adları ve davranışlar `main` dalı, sürüm 0.14.0 (commit `eb2db89`) üzerinde okunarak yazıldı.
- Tasarım referansı `docs/design/mockups/2026-12-merkez/` klasöründe. Yedi ekran var; hepsi tarayıcıda açılır, ilk üçü tıklanabilir. Hangi ekranın hangi iş paketine ait olduğu o klasördeki `README.md` dosyasında.
- Referans alınan uygulamalar: herdr, Orca ve Zed. Alınan ve alınmayan fikirler aşağıda "Kararlar" bölümünde.

### Kapsam / Kapsam dışı
Kapsam: beş iş paketi.

| Adım | İş paketi | Görev dosyası | Neden bu sırada | Ön koşul |
|---|---|---|---|---|
| 1 | İP2: izin kartını kaldır, ortak izin bileşenini yaz | [dosya](2026-12-22-merkez-ip2-izin-karti.md) | En çok rahatsız eden sorun; sonraki adımın bileşenini üretir | Yok |
| 2 | İP1: gelen kutusu, Overview birleşimi | [dosya](2026-12-22-merkez-ip1-gelen-kutusu.md) | Ana amaç: tek noktadan takip | Adım 1 |
| 3 | İP3: ajanın ürettiği dosyalar | [dosya](2026-12-22-merkez-ip3-ajan-dosyalari.md) | Gelen kutusundaki Done satırı hazır olmalı | Adım 2 |
| 4 | İP4: modüller | [dosya](2026-12-22-merkez-ip4-moduller.md) | Rota ve ayar listesini sadeleştirir | Yok |
| Paralel | İP5: panel ayrımı, varsayılan yerleşim, kısayollar | [dosya](2026-12-22-merkez-ip5-panel-ayrimi.md) | Yalnızca tema türetimi, yerleşim varsayılanı ve tuş yönlendirme | Yok |

Kapsam dışı (bu işte yapılmaz):
- Görev merkezli yeni veri modeli (WorkItem), ajan devri, iş akışı tarifleri, GitHub entegrasyonu.
- Yeni varsayılan tema ya da cam efekti. Yalnızca yüzey seviyeleri ve panel ayrımı değişir; 28 tema korunur.
- Kod eklentisi sistemi. Modüller ayar anahtarıdır, yüklenebilir eklenti değildir.
- .NET hub'ı, PTY katmanını ya da adaptör şemasını yeniden yazmak. Hook kurulumu ve izin tuş eşlemeleri değişmez.
- Yeni ajan adaptörü eklemek.
- Mockup'ta "öneri, henüz onaylanmadı" etiketi taşıyan iki kutu: Done satırında görsel küçük resmi (ekran 5) ve terminalde görsel yolunun üstünde önizleme (ekran 6). Kullanıcı onaylamadan yapılmaz.

### Plan
- [x] 1. İP2: izin kartı kalkar, ortak izin bileşeni yazılır.
- [x] 2. İP1: Agents paneli gelen kutusuna dönüşür, Mission control Overview ile birleşir.
- [x] 3. İP3: ajanın ürettiği dosyalar Kotilo içinde açılır, okunur, düzenlenir.
- [x] 4. İP4: Ayarlar › Modüller.
- [x] 5. İP5: panel ayrımı, varsayılan yerleşim, kısayollar (diğerleriyle paralel yürüyebilir).
- [x] 6. Her adımın sonunda: ilgili görev dosyasının B. RAPOR bölümü, `tasks/todo.md` satırı, `docs/DECISIONS.md` kaydı (son kayıt D-093, yenileri D-094'ten başlar).

**Ortak çalışma kuralları**
- AGENTS.md'deki katı kurallar geçerli. Bu işte özellikle şunlar öne çıkar: kimlik bilgisi dosyalarına dokunma (3), konuşma içeriğini diske yazma (5), testlerde gerçek masaüstüne tuş gönderme (6), platform kodunu platform katmanında tut (7).
- Başlamadan önce her görev dosyasındaki kod varsayımlarını güncel dalda doğrula. Fark varsa planı değil kodu esas al ve farkı o dosyanın "Bulgular" bölümüne yaz.
- Her adım İngilizce ve Türkçe metinleri (`apps/desktop/src/app/i18n/`), birim testlerini, Playwright testlerini ve ekran görüntülerini günceller. `DESIGN_SYSTEM.md` ile `apps/desktop/docs/keybindings.md` ve `apps/desktop/docs/tr/keybindings.md` değişiklikle aynı commit'te güncellenir.
- Mockup düzen, hiyerarşi, durumlar ve metin için bağlayıcıdır. Piksel ölçüleri ve hex değerleri bağlayıcı değildir: bileşenlerde ham hex kullanılmaz, değerler tasarım token'larından gelir (`DESIGN_SYSTEM.md`). Mockup'taki proje adları, süreler, yüzdeler ve maliyetler örnek veridir.
- Mockup'taki İngilizce metinler `en.ts` için öneridir; Türkçeleri `tr.ts` içine yazılır. Bileşene sabit metin gömülmez.
- Her adım tek başına yayımlanabilir olmalı; yarım iş ana dala girmez. Commit yalnızca kullanıcı isteyince atılır.
- Sahte IPC ile geçen test, gerçek ajanın yerini tutmaz. Adım 1 ve 2 sonunda Claude Code ve Codex ile izin akışı elle denenir; kontrol listesi görev dosyasının "Senden beklenenler (şimdi)" tablosuna yazılır.
- Claude Code oturumunu geliştirme Kotilo'sunun (`tauri dev`) içinde çalıştırma. Arayüz dosyası değişince Vite sayfayı yeniden yükleyebilir ve uygulama bütün sekmeleri kapatır (2026-12-08 kaydı, `2026-12-08-ajan-serit-ve-izin.md`).
- `hub/` değişince `dotnet build hub/AgentHub.sln` gerekir; `tauri dev` hub'ı yeniden derlemez (`tasks/lessons.md`).

**`tasks/todo.md` içindeki "Görev dosyaları" listesine eklenecek satırlar**
```
- 2026-12-22 · Merkez: genel plan (gelen kutusu, izin, ajan dosyaları, modüller, panel ayrımı) · BAŞLAMADI · [dosya](2026-12-22-merkez-genel-plan.md)
- 2026-12-22 · Merkez İP2: izin kartı kalkar, ortak izin bileşeni · BAŞLAMADI · [dosya](2026-12-22-merkez-ip2-izin-karti.md)
- 2026-12-22 · Merkez İP1: ajan gelen kutusu ve Overview birleşimi · BAŞLAMADI · [dosya](2026-12-22-merkez-ip1-gelen-kutusu.md)
- 2026-12-22 · Merkez İP3: ajanın ürettiği dosyalar Kotilo içinde · TAMAMLANDI · [dosya](2026-12-22-merkez-ip3-ajan-dosyalari.md)
- 2026-12-22 · Merkez İP4: Ayarlar › Modüller · BAŞLAMADI · [dosya](2026-12-22-merkez-ip4-moduller.md)
- 2026-12-22 · Merkez İP5: panel ayrımı, varsayılan yerleşim, kısayollar · BAŞLAMADI · [dosya](2026-12-22-merkez-ip5-panel-ayrimi.md)
```

### Riskler ve varsayımlar
- Dosya adları ve davranışlar 0.14.0 koduna göre yazıldı. Sonraki commit'ler bir kısmını değiştirmiş olabilir.
- İzin cevabı tuş göndererek veriliyor. Cevabın ajana ulaşıp ulaşmadığı yalnızca oturumun bekleme durumundan çıkmasıyla anlaşılır; bu yüzden "gönderildi" ile "doğrulandı" ayrı durumlardır.
- İP5'teki yüzey değişikliği 28 temayı etkiler. Tek türetim noktasından (`derive.ts`) yapılmazsa temalar arasında tutarsızlık çıkar.
- İP4'teki göç yanlış yapılırsa mevcut kullanıcıların açık modülleri kapanır. Göç testi zorunludur.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | `Ctrl+B` ve `Ctrl+J` değişikliğini onayla: terminal odaktayken kabuğa gider, terminal dışında bugünkü gibi çalışır; her yerde çalışan yeni kısayollar `Ctrl+Shift+B` (sol sütun) ve `Ctrl+Shift+J` (terminal sütunu) | 2026-09-27 tarihli kendi kararını değiştiriyor ("VS Code düzeni, ikisi de global"). Gerekçe: tmux ön eki ve Claude Code'un yeni satır tuşu bugün Kotilo terminalinde çalışmıyor | İP5 madde 9 için Evet | |
| 2 | `Alt+numara` sabit kalsın mı? Öneri: evet. Mission control kalkınca `Alt+3` Overview'u açar, `Alt+4…9` yerinde kalır; kapalı modülün numarası boş kalır | D-067 "kısayollar ekranlarını korur" diyor. Mockup'ın 7. ekranı ilk halinde numaraları kaydırıyordu; 22 Aralık'ta D-067'ye göre düzeltildi | İP1 madde 10 için Evet | Evet, sabit kalsın (2026-12-24) |
| 3 | Görsel önizleme önerisi yapılsın mı? (Done satırında küçük resim, terminalde görsel yolunun üstünde önizleme) | Mockup'ta öneri olarak duruyor; onaylanmadı | Hayır (varsayılan: yapılmaz) | |
| 4 | Çalışma alanı dışındaki dosyalar için ret listesi ve açılabilir tür listesini onayla | Kural 3; liste İP3 dosyasında | İP3 için Evet | Onaylandı, ret listesi genişletildi (2026-12-24) |
| 5 | Adım 1 ve 2 sonunda Claude Code ve Codex ile izin akışını canlı dene | Kural 6: testler gerçek masaüstüne tuş gönderemez | Adımın kapanması için Evet | |

### Kararlar
- 2026-12-20: Önce merkez. Ajan gelen kutusu, izin cevabı ve üretilen dosyalara erişim diğer her işten önce gelir (kullanıcı).
- 2026-12-20: Yan modüller isteğe bağlıdır; Ayarlar'da ayrı bir Modüller sekmesinden açılır. Görevler ve dikte varsayılan açık; maskot, asistan, Kotilo Deck ile Pomodoro, günlük özet ve doküman kontrolü varsayılan kapalı. Raporlar ve Projeler çekirdekte kalır (kullanıcı).
- 2026-12-20: Terminalin üstünde ya da altında izin kartı yoktur. İzin, terminalde ajanın kendi sorusundan ya da gelen kutusundaki karttan cevaplanır; sol sütun kapalıyken bölme başlığındaki etiketten (kullanıcı).
- 2026-12-20: Ajanın ürettiği dosya Kotilo içinde açılır, okunur ve düzenlenir. Çalışma alanı dışındaki dosya salt okunur açılır; düzenleme dosya başına elle açılır ve oturum boyunca geçerlidir (kullanıcı).
- 2026-12-20: Paneller görsel olarak ayrışır: üç net yüzey seviyesi (kullanıcı, B ajanının bulgusu üzerine).
- 2026-12-20: Kotilo Deck ve Pomodoro yeni kurulumda kapalı, mevcut kurulumda açık kalır (kullanıcı).
- 2026-12-20: Sistem bildiriminde Allow / Deny bu işte yok (kullanıcı).
- 2026-12-20: herdr, Orca ve Zed'den alınanlar: gelen kutusu satırında son yanıtın tek satırlık önizlemesi ve süzgeç (Orca); cevap bekleyen öğe kapatılamaz, Done satırı açılınca görüldü olur (Orca); Markdown'da Mermaid, uyarı kutuları, başlık anahattı ve önizlemeden inceleme notu (Orca); ajanı izle düğmesi (Zed); bildirim yalnızca ajanın durumu etkin pencerede görünmüyorsa çıkar (Zed). Alınmayanlar: mesaj kutusu üstünde değişiklik çubuğu, parça bazında kabul ve ret (Zed); worktree başına tarayıcı, Linear ve Jira, mobil (Orca); SSH makineleri (herdr).
- 2026-12-22: Mockup'ın üst satırı bugünkü gibi terminal sekmeleridir; çalışma alanı sekmesi değildir (kullanıcı, seçenek A).
- 2026-12-22: Worktrees paneli sol alttaki panelde üçüncü sekme olur: Workspaces | Files | Worktrees (mockup; kullanıcı mockup'ı görüp devri başlattı).
- 2026-12-22: Kullanıcı mockup'ı gördü ve işi Claude Code'a devretti.

**Sonraya bırakılanlar (ayrı karar gerektirir)**
- Sistem bildiriminde Allow / Deny. Ayrı bir bildirim penceresi gerektirir; `apps/desktop/src/features/agents/notifications.ts` içindeki nota göre Tauri bildirim eklentisinin masaüstünde tıklama ve eylem desteği yok.
- İzin kararını hook üzerinden döndürmek (Claude Code `PermissionRequest`). Tuş göndermeye bağımlılığı azaltır, ama "hook her zaman 0 döner, stdout'a yazmaz" kuralını değiştirir.
- herdr'deki gibi bir arka plan çekirdeği: uygulama kapanınca ajanların çalışmaya devam etmesi.
- Gezinme sadeleşmesi: Raporlar'ın Usage ile, Projeler'in Overview ile birleşmesi.
- Word ve Excel önizlemesi.
- Gelen kutusunda seçenekli soruların metni ve seçenek düğmeleri (Claude Code `AskUserQuestion` ve `ExitPlanMode`; mockup ekran 5'teki soru satırı). Bugün soru metni ve seçenekler arayüze gelmiyor; hub'ın bunları taşıması gerekir. Koşul: metin ve seçenekler hub'dan yalnızca bellekte gelir, veritabanına ve loglara yazılmaz (kural 5). Kapsamını kullanıcı ayrıca onaylar. O zamana kadar satır "soru soruyor" der ve terminale götürür (kullanıcı, 2026-12-23).
- Tur sürerken sistemin uykuya geçmesini engellemek (Zed'den aday; küçük ve değerli).

## B. RAPOR (iş bittikten sonra)
### Sonuç
Beş iş paketi de tamamlandı (2026-12-28). Her paketin raporu kendi dosyasında.

### Yapılanlar
Gelen kutusu ve Overview birleşimi (İP1), ortak izin bileşeni (İP2), ajan dosyalarının Kotilo içinde açılması (İP3), isteğe bağlı modüller (İP4), panel ayrımı ve kısayollar (İP5).

### Nasıl doğrulandı
Her paketin raporunda; canlı testleri kullanıcı yaptı.

### Değişen nesneler / dosyalar
Paket dosyalarında; kararlar `docs/DECISIONS.md` içinde.

### Yapılmayanlar ve açık kalanlar
Yukarıdaki "Sonraya bırakılanlar" listesi ayrı karar bekliyor.

### ⚠ Senden beklenenler (şimdi)
Senden beklenen bir şey yok.

### Sonraki oturum için not
Değişiklikler henüz bir sürümde yayımlanmadı.
