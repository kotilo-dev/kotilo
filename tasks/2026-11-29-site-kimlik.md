# kotilo.dev için yeni görsel kimlik ("Yosun" yönü)

**Durum:** TAMAMLANDI
**Tarih:** 2026-11-29 (son güncelleme: 2026-11-29)
**Etkilenen yer:** `C:\Users\tr11677\dev\kotilo-site` (statik site, GitHub Pages). Bütün sayfalar ortak `assets/style.css` kullanıyor. SAP'a yazma yok.

## A. BRIEF (işe başlamadan önce)
### Özet
Site içerik olarak yeterli ama kimliği şablon gibi duruyor. Görsel kimliği "Yosun" yönünde baştan kuracağız: yosun yeşiline çalan koyu zemin, ürünün kendi ajan durum renklerinden gelen vurgular, tek yazı ailesi (Recursive) ve ana sayfada ürünlerin bir salyangoz kabuğunun odaları gibi dizildiği tek, akılda kalan bir sahne. Desktop sayfasında canlı demo tam genişliğe çıkacak, özellik duvarı dört ana hikâyeye toplanacak.

### Arka plan
- **Bugünkü durum (v3 "stüdyo"):** 2026-11-26'da yapılan ana sayfa yenilemesi hâlâ commit edilmedi (`tasks/2026-11-26-site-studyo.md`). Bu iş onun üzerine kurulur.
- **İnceleme (2026-11-29):** 1440 ve 390 px ekran görüntüleriyle bulunan sorunlar:
  1. Sıcak siyah zemin, kil/turuncu vurgu (`#c8793a`) ve Fraunces serif başlık, yapay zekâ üretimi sitelerin en yaygın kalıbı. Kil turuncu ayrıca Claude arayüz rengine yakın.
  2. Her başlıkta beyaz + gri iki tonlu tekrar.
  3. Şablon süsleri: monospace üst etiket, orta noktalı meta satırları, her bağlantıda "→", tek tip kartlar.
  4. Ana sayfa başlığı ("Thoughtful tools for the way you work") ürünü anlatmıyor; asıl hikâye (kotilo = salyangoz kabuğu, koti = ev) gömülü.
  5. Kolajdaki ekran görüntüleri okunamayacak kadar küçük.
  6. Ürün kartı görselleri birbirini tutmuyor.
  7. Desktop sayfası eşit ağırlıklı yaklaşık 20 özellikten oluşan bir duvar.
- **Durum renkleri:** Kotilo Desktop'ın kendi renk dili: çalışıyor amber, seni bekliyor mercan (kırmızı-turuncu), bitti mavi, boşta yeşil.
- **Recursive:** Arrow Type'ın OFL lisanslı değişken yazı ailesi. Aynı ailede sans ve gerçek monospace, ayrıca "casual" ekseni var.

### Tasarım planı (token'lar)
| Rol | Değer |
|---|---|
| Zemin | `#18201c` (yosun karanlığı) |
| Yüzey | `#222c27`, çizgi `rgba(230,227,218,.12)` |
| Metin | `#e6e3da` (kemik), ikincil `#9aa39c` |
| Birincil düğme | Kemik zemin üzerinde koyu yazı; renkli değil |
| Durum vurguları | amber `#e0a64a`, mercan `#e2685a` (yalnız "seni bekliyor" anı), mavi `#7aa7d6`, yeşil `#7fa06b` |
| Yazı | Recursive: metin sans (casual 0), kod ve tuşlar mono, büyük başlıklar sans casual 1, yoğun ağırlık |
| Ölçek | 15 / 17 / 21 / 28 / 40 / 56 px |
| Hizalama | Sola hizalı, asimetrik; satır uzunluğu en çok yaklaşık 70 karakter |
| Hareket | Tek sahne: ana sayfada spiralin bir kez çizilmesi; Desktop'ta demonun "çalışıyor → izin istiyor → onaylandı" döngüsü. Azaltılmış hareket tercihinde ikisi de durur. |

