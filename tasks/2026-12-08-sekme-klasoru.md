# Sekmenin o anki klasörünü izleyip ajan oturumunu doğru sekmeye bağlamak

**Durum:** TAMAMLANDI
**Tarih:** 2026-12-08 (son güncelleme: 2026-12-08)
**Etkilenen yer:** `apps/desktop/src-tauri/src/pty/` (kabuk sarmalayıcısı, PTY okuyucusu, yeni OSC ayrıştırıcısı), `apps/desktop/src-tauri/src/agents/program_status.rs`, `apps/desktop/src/lib/ipc.ts`, `apps/desktop/src/stores/agentStore.ts`, `apps/desktop/src/features/workspace/paneSession.ts`, `docs/DECISIONS.md`. SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Kotilo bir sekmenin yalnızca açılış klasörünü biliyor. Kullanıcı sekmede `cd` ile başka bir klasöre geçip OpenCode ya da Codex başlatınca, sekme kimliği olmadan gelen oturum hangi sekmeye ait olduğu bilinmediği için hiçbir sekmeye bağlanmıyor ve şerit boş kalıyor. Bu iş, PowerShell sekmelerinin her istemde o anki klasörünü bildirmesini, Kotilo'nun bunu okumasını ve oturumu proje klasörü eşleşen sekmeye bağlamasını sağlıyor.

### Arka plan
- **Sekme kimliği olmayan oturum:** Codex 0.174 ve OpenCode, hook'larını ilk sekmeden başlayan ortak bir sunucuda çalıştırıyor. D-089 (karar kaydı) ile hook bu durumda sekme kimliğini atıyor. Arayüz de `bindPanelessSessions` ile oturumu sekmeye kendisi bağlıyor. Bağlama bugün sekmenin çalışma alanı klasörüne bakıyor (D-088).
- **OSC dizisi:** Terminale yazılan ama ekranda görünmeyen kaçış dizisi. `OSC 9;9;"<klasör>"`, Windows Terminal'in kabuktan o anki klasörü öğrenmek için kullandığı dizi. Microsoft'un PowerShell belgelerinde istem fonksiyonuna eklenmesi önerilir. `OSC 7;file://<host>/<yol>` aynı işin Unix karşılığı; bazı kabuk temaları bunu zaten yazıyor.
- **OSC 7501:** Kotilo'nun program durum dizisi (D-086). PTY okuyucusu bunu zaten akış hâlinde tarıyor.
- **Canlı bulgu (2026-12-08 16:50):** İki OpenCode sekmesi `~\dev\todo-dock-cmdpal` ve `~\dev\session-dock-cmdpal` klasörlerine geçilerek açıldı. İki oturum da sekmesiz geldi ve hiçbiri bağlanmadı (ayrıntı: `tasks/2026-12-08-ajan-serit-ve-izin.md`).

### Kapsam / Kapsam dışı
**Kapsam:**
- PowerShell (pwsh ve Windows PowerShell) sekmelerinde, kullanıcının profili yüklendikten sonra istem fonksiyonu sarılır ve her istemde `OSC 9;9` yazılır.
- PTY okuyucusu `OSC 9;9` ve `OSC 7` dizilerini okur. Klasör değişince arayüze `pane:cwd` olayı gönderir. Sekme açılırken de başlangıç klasörünü bir kez gönderir.
- OSC tarayıcısı tek bir genel tarayıcıya dönüşür; OSC 7501 ve klasör dizileri aynı geçişte okunur.
- `bindPanelessSessions`, sekmenin klasörü biliniyorsa onu, bilinmiyorsa çalışma alanı klasörünü kullanır.

**Kapsam dışı:**
- cmd, Git Bash, bash, zsh ve fish için istem değiştirme. Bu kabuklarda kullanıcının teması `OSC 7` ya da `OSC 9;9` yazıyorsa okunur, yazmıyorsa başlangıç klasörü kullanılır.
- Terminaldeki dosya bağlantılarının o anki klasörden çözülmesi. Aynı bilgiyle ileride yapılabilir.
- OpenCode bağlam yüzdesi ve sekme simgesindeki "?". Bunlar ayrı işler.

### Plan
- [x] 1. Genel OSC tarayıcısı (`pty/osc.rs`): 7501, 7 ve 9;9 dizileri; klasör ayrıştırma ve doğrulama; testler.
- [x] 2. PowerShell sarmalayıcısına istem kancası; testler.
- [x] 3. PTY okuyucusu: tarayıcıyı kullanır, başlangıç klasörünü ve değişiklikleri `pane:cwd` olayı ile gönderir.
- [x] 4. Arayüz: `onPaneCwd`, `agentStore` içinde sekme klasörleri, bağlayıcıya aktarım.
- [x] 5. `bindPanelessSessions`: sekme klasörüyle eşleştirme; testler.
- [x] 6. D-090 karar kaydı; derleme, clippy ve test.
- [x] 7. Canlı test: iki OpenCode sekmesi, her biri `cd` ile başka klasöre geçilerek.

