# Windows sürümlerini Certum sertifikasıyla imzalamak

**Durum:** TAMAMLANDI
**Tarih:** 2026-12-02 (son güncelleme: 2026-12-04)
**Etkilenen yer:** Certum hesabı (kullanıcı), `.github/workflows/release.yml`, `apps/desktop/src-tauri/tauri.conf.json` (imza komutu), README "Code signing policy", `docs/DECISIONS.md` (D-084), kullanıcı belgeleri (SmartScreen notları). SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)

### Özet
Kotilo'nun Windows sürümleri şimdiye kadar imzasız çıktı. Bu yüzden Smart App Control uygulamayı tamamen engelliyor, SmartScreen de "bilinmeyen yayıncı" uyarısı veriyor. Kullanıcı Certum "Open Source Code Signing in the Cloud" sertifikasını (49 €/yıl, 2026-12-02 sipariş ZoZE/027009/EU/02/12/2026) satın aldı. Amaç, kendi beş dosyamızı imzalayıp otomatik güncelleme zincirini bozmadan imzalı bir sürüm çıkarmak.

### Arka plan
- **D-050 / D-051:** İlk sürümler bilerek imzasız çıktı. Sonra SignPath Foundation'a (açık kaynak için ücretsiz imza hizmeti) başvuruldu. Başvuru hâlâ yanıt bekliyor, `release.yml` içindeki imza adımı boş yer tutucu.
- **Smart App Control:** Windows 11'in, itibarı bilinmeyen imzasız programları açılışta engelleyen özelliği. Geçerli bir imza bu engeli kaldırır.
- **SmartScreen:** İndirilen dosyalarda "bilinmeyen yayıncı" uyarısı. İmzayla yayıncı adı görünür, uyarı ise sertifikanın itibarı biriktikçe azalır.
- **SimplySign:** Certum'un bulut anahtar hizmeti. İmza atarken telefondaki SimplySign uygulamasının ürettiği tek kullanımlık kod (TOTP) gerekir.
- **minisign `.sig`:** Tauri güncelleyicisinin kurulum dosyası üzerinden hesapladığı imza. Kurulum dosyası sonradan değişirse geçersiz kalır. Bu yüzden Authenticode imzası derleme sırasında, Tauri `signCommand` ile atılmalı.
- **İmzalanacak dosyalar (D-051):** kurulum dosyası, kaldırıcı, `kotilo.exe`, `kotilo-hub.exe`, `kotilo-hook.exe`. Microsoft ConPTY dosyaları ve diğer üçüncü taraf DLL'ler imzalanmaz.

### Kapsam / Kapsam dışı
- Kapsam: Certum etkinleştirme rehberliği, CI'da imza denemesi, yedek olarak yerel imza akışı, release iş akışı, README/belgeler, D-084.
- Kapsam dışı: macOS imzası (Apple hesabı ayrı iş), winget manifesti ve Microsoft Store / MSIX denemesi (sonraki işler), SignPath başvurusunun geri çekilmesi.

