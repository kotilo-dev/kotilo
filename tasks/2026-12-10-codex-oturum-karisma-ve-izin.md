# Codex oturumlarının sekmeler arasında karışması ve izin kartında "İzin ver"in çalışmaması

**Durum:** KISMEN TAMAMLANDI (pushlandı; canlı test bu makinede, kullanıcının diğer işleri bitince)
**Tarih:** 2026-12-10 (son güncelleme: 2026-12-10)
**Etkilenen yer:** `crates/hook` (Rust), `apps/desktop/src/features/workspace` (arayüz), gerekirse `adapters/codex/adapter.json`. SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Kullanıcı iki sorun bildirdi. Birincisi: bir Codex sekmesi açıkken ikinci bir Codex sekmesi açılınca iki sekme de aynı oturumun klasörünü ve "çalışıyor" durumunu gösteriyor. İkincisi: Codex'in izin kartında üç düğme çıkıyor; "İzin ver"e basınca bir şey olmuyor, kart kapanıyor ve terminaldeki onay ekranı yerinde duruyor. Aynısı bazen Claude Code'da da oluyor.

### Arka plan
- **Hook:** Ajanın her olayda çalıştırdığı küçük program (`kotilo-hook`). Olayı, ortamındaki `AGENTHUB_PANE_ID` (sekmenin kimliği) ile birlikte hub'a gönderir.
- **Codex'in arka plan sunucusu (D-088):** Codex 0.174 hook'ları TUI'nin içinde değil, ilk Codex açılışında başlayan ve sonra bütün Codex pencerelerine hizmet eden bir sunucu sürecinde çalıştırıyor. Sunucu, onu başlatan ilk sekmenin ortamını (dolayısıyla ilk sekmenin kimliğini) miras alıyor.
- **D-089 düzeltmesi:** Hook, kendi üst süreç zincirinde Kotilo'yu bulamazsa (sunucuyu başlatan ilk Codex kapanmışsa) sekme kimliğini atar ve oturumu "sekmesiz" gönderir; arayüz onu doğru sekmeye klasöre göre bağlar (`bindPanelessSessions`, D-090).
- **İzin kartı:** Ajan izin beklediğinde terminalin altında çıkan kart. Düğmeler, ajanın kendi tuşlarını o sekmenin terminaline yazar (Codex: İzin ver = `y`, Her zaman = `p`, Reddet = `Esc`; Claude Code: `1` / `2` / `Esc`).

### Bulgular (kodla, canlı veri olmadan)
| # | Bulgu | Kanıt |
|---|---|---|
| 1 | D-089'un bilinen açığı birinci sorunu birebir açıklıyor: ilk Codex sekmesi açıkken sunucunun süreç zinciri o sekmeden geçiyor, hook Kotilo'yu zincirde buluyor ve ikinci sekmenin oturumunu da **ilk sekmenin kimliğiyle** gönderiyor. | `crates/hook/src/lib.rs` `pane_env_is_stale`; `tasks/2026-12-08-ajan-serit-ve-izin.md` "Yapılmayanlar": "Sunucuyu başlatan süreç açıkken … diğer sekmelerin oturumları yine o sekmeye yazılabilir." |
| 2 | Bu karışma ikinci sorunu da açıklayabilir: izin bekleyen oturum yanlış sekmeye bağlıysa kart o sekmede çıkar ve "İzin ver" `y` tuşunu **onay ekranı olmayan** sekmeye yazar. Gerçek onay ekranı diğer sekmede bekler. | `AgentPane.tsx` `decide` → `answerPermission(paneId, …)`: tuş kartın bulunduğu sekmeye gider. |
| 3 | Codex 0.174'ün onay ekranı seçenekleri: "Yes, just this once", "Yes, and don't ask again for this command in this session", "Yes, and don't ask again for commands that start with …", "No, and tell Codex what to do differently". Kart ikinci seçeneğin metnini gösterip `p` tuşunu gönderiyor; `p` büyük olasılıkla üçüncü seçeneğe karşılık geliyor. Etiket ile tuş uyuşmayabilir. | `codex.exe` içindeki metinler; `promptOptions.ts` `screenPermissionKeys`. Codex'in tuş eşlemesi kaynakta doğrulanmadı. |
| 4 | Claude Code tarafında aynı belirtiyi açıklayan bir kod hatası bulamadım. Claude'un hook'u sekme kimliğini her zaman doğru taşıyor, kart da doğru sekmeye `1` yazıyor. Ne olduğunu görmek için canlı veri gerekli. | Uygulama günlüğü kartın gönderdiği tuşu kaydetmiyor. |
| 5 | Bu bilgisayarda 8 Aralık'tan sonra hiç Codex oturumu yok (hub geçmişi ve `~/.codex/sessions`). Sorun başka bir makinede ya da başka bir Kotilo kurulumunda yaşanmış olabilir. Mesajda sözü edilen ek (ekran görüntüsü) bana ulaşmadı. | Hub `/v1/sessions/history?days=3`. |