### Riskler ve varsayımlar
- Kullanıcının profili istem fonksiyonunu sonradan yeniden tanımlarsa (örneğin tembel yüklenen bir tema), kanca kaybolur. Bu durumda davranış bugünkü hâline döner; bir şey bozulmaz.
- `cd x; opencode` tek satırda yazılırsa arada istem gösterilmez. Kotilo sekmenin klasörünü bir önceki istemdeki hâliyle bilir. Bu kullanım D-089'daki yedek eşleştirmeye kalır.
- ConPTY'nin OSC dizilerini geçirdiği 7501 için doğrulanmış durumda. 9;9 için de geçirmesi bekleniyor, çünkü Windows Terminal aynı yolu kullanıyor. Canlı testte doğrulanacak.
- Klasör yolları günlüğe yazılmaz. Yollar konuşma içeriği değildir, ama yine de günlüğe girmez.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Kodlama sürerken dev Kotilo'yu açma | Rust ya da arayüz dosyası değişince `tauri dev` uygulamayı yeniden başlatır ve bütün sekmeler kapanır | Hayır | |

### Kararlar
- 2026-12-08: Kullanıcı, `tasks/2026-12-08-ajan-serit-ve-izin.md` içindeki iki seçenekten "sekmenin o anki klasörünü izlemek" seçeneğini onayladı ("önerinle devam edelim").
- 2026-12-08: Bağlama kuralına "en yakın klasör kazanır" eklendi. `dev` klasöründeki bir sekme ile `dev\app` klasöründeki bir sekme aynı oturuma aday olursa ikincisi seçilir; eşitlikte hiçbiri seçilmez. Sebep: üst klasörde duran sekme bütün alt projeleri kapsar, yalnızca "kapsıyor mu" kuralına bakılsaydı bu durumda hiçbir şey bağlanmazdı.

## B. RAPOR (iş bittikten sonra)
### Sonuç
Kod, testler ve karar kaydı bitti. PowerShell sekmeleri artık her istemde bulundukları klasörü bildiriyor. Sekme kimliği olmadan gelen ajan oturumu da proje klasörünü tutan sekmeye bağlanıyor. Canlı test bekleniyor.

### Yapılanlar
- Yeni `pty/osc.rs`: OSC 7501 (program durumu) ile OSC 9;9 ve OSC 7 (klasör) dizilerini tek geçişte bulan akış tarayıcısı. Parçalara bölünmüş dizileri de buluyor ve dizi başına en çok 1 KiB tutuyor. Eski 7501 tarayıcısı buraya taşındı; `program_status.rs` artık yalnızca içeriği çözüyor.
- PowerShell sarmalayıcısı (`PWSH_CWD_PROMPT`): kullanıcının profili yüklendikten sonra istem fonksiyonunu sarıyor. Her istemde önce görünmez `OSC 9;9;"<klasör>"` dizisini, ardından kullanıcının kendi istemini yazıyor.
- PTY okuyucusu: sekme açılırken başlangıç klasörünü, sonra her değişikliği `pane:cwd` olayıyla gönderiyor. Program durumu ayarı kapalıyken de klasörü okuyor.
- `agentStore`: sekme klasörlerini `paneCwds` içinde tutuyor ve sekme kapanınca siliyor. Her değişiklikte oturumlar yeniden bağlanıyor.
- `bindPanelessSessions`: sekmenin klasörü biliniyorsa onu, bilinmiyorsa çalışma alanını kullanıyor. Proje sekme klasörünün içindeyse ya da sekme proje klasörünün içindeyse ikisi eşleşiyor. Önce en yeni oturum ele alınıyor, en yakın klasör kazanıyor, eşitlikte bağlama yapılmıyor.
- D-090 karar kaydı yazıldı. D-089'daki "Esc canlı doğrulanmadı" notu "doğrulandı" olarak güncellendi.

