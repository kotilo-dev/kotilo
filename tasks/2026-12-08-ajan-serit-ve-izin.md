# Diğer ajanların üst şeridi, limitleri ve Cursor izin kartı

**Durum:** TAMAMLANDI
**Tarih:** 2026-12-08 (son güncelleme: 2026-12-08)
**Etkilenen yer:** `apps/desktop` (arayüz ve Rust tarafı), `crates/hook`, `adapters/cursor`, gerekirse `hub`. SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Kullanıcı geliştirme derlemesinde Copilot, Codex, Cursor ve OpenCode'u aynı sekmede sırayla çalıştırıp ekran görüntüsü aldı (`~/Downloads/ss of agents/`). Yalnızca Copilot şeridi doğru. Codex ve OpenCode şeridinde ajan adı yerine "?" çıkıyor, bağlam ve oturum boş. Cursor'da izin kartı "İzin ver / Reddet" gösteriyor, ama Cursor terminalde 4 seçenek soruyor. Kullanıcı ayrıca Claude'daki gibi 5 saatlik ve haftalık limitlerin diğer ajanlarda da şeritte görünmesini istiyor. Bu işte dördünün kök nedeni giderilecek.

### Arka plan
- **Üst şerit:** Terminal panelinin üstündeki bant (`AgentHeaderStrip`). Ajan adı, proje, Bağlam (%), Oturum (token ya da maliyet) ve en çok dolmuş plan limitini gösterir. Limit yalnızca panelin ajanı biliniyorsa gösterilir.
- **Program kaydı (D-086):** Bir program terminale `OSC 7501` kaçış dizisi yazarak kendi durumunu bildirebilir (Herdr adlı başka bir ürünün yöntemi). Kotilo bunu "program" türünde bir panel kaydına çevirir. Güvenlik için programın adı hiçbir zaman ajan kimliği olarak kullanılmaz.
- **Arka plan sunucusu:** Codex 0.174 etkileşimli oturumların hook'larını TUI'nin altında değil, ilk açılışta başlayan ve sonra açık kalan bir sunucu sürecinde çalıştırıyor (D-088). OpenCode'un da benzer davrandığı görülüyor.
- **Hook ortam değişkeni:** Kotilo her panelin kabuğuna `AGENTHUB_PANE_ID` verir; hook bu değeri hub'a "bu olay şu panelden" diye iletir.

### Bulgular (kanıtla)
| # | Ajan | Belirti | Kök neden | Kanıt |
|---|---|---|---|---|
| 1 | Codex, OpenCode | Şeritte "?" ve küçük harfli "codex"/"opencode", bağlam/oturum boş, limit yok | Bu iki CLI artık kendileri `OSC 7501` yazıyor. Kotilo bunu program kaydına çeviriyor; panel "program" ajanına ait görünüyor, gerçek oturum panele bağlanmıyor. | `kotilo.log`: 98ac8dca panelinde program durumu Codex oturumuyla aynı saniyelerde değişiyor (13:31:25 → 13:32:34), sonra OpenCode ile (13:34:41 → 13:36:41). |
| 2 | Codex, OpenCode | Oturum yanlış panele yazılıyor | Arka plan sunucusu ilk açıldığı panelin ortamını (`AGENTHUB_PANE_ID`) miras alıyor. Sonraki her oturum, başka sekmeden açılsa bile o ilk panele yazılıyor. | Hub: 98ac8dca'da çalışan Codex oturumu `01a25535` için `paneId = 2f05f058` (13:13'te Codex'in ilk açıldığı sekme). OpenCode `ses_daac79a3` için `5ec58707` (yine ilk sekme). |
| 3 | Cursor | Bağlam ve oturum boş | Cursor tokenleri hiçbir yerel dosyaya yazmıyor; adaptörde `usage: none`. Yalnızca ekranda `/context` ile görünüyor. | `adapters/cursor/adapter.json`. Hata değil, veri kaynağı yok. |
| 4 | Cursor | Kart 2 seçenek, terminal 4 seçenek | Kart sabit `y`/`n` tuşlarını kullanıyor. Cursor 2026.12.04 kabuk komutu için şunları soruyor: "Run (once)" (y), "Add Shell(…) to allowlist?" (Tab), "Run Everything" (Shift+Tab), "Skip & tell the agent what to do instead" (Esc ya da n). Seçenekler numarasız, bu yüzden ekran okuyucumuz (`parsePromptOptions`) onları tanımıyor. Ayrıca `n` sadece reddetmiyor, Cursor'u "ne yapayım" metni beklemeye alıyor. | Kurulu Cursor paketindeki istem kodu (`3378.index.js`). |
| 5 | Limitler | Codex'te limit görünmüyor | Hub'da Codex haftalık limiti var (%26 dolu), ama şerit panelin ajanını "program" sandığı için göstermiyor (madde 1 düzelince gelir). Copilot yerel dosyalarında yalnızca çağrı başına kredi (AIC) var, kalan kota yüzdesi yok. Cursor ve OpenCode için yerel limit verisi yok; hesap API'sine gitmek kimlik bilgisi gerektirir (AGENTS.md kural 3 yasaklıyor). | `plan-limits-codex.json`, Copilot `session.usage_record` alan adları. |