### Kapsam / Kapsam dışı
- Kapsam: Codex (ve aynı sunucu düzenini kullanan OpenCode) oturumlarının doğru sekmeye bağlanması; izin kartının tuşu onay ekranının bulunduğu sekmeye göndermesi; Codex kartında etiket ile tuşun uyuşması; Claude'daki belirtinin nedeninin bulunması.
- Kapsam dışı: Codex'in kendi sunucu davranışını değiştirmek (bizim değil).

### Plan
- [x] 1. Canlı veri: kullanıcı iki Codex sekmesini yeniden açar; hub'daki `paneId` alanlarına ve süreç zincirine bakarak bulgu 1'i doğrularım.
- [x] 2. Hook: Codex ve OpenCode için zincirde ajanın sunucu süreci varsa sekme kimliği hiç gönderilmez (sunucu bütün sekmelere hizmet ettiği için o kimlik güvenilir değil). Oturum her zaman sekmesiz gelir, arayüz bağlar.
- [x] 3. Arayüz: iki Codex sekmesi aynı klasördeyse bağlama bugün "eşitlik" deyip hiçbir şey bağlamıyor. Eşitliği, sekmenin kendi OSC 7501 durumuyla (Codex terminale "çalışıyor / izin bekliyor" yazıyor) oturumun durumu karşılaştırılarak çözmek: izin bekleyen oturum, ekranında izin bekleyen sekmeye gider. Bu madde 1. adımın sonucuna göre kesinleşir.
- [x] 4. Codex kartında "Her zaman" düğmesinin etiketi ile tuşunu eşlemek (Codex kaynağından doğrulayarak).
- [x] 5. Uygulama günlüğüne kartın gönderdiği tuşu ve terminale yazmanın sonucunu kaydetmek (yalnızca sekme kısaltması, karar ve tuş adı; içerik yok). Claude'daki belirti bir sonraki seferde günlükten okunabilsin.
- [x] 6. Testler (hook, `paneSession`, `promptOptions`), `docs/DECISIONS.md` kaydı, canlı doğrulama.

