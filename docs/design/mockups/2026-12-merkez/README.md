# Mockup: gelen kutusu odaklı yerleşim (Aralık 2026)

Bu klasör `tasks/2026-12-22-merkez-*.md` görev dosyalarının tasarım referansıdır. Kullanıcı 22 Aralık 2026'da bu ekranları görüp işi devretti.

## Nasıl açılır

- `*.html`: tarayıcıda çift tıkla açılır, kurulum gerekmez (yazı tipi Google Fonts'tan gelir; çevrimdışıyken sistem yazı tipine düşer). 1440 px genişlikte bak.
- `png/*.png`: aynı ekranların 1440 × 900 görüntüsü, ilk durumlarıyla.
- `kaynak/*.dc.html` ve `kaynak/canvas.json`: Design tuvalindeki özgün dosyalar (`docs/design/mockups/` altındaki eski mockup'larla aynı biçim). `*.html` dosyaları bunlardan üretildi.

## Ekranlar

| # | Dosya | İş paketi | Ne gösteriyor | Tıklanabilir |
|---|---|---|---|---|
| 1 | `1-calisma-ekrani` | İP2, İP1, İP5 | Çalışma ekranı: izin bekleyen ajan. Terminalde ajanın kendi sorusu; solda gelen kutusu kartı | Allow, Deny, Details, başlıktaki "Needs permission" etiketi |
| 2 | `2-ajan-dosyalari` | İP3 | Biten turun dosyaları, görüntüleyici, çalışma alanı dışındaki dosyanın sekmesi | Edit, Preview, Split |
| 3 | `3-ayarlar-moduller` | İP4 | Ayarlar › Modüller; sağda o anki gezinme ve kayıtlı sistem kısayolları | Yedi modül anahtarı |
| 4 | `4-overview` | İP1 | Overview: Mission control ızgarası buraya taşındı | Hayır |
| 5 | `5-gelen-kutusu-durumlari` | İP1, İP2 | Gelen kutusunun bütün satır türleri, sol sütun kapalıyken açılan pencere, klavye | Hayır |
| 6 | `6-goruntuleyici-durumlari` | İP3 | Görüntüleyicinin sekiz yeni durumu | Hayır |
| 7 | `7-yuzeyler-yerlesim-kisayollar` | İP5 | Bugünkü ve yeni yüzeyler, 1440 px'te sütun genişlikleri, kısayol tablosu | Hayır |

Ekran 5, 6 ve 7 tek ekran değil, durum kataloğudur: her kutu ayrı bir durumu gösterir ve üstündeki Türkçe satır ne olduğunu söyler.

## Bağlayıcı olan ve olmayan

Bağlayıcı:
- Düzen ve hiyerarşi: gelen kutusu solda üstte; Workspaces | Files | Worktrees altta; üst satırda terminal sekmeleri; izin kartı terminalin üstünde ya da altında değil.
- Durumlar ve aralarındaki geçişler (ekran 5 ve 6).
- Metinlerin anlamı ve düğme sırası (Details, Allow, Deny). Riskli istekte Allow ikincil düğmedir ve `Enter` ipucu yoktur.
- Üç yüzey düzlemi ve paneller arasındaki boşluk (ekran 7).

Bağlayıcı değil:
- Piksel ölçüleri ve hex değerleri. Bileşenlerde ham hex kullanılmaz; değerler `DESIGN_SYSTEM.md` token'larından ve `derive.ts` türetiminden gelir. Mockup'ta ray 48 px; uygulamada 56 px kalır.
- Örnek veri: proje adları, komutlar, süreler, yüzdeler, maliyetler.
- İngilizce metinlerin birebir hali; `en.ts` için öneridir, Türkçeleri `tr.ts` içine yazılır.

## Şimdilik yapılmayacak üç kutu

Ekran 5, ikinci sütundaki soru satırı ("Ajan seçenekli soru soruyor") şimdilik yapılmaz: soru metni ve seçenekler arayüze gelmiyor. Satır yalnızca "soru soruyor" der ve terminale götürür. Ayrı onay ister (genel plan, "Sonraya bırakılanlar").

Aşağıdaki iki kutu "öneri, henüz onaylanmadı" etiketi taşır. Kullanıcı onaylamadan uygulanmaz:
- Ekran 5, üçüncü sütun: Done satırında görsel küçük resimleri.
- Ekran 6, alt sıra üçüncü kutu: terminalde görsel yolunun üstüne gelince çıkan önizleme.

## Mockup'ta kullanılan başlangıç renkleri (Kotilo Dark)

| Rol | Değer |
|---|---|
| Zemin (pencere, raylar) | `#0b0c0f` |
| Panel | `#1a1b1f` (zemine metin rengi %7) |
| Yükseltilmiş (kart, seçili öğe, açılır pencere) | `#25272a` (%12) |
| Kontrol (düğme, giriş) | `#2e3035` |
| İçe gömük (terminal, önizleme, komut satırı) | `#0c0d10` |
| Kenarlık | beyaz %10 |
| Durum mürekkepleri | bekliyor `#ff9d90`, çalışıyor `#f6c86b`, bitti `#9cc8ff`, boşta `#8fe0b6` |
| Vurgu | `#7c9cff` |

Bu değerler İP5'in başlangıç önerisidir; son değerleri `derive.ts` üretir ve `designRules.test.ts` denetler.
