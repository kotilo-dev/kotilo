# Codex ve Copilot panellerinin üst şeridinde bağlam ve oturum bilgisinin boş gelmesi

**Durum:** DEVAM EDİYOR
**Tarih:** 2026-12-08 (son güncelleme: 2026-12-08)
**Etkilenen yer:** hub (Hub.Core, Hub.Infrastructure, Hub.Service) ve testleri. SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Kullanıcı Mac'te Codex ile çalışırken terminal panelinin üstündeki şeritte (`AgentHeaderStrip`) "Bağlam" ve "Oturum" alanları boş geliyor. Sorunu Windows'ta yeniden üretip kök nedeni bulmak ve düzeltmek.

### Arka plan
- **Üst şerit:** `apps/desktop/src/features/workspace/AgentHeaderStrip.tsx`. Bağlam yüzdesi `session.contextUsedPercent` alanından, oturum bilgisi ise `costUsd` alanından (o yoksa `tokens` alanından) gelir. Bu alanları hub'ın oturum kaydı doldurur.
- **Hook:** Codex'in olay anında çalıştırdığı `kotilo-hook` komutu. Hook'lar `~/.codex/hooks.json` dosyasına kurulur ve oturumun var olduğunu hub'a bildirir.
- **Rollout:** Codex'in `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl` yoluna yazdığı oturum kaydı. Hub bu dosyadaki `token_count` satırlarından token kullanımını okur.
- **Bağlam yüzdesi:** Bir oturumun dolu bağlam token sayısı, modelin bağlam penceresine bölünerek hesaplanır. Pencere boyutları `models.json` dosyasındaki model önekleri tablosundan alınır (spec §18.4).

### Kapsam / Kapsam dışı
- Kapsam: Codex oturumlarında bağlam yüzdesinin hesaplanması, oturum bilgisinin geldiğinin doğrulanması.
- Kapsam dışı: Codex modellerinin fiyatlandırması. `pricing.json` dosyasında `gpt-*` modelleri yok, bu yüzden maliyet boş kalıyor ve şerit maliyet yerine token sayısını gösteriyor. Bu davranış tasarım gereği.

### Plan
- [x] 1. Codex ile bu makinede kısa bir başsız (headless) oturum açıp (`codex exec`) hook'ları, rollout dosyasını ve hub kayıtlarını incelemek.
- [x] 2. Kök nedeni bulmak.
- [x] 3. Düzeltmeyi yazmak ve test eklemek.
- [x] 4. Bütün hub testlerini çalıştırmak.
- [x] 5. Mac'e özgü bir neden kalıp kalmadığını kullanıcıyla netleştirmek.
- [x] 6. Panele bağlanamayan Codex oturumlarını, panelde çalışan Codex süreciyle eşleştirmek.
- [x] 7. Testler ve `docs/DECISIONS.md` kaydı (D-088).
- [x] 8. Copilot için aynı belirtiyi incelemek ve düzeltmek.
- [ ] 9. Mac'te ve kurulu uygulamada kullanıcıyla doğrulama (yeni sürüm ya da geliştirme derlemesi gerekiyor).

### Riskler ve varsayımlar
- Codex'in bildirdiği pencere boyutu yalnızca bellekte tutuluyor. Hub yeniden başladığında o oturumun bir sonraki `token_count` satırı gelene kadar bağlam yüzdesi boş görünür.
- Mac'te ayrıca hook'ların kurulmamış olması ya da oturumun panelle eşleşmemesi de olası. Bu Windows'ta yeniden üretilemez.

### ⚠ Senden beklenenler (başlamadan önce)
Senden beklenen bir şey yok.

### Kararlar
- 2026-12-08: Pencere boyutunu `models.default.json` dosyasına GPT modelleri ekleyerek değil, Codex'in rollout'ta bildirdiği `model_context_window` değerinden almaya karar verdim. Nedeni şu: değer modele ve plana göre değişiyor (bu makinede 475000). Tahmin edilmiş bir tablo hızla eskir. AGENTS.md de tahmin yerine kaynak verisini kullanmayı istiyor.