### Kapsam / Kapsam dışı
- Kapsam: 1, 2, 4 ve Codex limiti. Cursor'da "veri yok" durumunun şeritte açıkça görünmesi.
- Kapsam dışı: Antigravity desteği (kullanıcı kararı: gerekirse sonraki aşama). Gemini CLI artık desteklenmiyor; adaptörün kaldırılması da bu işin dışında, ayrı karar. Copilot/Cursor/OpenCode limit yüzdesi (yerel veri yok). Cursor'un token verisi (yerel kaynak yok).

### Plan
- [x] 1. **Yanlış panel (bulgu 2):** Hook, `AGENTHUB_PANE_ID` değerini yalnızca o panelin kabuğu kendi üst süreç zincirindeyse göndersin. Kabuk zincirde yoksa (arka plan sunucusu) panel kimliği boş gider ve oturum arayüzde eşleştirilir. Uygulanan yol: yeni ortam değişkeni gerekmedi; hook, `AGENTHUB_ENDPOINT` içindeki masaüstü pid'inin zincirde olup olmadığına bakıyor (`pane_env_is_stale`). Zincir derinlik sınırına takılmadan bitmişse ve masaüstü yoksa panel ve çalışma alanı kimliği atılıyor. WSL ve boş zincir hariç. Hook testleri geçti (86).
- [x] 2. **Program kaydının ajanı gizlemesi (bulgu 1):** Panelde program kaydı varken, adı (`app`) panelsiz gelen gerçek bir hub oturumunun ajanıyla aynıysa, oturum o panele bağlansın; panel ajan kimliğini program etiketinden değil, hook'tan gelen gerçek oturumdan alsın. Böylece program bir ajan gibi görünemez (D-086 korunur) ama gerçek ajan da gizlenmez. Aynı panelde program oturumu ile gerçek oturum varsa gerçek olan seçilsin. Arayüz testleri.
- [x] 3. Eski oturum kimliği kalan paneller: `bindPanelessSessions` bir panelin kaydındaki oturum kimliği artık canlı değilse paneli boş saysın (aynı sekmede ikinci Codex oturumu bu yüzden bağlanmıyordu). Test.
- [x] 4. **Cursor izin kartı (bulgu 4):** Numarasız "etiket (tuş)" biçimli seçenekleri okuyan ayrıştırıcı. Ekranda "allowlist" seçeneği varsa kartta üçüncü düğme ("Add Shell(npm) to allowlist") Tab ile. Reddet tuşu `n` yerine `Esc` (n Cursor'u metin beklemeye alıyor; Esc'in temiz reddettiği canlı doğrulanacak). "Run Everything" kartta yok, çünkü bütün oturumun onay modunu değiştiriyor; terminalden seçilebilir. Ekran kuralı yeni metinle de eşleşmeli. Testler.
- [x] 5. Codex limiti şeritte: 1–2 sonrası kendiliğinden gelmeli; testle doğrula. Cursor şeridinde boş alanlar için "veri yok" ipucu (kaynak olmadığını söylesin).
- [x] 6. `docs/DECISIONS.md` kaydı (D-089), birim testleri, `tsc`, `cargo test`/`clippy`, ilgili e2e.
- [ ] 7. Kullanıcıyla canlı test: aynı sekmede ve iki ayrı sekmede Codex/OpenCode, Cursor'da izin kartının üç düğmesi.

