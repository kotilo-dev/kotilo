# Windows sürümlerini Certum sertifikasıyla imzalamak

**Durum:** DEVAM EDİYOR
**Tarih:** 2026-12-02 (son güncelleme: 2026-12-02)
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
- [ ] 2. (kullanıcı) Certum onayı ve "Certificate activation": SimplySign hesabı + mobil uygulama, sertifikanın SimplySign'da etkinleştirilmesi.
- [x] 3. Yol kararı: C (yerel imza). 2026-12-02 kullanıcı onayladı. Düzeltme: yalnızca kurulum dosyasını sonradan imzalamak yetmez (içerideki exe/DLL'ler imzasız kalır, Smart App Control engeller); Windows paketleri yerelde `release.ps1 -Sign` ile derlenir.
- [x] 4. `scripts/release-windows-signed.ps1` yazıldı: ön kontroller (etikette temiz ağaç, taslak sürüm, sertifika, güncelleyici anahtarı, ARM64 için clang), kanarya imzası, mimari başına `release.ps1 -Sign`, imza + zaman damgası + `.sig` anahtar kimliği doğrulaması, taslağa yükleme ve `latest.json` Windows imzalarının güncellenmesi.
- [x] 5. (kullanıcı) ARM64 için LLVM kurulumu (`winget install LLVM.LLVM`). 2026-12-02: winget sonunda 0x8007029c hatası verdi ama LLVM 23.1.7 kurulmuş, `clang --version` çalışıyor. İmzasız ARM64 deneme derlemesi 2,8 dakikada durdu: `ring` için MSVC ARM64 araçları (`cl.exe`/`lib.exe`, VS bileşeni `Microsoft.VisualStudio.Component.VC.Tools.ARM64`) Build Tools 2022'de kurulu değil; Windows SDK'nın arm64 kütüphaneleri var. Kullanıcı bileşeni kurdu; ikinci deneme 10,3 dakikada başarılı (`Kotilo_0.11.2_arm64-setup.exe` 40,96 MB, CI'ınki 40,40 MB; fark yerel araç sürümlerinden). Ayrıca EDR için: kanarya imzası artık kendi `.ps1` dosyamıza atılıyor (sistem exe kopyası değil), `release.ps1` signCommand'dan `-ExecutionPolicy Bypass` kaldırıldı (makine politikası RemoteSigned).
- [ ] 6. Sertifika gelince ilk gerçek deneme: `-Arch x64 -NoUpload`, sonra kurulumun temiz bir makinede (Smart App Control açık) denenmesi.
- [ ] 7. README "Code signing policy", kullanıcı belgeleri (EN/TR SmartScreen notları) ilk imzalı sürümle birlikte. D-084 ve `release.yml` yorumu 2026-12-02 yazıldı.
- [ ] 8. İmzalı ilk sürüm (kullanıcı isteyince): imza ve güncelleme yolu temiz bir makinede kontrol edilir.

### Riskler ve varsayımlar
- Certum SimplySign için CI desteği resmi değil; TOTP'yi secret'tan üretme yöntemi denenmedi. Olmazsa yerel imza (adım 5).
- TOTP gizli anahtarını GitHub secret'ı yapmak, depoya yazma yetkisi olan herkesin imza atabilmesi demek; README'deki "yalnızca @xmsadik onaylar" ifadesi buna göre yazılmalı.
- Sertifikada kullanıcının adı ("Open Source Developer, Ad Soyad") herkese açık görünecek; kullanıcı kabul etti (2026-12-02).
- SmartScreen uyarısı ilk imzalı sürümde hemen kaybolmayabilir.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Certum "Data verification" formunu doldur ve kimlik belgesini yükle | Sertifika ancak Certum onaylayınca düzenleniyor | Evet | |
| 2 | Onay e-postası gelince "Certificate activation" adımını yap, sonucu bana yaz | Teknik denemeler etkin sertifika olmadan başlayamaz | Evet | |

### Kararlar
- 2026-12-02: Ücretli seçenekler karşılaştırıldı (Certum bulut 49 €, SSL.com IV + eSigner, Azure Artifact Signing, EV). Azure Türkiye'deki bireyler için açık değil, EV'nin SmartScreen avantajı 2024'te kalktı. Kullanıcı Certum bulut sürümünü seçti ve satın aldı. Fiziksel kart isteyen "code" sürümü (29 $) uygun değil.
- 2026-12-02: Certum'un açık kaynak belge şartları okundu (support.certum.eu "Code signing - required documents"): kimlik doğrulama (otomatik önerilir), abone adına güncel bir fatura (elektrik/su/doğalgaz/telefon), projenin herkese açık olması ve abonenin projeyle bağının açıkça görünmesi; ticari dağıtımda sertifika iptal edilir. Durum: GitHub profilinde ad var, ama `kotilo-dev` organizasyon üyeliği gizli ve NOTICE "The Kotilo Authors" diyor; bağı göstermek için üyeliğin herkese açık yapılması önerildi.
- 2026-12-02: CI imza araştırması (web, doğrulanmadı). Certum'un resmi CI/headless desteği yok. (A) SimplySign Desktop'ı runner'a kurup TOTP'yi SendKeys ile yazdırma: birkaç topluluk örneği var (Mumcord PR #343, jay0lee/certum-cloud-code-sign action, devas.life yazısı), hepsi GUI'ye bağlı ve kırılgan; Mumcord yazarı gerçek imzayı denememiş. (B) `ssign` (Le-Syl21/ssign, Rust, MIT): GUI'siz, SimplySign bulut protokolünü taklit eden resmi olmayan istemci; e-posta + TOTP tohumuyla PE dosyalarını imzalar; 26 yıldız, tersine mühendislik, tedarik zinciri riski (gizli anahtar üçüncü taraf koda verilir). (C) CI imzasız derler, kurulum dosyaları kullanıcının bilgisayarında resmi SimplySign Desktop + signtool ile imzalanır, `.sig` `tauri signer sign` ile yeniden üretilir (release.yml satır 70–75'teki seçenek 2). Certum kullanım koşullarının TOTP tohumunu CI'a koymaya izin verip vermediği okunamadı. Öneri: ilk imzalı sürüm C ile; B, kodu incelenip sabit sürümle, korumalı bir GitHub Environment'ta deneme etiketiyle sınanır.
- 2026-12-02: winget, Smart App Control engelini aşmaz (her exe açılışında imza kontrol ediliyor); imzadan sonra ek dağıtım kanalı olarak düşünülecek. Store yalnızca MSIX paketiyle imza sorununu çözer, ayrı deneme işi.

## B. RAPOR (iş bittikten sonra)
### Sonuç
### Yapılanlar
### Nasıl doğrulandı
### Değişen nesneler / dosyalar
### Yapılmayanlar ve açık kalanlar
### ⚠ Senden beklenenler (şimdi)
### Sonraki oturum için not
(Ara not, 2026-12-02) Commit edilmemiş değişiklikler: `scripts/release-windows-signed.ps1` (yeni), `.github/workflows/release.yml` (yalnızca yorum), `docs/DECISIONS.md` (D-084), bu dosya, `tasks/todo.md`. Betik sertifikasız denendi: sözdizimi (pwsh 7; 5.1 bilerek reddediliyor), ön kontrol mesajları, başka klasörden çalıştırma, güncelleyici anahtar kimliği (`ABF470B9D1FDC010`: yerel anahtar = tauri.conf = 0.11.2 CI imzaları). Fable incelemesindeki 1–5 ve 7 numaralı bulgular uygulandı (yan programlar `src-tauri\binaries\` altında doğrulanıyor, izlenmeyen derleme girdileri engelleniyor, anahtar ortamdan siliniyor, `Push-Location $root`, `#requires -Version 7`, parmak izi temizliği); 6 (`.sig` dosya adı eşleşmesi) düşük risk diye atlandı. Gerçek imza, kaldırıcının imzası ve Tauri'nin yan programları gerçekten `binaries\` içinde imzaladığı varsayımı ilk gerçek çalıştırmada doğrulanacak.