### Riskler ve varsayımlar
- Bulgu 1 ve 2 koddan çıkarıldı; canlı olarak doğrulanmadı.
- 2. adım tek Codex sekmesinde bugün çalışan doğrudan bağlamayı kaldırır ve arayüzdeki bağlamaya bırakır. Tek sekmede bu bağlama zaten çalışıyor (D-089 canlı doğrulandı).
- Arayüz düzenlemesi, bu oturum geliştirme Kotilo'sunun içinde çalışıyorsa bütün sekmeleri kapatır. Şu an kurulu Kotilo'nun içindeyim; geliştirme uygulamasında test için oturumun dışarıda açılması gerekecek.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Sorunu hangi bilgisayarda ve hangi Kotilo sürümünde gördüğünü söylemek | Bu bilgisayarda 8 Aralık'tan beri Codex oturumu kaydı yok; günlükleri doğru yerde okumam gerekiyor | Evet | |
| 2 | Ekran görüntüsünü yeniden eklemek (ya da kartta ve terminalde görünen seçenekleri yazmak) | Ek bana ulaşmadı; Codex onay ekranının tam metnini görmem tuş eşlemesi için gerekli | Evet | |
| 3 | Claude'daki durumda: kart hangi sekmedeydi, onay ekranı aynı sekmede miydi, ekranda kaç seçenek vardı | Claude için kodda bir neden bulamadım | Hayır | |
| 4 | Planı onaylamak | 2. adım hook'un bütün Codex/OpenCode oturumlarındaki davranışını değiştiriyor | Evet | |

### Kararlar
- 2026-12-10: Kullanıcı sorunun Mac'te olduğunu söyledi, ekran görüntüsünü gönderdi ve gerekirse Codex açıp denememe izin verdi. Bunu planla devam etme onayı olarak aldım. Değişiklikler yerel ve commit edilmedi.
- 2026-12-10: Ekran görüntüsü Codex'in MCP aracı onay formu: "1. Allow / 2. Allow for this session / 3. Always allow / 4. Cancel", altında "enter to submit | esc to cancel". Codex kaynağına göre bu formda rakamlar seçip gönderiyor; `y` ve `p` hiçbir şey yapmıyor. Kartın `y` göndermesi "İzin ver"in boşa gitmesinin doğrudan nedeni (bulgu 2'den bağımsız).
- 2026-12-10: Bu bilgisayarda gizli pencerede iki Codex 0.174 açıldı (sahte sekme kimlikleriyle, girdi gönderilmeden). Süreç ağacı: `app-server` ilk Codex'in alt süreci; ikinci Codex kendi sunucusunu açmıyor. Bulgu 1 doğrulandı. Açılan dört süreç kapatıldı.

## B. RAPOR (iş bittikten sonra)
### Sonuç
İki sorunun da kök nedeni bulundu ve kodda düzeltildi. Otomatik testlerin hepsi geçti. Mac'te canlı deneme henüz yapılmadı.

### Yapılanlar
- **Oturum karışması (hook, `crates/hook/src/lib.rs`):** Codex ve OpenCode olaylarında sekme ve çalışma alanı kimliği artık hiç gönderilmiyor (`SHARED_SERVER_AGENTS`). Masaüstü kanalı da bu ajanlar için süreç zincirinden aranmıyor. Neden: iki ajanın sunucusu ilk sekmenin alt süreci olarak başlıyor ve bütün sekmelere hizmet ediyor. Bu yüzden ne ortamdaki kimlik ne de süreç zinciri oturumun gerçek sekmesini gösteriyor.
- **Bağlama (arayüz, `paneSession.ts`, `agentStore.ts`):** Sekmesiz gelen oturum önceki gibi klasöre göre bağlanıyor. İki sekme aynı klasördeyse eşitlik, her sekmenin kendi Codex durumuyla çözülüyor: izin bekleyen oturum ekranında izin bekleyen sekmeye, çalışan oturum çalışan tek sekmeye bağlanıyor. Bir kez kurulan bağlantı, sekme o ajanı beklediği sürece korunuyor. Böylece iki sekme de boşta kaldığında bağlantı kopmuyor.
- **İzin kartı (`adapters/codex/adapter.json`, `promptOptions.ts`, `AgentPane.tsx`):** Codex tuşları `y`/`p`/`Esc` yerine `1`/`2`/`Esc` oldu. Neden: ekran görüntüsündeki MCP onay formunda `y` ve `p` hiçbir şey yapmıyor, rakamlar ise her Codex onay ekranında çalışıyor. Harf kısayollarını kullanıcı Codex ayarından da değiştirebiliyor. "Her zaman" düğmesi artık yalnızca ekranda ikinci bir "evet/allow" seçeneği okunursa, o seçeneğin kendi metni ve numarasıyla çıkıyor. Ekran okuyucu, MCP formundaki açıklama sütununu etiketten ayırıyor.
- **Günlük (`src-tauri/src/commands/agents.rs`):** Kartın gönderdiği tuş ve tuşun terminale ulaşıp ulaşmadığı uygulama günlüğüne yazılıyor (`permission answer pane=… keys=… ok=…`). Yalnızca tuş adı yazılıyor, içerik yazılmıyor. Amaç Claude'daki belirtiyi bir sonraki seferde görebilmek.
- `docs/DECISIONS.md`: D-093.

