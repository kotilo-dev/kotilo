# Merkez İP4: Ayarlar › Modüller

**Durum:** TAMAMLANDI (canlı test geçti)
**Tarih:** 2026-12-22 (son güncelleme: 2026-12-28)
**Sıra:** adım 4 / 5 (ön koşul yok). Genel plan: [2026-12-22-merkez-genel-plan.md](2026-12-22-merkez-genel-plan.md)
**Etkilenen yer:** `apps/desktop` (arayüz ve Rust tarafı: sistem kısayolu kaydı), `hub` (ayar anahtarları ve arka plan servisleri). SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Yan özellikler Ayarlar'daki yeni Modüller sekmesinden açılıp kapanır. Kapalı modül arayüzde hiç görünmez, sistem kısayolu kaydetmez ve arka planda çalışmaz. Amaç, çekirdeği (ajanlar, izinler, dosyalar) sade tutmak.

### Arka plan
- Anahtarlar dağınık:
  - Hub ayarlarında (`hub/Hub.Service/Hosting/AppSettings.cs`): asistan (`Buddy.Enabled`, varsayılan açık), maskot (`Buddy.MascotEnabled`, varsayılan kapalı), dikte (`Dictation.Enabled`, varsayılan açık), günlük özet (`Insights.DailySummaryEnabled`, varsayılan açık).
  - Uygulama ayarlarında (`apps/desktop/src/stores/settingsStore.ts`, `src-tauri/src/settings/mod.rs`): Kotilo Deck bağlantısı (`companion.enabled`, varsayılan açık), doküman kontrolü rozetleri (`docs.treeBadges`, varsayılan açık).
  - Görevlerin anahtarı yok; `tasks` rotası her zaman rayda (`app/routes.ts`).
- Dikte, asistan ve hızlı görev penceresi sistem genelinde kısayol kaydediyor: `Ctrl+Alt+D`, `Ctrl+Alt+Space`, `Ctrl+Alt+N` (`src-tauri/src/platform/hotkeys/`, `src-tauri/src/assistant/mod.rs`).
- Ayar bölümleri gruplara yayılmış (`features/settings/SettingsPage.tsx`, gezinme grupları); modül bölümleri çekirdek ayarlarla karışık.
- Pomodoro çipi durum çubuğunda (`app/StatusBar.tsx`, `features/companion/PomodoroChip.tsx`).

Mockup: ekran 3 (tıklanabilir; anahtarı çevirince sağdaki gezinme ve kısayol listesi değişir).

### Bulgular (2026-12-28, güncel kodla karşılaştırma, commit 59f32ea)
Kontrol kod okunarak yapıldı; hiçbir şey çalıştırılmadı.

1. **Hızlı görev penceresi ve görev hatırlatması yok.** `Ctrl+Alt+N` hiçbir yerde kaydedilmiyor: `platform/hotkeys/mod.rs` yalnızca dikte ve asistan kısayollarını tanıyor. `Tasks.Reminders` ayarını okuyan kod da yok. Ayarlar › Görevler'deki iki alan bugün hiçbir iş yapmıyor. Mockup ise ikisini var gibi anlatıyor.
2. **Kapanınca kısayolu bırakma zaten çalışıyor.** Dikte (`dictation/controller.rs`) ve asistan (`assistant/mod.rs`) kapatılınca kısayolunu siliyor; ikisinin de birim testi var. Kotilo Deck bağlantısı da ayar değişince yeniden başlatmadan kapanıyor (`commands/settings.rs`).
3. **Hub'da az iş var.** Zamanlanmış günlük özet anahtarına zaten bakıyor (`DailySummaryService.RunScheduledAsync`). Dikte servisi yalnızca istek gelince çalışıyor. Eksik olan tek yer, görev sayılarını dakikada bir hesaplayan zamanlayıcı (`AppHost._taskCountsTimer`).
4. **Göç için sürüm artırmak gerekmiyor.** Kod içindeki varsayılanlar "açık" kalırsa eski dosyalar, alan eksik olsa bile bugünkü gibi yüklenir. Yeni varsayılanlar yalnızca yeni kurulum algılandığında yazılır.
5. **Ayar dosyasının olmaması yeni kurulum demek değil.** Hub ve uygulama `settings.json` dosyasını ancak bir ayar değişince yazıyor. Hiç ayar değiştirmemiş mevcut kullanıcının dosyası olmayabilir. Ek işaret gerekiyor: hub için veritabanı dosyası, uygulama için `state.json`.
6. **Doküman kontrolünün anahtarı yalnızca rozetleri kapatıyor.** Doküman görünümü ayrıca çalışma alanı menüsünden, Workspaces panelindeki düğmeden ve komut paletinden açılıyor. `docs.treeBadges` modül anahtarı yapılırsa rozetleri kapatmış ama görünümü kullanan kişi görünümü kaybeder.
7. **Her modülün kendi ayar bölümü yok.** Görevler, dikte ve maskotun bölümü var. Asistan "AI", Deck "Agents", günlük özet "Usage" ve "AI" bölümlerinin içinde birer blok.
8. **Raporlar sayfası günlük özetleri gösteriyor.** Raporlar çekirdekte kaldığı için günlük özet modülünün neyi kapattığı netleşmeli.
9. **Hub ayarları iki yoldan kaydediliyor.** Ayarlar sayfası taslak ve Kaydet düğmesiyle, maskot ayarları ise anında kaydediyor. Modül anahtarı için anında kayıt uygun.