Bilerek bırakılanlar: iki tonlu başlıklar, büyük harfli/monospace üst etiketler, orta noktalı meta satırları, "→" okları, tek tip kart yuvarlaklığı, gradyan süsler.

### Kapsam / Kapsam dışı
- Kapsam: ortak stil (`style.css`, fontlar), ana sayfa, Desktop sayfası; diğer ürün sayfaları (Kit, Deck, New Tab, Shells, Apps) yeni kimliğe uyarlanır ama yapıları korunur. Siteye wiki bağlantısı eklenir.
- Kapsam dışı: ürün sayfalarının metinlerini baştan yazmak, yeni sayfa eklemek, Kit ekran görüntülerini yeniden çekmek (Kit deposunda araç yok; yer tutucu olarak mevcut görsel kalır).

### Plan
- [x] 1. Recursive fontlarını indirip `assets/fonts/` altına koymak, OFL lisansını eklemek; Fraunces ve JetBrains Mono'yu kaldırmak
- [x] 2. `style.css` token'larını ve tipografi ölçeğini yeniden yazmak; şablon süslerini (etiket, nokta, ok) temizlemek
- [x] 3. Ana sayfa: yeni başlık ve metin, spiral sahnesi (SVG, klavyeyle gezilebilir, mobilde liste), ürün bölümü tek görsel dile
- [x] 4. Desktop sayfası: tam genişlik demo sahnesi, özellikleri dört hikâyeye toplama, indirme bölümünü sadeleştirme, wiki bağlantısı
- [x] 5. Diğer ürün sayfalarını yeni stile uyarlama (taşma ve kırık stil kontrolü)
- [x] 6. Doğrulama: 360/390/768/1024/1440 px ekran görüntüleri, yatay taşma, konsol hataları, iç bağlantılar, klavye odağı, kontrast (WCAG AA), azaltılmış hareket
- [x] 7. Sana yerelde göstermek; onayınla commit ve push

### Riskler ve varsayımlar
- Spiral sahnesi bu işin en riskli parçası. Kötü görünürse daha sade bir "odalar" dizilimine düşeriz; bunu sana ekran görüntüsüyle göstereceğim.
- Push edilince site hemen yayına girer; push yalnız senin onayınla yapılır.
- Recursive tek dosyada geniş bir değişken font; boyutu Latin + Türkçe alt kümesiyle sınırlanır.

### ⚠ Senden beklenenler (başlamadan önce)
| # | Karar / eylem | Neden gerekli | İşi durduruyor mu? (Evet/Hayır) | Cevap |
|---|---|---|---|---|
| 1 | Recursive fontunun indirilmesine onay: kaynak Google Fonts (`fonts.gstatic.com`) üzerinden "Recursive" ailesinin Latin ve Latin-ext alt kümeleri, iki woff2 dosyası, toplam yaklaşık 200–300 KB; lisans dosyası (OFL) GitHub'daki `arrowtype/recursive` deposundan | Dosya indirmek açık onay gerektiriyor; font yerelde yok | Evet | |
| 2 | Commit edilmemiş v3 ana sayfası: üzerine mi kuralım (önerim), yoksa önce olduğu gibi ayrı bir commit mi atayım (push etmeden)? | Ayrı commit, yeni tasarımın farkını ayrı görmeyi ve gerekirse geri dönmeyi kolaylaştırır | Hayır (cevap gelmezse üzerine kurarım) | |