### Nasıl doğrulandı
- **Süreç ağacı (canlı, Windows):** Gizli pencerede iki Codex 0.174 açıldı. `app-server` ilk Codex'in alt süreci olarak başladı, ikinci Codex sunucu açmadı. Masaüstüne tuş ya da girdi gönderilmedi, açılan süreçler kapatıldı.
- **Codex kaynağı:** `mcp_server_elicitation.rs` dosyasında rakamlar seçip gönderiyor, `y` ve `p` için bir işleyici yok. `approval_overlay.rs` ve `list_selection_view.rs` dosyalarında numaralandırma açık, rakamlar çalışıyor. Codex'in kendi ekran örneklerinde her onay ekranının 1 numarası bir "evet" seçeneği.
- `cargo test --workspace`: masaüstünde 844 ve hook'ta 89 dahil hepsi geçti. Hook'a eklenen test: Codex sunucusu ilk sekmenin ortamını taşısa bile olay sekme kimliği olmadan hub'a gidiyor. `cargo clippy --workspace --all-targets -D warnings`: temiz (günlük değişikliğinden sonra masaüstü paketi için yeniden çalıştırıldı).
- `tsc --noEmit`: hatasız. `vitest`: 1238 testten 4'ü ilk turda kırıldı. Üçü eski Codex tuşlarını bekleyen AgentPane testleriydi ve güncellendi; dördüncüsü `ProjectsPage` testiydi ve tek başına geçiyor (yük altında zaman aşımı, değişiklikle ilgisiz). Güncellemeden sonra ilgili dosyaların hepsi geçti. Yeni testler: ekran görüntüsündeki MCP formu, ikinci seçeneği "No" olan ekran, aynı klasördeki iki Codex sekmesi ve korunan bağlantı.
- Playwright (screens, panes, mission, composer, workspaces, sessions): 66/66 geçti.
- **Doğrulanmadı:** Mac'te canlı iki Codex sekmesi ve MCP onay formunda kartın "İzin ver" düğmesi. Claude'daki ara sıra yaşanan belirtinin nedeni bulunamadı.

### Değişen nesneler / dosyalar
- `crates/hook/src/lib.rs`
- `apps/desktop/src/features/workspace/paneSession.ts`, `paneSession.test.ts`, `AgentPane.tsx`, `AgentPane.test.tsx`
- `apps/desktop/src/stores/agentStore.ts`
- `apps/desktop/src/features/agents/promptOptions.ts`, `promptOptions.test.ts`, `permissionKeys.test.ts`
- `apps/desktop/src/e2e/agentFixtures.ts`
- `apps/desktop/src-tauri/src/commands/agents.rs`
- `adapters/codex/adapter.json`
- `docs/DECISIONS.md` (D-093)

