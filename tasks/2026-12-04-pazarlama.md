# Kotilo Desktop'ın tanıtımı (pazarlama başlangıcı)

**Durum:** KISMEN TAMAMLANDI
**Tarih:** 2026-12-04 (son güncelleme: 2026-12-04)
**Etkilenen yer:** `kotilo` deposu (README, release notları, winget manifesti), `kotilo-site` deposu (sayfalar, sosyal önizleme görseli), YouTube kanalı ve dış platformlar (paylaşımları kullanıcı yapar). SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)

### Özet
Kotilo Desktop 0.11.3 ilk imzalı Windows sürümü olarak yayında; artık Smart App Control kurulumu engellemiyor, yani yabancı bir kullanıcının ilk deneyimi temiz. Bu iş, ürünü ilk kez geniş kitleye duyurmak için gereken malzemeyi (demo videosu, duyuru metinleri, kurulum kanalları, görseller) hazırlamayı ve duyuruyu sıraya koymayı kapsıyor.

### Arka plan
- **Kotilo Desktop:** AI kodlama ajanları (Claude Code, Codex, Gemini CLI vb.) için Windows masaüstü çalışma alanı: gerçek terminaller, canlı ajan durumu, izin kartları, kullanım/maliyet takibi, görevler, dikte. Apache-2.0, ücretsiz.
- **Mevcut malzeme:** kotilo.dev sitesi (v4 "Yosun" kimliği, /desktop/ sayfasında canlı demo), GitHub wiki (resimli), YouTube kanalı @Kotilo-Dev (yalnızca Zebar Pack ve New Tab videoları var; **Desktop videosu yok**).
- **Kardeş ürünler:** Kit, Deck, New Tab, Zebar Pack. Bu işin odağı Desktop; diğerleri sonraki turlarda.
- **winget:** Windows'un resmî paket yöneticisi. Manifest, `microsoft/winget-pkgs` deposuna PR ile eklenir; geliştiricilerin kurulum için en çok baktığı kanallardan biri.
- **Show HN:** Hacker News'te "kendi yaptığım şeyi gösteriyorum" başlıklı paylaşım türü.
- **Hard rule 2:** ürün adı ve görsellerde ajan üreticisinin markası olamaz; metinde "works with Claude Code" gibi uyumluluk cümleleri serbest.

### Kapsam / Kapsam dışı
- Kapsam: Desktop demo videosu (senaryo, çekim listesi, Playwright/gerçek uygulama ekran kayıtları), duyuru metinleri (İngilizce), sosyal önizleme görseli ve README üstü GIF, winget manifesti, "awesome" listelerine PR taslakları, yayın takvimi.
- Kapsam dışı: hesap açmak veya benim adına paylaşım yapmak (paylaşımları sen yaparsın; ben metni ve malzemeyi hazırlarım), ücretli reklam, Kit/Deck videoları, Microsoft Store/MSIX, macOS.

### Plan
- [x] 1. Hedef ve kanalları netleştir (aşağıdaki sorular).
- [x] 2. Mesaj: tek cümlelik konumlandırma, üç ana fayda, "neden başka araçlar değil" paragrafı. README ve site girişini buna göre hizala. 2026-12-04: `docs/marketing/messaging.md` yazıldı (tek cümle, üç fayda, yalnızca README'ye dayanan iddialar tablosu). README zaten aynı mesajı veriyor; değişiklik gerekmedi.
- [x] 3. Demo videosu (ilk kesim): 60–90 sn senaryo ve çekim listesi; ekran kayıtları (gerçek uygulama, Gruvbox Dark tema); seslendirme metni. Karar: sessiz, altyazılı. Senaryo `docs/marketing/video-desktop.md`; kayıt e2e modunda Playwright ile (sahte demo verisi, masaüstüne girdi yok), altyazılar sayfaya gömülü. 2026-12-04: ilk kesim hazır (70 sn, 1080p, 5 MB) ve 8 sn'lik GIF; `%USERPROFILE%\Videos\kotilo-desktop-promo\`. Spec `apps/desktop/e2e/promo/desktop-video.spec.ts` (PROMO=1 olmadan atlanır), betik `apps/desktop/scripts/promo-video.ps1`. Bilinen kusurlar `docs/marketing/video-desktop.md` sonunda.
- [ ] 4. Görseller (README GIF'i bitti, sosyal önizleme görselleri kaldı): README başına kısa GIF, `og-desktop.jpg` sosyal önizlemesinin güncel ekranla yenilenmesi, GitHub depo "social preview" görseli. 2026-12-04: `docs/images/demo.gif` (880×773, 8 sn, 1,8 MB; terminaller ve izin kartı bölgesine kırpıldı, çünkü tam ekran 960 px'e küçültülünce yazılar okunmuyordu) README'nin başına eklendi.
- [ ] 5. Kurulum kanalı: winget manifesti hazırla, yerelde `winget validate` ve deneme kurulumu, `winget-pkgs` PR'ı (PR'ı açmadan önce onayın). 2026-12-04: manifest `packaging/winget/` altında, kimlik `Kotilo.Desktop`, `winget validate` başarılı. Deneme kurulumu ve PR bekliyor.
- [ ] 6. Duyuru metinleri: seçilen kanallar için ayrı ayrı (Show HN, Reddit, X/Bluesky, dev.to yazısı, Product Hunt), her biri o kanalın kurallarına uygun. 2026-12-04: taslaklar `docs/marketing/launch-posts.md`; ucuz modelle eleştirel okuma yapıldı, 15 bulgu işlendi (canlı test edilmemiş ajanların öne çıkarılmaması, SmartScreen uyarısı, macOS imzasız uyarısı, kurulum sonrası adım, geri bildirim linki, X metni 280 karaktere indirildi). [CONFIRM] işaretli üç cümle kullanıcı onayı bekliyor.
- [ ] 7. Liste PR'ları: ilgili "awesome" listeleri (ör. awesome-claude-code) için giriş metinleri; PR'lar senin onayınla. 2026-12-04: araştırma `docs/marketing/listings.md`; depo 0 yıldızlı olduğu için yıldız sınırı olan listeler (awesome-windows, awesome-tauri kapalı) şimdilik dışarıda. awesome-claude-code yalnızca insanın web formuyla kabul ediyor.
- [ ] 8. Yayın takvimi: hangi gün hangi kanal, ilk 48 saatte yorumlara cevap planı.