### Nasıl doğrulandı
- `cargo clippy --workspace --all-targets -- -D warnings`: temiz.
- `cargo test --workspace`: masaüstü kütüphanesinde 843 test geçti, 3 test atlandı; diğer crate'lerde hata yok. İlk tam çalıştırmada `gitcli::tests::show_at_reads_other_revisions` bir kez hata verdi. Bu test tek başına ve ikinci tam çalıştırmada geçti; bu değişiklikle ilgisi yok.
- `vitest`: 129 dosyada 1225 test geçti. Bunlara bağlama kuralı için 3 ve sekme klasörü deposu için 1 yeni test dahil.
- İstem kancası gerçek `pwsh` ve `powershell` içinde çalıştırıldı. Çıktı baytları, OSC 9;9 dizisi ve klasör `C:\Users` olarak geldi; arkasından normal `PS C:\Users>` istemi yazıldı.
- **Canlı test (2026-12-08):** Aynı çalışma alanında iki PowerShell sekmesi açıldı. Biri `~\dev\todo-dock-cmdpal`, diğeri `~\dev\session-dock-cmdpal` klasörüne geçti ve ikisinde de OpenCode çalıştırıldı. Her sekmenin şeridi kendi projesini gösterdi: "todo-dock-cmdpal / OpenCode · main · big-pickle" ve "session-dock-cmdpal / OpenCode · main · big-pickle". Böylece ConPTY'nin OSC 9;9 dizisini Kotilo'ya geçirdiği de doğrulandı. Oturum hücresi token sayısı yerine "$0.00" gösteriyor, çünkü model ücretsiz ve hub maliyeti 0 bildiriyor. Bağlam beklendiği gibi "—" kaldı.

### Değişen nesneler / dosyalar
- `apps/desktop/src-tauri/src/pty/osc.rs` (yeni), `apps/desktop/src-tauri/src/pty/mod.rs`, `apps/desktop/src-tauri/src/agents/program_status.rs`
- `apps/desktop/src/lib/ipc.ts`, `apps/desktop/src/stores/agentStore.ts`, `apps/desktop/src/stores/agentStore.test.ts`
- `apps/desktop/src/features/workspace/paneSession.ts`, `paneSession.test.ts`
- `docs/DECISIONS.md` (D-090)

### Yapılmayanlar ve açık kalanlar
- cmd, Git Bash, bash, zsh ve fish için istem değiştirilmedi. Bu kabukların teması klasörü kendisi yazmıyorsa başlangıç klasörü kullanılıyor. Bunları sarmak, kullanıcının rc dosyalarına ya da her kabuğa özel ayrı yollara dokunmayı gerektiriyor.
- `cd x; ajan` tek satırda yazılırsa arada istem gösterilmediği için yeni klasör bildirilmiyor. O durumda D-089'daki yedek eşleştirme devreye giriyor.
- OpenCode'un bağlam yüzdesi hesaplanmıyor ve sekme simgesindeki "?" duruyor. İkisi de ayrı işler.
- ~~Ücretsiz modelde Oturum hücresi "$0.00" gösteriyor.~~ 2026-12-08'de düzeltildi (kullanıcı Kotilo'yu kapattıktan sonra). Maliyet 0 iken token sayısı gösteriliyor; token bilgisi yoksa "$0.00" kalıyor (`AgentHeaderStrip.tsx`). Aynı turda sekme simgesindeki "?" da düzeltildi: sekme şeridi ajanı artık üst şerit gibi bağlanmış oturumdan alıyor (`tabLabel.ts`, `tabAgentId`). İkisine de test eklendi. Canlıda da doğrulandı: sekme simgesi OpenCode'un harfini, Oturum hücresi "71k tokens" gösteriyor.

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | Dev Kotilo'yu başlat ve iki yeni PowerShell sekmesi aç. Her sekmede `cd` ile farklı bir projeye geçip Enter'a bas, sonra ayrı satırda `opencode` çalıştır | Eşleştirmenin gerçek ConPTY ve gerçek OpenCode ile çalıştığını görmek | Normal | Hayır |
| 2 | İki sekmenin şeridinde proje adının ve Oturum token sayısının kendi projesine ait olduğunu kontrol et (OpenCode için Bağlam "—" kalacak) | Oturumun doğru sekmeye bağlandığının kanıtı | Normal | Hayır |
| 3 | Bekleyen üç iş grubunun ne zaman commit edileceğine karar ver: şerit düzeltmeleri, D-089 ve D-090 | Commit yalnızca istek üzerine atılıyor | Düşük | Hayır |

### Sonraki oturum için not
Canlı test başarılı olursa Durum TAMAMLANDI yapılmalı ve `tasks/todo.md` satırı güncellenmeli. Başarısız olursa önce hub'daki OpenCode oturumlarının `projectRoot` değerine, sonra arayüzde `useAgentStore.getState().paneCwds` içinde sekme klasörlerinin gelip gelmediğine bakılmalı.