### Riskler ve varsayımlar
- Codex ve OpenCode'un `OSC 7501` yazdığı log zamanlamasından çıkarıldı; iki CLI'ın kaynağında ayrıca doğrulanmadı. Plan, kaynağı ne olursa olsun program kaydının gerçek oturumu gizlememesini hedefliyor.
- Plan 1 macOS'ta da geçerli olmalı (zincir okuma zaten platform katmanında var).
- Cursor'da `Esc`'in "Skip" yerine temiz reddettiği paket kodundan okunuyor, canlı denenmedi.
- Copilot'ta oturum maliyeti olarak "AIC" gösterilebilir, ama bu limit değil; şimdilik eklenmiyor.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Planı onaylamak | Hook'un panel kimliği gönderme kuralı değişiyor (bütün ajanları etkiler) ve D-086'daki program kaydı davranışı esneyecek | Evet | |
| 2 | Cursor kartında Reddet = `Esc` mi, yoksa Cursor'un "Skip & tell the agent…" seçeneği (`n`) mi? | `n` reddettikten sonra Cursor senden metin bekler; `Esc` doğrudan reddeder (önerim: Esc) | Hayır | |

### Kararlar
- 2026-12-08: Antigravity desteği bu işin dışında; gerekirse sonraki aşamada (kullanıcı).
- 2026-12-08: Kullanıcı planı onayladı. Cursor kartında Reddet = `Esc`.
- 2026-12-08 13:56: Geliştirme Kotilo'su "reload: killing all panes" ile bütün sekmeleri kapattı, benim oturumum da dahil. Neden: `apps/desktop/src/app/i18n` dosyalarına yaptığım düzenlemeyi Vite sıcak değiştiremedi ve sayfayı tamamen yeniden yükledi. Uygulama yeniden yüklemede bütün panelleri kapatıyor. Oturum geliştirme uygulamasının içinde çalıştığı için arayüz düzenlemelerine devam etmeden önce kullanıcıdan karar bekleniyor. Durum: 4. madde kodda bitti ve testleri yazıldı ama tam test turu kesildi; 5. maddede yalnızca i18n metinleri eklendi.