### Riskler ve varsayımlar
- Varsayım: hedef kitle İngilizce konuşan geliştiriciler; metinler İngilizce.
- Risk: Show HN ve Reddit'te tek atış şansı var; video ve README hazır olmadan paylaşım yapılmamalı. Bu yüzden 3–5. adımlar 6. adımdan önce.
- Risk: Bazı subreddit'ler kendi ürününü tanıtmayı kısıtlıyor; her kanalın kuralını paylaşımdan önce kontrol ederim.
- Risk: winget PR'ı Microsoft botlarının doğrulamasından geçmeli (imzalı kurucu bunu kolaylaştırıyor, ama sessiz kurulum parametresi doğru olmalı).

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Bu turun ana hedefi ne? (yıldız/indirme, geri bildirim, katkıcı) | Kanal seçimi ve metnin tonu buna göre değişir | Evet | Kullanıcı + geri bildirim |
| 2 | Hangi kanallarda paylaşım yapacaksın? | Her kanal için ayrı metin ve kural kontrolü gerekiyor | Evet | Hepsi: Show HN, Reddit, dev.to + Product Hunt, X/Bluesky/LinkedIn |
| 3 | Video seslendirmesi: kendi sesin, yapay ses (TTS) ya da sessiz + altyazı? | Senaryo uzunluğu ve kayıt yöntemi buna bağlı | Evet | Sessiz + ekranda altyazı |
| 4 | winget'e eklemeyi bu tura alalım mı? | Dış depoya PR açılacak; senin onayın gerekir | Hayır | Cevap yok; manifesti hazırlıyorum, PR öncesi sorarım |

### Kararlar
- 2026-12-04: Kullanıcı videoya arka plan müziği eklemeyi önerdi. Downloads'taki Pixabay parçalarından iki deneme yapıldı: lo-fi hip-hop (`demo-muzik-hiphop.mp4`) ve cyberpunk (`demo-muzik-cyberpunk.mp4`). Sessiz asıl kopya, sesin kapalı oynatıldığı sosyal medya için saklanıyor. Seçim bekleniyor.
- 2026-12-04: Kullanıcı ikinci kesimi onayladı; ikon düzeltmesi (a09742b) ve pazarlama dosyaları (33bc51e) commit'lendi.
- 2026-12-04: Kullanıcı hip-hop parçasını seçti ve ikinci kesimi istedi. Diff'teki boş kutuların uygulamanın kendi hatası olduğu çıktı (Monaco ikon fontu hiç yüklenmiyordu); `monacoSetup.ts` içinde düzeltildi, çünkü kullanıcılar da aynı boş kutuları görüyordu.
- 2026-12-04: Kullanıcı imzalı sürümden sonra pazarlamaya geçmek istedi (önceki oturumda). Bu brief ile başlandı.
- 2026-12-04: Hedef "ilk kullanıcılar ve geri bildirim"; kanallar Show HN, Reddit, dev.to + Product Hunt, X/Bluesky/LinkedIn (hepsi); video sessiz, ekranda kısa altyazılarla (mevcut iki videoyla aynı tarz). Ton buna göre samimi ve "deneyin, söyleyin" olacak.

