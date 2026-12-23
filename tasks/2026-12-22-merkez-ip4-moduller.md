# Merkez İP4: Ayarlar › Modüller

**Durum:** BAŞLAMADI
**Tarih:** 2026-12-22 (son güncelleme: 2026-12-22)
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
- [ ] 1. Güncel dalda doğrula; farkları "Bulgular" başlığına yaz.
- [ ] 2. **Modüller bölümü:** Ayarlar gezinmesinde yeni "Optional" grubu ve altında "Modules". Sayfada modül başına bir satır: ad, tek cümlelik açıklama, ne eklediği (sayfa, pencere, kısayol), anahtar ve o modülün ayarlarına giden bağlantı. Sayfanın girişi ve altındaki not mockup'taki gibi: kapalı modülün sayfası, kısayolu ve arka plan işi olmaz; modülü kapatmak verisini silmez.
- [ ] 3. **Tek kayıt:** modül tanımları tek bir listede dursun (kimlik, ayar yolu, rota, ayar bölümü, sistem kısayolu, arka plan servisi). Gezinme rayı, komut paleti, durum çubuğu ve ayar bölümleri bu listeden süzülsün. Anahtarlar bugünkü yerlerinde kalır (hub ya da uygulama ayarı); liste yalnızca onları tek yerden okur.
- [ ] 4. **Kapalı modül:** rotası ve komutları gizlenir, sistem kısayolu kaydedilmez, arka plan servisi çalışmaz (hub tarafında günlük özet ve dikte servisleri dahil), ayar bölümü yalnızca Modüller satırından açılır.
- [ ] 5. **Göç:** mevcut kurulumda açık olan modül açık kalır. Yeni varsayılanlar yalnızca yeni kurulumda geçerlidir. Hub ayarında sürüm artırılarak yapılır (`AppSettings` içindeki sürüm göçü örnek); uygulama ayarında "anahtar dosyada yoksa" ile "kullanıcı kapattı" ayrımı korunur.
- [ ] 6. **Görevler:** `tasks.enabled` anahtarı eklenir (mevcut kurulumda açık). Kapalıyken Tasks rotası, hızlı görev penceresi, `Ctrl+Alt+N` ve raydaki görev rozeti yoktur.
- [ ] 7. **Deck ve Pomodoro:** Pomodoro çipi yalnızca Deck modülü açıkken görünür. Modüller sayfasındaki Deck satırında kurulum notu ("Turn this on if you installed Kotilo Deck") ve Kotilo Deck sayfasına bağlantı durur.
- [ ] 8. Sağdaki özet kutusu (mockup): o anki modüllerle gezinme listesi ve kayıtlı sistem kısayolları. İsteğe bağlıdır; dar pencerede gizlenebilir.
- [ ] 9. Testler: göç (eski ayar dosyası → modüller açık kalır; yeni kurulum → yeni varsayılanlar), kapalı modülde rota, komut ve kısayol olmaması, hub servislerinin başlamaması; e2e ekran görüntüleri; İngilizce ve Türkçe metinler; yardım belgeleri; `docs/DECISIONS.md`.
- [ ] 10. Kullanıcıyla canlı test: dikteyi kapat, `Ctrl+Alt+D`'nin başka bir uygulamada serbest kaldığını kontrol et; yeniden aç, geçmişin yerinde durduğunu kontrol et.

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
| 1 | Planı onaylamak | Varsayılanlar ve gezinme değişiyor | Evet | |
| 2 | Doküman kontrolü modülü kapalıyken `kotilo-docs` aracı kurulumda kalsın mı? Öneri: kalsın, yalnızca arayüzdeki rozetler ve tarama kapansın | Kurulum paketini etkiler | Hayır | |

### Kararlar
- 2026-12-20: Görevler ve dikte varsayılan açık; doküman kontrolü, asistan, maskot, Deck ile Pomodoro ve günlük özet yeni kurulumda kapalı (kullanıcı).
- 2026-12-20: Raporlar ve Projeler çekirdekte kalır (kullanıcı).
- 2026-12-20: Kotilo Deck mevcut kurulumda açık kalır; Modüller satırında kurulum notu ve bağlantı durur (kullanıcı, seçenek A).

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