### Yapılmayanlar ve açık kalanlar
- **Claude'da "İzin ver" ara sıra boşa gidiyor:** Kodda neden bulunamadı; Claude'un hook'u doğru sekmeyi taşıyor, kart `1` gönderiyor. Yeni günlük satırı bir sonraki seferde tuşun gidip gitmediğini gösterecek.
- **Aynı klasörde iki Codex sekmesi, ikisi de boştayken oturum açılırsa:** Bağlantı, sekmelerden biri çalışana ya da izin isteyene kadar kurulmuyor. Bu arada şeritte veri görünmez ama yanlış veri de görünmez (bilinçli seçim).
- **Codex 0.174 öncesi sürümler:** Doğrudan sekme kimliğini kaybediyor, arayüzdeki bağlamaya dayanıyor.
- Commit yapılmadı, çünkü istenmedi.

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | Mac'te bu değişikliklerle derlenmiş Kotilo'da iki sekmede Codex açıp (önce aynı klasörde, sonra farklı klasörlerde) her sekmenin kendi klasörünü ve durumunu gösterdiğine bakmak | Mac'te canlı denenmedi; yeni hook ancak uygulama yeniden derlenip başlatılınca devreye giriyor | Yüksek | Hayır |
| 2 | Aynı denemede bir MCP aracı onayı (ör. GitHub) ve bir kabuk komutu onayı tetikleyip kartta "İzin ver"e basmak | Rakam tuşu kaynak koddan doğrulandı, canlı denenmedi | Yüksek | Hayır |
| 3 | Claude'da sorun tekrar ederse saatini söylemek | Günlükteki `permission answer` satırı o anda tuşun gidip gitmediğini gösterecek | Orta | Hayır |
| 4 | Commit kararı | Proje kuralı: yalnızca istenince commit | Düşük | Hayır |

### Sonraki oturum için not
- 2026-12-10: **Canlı test bu Windows makinesinde yapılacak** (kullanıcı kararı: diğer sekmelerdeki işler bitince). Akış: (1) kullanıcı kurulu Kotilo'yu kapatır (dev ile aynı hub ve hook klasörünü kullanıyor; yeni hook yalnızca dev başlarken kopyalanıyor); (2) Windows Terminal'de `npm --prefix C:\Users\tr11677\dev\kotilo\apps\desktop run tauri dev -- --no-watch`; Claude oturumu dev Kotilo'nun dışında, Windows Terminal'de açılır; (3) aynı klasörde iki sekmede `codex`, ayrı işler: her sekme kendi oturumunu, ajan listesi iki ayrı Codex göstermeli; (4) bir sekmede kabuk komutu onayı ve (MCP varsa) GitHub aracı onayı, kartta "İzin ver": kart onay ekranının olduğu sekmede çıkmalı, Codex çalıştırmalı; (5) farklı klasörlerde iki sekmeyle tekrar. Tuşlara kullanıcı basar (AGENTS.md kural 6); ben hub `/v1/sessions` (`paneId`) ve `kotilo.log` içindeki `permission answer` satırlarını kontrol ederim. Önce `%LOCALAPPDATA%\kotilo\hub\bin\kotilo-hook.exe` tarihinin bugünkü derleme olduğuna bak.
- 2026-12-10: Commit `6a21196` pushlandı. CI çalışması 48523731565'te hub işinde bir test kırıldı: `WatchPipelineTests.A_matched_permission_request_shows_the_rule_on_the_card_and_in_the_permission_toast_without_a_second_toast` (8 sn, bildirim zamanlaması). Bu commit hub'a dokunmuyor; testler yerelde de çalıştırılmadı. Hub-unix (macOS, Ubuntu) geçti. Yapılacak: çalışma bitince `gh run rerun 48523731565 --failed`; yine kırılırsa testi incele (kararsız zamanlama). Ara verildiğinde desktop ve macos-smoke işleri sürüyordu.
Mac'te canlı test sonucu gelince: hub `sessions` listesinde Codex oturumlarının `paneId` alanı boş olmalı, arayüz onları doğru sekmeye bağlamalı. Kart sorunu sürerse Mac günlüğünde (`~/Library/Logs/...` ya da uygulamanın günlük klasörü) `permission answer` satırına bak: `keys=1 ok=true` görünüyorsa tuş gitmiş demektir; sorun ekranda başka bir dialog olabilir.