10. **Günlük özet hiç üretilmiyor (uygulama sırasında bulundu).** `DailySummaryService.RunScheduledAsync` metodunu çağıran kod yok; ilk sürümden beri böyle. Bu yüzden 3. ve 8. maddelerdeki "zamanlanmış özet" ve planın 4. maddesindeki "elle özet üretme" ifadeleri yanlıştı: ikisi de çalışmıyor. Raporlar yalnızca günün rakamlarını gösteriyor.

### Kapsam / Kapsam dışı
- Kapsam: Modüller bölümü, tek modül kaydı, kapalı modülün gizlenmesi, göç, `tasks.enabled`.
- Kapsam dışı: kod eklentisi sistemi (modüller ayar anahtarıdır, yüklenebilir eklenti değildir); modüllerin kendi ayar bölümlerinin içeriğini değiştirmek; modül verisini silmek.

**Modül listesi**

| Modül | Bugün | Yeni kurulumda |
|---|---|---|
| Kişisel görevler | Her zaman açık | Açık |
| Dikte | Açık | Açık |
| Doküman kontrolü | Açık | Kapalı |
| Asistan sohbet penceresi | Açık | Kapalı |
| Maskot | Kapalı | Kapalı |
| Kotilo Deck bağlantısı ve Pomodoro | Açık | Kapalı |
| Günlük özet | Açık | Kapalı |

Çekirdekte kalanlar: çalışma alanları, terminaller, gelen kutusu, izinler, görüntüleyici, zaman akışı ve diff, worktree'ler, kullanım ve limitler, raporlar, projeler, oturum geçmişi, ajan bağlamı, izleme kuralları.