### Kararlar
- 2026-11-29: Tasarım yönü olarak "Yosun (koyu)" seçildi; "Kireçtaşı (açık)" seçilmedi (kullanıcı cevabı, AskUserQuestion).
- 2026-11-29: Font indirme onaylandı. Bütün eksenli dosya 2 x 305 KB tuttu; yalnız ağırlık + MONO eksenleri alındı (latin 73 KB, latin-ext 69 KB; ext yalnız Türkçe/Latin-ext karakterli sayfalarda yüklenir). "Casual" ekseni dosyayı iki katına çıkardığı için bırakıldı.
- 2026-11-29: v3 ana sayfası ayrı commit edilmeden üzerine kuruldu (kullanıcı cevap vermedi; varsayılan).
- 2026-11-29: Ara kontrol noktası: ana sayfa (kabuk sahnesi) kullanıcıya gösterildi; Desktop ve diğer sayfalar onay sonrası.
- 2026-11-29: Kullanıcı açılış animasyonunu çok basit buldu. Yerine: sahne spiralin gözünden 7 kat yakın ve 90° dönük başlar, 2,6 sn içinde geri çekilir; spiral oda başına bir yay olarak içten dışa çizilir, her oda yayı gelince belirir; bir odanın üzerine gelince ya da klavyeyle odaklanınca o odanın yayı parlar. Azaltılmış hareket tercihinde sahne doğrudan son haliyle görünür.
- 2026-11-29: Kullanıcı sarı spiral çizgisini de çok basit buldu ve "bunu kenara not et" dedi. Önceki sürüm (yakınlaşan açılış + tek sarı çizgi) yerelde `kotilo-site/lab/kabuk-v1/` altında kendi stil ve JS kopyalarıyla saklandı (http://localhost:8000/lab/kabuk-v1/). `lab/` klasörü `.git/info/exclude` ile git dışında tutuluyor; commit edilmeyecek.
- 2026-11-29: Kabuk v2: her ürün karesinin çeyrek dairesi oldu (CSS clip-path, eye bakan köşeye menteşeli); kabuğun biçimini ürünler oluşturuyor. Sarı çizginin yerine `home.js` kabuk duvarını gravür gibi çiziyor: spirali izleyen altı ince çizgi, seyrek ve geriye kıvrılan büyüme izleri, her çeyrek turda 1,42 kat kalınlaşan şerit; duvar bölmelerin üstünden kesintisiz geçiyor. Gözde tek amber nokta. Fareyle ya da klavyeyle bir odaya gelince o odanın duvarı amber yanıyor. Açılış: oturum başına bir kez, odalar gözden dışa sırayla menteşelerinden açılıyor, duvar aynı saatle sarılıyor (yaklaşık 1,6 sn); azaltılmış harekette ve JS yokken animasyon yok. Denenip bırakılan: dik tarama çizgileri (cetvel gibi görünüyordu).
- 2026-11-29: Site logosu (`assets/img/kotilo.svg`) kil turuncusundan yosun paletine (amber çizgi, yosun zemin) çevrildi. `favicon.png` hâlâ eski renkte; 5. adımda yenilenecek.
- 2026-11-29: Kullanıcı kabuk v2'yi onayladı ("güzel devam et").
- 2026-11-29: Desktop sayfasının yapısı. İlk ekranda tam genişlik başlık (iki cümle, iki satır), altında açıklama ve düğmeler, onun altında tam genişlik demo sahnesi var; 1440×900 ekranda üçü birlikte görünüyor. Sahnede Mission control penceresi (Kotilo Desktop'ın bütün ajanları gösteren ekranı) ve altında bir Windows görev çubuğu var. Dördüncü kart boşta duran bir Gemini CLI oturumu; böylece dört durum rengi (çalışıyor, seni bekliyor, bitti, boşta) aynı anda görünüyor. Görev çubuğundaki Kotilo düğmesinin rozeti uygulamadaki gibi davranıyor (wiki'den doğrulandı): bekleyen ajanları ve görülmemiş bitmiş işi sayıyor, bir şey beklerken mercan, yalnız bitmiş iş varken mavi; izin isteği sırasında düğme yanıp sönüyor, sağdaki salyangoz birleşik durumu gösteriyor. Döngü yaklaşık 9 saniye: docs-site bitiyor, gateway izin istiyor, istek "Allow once" ile cevaplanıyor, sahne başa dönüyor. Fare ya da klavye odağı penceredeyken döngü duruyor.
- 2026-11-29: Desktop'taki yaklaşık 20 eşit ağırlıklı özellik dört hikâyeye toplandı: ajanlar kendi terminallerinde ve değiştirilmeden (desteklenen ajanlar tablosuyla), bir ajan seni beklediğinde bunu görmen, ajanları paralel çalıştırıp yaptıklarını gözden geçirmen, maliyet ve plan limitleri. Görseller wiki ekran görüntülerinden kırpıldı (`assets/img/desktop/`, kayıpsız WebP, toplam yaklaşık 100 KB). İndirme bölümü üç işletim sistemi sütunu, imzasız kurulum için sade bir not ve wiki'deki kurulum rehberine bağlantıdan oluşuyor. "Code signing policy" bağlantısı, SignPath (ücretsiz kod imzalama hizmeti) görünür bir politika bağlantısı istediği için menüde (1100 px üstü), indirme bölümünde ve altbilgide kaldı.
- 2026-11-29: İzin kartı ilk yerleşimde boşta kartını, sonra durum etiketlerini örttü. Kart artık gateway kartının altından, sol altta açılıyor; 960 px ve altında üstten 152 px'e sabitleniyor.
- 2026-11-29: Küçük mercan yazılar (risk etiketi, "Deny" düğmesi) için `--blocked-text: #ef8577` eklendi. Neden: `#e2685a` koyu yüzeyde küçük yazıda yaklaşık 4,1:1 kalıyordu, WCAG AA ise 4,5:1 istiyor.
- 2026-11-29: Bölüm başlıkları (h2) ölçekteki 40 px'e çıktı (telefonda 28 px); telefonda yan boşluk 24 px oldu. Kullanılmayan eski CSS (durum şeridi, ürün kartları, ajan listesi, eski demo bloğu, `.soft`, `.hero .aside`) silindi. Desktop kuralları `body.desk` ile sınırlandı, çünkü ana sayfanın aynı özgüllükteki `.intro` kuralları dosyada daha sonra geliyor ve onları eziyordu.
- 2026-11-29: Diğer sayfalar (Kit, Deck, New Tab ve gizlilik sayfası, Shells, Apps) yapıları korunarak uyarlandı. İki tonlu başlıklar tek cümle oldu ("Workspaces. One swipe apart." yerine "Workspaces, one swipe apart"); orta noktalı meta satırları cümleye çevrildi; menü yollarındaki "→" kaldırıldı ("More info, then Run anyway"); Kit araç tablosundaki noktalar virgül oldu; Kit ve Deck'te indirme başlığı "Download Kotilo Kit/Deck", sürüm "Version x.y.z" biçiminde yazılıyor. Tarayıcı tema rengi, font ön yüklemesi ve altbilgideki font notu yeni kimliğe çevrildi. Kit'teki sol kenarı amber çizgili uyarı kutusu, Desktop'taki gibi üstünde ince çizgi olan sade bir nota çevrildi.
- 2026-11-29: Kullanılmayan dosyalar silindi: Fraunces ve JetBrains Mono fontları ile onların lisans dosyası (`OFL.txt`), eski Desktop sayfasının dört görseli (`terminal-permission.webp`, `timeline-diff.webp`, `usage.webp`, `permission-card.webp`). `favicon.png` yeni logodan yeniden üretildi (32×32). Site README'si yeni palete ve fonta göre güncellendi.
- 2026-11-29: Python betikleriyle yazılan 10 dosyanın satır sonları Windows'ta CRLF'ye dönmüştü (depo LF tutuyor); hepsi LF'ye geri çevrildi. Neden önemli: commit edilseydi her satır değişmiş görünecekti.
- 2026-11-29: New Tab gizlilik sayfasının başlığında yaptığım üslup değişikliği geri alındı. Neden: sayfa, eklenti deposundaki `PRIVACY.md` belgesinin birebir kopyası ve asıl kaynak orası; kopya kaynaktan ayrılmamalı.
- 2026-11-29: Desktop demosunda iki cila: azaltılmış hareket tercihindeki hareketsiz karede sayaçlar "0s" yerine gerçekçi süreler gösteriyor; kartların ilk karesi HTML'de de yazılı, böylece JavaScript yüklenmeden ya da kapalıyken kartlar boş görünmüyor.
- 2026-11-29: Bitmiş sayfalar bağımsız bir tasarım eleştirisinden geçti (Fable modeli; ekran görüntüleri ve kaynak kod üzerinden, 12 bulgu). Her bulgu ekran görüntüsü ya da ölçümle doğrulandıktan sonra uygulandı. Uygulananlar: telefonda gizlilik tablosu ve Kit araç tablosu alt alta diziliyor (gizlilik tablosunda her hücre sütun adını gösteriyor; önceden üçüncü sütun sağdan kesiliyordu); bir galeri, tablo ya da özellik ızgarasıyla açılan bölümlerde başlık ile içerik arası 12 px'ten 32 px'e çıktı (ana sayfadaki gibi); h2 başlıklarında dengeli satır kırma (`text-wrap: balance`), böylece tek kelime alt satırda kalmıyor; tablolar metin sütunuyla aynı hizada başlıyor; gizlilik sayfasının başlığı telefonda 28 px; "Coming soon" etiketi ve video oynat düğmesi 4 px köşeye çekildi; uygulama adları ölçekteki 28/21 px'e indi; Apps sayfasındaki kurulum komutu Kit'teki komut kutusuyla aynı biçimde; Kit ve Deck indirme bölümleri Desktop'taki gibi işletim sistemi sütunlarına ayrıldı (bilgiler mevcut sayfa metninden ve Kit deposunun README'sinden; düğme kimlikleri ve sürüm betiği değişmedi).
- 2026-11-29: Eleştirinin uygulanmayan üç bulgusu ve nedenleri: (1) Demo penceresindeki orta noktalı özet satırı ("4 agents · 3 working · 1 idle") uygulamanın kendi arayüzünü birebir gösteriyor (gerçek uygulama ekranında da böyle); bu bir site süsü değil. (2) Ana sayfadaki "More from Kotilo" ve Apps sayfasındaki YourOmaLauncher başlıklarında simge yok: ilki bir ürün değil; ikincisinin sitede simge dosyası yok ve indirmek ayrıca onay ister. (3) New Tab videosunun kapağındaki iki renkli başlık ve kırmızı "LIVE" etiketi, videonun YouTube kapak görselinin parçası; bu görsel ürün deposunun malzemesi, değiştirmek bu işin kapsamı dışında.
- 2026-11-29: Kullanıcı commit ve push'u onayladı ("onaylıyorum, commit et ve pushla"). Commit öncesi yerel `main` dalı uzaktakinden 2 commit gerideydi: kullanıcının PR #1 ve #2 ile eklediği Kotilo Launcher gizlilik sayfası (`launcher/privacy/index.html`). Bu commit'ler benim değiştirdiğim dosyalara dokunmadığı için dal çakışmasız ileri alındı (fast-forward). Sayfa kendi stillerini içinde taşıyor, sitenin ortak CSS'ini ve fontlarını kullanmıyor; yalnız site logosunu sekme simgesi olarak kullanıyor ve o dosya duruyor. Bu yüzden sayfaya dokunulmadı. Commit `47818f7` push edildi; GitHub Pages yayını başarılı.

