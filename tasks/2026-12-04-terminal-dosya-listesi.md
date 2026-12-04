# Terminalde geçen dosyaları listeleyen panel

**Durum:** TAMAMLANDI
**Tarih:** 2026-12-04 (son güncelleme: 2026-12-04)
**Etkilenen yer:** `apps/desktop` (terminal özelliği, i18n, e2e). SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Bir kısayolla açılan bir panel, açık terminal sekmesinin çıktısında geçen ve gerçekten var olan dosyaları listeler. Seçili dosyanın yanında önizlemesi görünür; dosya Kotilo'da veya işletim sisteminde açılabilir, yolu kopyalanabilir. Amaç, ajanın konuşma boyunca dokunduğu dosyalara terminali kaydırmadan ulaşmaktır.

### Arka plan
- Terminal, satırlardaki dosya yollarını zaten buluyor (`linkCandidates.ts`) ve Rust tarafındaki `fs_resolve_link` komutuyla bunları çalışma alanındaki gerçek dosyalara çözüyor. Panel aynı iki parçayı kullanır.
- "Açık sekme": bölünmüş görünümde odaklı yarı, değilse etkin sekme (`currentTerminalTabId`).
- Aynı gün düzeltilen hata: Claude Code'un tam ekran modunda dosya yollarına Ctrl+tıklama çalışmıyordu (bu dosyanın raporuna bkz.).