### Plan
- [x] 1. Güncel dalda doğrula; farkları "Bulgular" başlığına yaz.
- [x] 2. **Modüller bölümü:** Ayarlar gezinmesinde yeni "Optional" grubu ve altında "Modules". Sayfada modül başına bir satır: ad, tek cümlelik açıklama, ne eklediği (sayfa, pencere, kısayol), anahtar ve o modülün ayarlarına giden bağlantı. Anahtar anında kaydedilir, Kaydet düğmesi beklemez (bulgu 9). Sayfanın girişi ve altındaki not mockup'taki gibi: kapalı modülün sayfası, kısayolu ve arka plan işi olmaz; modülü kapatmak verisini silmez.
- [x] 3. **Tek kayıt:** modül tanımları tek bir listede dursun (kimlik, ayar yolu, rota, ayar bölümü, sistem kısayolu, arka plan servisi). Gezinme rayı, komut paleti, durum çubuğu ve ayar bölümleri bu listeden süzülsün. Anahtarlar bugünkü yerlerinde kalır (hub ya da uygulama ayarı); liste yalnızca onları tek yerden okur. Hub'a ulaşılamadığında son bilinen değerler kullanılır, böylece kapalı modül açılışta görünüp kaybolmaz.
- [x] 4. **Kapalı modül:** rotası ve komutları gizlenir, sistem kısayolu kaydedilmez, arka plan işi çalışmaz, ayar bölümü yalnızca Modüller satırından açılır. Kısayol, dikte ve zamanlanmış özet tarafı hazır (bulgu 2 ve 3); hub'a yalnızca görev sayacının durması eklenir. Kendi bölümü olmayan modüllerin ayar bloğu (bulgu 7), modül kapalıyken bulunduğu bölümde gizlenir. Doküman kontrolü için ayrı `docs.enabled` anahtarı eklenir; `docs.treeBadges` onun alt ayarı olarak kalır (bulgu 6). Günlük özet modülü yalnızca zamanlanmış işi kapatır; Raporlar'da eski özetler ve elle özet üretme kalır (bulgu 8).
- [x] 5. **Göç:** mevcut kurulumda açık olan modül açık kalır. Kod içi varsayılanlar açık kalır, sürüm artırılmaz (bulgu 4). Kurulum ancak hem ayar dosyası hem de veri dosyası (hub'da veritabanı, uygulamada `state.json`) yoksa yeni sayılır; o zaman yeni varsayılanlar hemen diske yazılır (bulgu 5). Bozuk ayar dosyası mevcut kurulum sayılır.
- [x] 6. **Görevler:** `tasks.enabled` anahtarı eklenir (mevcut kurulumda açık). Kapalıyken Tasks rotası, komutu ve raydaki görev rozeti yoktur. Çalışmayan kısayol ve hatırlatma alanları ekrandan kaldırılır, Modüller satırı da bunları vadetmez (bulgu 1; "Senden beklenenler" 3 numaralı karara bağlı).
- [x] 7. **Deck ve Pomodoro:** Pomodoro çipi yalnızca Deck modülü açıkken görünür. Modüller sayfasındaki Deck satırında kurulum notu ("Turn this on if you installed Kotilo Deck") ve Kotilo Deck sayfasına bağlantı durur.
- [x] 8. Sağdaki özet kutusu (mockup): o anki modüllerle gezinme listesi ve kayıtlı sistem kısayolları. İsteğe bağlıdır; dar pencerede gizlenebilir.
- [x] 9. Testler: göç (eski ayar dosyası, ayar dosyası olmayan mevcut kurulum ve bozuk dosya: modüller açık kalır; yeni kurulum: yeni varsayılanlar), kapalı modülde rota, komut ve kısayol olmaması, hub servislerinin başlamaması; e2e ekran görüntüleri; İngilizce ve Türkçe metinler; yardım belgeleri; `docs/DECISIONS.md`.
- [x] 10. Kullanıcıyla canlı test: dikteyi kapat, `Ctrl+Alt+D`'nin başka bir uygulamada serbest kaldığını kontrol et; yeniden aç, geçmişin yerinde durduğunu kontrol et.

### Kabul kriterleri
- Yeni kurulumda gezinme rayında yalnızca çekirdek alanlar, Görevler ve Dikte görünür.
- Dikte kapatıldığında `Ctrl+Alt+D` sistem kısayolu serbest kalır.
- Modül kapatmak kullanıcı verisini silmez; yeniden açınca görevler ve ayarlar yerinde durur.
- Mevcut kurulumu güncelleyen kullanıcıda hiçbir modül kendiliğinden kapanmaz.

### Riskler ve varsayımlar
- Göç yanlış yapılırsa mevcut kullanıcıların açık modülleri kapanır. Bu, bu paketin en büyük riski; göç testi zorunludur.
- Anahtarlar iki ayrı yerde (hub ve uygulama) duruyor. Tek kayıt bunları taşımaz, yalnızca okur; taşımak ayrı bir iştir.
- Dikte Linux ve macOS'ta zaten yok (`routes.ts`, `needs: "dictation"`). Modüller sayfası o işletim sistemlerinde dikte satırını "bu işletim sisteminde yok" diye göstermeli ya da gizlemeli.
- `Alt+numara` sabit kalırsa (genel plandaki 2 numaralı karar) kapalı modülün numarası boş kalır.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Planı onaylamak | Varsayılanlar ve gezinme değişiyor | Evet | Onaylandı (2026-12-28) |
| 2 | Doküman kontrolü modülü kapalıyken `kotilo-docs` aracı kurulumda kalsın mı? Öneri: kalsın, yalnızca arayüzdeki rozetler, görünüm ve tarama kapansın | Kurulum paketini etkiler | Hayır (varsayılan: kalır) | |
| 3 | Hızlı görev penceresi (`Ctrl+Alt+N`) ve görev hatırlatması hiç yapılmamış. Öneri: çalışmayan iki ayar alanı ekrandan kalksın, özellikler ayrı bir işe bırakılsın | Mockup bunları var gibi gösteriyor; yapmak bu paketi büyütür | Madde 6 için Evet | Alanlar kaldırılsın (2026-12-28) |

### Kararlar
- 2026-12-20: Görevler ve dikte varsayılan açık; doküman kontrolü, asistan, maskot, Deck ile Pomodoro ve günlük özet yeni kurulumda kapalı (kullanıcı).
- 2026-12-20: Raporlar ve Projeler çekirdekte kalır (kullanıcı).
- 2026-12-20: Kotilo Deck mevcut kurulumda açık kalır; Modüller satırında kurulum notu ve bağlantı durur (kullanıcı, seçenek A).
- 2026-12-28: Plan onaylandı. Çalışmayan kısayol ve hatırlatma alanları ekrandan kaldırılır (kullanıcı). `kotilo-docs` için itiraz gelmedi, kurulumda kalır.
- 2026-12-28: Günlük özet Modüller listesine konmadı, çünkü anahtarı hiçbir şey yapmazdı (bulgu 10). Üretim kendiliğinden devreye alınmadı: ayar mevcut kurulumlarda açık olduğu için habersiz yapay zekâ kullanımı başlatırdı. Kullanıcıya soruluyor.

## B. RAPOR (iş bittikten sonra)
### Sonuç
Ayarlar › Modüller sayfası çalışıyor: altı yan özellik oradan hemen açılıp kapanıyor, kapalı modül arayüzden, kısayollardan ve arka plandan çıkıyor. Kullanıcının canlı testi geçti.

### Yapılanlar
- Modüller tek listede tanımlandı: görevler, dikte, doküman kontrolü, asistan, maskot, Kotilo Deck ve Pomodoro. Gezinme, komut paleti, kısayollar, durum çubuğu, mesaj kutusundaki mikrofon ve ayar bölümleri bu listeye bakıyor.
- Modül anahtarı anında kaydediliyor. Ayarlar'da kaydedilmemiş başka bir değişiklik varsa korunuyor ve modül seçimini geri almıyor.
- Yeni kurulum yalnızca görevler ve dikte açık başlıyor. Mevcut kurulumda hiçbir modül kapanmıyor.
- Çalışmayan görev kısayolu ve hatırlatma alanları kaldırıldı. Görev kısayolu artık asistan kısayoluyla çakışma sayılmıyor, çünkü kullanıcı onu ekrandan değiştiremezdi.
- Kullanım kılavuzu (iki dil), kısayol belgesi, hub API belgesi, manuel testler ve D-099 kararı yazıldı.

### Nasıl doğrulandı
- Arayüz birim testleri 1303/1303, tip denetimi ve derleme temiz.
- Hub testleri 1299/1299. Rust testleri 1020 geçti, 3 atlandı; Clippy temiz.
- e2e 198 geçti, 1 atlandı (tanıtım videosu). Ekran görüntülerinden koyu İngilizce ve açık Türkçe olanlara gözle bakıldı.
- Deck adresi e2e koşusundan sonra `brand.json` dosyasına taşındı; ardından Rust testleri, hub derlemesi, tip denetimi, ayar ve modül testleri tekrarlandı, e2e tekrarlanmadı.
- Canlı test (MO-1, MO-2, MO-3) 2026-12-28'de kullanıcı tarafından yapıldı ve geçti.
- **Doğrulanmayanlar:** gerçek yeni kurulum ve güncelleme, macOS ve Linux.

### Değişen nesneler / dosyalar
- Yeni: `features/modules/modules.ts`, `features/settings/ModulesSection.tsx`, `i18n/modules.en.ts` ve `modules.tr.ts`, `e2e/modules.spec.ts`.
- Değişen: ayar sayfası ve bölümleri, gezinme ve komutlar, `src-tauri/src/settings`, `src-tauri/src/persistence`, hub'da `AppSettings.cs`, `AppHost.cs`, `SettingsEndpoints.cs`, `brand.json` (Deck adresi).

### Yapılmayanlar ve açık kalanlar
- Günlük özet modülü: üretim bağlı değil (bulgu 10). Ayarlar › Kullanım ve maliyet ile Yapay zekâ bölümlerindeki özet ayarları duruyor, ama etkisiz.
- Hızlı görev penceresi ve görev hatırlatması ayrı bir iş.

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | Canlı test: `docs/manual-tests.md` MO-1, MO-2, MO-3 | Testler gerçek masaüstüne tuş gönderemez | Yüksek | Evet (paketin kapanması için) |
| 2 | Günlük özet kararı: ayarları kaldırmak mı, üretimi ayrı bir işte bağlamak mı | Bugünkü ayarlar hiçbir şey yapmıyor | Orta | Hayır |
| 3 | Commit onayı | Commit yalnızca istenince atılır | Orta | Hayır |

### Sonraki oturum için not
Değişiklikler commit edilmedi. Canlı testten önce `dotnet build hub/AgentHub.sln` güncel olmalı (2026-12-28'de derlendi). Sonraki karar numarası D-100. Sırada İP5 var.