## B. RAPOR (iş bittikten sonra)
### Sonuç
Duyurunun malzemesi büyük ölçüde hazır: mesaj dokümanı, altı kanal için metin taslakları, demo videosunun ilk kesimi, winget manifesti ve liste araştırması. Henüz hiçbir yerde paylaşım yapılmadı ve hiçbir şey commit'lenmedi.

### Yapılanlar
- `docs/marketing/messaging.md`: tek cümlelik konumlandırma, üç fayda, yalnızca README'ye dayanan iddia tablosu, şüpheci yorumlara hazır cevaplar.
- `docs/marketing/launch-posts.md`: Show HN, Reddit (r/ClaudeAI, genel AI kodlama, r/codex), dev.to taslağı, Product Hunt, X/Bluesky (272 karakter), LinkedIn. Ucuz modelin eleştirel okumasındaki 15 bulgu işlendi.
- `docs/marketing/video-desktop.md` + Playwright spec ve betik: sessiz, altyazılı 70 sn video ve README için 8 sn GIF.
- `packaging/winget/`: `Kotilo.Desktop` 0.11.3 manifesti (x64 + arm64, kullanıcı kapsamı, WebView2 bağımlılığı) ve yeni sürüm talimatı.
- `docs/marketing/listings.md`: uygun 6 liste, gönderim kuralları ve giriş metinleri.

### Nasıl doğrulandı
- winget: `winget validate` başarılı; SHA256 değerleri yayındaki dosyalardan hesaplandı. Deneme kurulumu yapılmadı (yönetici ayarı ister ve bu makinedeki 0.11.2'yi yükseltir).
- Video: kayıt hatasız (sayfa ve konsol hatası yok); sahne kareleri gözle kontrol edildi (izin kartı, görev kontrol, diff, kapanış kartı). Diff sahnesinde satır numaralarının yanında boş kutular görülüyor.
- X metninin uzunluğu sayıldı (272/280). Subreddit kuralları ve liste kuralları canlı olarak yalnızca alt ajan tarafından okundu; paylaşımdan önce tekrar bakılmalı.

### Değişen nesneler / dosyalar
Yeni: `docs/marketing/{messaging,launch-posts,video-desktop,listings}.md`, `packaging/winget/README.md`, `packaging/winget/manifests/k/Kotilo/Desktop/0.11.3/*.yaml` (3 dosya), `apps/desktop/e2e/promo/desktop-video.spec.ts`, `apps/desktop/scripts/promo-video.ps1`. Değişen: `tasks/todo.md`, bu dosya. Uygulama kodu değişmedi.

### Yapılmayanlar ve açık kalanlar
- Video ikinci kesim tamamlandı (2026-12-04): müzikli ve sessiz MP4, GIF. Üç kusur giderildi; ikon hatası uygulamada düzeltildi (`apps/desktop/src/features/viewer/renderers/monacoSetup.ts`, commit bekliyor, bir sonraki sürümde çıkar).
- README başına GIF ve `og-desktop.jpg` yenilemesi (plan 4. adım): videonun son hali netleşince.
- winget PR'ı ve liste PR'ları: dış depolara yazılacağı için onayını bekliyor.
- Yayın takvimi (8. adım): onay ve video sonrası.
- Yanıtı dokümanlarda olmayan sorular: "always allow" nereye ne yazıyor, WSL/SSH içindeki ajanlar, boşta bellek kullanımı.

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | İkinci kesimi izle (`kotilo-desktop-demo-music.mp4`), onay ver | Onaydan sonra README GIF'i ve sosyal önizleme görseli yapılacak | Yüksek | Evet |
| 2 | Üç [CONFIRM] cümlesi: Copilot CLI ve OpenCode canlı denendi mi; "büyük ölçüde Claude Code ile yazıldı" doğru mu; LinkedIn'de geliştirme süresi | Doğrulanmamış iddia paylaşılmasın | Orta | Hayır (paylaşımdan önce gerekli) |
| 3 | winget PR'ını açmama onay ver (ya da kendin aç) | microsoft/winget-pkgs'e dışarıya yazılan bir PR | Orta | Hayır |
| 4 | Kanalların bu turda hepsi aynı hafta mı, yayılarak mı gitsin | Takvim buna göre | Düşük | Hayır |

### Sonraki oturum için not
Malzeme `docs/marketing/` altında; görev bu dosyada devam eder. Depo 0 yıldızlı (2026-12-04), yıldız sınırlı listeler sonraya. Video kaydı her `npm run e2e` çalıştırmasında `test-results/` silindiği için kopyası Videos klasöründe. awesome-claude-code'a yalnızca kullanıcı web formuyla başvurabilir.