## B. RAPOR (iş bittikten sonra)
### Sonuç
kotilo.dev'in yeni "Yosun" kimliği bütün sayfalarda yayında (commit `47818f7`, 2026-11-29). Yayından önce yerelde doğrulandı; yayından sonra canlı dosyaların doğrulanan dosyalarla aynı olduğu kontrol edildi.

### Yapılanlar
- **Ortak stil:** yosun koyu zemin, kemik rengi metin ve düğmeler, renk yalnız ajan durumları için (amber, mercan, mavi, yeşil); tek yazı ailesi Recursive; 4 px köşe; 15/17/21/28/40/56 px ölçek. Şablon süsleri kaldırıldı: iki tonlu başlıklar, orta noktalı meta satırları, "→" okları, büyük harfli üst etiketler, sol kenarı çizgili uyarı kutusu.
- **Ana sayfa:** "Tools that live on your machine." başlığı ve ürünlerin bir salyangoz kabuğunun odalarını oluşturduğu sahne (kabuk duvarını `home.js` çiziyor).
- **Desktop sayfası:** tam genişlik canlı demo (Mission control penceresi ve rozetli görev çubuğu), dört özellik hikâyesi, desteklenen ajanlar tablosu, işletim sistemine göre ayrılmış indirme bölümü, wiki bağlantıları.
- **Diğer sayfalar** (Kit, Deck, New Tab ve gizlilik sayfası, Shells, Apps): yapılar korundu; başlıklar, meta satırları, tablolar ve indirme bölümleri yeni kimliğe ve Desktop'taki düzene uyarlandı; tablolar telefonda alt alta diziliyor.
- **Temizlik:** eski fontlar ve kullanılmayan dört görsel silindi, `favicon.png` yeni logodan üretildi, site README'si güncellendi.

