# Light modda terminal yazılarının silik görünmesi

**Durum:** KISMEN TAMAMLANDI (kod hazır, commit yok, gözle kontrol bekliyor)
**Tarih:** 2026-11-30 (son güncelleme: 2026-11-30)
**Etkilenen yer:** `apps/desktop/src/features/terminal/` (terminalRegistry.ts, TerminalView.tsx, terminalRegistry.test.ts). SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Kullanıcı, light modda terminaldeki yazıların çok silik göründüğünü bildirdi. Amaç, açık zeminde de okunur bir terminal elde etmek ve bunu yaparken temanın kendi renklerini bozmamak.
### Arka plan
- Terminal xterm.js ile çiziliyor. Renkler `palette.ts` (Kotilo temaları) veya katalog / içe aktarılmış şemalardan geliyor (`resolveTerminalColors`, D-057).
- Kotilo light paletinin ANSI renkleri yeterince koyu; örneğin `white` #5b616d ve `brightBlack` #6b7180, #fbfbfc zemin üzerinde yaklaşık 5-6:1 kontrast veriyor.
- Silik görünen yazılar, agent CLI'larının (Claude Code, Codex vb.) ikincil metin için kendi gönderdiği 24-bit gri renkler ve "dim" yazılar. "Dim" (SGR 2), xterm'in yazıyı yarı saydam çizdiği biçim. Bu renkler koyu zemine göre seçildiği için açık zeminde kayboluyor.
- `minimumContrastRatio`, xterm'in bir ayarı: zemine göre bu orandan düşük kontrastlı hücrelerin yazı rengini koyulaştırıyor ya da açıyor. 4.5, WCAG AA (web erişilebilirlik standardı) okunabilirlik sınırı; VS Code'un varsayılanı da bu.
- D-065: pencere saydamlığı. Saydam modda xterm temasının arka planı `#00000000` (saydam siyah) oluyor.
### Kapsam / Kapsam dışı
- Kapsam: xterm kontrast ayarı, yeni ve açık terminallere uygulanması, birim testi.
- Kapsam dışı: palet renklerini değiştirmek (gerek görülmedi), kontrastı ayarlardan değiştirilebilir yapmak.
### Plan
- [x] 1. Kök nedeni bul (palet mi, agent renkleri mi).
- [x] 2. `minimumContrastFor(translucent)` yardımcısını ekle ve hem terminal oluşturmada hem canlı tema güncellemesinde uygula.
- [x] 3. Birim testleri ekle, terminal testlerini ve `tsc`'yi çalıştır.
- [ ] 4. Kullanıcı `tauri dev` ile light modda gerçek agent çıktısını gözle kontrol etsin.
- [ ] 5. Kullanıcı isterse commit.
### Riskler ve varsayımlar
- Ayar dark modda da açık; dark temada çok koyu renkli hücreler hafifçe açılabilir. VS Code da aynı davranışı tüm temalarda uyguluyor, bu yüzden kabul edilebilir saydım.
- Saydam modda kontrol kapalı, çünkü xterm kontrastı saydam siyaha göre hesaplıyor ve açık zeminde yazıları daha da açardı. Bu yüzden saydam + light kombinasyonunda silik yazı sorunu sürebilir.
### ⚠ Senden beklenenler (başlamadan önce)
Senden beklenen bir şey yok.
### Kararlar
- 2026-11-30: Düzeltme olarak palet değişikliği yerine `minimumContrastRatio` = 4.5 seçildi, çünkü sorun agent'ın gönderdiği renklerde ve palet bunları etkilemiyor.
- 2026-11-30: Kullanıcı "şimdilik not al, sonra devam edeceğim" dedi; iş commit'siz bırakıldı.

## B. RAPOR (iş bittikten sonra)
### Sonuç
Kod değişikliği hazır ve testler geçiyor. Gerçek uygulamada gözle kontrol ve commit bekliyor.
### Yapılanlar
- `terminalRegistry.ts`: `minimumContrastFor(translucent)` eklendi (saydam değilse 4.5, saydamsa 1) ve `new Terminal({...})` seçeneklerine eklendi.
- `TerminalView.tsx`: ayarlar veya tema değişince `term.options.minimumContrastRatio` da güncelleniyor.
- `terminalRegistry.test.ts`: iki birim testi eklendi.
### Nasıl doğrulandı
- `npx vitest run src/features/terminal`: 10 dosya, 91 test geçti.
- `npx tsc` (build'in tip kontrolü): hatasız.
- Doğrulanmadı: gerçek agent çıktısıyla görsel kontrol. e2e ortamı sahte IPC ile çalıştığı için agent'ın gri ve dim çıktısı orada gerçekçi biçimde üretilemiyor.
### Değişen nesneler / dosyalar
- apps/desktop/src/features/terminal/terminalRegistry.ts
- apps/desktop/src/features/terminal/TerminalView.tsx
- apps/desktop/src/features/terminal/terminalRegistry.test.ts
### Yapılmayanlar ve açık kalanlar
- Commit: kullanıcı istemedi.
- Saydam pencere + light tema: kontrol bilinçli olarak kapalı (gerekçe Riskler bölümünde). Sorun orada da görülürse ayrıca ele alınmalı.
### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | `npm --prefix apps/desktop run tauri dev` ile light modda bir agent oturumu açıp gri yazılara bak | Gerçek agent çıktısını yalnızca sen görebilirsin | Düşük | Hayır |
| 2 | Sonuç iyiyse commit iste | Commit yalnızca istek üzerine yapılıyor | Düşük | Hayır |
### Sonraki oturum için not
Değişiklik working tree'de, commit'lenmedi (`git status` üç dosyayı gösterir). Kullanıcı kontrol sonucunu söyleyince: iyiyse commit; yazılar hâlâ silikse oranı yükseltmeyi (ör. 7) veya saydam modda gerçek zemine göre çözüm aramayı değerlendir.