- 2026-12-08 14:12: Canlı test (yeni hook 14:02 tarihli, hub'a kopyalanmış). Hook düzeltmesi çalışıyor: yeni Codex oturumu `01a25559` hub'a panelsiz geldi (`paneId` boş), bağlam %3,76 ve 70073 token hesaplandı. Şerit ise ajanı "Codex CLI" olarak gösterdi ama Bağlam ve Oturum boş kaldı. Neden: sekme "kotilo" çalışma alanında (`C:\Users\tr11677\dev\kotilo`), Codex ise üst klasörde (`~\dev`) çalışıyor. `bindPanelessSessions` oturumun projesinin çalışma alanının içinde olmasını istiyor; bu durumda eşleşme kurulmadı. Önerilen ek kural: proje uymasa bile, bağlanmamış tek canlı Codex oturumu ve onu bekleyen tek panel varsa (bütün çalışma alanlarında) ikisi bağlansın. Bu düzenleme geliştirme uygulamasını yeniden yükleyip içindeki bütün sekmeleri kapatacağı için kullanıcıya soruldu (o uygulamada başka işlerde çalışan Claude oturumları var).

- 2026-12-08: Kullanıcı geliştirme Kotilo'sunu kapattı ve oturumu dışarıda açtı. Ek kural uygulandı (`bindPanelessSessions` ikinci geçiş), testi eklendi, D-089'a işlendi.

- 2026-12-08 14:29: Canlı doğrulama (Codex, `~\dev` içinde, "dev" sekmesi): şerit "Codex CLI · main · gpt-6.2-sol", Bağlam %4, Oturum 72k token, Haftalık limit %26 gösteriyor; Codex'in kendi `/status` değerleriyle uyumlu. Küçük kusur: sekme başlığındaki simge hâlâ "?" (sekme simgesi panel kaydından geliyor, şerit gibi bağlanmış oturumdan değil). OpenCode ve Cursor kartı henüz canlı denenmedi.
- 2026-12-08: Canlı doğrulama (Cursor, `git log --oneline -3`): kart "Allow once", "Add Shell(git log) to allowlist?" ve "Deny" düğmelerini gösterdi; "Run Everything (shift+tab)" bilerek gösterilmiyor. Kullanıcı Deny (Esc) ve Allow once (`y`) düğmelerinin ikisinin de çalıştığını bildirdi. Allowlist düğmesi (Tab) Cursor ayarına kalıcı izin yazdığı için denenmedi. Kalan canlı test: OpenCode iki sekmede.
- 2026-12-08 16:50: Canlı test (OpenCode, iki sekme, ikisinde de sekme açıldıktan sonra başka klasöre geçilmiş: `~\dev\todo-dock-cmdpal` ve `~\dev\session-dock-cmdpal`). Hub iki oturumu da sekme kimliği olmadan aldı (hook düzeltmesi çalışıyor) ama hiçbiri sekmesine bağlanmadı: iki oturumun proje klasörü de sekmelerin çalışma alanı dışında ve iki aday sekme ile iki aday oturum olduğundan yedek eşleştirme bilerek bir şey bağlamıyor. Kotilo bir sekmenin yalnızca açılış klasörünü biliyor (`cwdRel`), `cd` sonrasını bilmiyor; OSC 7501 de yalnızca `state` ve `app` taşıyor. Ayrıca hub OpenCode için bağlam yüzdesi hesaplamıyor (`contextUsedPercent` boş, model `big-pickle` pencere tablosunda yok); bağlansa bile Bağlam "—" kalırdı, yalnızca Oturum token sayısı gelirdi. 1. sekmenin şeridi "?" ve küçük harfle "opencode" gösteriyor: bu, bağlanmamış program kaydının görünüşü. Kullanıcıya seçenek soruldu.

## B. RAPOR (iş bittikten sonra)
### Sonuç
Planlanan dört düzeltme kodda bitti ve bütün otomatik testlerden geçti: yanlış panel, ajanı gizleyen program kaydı, aynı sekmedeki ikinci oturum ve Cursor izin kartı. Canlı doğrulama henüz yapılmadı; bunun için geliştirme uygulamasının yeni hook ile yeniden başlatılması gerekiyor.

### Yapılanlar
- **Hook (`crates/hook/src/lib.rs`):** Yeni `endpoint_pid` ve `pane_env_is_stale` fonksiyonları eklendi. Hook kendi üst süreç zincirini zaten okuyordu. Zincir derinlik sınırına takılmadan bitmişse ve `AGENTHUB_ENDPOINT`'teki masaüstü pid'i zincirde yoksa, hook ortamdaki panel ve çalışma alanı kimliğini atıyor. Bu durumdaki hook masaüstüne de yazmıyor. Plandaki "kabuğa pid verme" yoluna gerek kalmadı, çünkü masaüstü pid'i uç nokta adında zaten var.
- **Panel eşleştirmesi (`paneSession.ts`):** Etiketi bir ajan kimliği olan program kaydı (`codex`, `opencode`), o ajanın panelsiz oturumunu bekleyen panel sayılıyor. Program oturumları paneli sahiplenmiyor. Panel kaydındaki oturum kimliği yalnızca o oturum canlıyken sayılıyor. `matchSession` aynı paneldeki gerçek oturumu program oturumuna tercih ediyor.
- **Şerit (`AgentPane.tsx`, `AgentHeaderStrip.tsx`):** Ajan adı ve limit, bağlanmış gerçek oturumdan geliyor; Codex haftalık limiti bu yolla görünecek. `usage: none` olan ajanda (Cursor) boş Bağlam ve Oturum alanlarının ipucu artık nedenini söylüyor. İpucu metni İngilizce ve Türkçe olarak dil dosyalarına eklendi.
- **Cursor izin kartı:** `parseHintOptions` / `parseDialogOptions` (`promptOptions.ts`) numarasız "etiket (tuş)" satırlarını okuyor. `screenPermissionKeys` bu tür bir ekranda "always" seçeneğini tuşuna göre buluyor. Cursor tuşları `y` / `Tab` / `Esc` (`adapters/cursor/adapter.json`). Cursor için "always" düğmesi yalnızca ekranda allowlist seçeneği görünürse çıkıyor.
- `docs/DECISIONS.md`: D-089 kaydı.
- `tasks/lessons.md` ve hafıza: geliştirme uygulamasının içinde çalışırken arayüz dosyası düzenlemenin bütün sekmeleri kapattığı dersi.

### Nasıl doğrulandı
- `cargo test -p agenthub-hook`: 86 testin hepsi geçti. Bunlara 3 yeni test dahil: uç nokta pid'i okuma, eskimiş ortam kuralı ve yetim sunucudan gelen olayın panel kimliği taşımaması.
- `cargo clippy -p agenthub-hook --all-targets -- -D warnings`: uyarı yok.
- `cargo test -p agenthub adapters`: 35 test geçti; yerleşik adaptörlerin tuşlarının ayrıştırılabildiğini denetleyen test de dahil.
- `tsc --noEmit`: hatasız. `vitest run`: ek kuraldan sonra 129 dosyada 1221 testin hepsi geçti. Yeni testler: panel eşleştirmesi için 4 (biri çalışma alanı dışındaki Codex), Cursor ekran ayrıştırması için 3, şerit ipucu için 1. Cursor Reddet tuşu beklentisi `Esc` olarak güncellendi.
- Playwright `workspace cursor permission` (koyu ve açık tema) geçti. Ekran görüntüsünde terminalde istem metni olmadığı için kartta iki düğme var; beklenen davranış bu. Üç düğmeli durum yalnızca birim testleriyle doğrulandı.
- Doğrulanmadı: canlı Codex/OpenCode/Cursor oturumu. Cursor'da `Esc`'in istemi temiz reddettiği yalnızca CLI'ın tuş işleme kodundan okundu.

### Değişen nesneler / dosyalar
- `crates/hook/src/lib.rs`
- `apps/desktop/src/features/workspace/paneSession.ts`, `paneSession.test.ts`, `AgentPane.tsx`, `AgentPane.test.tsx`, `AgentHeaderStrip.tsx`, `AgentHeaderStrip.test.tsx`
- `apps/desktop/src/features/agents/promptOptions.ts`, `promptOptions.test.ts`, `permissionKeys.test.ts`
- `apps/desktop/src/app/i18n/en.ts`, `tr.ts`
- `apps/desktop/src/e2e/agentFixtures.ts`
- `adapters/cursor/adapter.json`
- `docs/DECISIONS.md` (D-089), `tasks/lessons.md`

### Yapılmayanlar ve açık kalanlar
- **Sunucuyu başlatan süreç açıkken:** Arka plan sunucusunu başlatan ilk Codex ya da OpenCode süreci hâlâ açıksa, sunucunun zinciri o ilk sekmeden geçiyor. Bu durumda diğer sekmelerin oturumları yine o sekmeye yazılabilir. Bunu ayırt etmek için zincirdeki süreçlerin dosya yollarını okumak gerekir; ayrı iş.
- **Copilot, Cursor ve OpenCode limitleri:** Yerel veri yok (bkz. bulgu 5).
- **Ajan listesi ve Mission Control:** Program kaydını hâlâ küçük harfli "codex" etiketiyle gösterebilir; bu iş yalnızca üst şeridi ve oturum eşleştirmesini düzeltti.
- Antigravity desteği: kullanıcı kararıyla sonraki aşama.
- Commit yapılmadı, çünkü istenmedi. Önceki işin (Codex/Copilot bağlam) değişiklikleri de çalışma kopyasında duruyor.

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | Geliştirme Kotilo'sunu kapatıp `npm --prefix apps/desktop run tauri dev -- --no-watch` ile yeniden başlatmak, sonra Codex ve OpenCode'u iki ayrı sekmede açmak | Yeni hook ancak uygulama yeniden derlenip başlarken hub'ın araç klasörüne kopyalanıyor. Şu an kullanılan hook 6 Aralık tarihli. | Orta | Hayır |
| 2 | Cursor'da bir kabuk komutu isteyip kartta üç düğme çıkıp çıkmadığına ve Reddet'in istemi kapattığına bakmak | Esc'in davranışı canlı denenmedi | Orta | Hayır |
| 3 | Commit kararı | Proje kuralı | Düşük | Hayır |

### Sonraki oturum için not
Canlı testten sonra iki şeyi denetle. Birincisi, hub `sessions` listesinde yeni Codex ve OpenCode oturumlarının `paneId` alanı boş gelmeli; arayüz onları doğru sekmeye bağlamalı. İkincisi, `%LOCALAPPDATA%\kotilo\hub\bin\kotilo-hook.exe` dosyasının tarihi bugün olmalı. Bu oturum geliştirme uygulamasının dışında çalışıyor; arayüz düzenlemesi yapmadan önce bunun hâlâ böyle olduğunu kontrol et (lessons 2026-12-08).
- 2026-12-08: OpenCode iki sekmede canlı doğrulandı; bağlama sekme klasörü işiyle (D-090, `tasks/2026-12-08-sekme-klasoru.md`) çözüldü. Bu görev TAMAMLANDI.