### Nasıl doğrulandı
- **Otomatik tarama:** Playwright ile 8 sayfa × 5 genişlik (360, 390, 768, 1024, 1440 px) yerel sunucuya karşı tarandı. GitHub API'si taklit edildi, dış istekler engellendi. Son turda 40 birleşimin hiçbirinde yatay taşma, konsol hatası, başarısız istek, kırık ya da yüklenmemiş görsel yok.
- **İç bağlantılar:** bütün site içi bağlantılar 200 dönüyor ve `#` hedefleri sayfada var. Dış bağlantılar (GitHub, mağazalar, YouTube) açılmadı, yalnız listelendi.
- **Klavye:** her sayfada Tab ile bütün odak durakları gezildi (sayfa başına 10–39 durak). Hepsinde görünür bir odak çerçevesi var; hiçbiri görünmez bir öğeye düşmüyor.
- **Kontrast:** görünür bütün metinler WCAG AA eşiğini geçiyor. Görsellerin üstündeki metinler ölçülemedi; onlara gözle bakıldı.
- **Sürüm betikleri:** sahte bir sürümle "Version 1.2.3" yazıyor. API 404 döndüğünde hata yok ve yedek metin kalıyor.
- **Azaltılmış hareket ve JavaScript:** azaltılmış hareket tercihinde hiçbir animasyon çalışmıyor; Desktop demosu, dört durumu birlikte gösteren hareketsiz bir karede duruyor. JavaScript kapalıyken ana sayfa ve Desktop ilk ekranı düzgün görünüyor.
- **Demo döngüsü:** kare kare yakalanarak doğrulandı (bitti, izin isteği, cevap, başa dönüş; rozet ve salyangoz her adımda doğru).
- **Bağımsız tasarım eleştirisi:** 12 bulgu; 9'u doğrulanıp uygulandı, 3'ü gerekçesiyle bırakıldı (Kararlar bölümünde).
- **Yayın:** GitHub Pages yayını (`pages build and deployment`) başarıyla bitti. Canlı sitede 8 sayfanın hepsi 200 dönüyor, yeni font ve tema rengi yükleniyor, yeni dosyalar erişilebilir, silinen Fraunces fontu 404 dönüyor. `style.css`, `demo.js`, `home.js`, ana sayfa, Desktop ve Kit HTML'i canlıda yereldekiyle bire bir aynı (SHA-1 karşılaştırması).
- **Doğrulanmayanlar:** yalnız Chromium kullanıldı; gerçek bir telefonda, Safari'de ve Firefox'ta bakılmadı.