### Kapsam / Kapsam dışı
Kapsam: `Ctrl+Shift+O` kısayolu (macOS'ta Cmd+Shift+O; terminal odaktayken de çalışır), komut paletinde bir komut, terminal başlığında bir düğme, liste + önizleme, Kotilo'da aç / işletim sisteminde aç / klasörde göster / tam yolu kopyala / göreli yolu kopyala.
Kapsam dışı: diğer sekmelerden dosya toplamak, dosyanın kendisini panoya kopyalamak, var olmayan yolları göstermek.

### Plan
- [x] 1. Bağlantı çözümleme önbelleğini ortak bir modüle taşımak (terminal ve panel aynı önbelleği kullansın).
- [x] 2. Tampondaki adayları toplayan saf fonksiyon ve birim testleri.
- [x] 3. Panel bileşeni: liste, klavye gezinmesi, önizleme (metin ve görsel), eylemler.
- [x] 4. Kısayol, komut paleti kaydı, terminal başlığı düğmesi, İngilizce/Türkçe metinler.
- [x] 5. e2e testi ve ekran görüntüsü; tsc, birim testleri, ilgili e2e paketleri.

### Riskler ve varsayımlar
- Çok uzun bir geçmişte yüzlerce aday olabilir. En yeni 200 benzersiz aday çözülür; liste en yeniden eskiye sıralanır.
- `Ctrl+Shift+O` artık kabuğa gitmez. Yaygın bir terminal kısayolu olmadığı için sorun olmaması beklenir.
- Önizleme hafif tutulur: metin dosyalarında ilgili satırın çevresi, görsellerde resmin kendisi, diğerlerinde "önizleme yok". Tam düzenleyici için "Kotilo'da aç".

### ⚠ Senden beklenenler (başlamadan önce)
Senden beklenen bir şey yok.

### Kararlar
- 2026-12-04: Kapsam yalnızca açık sekme olacak. Kısayol `Ctrl+Shift+O`. Yalnızca yol kopyalanacak. Listede yalnızca var olan dosyalar gösterilecek. (Kullanıcının cevabı.)

## B. RAPOR (iş bittikten sonra)
### Sonuç
`Ctrl+Shift+O` ile açılan panel, açık terminal sekmesinde geçen ve gerçekten var olan dosyaları en yeniden eskiye listeliyor; önizleme ve dosya eylemleri çalışıyor. Aynı gün Claude Code tam ekran modunda dosya yollarına Ctrl+tıklamanın çalışmaması da düzeltildi.

### Yapılanlar
- Hata düzeltmesi: Kotilo'nun kendi bulduğu dosya yolları, program fareyi izlese de Ctrl+tıklamayla açılıyor. Web bağlantılarında c517d49'daki kural (tıklama programa bırakılır) aynen duruyor.
- Bağlantı çözümleme önbelleği `linkResolve.ts` modülüne taşındı; terminal ve panel aynı önbelleği kullanıyor.
- `terminalFiles.ts`: adayları toplayan saf fonksiyon (en fazla 200 benzersiz aday) ve çözümleme. Her dosya bir kez listeleniyor; satır numarası, o dosyanın satır içeren en yeni anılışından alınıyor.
- `TerminalFilesPanel.tsx`: süzgeç kutusu, liste, ↑↓/PageUp/PageDown/Enter/Ctrl+Enter/Esc tuşları; önizleme (1 MB'a kadar metin dosyalarında ilgili satır vurgulu, görseller resim olarak); eylemler: görüntüleyicide aç, varsayılan uygulamada aç, Gezgin'de göster, yolu kopyala, göreli yolu kopyala.
- Kısayol global olarak kaydedildi, yani terminal odaktayken de çalışıyor. Komut paletinde "Show files in this terminal" komutu ve terminal başlığında bir düğme eklendi. Metinler İngilizce ve Türkçe.
- `docs/DECISIONS.md` dosyasına D-085, `docs/manual-tests.md` dosyasına S-6 eklendi; S-5 güncellendi.

### Nasıl doğrulandı
- TypeScript kontrolü (`tsc --noEmit`) temiz.
- Terminal, uygulama ve store birim testleri: 38 dosya ve 380 testin hepsi geçti; yeni `terminalFiles.test.ts` dahil.
- `terminal-extras` e2e paketi: 7/7 geçti. Bunlardan biri, fare izleme açıkken dosya yoluna Ctrl+tıklamayı test ediyor; bu test düzeltme geri alınınca başarısız oluyor. Diğeri paneli test ediyor: liste sırası, var olmayan dosyanın gizlenmesi, önizleme, göreli yolu kopyalama, süzme ve Enter ile açma.
- Tüm birim testleri: 127 dosya ve 1193 testin hepsi geçti. Tüm e2e paketinde 172 test geçti, 2 test başarısız oldu. "assistant chat · dark · en" testi tek başına tekrar çalıştırılınca geçti; kararsız bir test. "tray menu · usage summary" testi, değişiklikler geri alınmış hâlde de başarısız oluyor; yani bu değişiklikten önce de vardı.
- Ekran görüntüsü: `apps/desktop/test-results/screens/terminal-files-panel.png` (bakıldı).
- Kullanıcı, uygulamayı `tauri dev` ile çalıştırıp denedi ve çalıştığını bildirdi (2026-12-04).

### Değişen nesneler / dosyalar
- `apps/desktop/src/features/terminal/`: `TerminalView.tsx`, `TerminalPanel.tsx`, `keyRouting.ts`, `terminalActions.ts`, yeni dosyalar `linkResolve.ts`, `terminalFiles.ts`, `terminalFiles.test.ts`, `TerminalFilesPanel.tsx`
- `apps/desktop/src/stores/terminalFilesStore.ts` (yeni), `apps/desktop/src/app/App.tsx`, `apps/desktop/src/app/i18n/en.ts`, `apps/desktop/src/app/i18n/tr.ts`
- `apps/desktop/src/e2e/setup.ts`, `apps/desktop/e2e/terminal-extras.spec.ts`
- `docs/DECISIONS.md`, `docs/manual-tests.md`

### Yapılmayanlar ve açık kalanlar
- Dosyanın kendisini panoya kopyalama yapılmadı; kararla kapsam dışında bırakıldı.
- Liste, panel açıldığı andaki tamponun anlık görüntüsü; panel açıkken gelen yeni çıktı listeye eklenmez. Paneli yeniden açmak yeterli.

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | "tray menu · usage summary" e2e testinin ayrı bir işte incelenip incelenmeyeceğine karar vermek | Bu değişiklikten önce de başarısız oluyor; bu işin kapsamında değil | Düşük | Hayır |

### Sonraki oturum için not
Değişiklikler commit edildi. Panelin mantığı `terminalFiles.ts` dosyasında, arayüzü `TerminalFilesPanel.tsx` dosyasında; çözümleme önbelleği `linkResolve.ts` dosyasında ve Ctrl+tıklamayla ortak.