### Plan
- [x] 1. (kullanıcı) Certum "Data verification": kişisel bilgiler, proje adresi, kimlik belgesi. 2026-12-02 gönderildi (otomatik kimlik doğrulaması; belgeler: doğalgaz faturası, depo sayfası, katkı verenler, GitHub profili). Certum incelemesi 1–7 gün. IDnow kimlik doğrulaması aynı gün tamamlandı.
- [x] 2. (kullanıcı) 2026-12-04: Certum doğrulamayı bitirdi; aynı gün etkinleştirme yapıldı (RSA 3072 bulut anahtarı, SimplySign mobil uygulaması "imza + tek kullanımlık kod" işleviyle etkinleştirildi). Sertifika 2026-12-04'te düzenlendi, geçerlilik sonu 2027-12-04. Sırada: SimplySign Desktop kurulumu ve girişi; SimplySign Desktop kuruldu; sertifika `Cert:\CurrentUser\My`'de görünüyor (özel anahtarlı, Certum Code Signing 2021 CA). 2026-12-04 deneme imzası: `sign.ps1` ile bir `.ps1` dosyası imzalandı, `Get-AuthenticodeSignature` Valid, zaman damgası Certum Timestamp 2026.
- [x] 3. Yol kararı: C (yerel imza). 2026-12-02 kullanıcı onayladı. Düzeltme: yalnızca kurulum dosyasını sonradan imzalamak yetmez (içerideki exe/DLL'ler imzasız kalır, Smart App Control engeller); Windows paketleri yerelde `release.ps1 -Sign` ile derlenir.
- [x] 4. `scripts/release-windows-signed.ps1` yazıldı: ön kontroller (etikette temiz ağaç, taslak sürüm, sertifika, güncelleyici anahtarı, ARM64 için clang), kanarya imzası, mimari başına `release.ps1 -Sign`, imza + zaman damgası + `.sig` anahtar kimliği doğrulaması, taslağa yükleme ve `latest.json` Windows imzalarının güncellenmesi.
- [x] 5. (kullanıcı) ARM64 için LLVM kurulumu (`winget install LLVM.LLVM`). 2026-12-02: winget sonunda 0x8007029c hatası verdi ama LLVM 23.1.7 kurulmuş, `clang --version` çalışıyor. İmzasız ARM64 deneme derlemesi 2,8 dakikada durdu: `ring` için MSVC ARM64 araçları (`cl.exe`/`lib.exe`, VS bileşeni `Microsoft.VisualStudio.Component.VC.Tools.ARM64`) Build Tools 2022'de kurulu değil; Windows SDK'nın arm64 kütüphaneleri var. Kullanıcı bileşeni kurdu; ikinci deneme 10,3 dakikada başarılı (`Kotilo_0.11.2_arm64-setup.exe` 40,96 MB, CI'ınki 40,40 MB; fark yerel araç sürümlerinden). Ayrıca EDR için: kanarya imzası artık kendi `.ps1` dosyamıza atılıyor (sistem exe kopyası değil), `release.ps1` signCommand'dan `-ExecutionPolicy Bypass` kaldırıldı (makine politikası RemoteSigned).
- [x] 6. Sertifika gelince ilk gerçek deneme: `-Arch x64 -NoUpload`, sonra kurulumun temiz bir makinede (Smart App Control açık) denenmesi.
  - 2026-12-04 denemeleri ve bulunan sorunlar: (a) betik v0.11.2 etiketinde yok; `-NoUpload` artık etiket/temiz ağaç farkında yalnızca uyarıyor ve mevcut ağacı derliyor. (b) `sign.ps1` taşınma zip'inden kalan "internetten indirildi" işareti yüzünden RemoteSigned altında çalışmadı; işaret üç betikten kaldırıldı. (c) Tauri'nin imza komutu `powershell` (5.1) çağırıyordu; 5.1'in kuralı bu makinede Restricted, `-ExecutionPolicy Bypass` 2026-12-02'de kaldırılmıştı; komut `pwsh` oldu. (d) Derleme imzalı çıktı; kurulum açılıp bakıldı: 24 exe/dll'in 21'i bizim imzamızla, conpty'nin 2 dosyası Microsoft imzasıyla, yalnızca NSIS eklentisi `nsExec.dll` imzasız (Tauri onu imzalamıyor, kurulum kancalarımız kullanıyor). `release.ps1 -Sign` artık Tauri'nin NSIS önbelleğindeki `nsExec.dll`'i imzalıyor; doğrulama, cargo klasöründeki kopyalar yerine kurulumu 7-Zip ile açıp içindeki her exe/dll'i denetliyor (eski liste, Tauri'nin imzalamadığı cargo kopyasına baktığı için yanlış hata verdi).
  - 2026-12-04 son deneme başarılı: `release-windows-signed.ps1 -Arch x64 -NoUpload` uçtan uca geçti. Kurulum, docs CLI ve kurulumun içindeki 24 exe/dll'in hepsi doğrulandı (22'si bizim imzamız + zaman damgası, conpty'nin 2'si Microsoft); `.sig` doğru güncelleyici anahtarıyla (ABF470B9D1FDC010). Sırada: temiz makinede Smart App Control açıkken kurulum denemesi (kullanıcı).
  - 2026-12-04 kullanıcı denemesi: imzalı kurulum, eski Kotilo kurulu başka bir makinede eskisinin üzerine kuruldu; Dijital İmzalar sekmesinde imza görüldü, kurulum sorunsuz. O makinedeki Smart App Control durumu bildirilmedi (açık değilse engelleme testi sayılmaz).
  - Kurulum kancasındaki `-ExecutionPolicy Bypass` 7. adımda kaldırıldı.
- [x] 7. README "Code signing policy", kullanıcı belgeleri (EN/TR SmartScreen notları) ilk imzalı sürümle birlikte. D-084 ve `release.yml` yorumu 2026-12-02 yazıldı. 2026-12-04 yapıldı (c03de22): README imza politikası Certum'a göre yeniden yazıldı, EN/TR kullanım kılavuzu ve sorun giderme güncellendi, D-084'e ek yazıldı. Kurulum kancasından `-ExecutionPolicy Bypass` kaldırıldı (Restricted altında `-Command` metninin çalıştığı denendi).
- [x] 8. İmzalı ilk sürüm (kullanıcı isteyince): imza ve güncelleme yolu temiz bir makinede kontrol edilir. 2026-12-04: kullanıcı "kalan işlere devam" dedi; sürüm 0.11.3'e yükseltildi (ea223e2). Sırada: push, CI, `v0.11.3` etiketi, Release iş akışı, kullanıcının `release-windows-signed.ps1` (yüklemeli) çalıştırması, taslağı kullanıcının yayımlaması. 2026-12-04: CI yeşil (macOS smoke bir kez makine atanmadığı için iptal, yeniden çalıştırınca geçti); `v0.11.3` Release iş akışı 6/6 başarılı, sürüm notları taslağa yazıldı. Kullanıcı `release-windows-signed.ps1` çalıştırdı (x64 + ARM64, yüklemeli). Taslaktan indirilip bağımsız kontrol: iki kurulum ve iki docs CLI bizim sertifikamızla geçerli ve zaman damgalı; kurulumların içindeki 24 (x64) ve 19 (ARM64) exe/dll'in hepsi geçerli ve zaman damgalı; `latest.json` Windows imzaları yüklenen `.sig` dosyalarıyla aynı. Sırada: kullanıcının taslağı yayımlaması. 2026-12-04 16:16 UTC kullanıcı yayımladı; `releases/latest/download/latest.json` 0.11.3 veriyor (7 platform).

### Riskler ve varsayımlar
- Certum SimplySign için CI desteği resmi değil; TOTP'yi secret'tan üretme yöntemi denenmedi. Olmazsa yerel imza (adım 5).
- TOTP gizli anahtarını GitHub secret'ı yapmak, depoya yazma yetkisi olan herkesin imza atabilmesi demek; README'deki "yalnızca @xmsadik onaylar" ifadesi buna göre yazılmalı.
- Sertifikada kullanıcının adı ("Open Source Developer, Ad Soyad") herkese açık görünecek; kullanıcı kabul etti (2026-12-02).
- SmartScreen uyarısı ilk imzalı sürümde hemen kaybolmayabilir.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Certum "Data verification" formunu doldur ve kimlik belgesini yükle | Sertifika ancak Certum onaylayınca düzenleniyor | Evet | Yapıldı; Certum 2026-12-04'te doğrulamayı bitirdi |
| 2 | Onay e-postası gelince "Certificate activation" adımını yap, sonucu bana yaz | Teknik denemeler etkin sertifika olmadan başlayamaz | Evet | |

### Kararlar
- 2026-12-02: Ücretli seçenekler karşılaştırıldı (Certum bulut 49 €, SSL.com IV + eSigner, Azure Artifact Signing, EV). Azure Türkiye'deki bireyler için açık değil, EV'nin SmartScreen avantajı 2024'te kalktı. Kullanıcı Certum bulut sürümünü seçti ve satın aldı. Fiziksel kart isteyen "code" sürümü (29 $) uygun değil.
- 2026-12-02: Certum'un açık kaynak belge şartları okundu (support.certum.eu "Code signing - required documents"): kimlik doğrulama (otomatik önerilir), abone adına güncel bir fatura (elektrik/su/doğalgaz/telefon), projenin herkese açık olması ve abonenin projeyle bağının açıkça görünmesi; ticari dağıtımda sertifika iptal edilir. Durum: GitHub profilinde ad var, ama `kotilo-dev` organizasyon üyeliği gizli ve NOTICE "The Kotilo Authors" diyor; bağı göstermek için üyeliğin herkese açık yapılması önerildi.
- 2026-12-02: CI imza araştırması (web, doğrulanmadı). Certum'un resmi CI/headless desteği yok. (A) SimplySign Desktop'ı runner'a kurup TOTP'yi SendKeys ile yazdırma: birkaç topluluk örneği var (Mumcord PR #343, jay0lee/certum-cloud-code-sign action, devas.life yazısı), hepsi GUI'ye bağlı ve kırılgan; Mumcord yazarı gerçek imzayı denememiş. (B) `ssign` (Le-Syl21/ssign, Rust, MIT): GUI'siz, SimplySign bulut protokolünü taklit eden resmi olmayan istemci; e-posta + TOTP tohumuyla PE dosyalarını imzalar; 26 yıldız, tersine mühendislik, tedarik zinciri riski (gizli anahtar üçüncü taraf koda verilir). (C) CI imzasız derler, kurulum dosyaları kullanıcının bilgisayarında resmi SimplySign Desktop + signtool ile imzalanır, `.sig` `tauri signer sign` ile yeniden üretilir (release.yml satır 70–75'teki seçenek 2). Certum kullanım koşullarının TOTP tohumunu CI'a koymaya izin verip vermediği okunamadı. Öneri: ilk imzalı sürüm C ile; B, kodu incelenip sabit sürümle, korumalı bir GitHub Environment'ta deneme etiketiyle sınanır.
- 2026-12-02: winget, Smart App Control engelini aşmaz (her exe açılışında imza kontrol ediliyor); imzadan sonra ek dağıtım kanalı olarak düşünülecek. Store yalnızca MSIX paketiyle imza sorununu çözer, ayrı deneme işi.

## B. RAPOR (iş bittikten sonra)
### Sonuç
Kotilo 0.11.3, Windows kurulumları Certum açık kaynak sertifikasıyla imzalı ilk sürüm olarak 2026-12-04'te yayımlandı. Otomatik güncelleme zinciri (aynı güncelleyici anahtarı) korunuyor.

### Yapılanlar
- Certum doğrulaması, etkinleştirme (RSA 3072 bulut anahtarı, SimplySign) ve SimplySign Desktop kurulumu (kullanıcı). Sertifika 2027-12-04'e kadar geçerli.
- `scripts/release-windows-signed.ps1`: tag build'den sonra Windows kurulumlarını yerelde imzalı derler, kurulumu 7-Zip ile açıp içindeki her exe/dll'i doğrular, taslaktaki imzasız kopyaları ve `latest.json` Windows imzalarını değiştirir. `-NoUpload` deneme modu mevcut ağacı derleyebilir.
- İlk denemede bulunan ve düzeltilen sorunlar: Tauri imza komutu `pwsh` oldu (Windows PowerShell 5.1'in kuralı Restricted); `nsExec.dll` NSIS eklentisi imzalanıyor; doğrulama artık kullanıcıya giden dosyalara bakıyor; taşınma zip'inden kalan "internetten indirildi" işareti üç betikten kaldırıldı.
- Kurulum kancasından `-ExecutionPolicy Bypass` kaldırıldı.
- README imza politikası, EN/TR kullanım kılavuzu ve sorun giderme, D-084 eki, sürüm notları.

### Nasıl doğrulandı
- x64 deneme derlemesi (`-NoUpload`): kurulumun içindeki 24 exe/dll doğrulandı; kullanıcı başka bir makinede eski sürümün üzerine kurdu, imzayı gördü, kurulum sorunsuz.
- Kurulum kancası komutu Restricted kuralı altında, bayraksız denendi: süreç durduruldu.
- 0.11.3: CI 7/7 yeşil, Release iş akışı 6/6. Yayımlanan taslaktan indirilen dosyalar bağımsız kontrol edildi: iki kurulum ve iki docs CLI geçerli + zaman damgalı; içerideki 24 (x64) ve 19 (ARM64) dosyanın hepsi geçerli + zaman damgalı; `latest.json` Windows imzaları `.sig` dosyalarıyla aynı; yayımdan sonra güncelleme beslemesi 0.11.3 veriyor.
- 2026-12-04 yayımdan sonra kullanıcı: 0.11.3 "kuruldu, sorun yok" (uygulama içi güncelleme mi, elle kurulum mu olduğu belirtilmedi).
- Doğrulanmayan: Smart App Control açık bir makinede kurulum; 0.11.2'den 0.11.3'e gerçek otomatik güncelleme; ARM64 kurulumun gerçek ARM cihazda çalışması.

### Değişen nesneler / dosyalar
`scripts/release-windows-signed.ps1`, `scripts/release.ps1`, `apps/desktop/src-tauri/windows/installer-hooks.nsh`, `README.md`, `apps/desktop/docs/{,tr/}user-guide.md`, `apps/desktop/docs/{,tr/}troubleshooting.md`, `docs/DECISIONS.md` (D-084), sürüm dosyaları (`package.json`, `package-lock.json`, `tauri.conf.json`, `hub/Directory.Build.props`), `tasks/lessons.md`.

### Yapılmayanlar ve açık kalanlar
- Smart App Control testi: kullanıcının elinde bu özelliği açık bir makine olması gerekiyor.
- macOS ve Linux imzası kapsam dışıydı (Apple hesabı ayrı iş).
- SignPath başvurusu geri çekilmedi (kapsam dışı); kabul edilirse imza CI'a taşınabilir (D-084).
- Sertifika her yıl yenilenmeli (sonraki: 2027-12-04 öncesi).

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | 0.11.2 kurulu makinede uygulama içi güncellemeyi kabul edip 0.11.3'ün açıldığını bildirmek | İmzalı sürüme otomatik güncelleme yolunun gerçek kanıtı | Bu hafta | Hayır |
| 2 | Fırsat olursa Smart App Control açık bir makinede kurulum denemek | İmzanın engeli kaldırdığının doğrudan kanıtı | Düşük | Hayır |

### Sonraki oturum için not
Sonraki Windows sürümleri: tag → Release iş akışı → `./scripts/release-windows-signed.ps1` (SimplySign Desktop girişli, güncelleyici şifresiyle) → taslağı kontrol → yayımla. Sertifika parmak izi 6BDCDC7D3174AD4C77274983C44A0B7921FFAEFB. Pazarlama işi imzalamadan sonraya bırakılmıştı; sıradaki iş o.