### Değişen nesneler / dosyalar
`kotilo-site` deposunda (commit `47818f7`, push edildi):
- **Sayfalar:** `index.html`, `desktop/index.html`, `kit/index.html`, `deck/index.html`, `newtab/index.html`, `newtab/privacy/index.html`, `shells/index.html`, `apps/index.html`
- **Stil ve betikler:** `assets/style.css`, `assets/home.js`, yeni `assets/demo.js`
- **Görseller:** `assets/img/kotilo.svg`, `favicon.png`, yeni `assets/img/desktop/` (`needs-you.webp`, `review.webp`, `limits.webp`)
- **Fontlar:** yeni `assets/fonts/Recursive-Variable.woff2`, `Recursive-Variable-ext.woff2` ve `OFL-Recursive.txt`
- **Silinenler:** Fraunces ve JetBrains Mono font dosyaları (4 adet), `assets/fonts/OFL.txt`, `assets/img/terminal-permission.webp`, `timeline-diff.webp`, `usage.webp`, `permission-card.webp`
- **Belge:** `README.md`
- **Commit edilmeyecek:** `lab/` (eski kabuk sürümü; `.git/info/exclude` ile git dışında)

`kotilo` deposunda: bu dosya, `tasks/todo.md`, `tasks/lessons.md`.