- 2026-12-08: Kullanıcı Mac'te "Oturum" alanının da boş olduğunu, `~/.codex/sessions` altında `2026` klasörü bulunduğunu bildirdi. Buradan çıkan sonuç şu: Codex kayıt yazıyor ve hub bu klasörü en geç 60 saniyede bir tarıyor. Buna rağmen oturum alanı boşsa, hub'da bu panele bağlı bir oturum yok demektir; şeritteki durum masaüstünün ekran sezgisinden geliyordur. Olası nedenler: (a) Mac'te `~/.codex/hooks.json` içine Kotilo hook'ları kurulmamış; (b) hook çalışıyor ama hub'a ulaşamıyor (örneğin Codex'in macOS sandbox'ı yerel bağlantıyı ya da dosya yazmayı engelliyor olabilir); (c) hook hub'a ulaşıyor ama oturum panelle eşleşmiyor. Hangisi olduğunu ayırmak için kullanıcıdan Mac'te üç kontrol istendi. Durum: BLOKE değil, bilgi bekleniyor.

- 2026-12-08: Mac sonuçları: 22 Kotilo hook'u kurulu, `codex exec` hook'ları "completed" ile bitiriyor, hub logu "Installed" diyor. Yani (a) elendi. Kalan güçlü şüphe: Codex ortam değişkenlerini hook'a aktarmıyor, bu yüzden panel, hook'un işlem zincirinden (üst süreçlerinden) bulunuyor (`ipc_server::pane_for_chain`). Yeni Codex sürümleri bir arka plan sunucusu (`~/.codex/app-server-daemon`) kullanıyor. Etkileşimli Codex hook'ları bu sunucunun altında çalıştırıyorsa, zincirde panelin kabuğu da Kotilo da bulunmaz; oturum hub'a ulaşır ama panelle hiçbir zaman eşleşmez. Bunu doğrulamak için kullanıcıdan hub veritabanındaki oturum kaydını ve hook'un üst sürecini istedim.

- 2026-12-08: Doğrulandı. Mac'te çalışan oturum `pane_id = NULL`, hook'un üst süreci 82344 = `~/.codex/packages/app-server-daemon/.../codex` (üstü launchd). Codex 0.174 etkileşimli oturumda hook'ları arka plan sunucusunda çalıştırıyor; zincirde ne panel kabuğu ne Kotilo var. Hook masaüstüne hiç ulaşamıyor, hub'a ulaşıyor ama panelsiz. D-013'teki zincir yöntemi bu yüzden işlemiyor. Panelden başlatılan `codex exec` oturumu ise (`pane_id` dolu) eşleşiyor. Çözüm seçenekleri kullanıcıya sunuldu.

- 2026-12-08: Kullanıcı 1. seçeneği (arayüz tarafında eşleştirme) onayladı.

- 2026-12-08: Kullanıcı yandaki Copilot panelinde de bağlam ve oturumun görünmediğini bildirdi. Bulgular: Copilot hook'ları 12:48:53'te kurulmuş, ilk oturum (12:46) hook'suz kalmış; yeniden açılan oturum (`6c178add`) panelle eşleşmiş. Asıl eksik: Copilot 1.0.122 her çağrıyı `session.usage_record` olarak yazıyor, Kotilo ise yalnızca kapanıştaki `session.shutdown` özetini okuyordu. Bu yüzden çalışan oturumda token, model ve bağlam yoktu. Kayıtlar artık canlı okunuyor.