### Yapılmayanlar ve açık kalanlar
- **Kit ekran görüntüleri:** yeniden çekilmedi. Kapsam dışıydı; Kit deposunda bunun için bir araç yok.
- **Sosyal paylaşım görseli (`og-desktop.jpg`):** eski bir uygulama ekran görüntüsü olarak kaldı. Uygulamanın kendi görünümünü gösteriyor, site kimliğinin parçası değil.
- **New Tab video kapağı ve YourOmaLauncher simgesi:** dokunulmadı. Nedenleri Kararlar bölümünde.

### ⚠ Senden beklenenler (şimdi)
| # | Eylem | Neden | Aciliyet | İşi durduruyor mu? (Evet/Hayır) |
|---|---|---|---|---|
| 1 | Canlı siteye (https://kotilo.dev) bir telefonda ve mümkünse Safari ya da Firefox'ta bir kez bak | Doğrulama yalnız Chromium'da yapıldı; gerçek cihaz ve diğer tarayıcılar denenmedi | Düşük | Hayır |

### Sonraki oturum için not
- **Yerel sunucu:** `kotilo-site` kökünde `python -m http.server 8000 --bind 127.0.0.1`.
- **Yayın:** site `47818f7` ile yayında. `lab/` (eski kabuk sürümü) yalnız yerelde duruyor ve asla commit edilmez.
- **Önbellek:** GitHub Pages dosyaları 10 dakika önbellekte tutuyor. Yayından hemen önce siteye girmiş biri birkaç dakika yeni sayfayı eski CSS ile görebilir; sert yenileme (Ctrl+F5) bunu çözer.
- **Kit ekran görüntüleri:** hâlâ yeniden çekilmeyi bekliyor (bu işin kapsamı dışındaydı).
- **Doğrulama betikleri** (geçici klasörde; bir yeniden başlatmada silinebilir): `C:\Users\tr11677\AppData\Local\Temp\claude\bf6b0da3a263f86d\1ef4f3b0-fcfc-497a-ba88-5ebd1981af5d\scratchpad\review\verify.cjs` (8 sayfa × 5 genişlik; bağlantı, odak, kontrast, azaltılmış hareket) ve aynı klasördeki `demofilm.cjs`. İkisi de ilk argüman olarak Playwright yolunu ister. `verify.cjs` ikinci argüman olarak bir çıktı klasörü bekler; `demofilm.cjs` ise bir dosya adı öneki bekler (verilmezse görselleri çalışılan klasöre `undefined-*.png` adıyla yazar).