- 2026-12-08 13:30: Geliştirme derlemesinde canlı test. Copilot şeridi doğru (Bağlam %4, Oturum 119k token; hub %3,83). Hub, Codex oturumunun bağlamını da hesaplıyor (%7,15, Codex'in kendi ekranı %7,3), ama şerit göstermiyor. Nedenleri yeni görev dosyasında: [2026-12-08-ajan-serit-ve-izin.md](2026-12-08-ajan-serit-ve-izin.md).

## B. RAPOR (iş bittikten sonra)
### Sonuç
İki ayrı neden bulundu ve ikisi de düzeltildi. Birincisi, Codex modellerinin bağlam penceresi bilinmediği için bağlam yüzdesi hiç hesaplanmıyordu. İkincisi, Codex 0.174 hook'ları arka plan sunucusunda çalıştırdığı için oturum panelle eşleşmiyordu. Düzeltmeler testlerden geçti; Mac'te canlı doğrulama henüz yapılmadı.

### Yapılanlar
- **Kök neden:** Hub, bağlam penceresini yalnızca `models.json` tablosundan arıyor. Bu tabloda sadece `claude-*` önekleri var. Codex modeli (bu makinede `gpt-6.2-sol`) tabloda bulunamadığı için yüzde hiç hesaplanmıyordu. Sorun platformdan bağımsız, Windows'ta da aynı şekilde oluşuyor.
- `CodexRolloutParser`: `token_count` satırındaki `info.model_context_window` değeri artık okunuyor.
- `CodexRolloutScanner` / `ScanResult`: Her tarama, gördüğü model ile pencere boyutunu `ContextWindows` alanında raporluyor.
- `ModelContextProvider.Learn`: Bildirilen pencereler tabloya ekleniyor. Öncelik sırası şöyle: önce gelen sürümün varsayılanları, üstüne ajanın bildirdikleri, en üste kullanıcının `models.json` girdileri.
- `bindPanelessSessions` (`paneSession.ts`): Hub'dan panel kimliği olmadan gelen canlı bir oturumu, aynı ajanı çalıştıran ve kendi oturumu olmayan panele bağlıyor. Bunun için o panelin, oturumun projesini içeren çalışma alanındaki tek böyle panel olması gerekiyor; birden çok aday oturum varsa en yenisi seçiliyor. Eşleştirme hub mağazasında (`hubStore`) uygulandığı için şerit, Mission Control ve zaman çizelgesi gibi bütün ekranlar aynı sonucu görüyor. Panel kayıtları ya da çalışma alanları değişince eşleştirme yeniden hesaplanıyor.
- Copilot (`CopilotSessionUsage`, `CopilotSessionScanner`): `session.usage_record` satırları her çağrı için ayrı bir kullanım kaydı oluşturuyor. `maxPromptTokens` değeri modelin bağlam penceresi olarak raporlanıyor. Bu kayıtların bulunduğu bir dosyada kapanış özeti ayrıca sayılmıyor, böylece aynı çağrılar iki kez sayılmıyor. Yeni sahte (uydurma verili) fixture dosyası: `events-usage-records.jsonl`.
- `AppHost`: Tarama sonucundaki pencereler tabloya aktarılıyor. Bu, oturumların token verisi yenilenmeden önce yapılıyor, böylece aynı geçişte yüzde hesaplanabiliyor.

### Nasıl doğrulandı
- Bu makinede `codex exec` ile oturum açıldı. Hook'lar çalıştı. Hub'da oturum kaydı oluştu ve `pane_id` dolu geldi. Token satırı veritabanına yazıldı (18000 token). `model` = `gpt-6.2-sol` ve `contextUsedPercent` için kaynak yok. Böylece oturum bilgisinin geldiği, bağlamın gelmediği görüldü.
- Yeni testler: `ModelContextProviderTests.Reported_windows_fill_unknown_models_but_user_entries_win` ve `CodexRolloutScannerTests` içine pencere doğrulaması.
- `dotnet build hub/AgentHub.sln`: 0 uyarı, 0 hata.
- `dotnet test hub/AgentHub.sln`: Copilot düzeltmesinden sonra 1276 testin hepsi geçti (Core 896, Infrastructure 266, Service 114).
- Copilot alan adları bu makinedeki gerçek bir oturum dosyasıyla karşılaştırıldı (yalnızca alan adları ve sayılar okundu, içerik okunmadı). Ancak ayrıştırıcı o dosya üzerinde ayrıca çalıştırılmadı.
- Arayüz: `bindPanelessSessions` için 4 yeni test eklendi. `tsc --noEmit` hatasız geçti, `npm test` ile çalışan bütün arayüz birim testleri geçti (çıkış kodu 0). Projede ESLint yapılandırması olmadığı için lint çalıştırılamadı.
- Doğrulanmadı: Düzeltmeler kurulu uygulamada ya da Mac'te canlı olarak denenmedi. Bunun için yeni bir derleme gerekiyor. Böyle bir oturumda izin kartının çalışıp çalışmadığı da denenmedi.

### Değişen nesneler / dosyalar
- `hub/Hub.Core/Adapters/CopilotSessionUsage.cs`, `hub/Hub.Infrastructure/Copilot/CopilotSessionScanner.cs`, `hub/tests/Hub.Core.Tests/Usage/CopilotSessionUsageTests.cs`, `hub/tests/Hub.Core.Tests/Fixtures/copilot/` (yeni fixture ve README notu)
- `apps/desktop/src/features/workspace/paneSession.ts` ve `.test.ts`
- `apps/desktop/src/stores/hubStore.ts`, `agentStore.ts`
- `docs/DECISIONS.md` (D-088)
- `hub/Hub.Core/Usage/CodexRolloutParser.cs`
- `hub/Hub.Core/Sessions/ContextUsage.cs`
- `hub/Hub.Infrastructure/Usage/TranscriptScanner.cs` (`ScanResult`)
- `hub/Hub.Infrastructure/Codex/CodexRolloutScanner.cs`
- `hub/Hub.Infrastructure/Usage/ModelContextProvider.cs`
- `hub/Hub.Service/Hosting/AppHost.cs`
- `hub/tests/Hub.Infrastructure.Tests/ModelContextProviderTests.cs`, `CodexRolloutScannerTests.cs`

### Yapılmayanlar ve açık kalanlar
- Mac'te oturum alanı da boşsa: Windows'ta bu alan doluyor. Bu yüzden Mac'te hook kurulumuna ya da panel eşleşmesine bakmak gerekiyor. Bunun için kullanıcıdan bilgi bekleniyor.
- Commit yapılmadı, çünkü kullanıcı istemedi.

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | Mac'te geliştirme derlemesiyle (`npm --prefix apps/desktop run tauri dev`) ya da sonraki sürümle etkileşimli Codex açıp şeritte bağlam ve oturum alanlarına bakmak | Asıl hata yalnızca Mac'te canlı görülebiliyor; testler bunu yerine koyamaz | Orta | Hayır |
| 2 | Değişikliklerin commit edilip edilmeyeceğine karar vermek | Proje kuralı gereği commit yalnızca istek üzerine yapılıyor | Düşük | Hayır |

### Sonraki oturum için not
**Ara verildi (2026-12-08):** Kullanıcı test için kurulu Kotilo'yu kapatıyor. Değişiklikler commit edilmedi, çalışma kopyasında duruyor (`git status` ile görülür).

Ekran görüntülerindeki "—" işaretleri eski sürümdendi: kurulu 0.12.1 ve onun hub'ı (pid 2308) çalışıyordu. Geliştirme derlemesi ise "hub: another instance is running" uyarısıyla o eski hub'a bağlanmıştı. Windows'ta da etkileşimli Codex "Local background server" kullanıyor, yani Mac'teki panel eşleşmesi sorunu burada da var.

Döndüğünde yapılacaklar:
1. Kullanıcıya testin sonucunu sor. Test şöyle yapılıyor: kurulu Kotilo tamamen kapatılır (tepsi > Quit), Windows Terminal'de `npm --prefix apps/desktop run tauri dev` çalıştırılır. Bu, `hub/Hub.Service/bin/Debug` altındaki yeni hub'ı başlatır; gerekirse önce `dotnet build hub/AgentHub.sln` çalıştırılır. Codex ve Copilot birer kez açılıp mesaj yazılınca şeritte Bağlam (%) ve Oturum (token) görünmeli. Beklenen değerler kabaca şöyle: Codex 17K/475K, yani yaklaşık %4; Copilot 27k/922k, yani yaklaşık %3.
2. Değerler görünmüyorsa hub'daki `sessions` tablosunda `pane_id` alanına ve `usage_entries` tablosunda `copilot` ile `codex` satırlarına bak. Ayrıca `hub-YYYYMMDD.log` dosyasına bak.
3. Geçerse commit (kullanıcı isterse) ve 0.12.2 toplu sürümüne ekle; bekleyen d5d0aae ve 5efd830 ile birlikte. Mac'te Codex için ayrıca doğrulama yapılacak.
4. Açık risk: eşleştirilmiş Codex oturumunda izin kartı denenmedi.
