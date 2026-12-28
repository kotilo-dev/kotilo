# Kullanım kılavuzu

Kotilo, yapay zekâ kodlama ajanları için bir masaüstü çalışma alanıdır: ajanların
canlı durumunu gösteren gerçek terminaller, bir karttan cevaplayabileceğiniz izin
istekleri, kullanım, maliyet ve plan limitleri, proje ilerlemesi, kişisel görevler ve
dikte geçmişi.

Bu kılavuz ([Kısayollar](keybindings.md) ve [Sorun giderme](troubleshooting.md) ile
birlikte) uygulamanın içinde de bulunur: istediğiniz zaman **F1**'e basın ya da durum
çubuğundaki **?** düğmesine tıklayın; depoya erişmeniz gerekmez. Yardım, uygulamanın
diline (Türkçe ya da İngilizce) göre açılır.

## Kurulum

Kotilo kullanıcı başına kurulan bir NSIS kurulum dosyasıyla gelir:
`Kotilo_<sürüm>_x64-setup.exe` (örneğin `Kotilo_0.11.3_x64-setup.exe`).

- **Yönetici hakkı gerekmez.** Kurulum kullanıcı kipinde çalışır
  (`installMode: currentUser`).
- `%LOCALAPPDATA%\kotilo` klasörüne kurar; Başlat menüsü ve masaüstü kısayolları ile
  kullanıcıya özel (`HKCU`) bir kaldırma kaydı oluşturur.
- **WebView2 Runtime** gerekir. Çoğu Windows 11 bilgisayarda zaten vardır; yoksa
  kurulum onu indirip kurar (WebView2'nin "download bootstrapper" kipini kullanır).
- 0.11.3 ve sonraki sürümler **kod imzalıdır** (yayımcı "Open Source Developer
  MUSTAFA SADIK"). Sertifika yeniyken Windows SmartScreen, kurulumu ilk
  çalıştırdığınızda yine uyarabilir; **Ek bilgi**'ye, sonra **Yine de çalıştır**'a
  tıklayın.

### Güncelleme

Yeni kurulum dosyasını indirip çalıştırın; önce kaldırmanız gerekmez. Verileriniz
(çalışma alanları, ayarlar, terminal düzeni, kullanım geçmişi) korunur, çünkü program
dosyalarının dışında durur (bkz. [Veri konumları](#veri-konumları)).

### Kaldırma

1. **Kaldırmadan önce** kurduğunuz ajan entegrasyonlarını kaldırın: **Ayarlar →
   Ajanlar** sayfasını açın ve **Ajan entegrasyonları** altında her ajan için
   **Kaldır**'a tıklayın. Kaldırma programı ajanlarınızın ayar dosyalarına
   *dokunmaz*; bkz. [Ajan entegrasyonları](#ajan-entegrasyonları).
2. Kaldırma programını çalıştırın (Başlat menüsünden ya da Windows Ayarları'ndaki
   "Uygulamalar" bölümünden).

Kaldırma programı uygulamayı, kısayollarını ve kayıt defteri girdisini siler. Veri
klasörleriniz kalır (bkz. [Veri konumları](#veri-konumları)); tamamen temiz bir
kaldırma istiyorsanız bunları kendiniz silin. 1. adımı atladıysanız
`%LOCALAPPDATA%\kotilo\hub\bin` içindeki hook yardımcısı ajanlarınızın hook'larının
hata vermesini önler: her zaman sessizce çıkar.

## Veri konumları

| Dosya | İçerik |
|---|---|
| `%APPDATA%\kotilo\state.json` | Çalışma alanı listesi, etkin çalışma alanı, ağaçta açık klasörler, görüntüleyicide açık sekmeler, panel/pencere düzeni, açık terminal sekmeleri, arayüz dili. Kısa bir gecikmeyle, atomik olarak (geçici dosya + yeniden adlandırma) yazılır. |
| `%APPDATA%\kotilo\settings.json` | Uygulama ayarları ([Ayarlar](#ayarlar) sayfasındaki Görünüm, Editör, Terminal, Dosyalar, Ajanlar, Hakkında) ve kayıtlı istemleriniz ile hızlı komutlarınız. `state.json`'dan ayrı tutulur; bir ayar yazımı düzeninizi bozamaz, tersi de olmaz. |
| `%LOCALAPPDATA%\kotilo\logs\kotilo.log` | Masaüstü uygulamasının kendi günlük dosyası; bkz. [Günlükler ve tanılama](#günlükler-ve-tanılama). |
| `%LOCALAPPDATA%\kotilo\diagnostics\` | **Tanılama topla** ile oluşturulan zip dosyaları. |
| `%LOCALAPPDATA%\kotilo\hub\` | Arka plan servisinin verileri: `hub.db` (oturumlar, kullanım, görevler, dikte geçmişi), `settings.json` (bildirim, kullanım, proje, görev ve dikte ayarları), `pricing.json`, `logs\` ve `bin\kotilo-hook.exe` (ajanlarınızın hook'larının çağırdığı yardımcı). |

`state.json` ya da `settings.json` bozulursa (örneğin elle düzenlenip geçersiz JSON
olursa) Kotilo çökmek yerine varsayılanlarla açılır ve bozuk dosyayı
`state.json.corrupt` / `settings.json.corrupt` olarak yeniden adlandırır; hiçbir şey
sessizce kaybolmaz.

Prompt'lar, yanıtlar ve dikte edilen ses hiçbir zaman saklanmaz; yalnızca sayılar ve
üst veriler tutulur (örneğin prompt uzunluğu, token sayıları, araç adları). Tek istisna,
[mesaj kutusunda](#mesaj-kutusu) kendinizin kaydettiği istemlerdir. Ajanların
[Zaman akışı](#zaman-akışı) için son araç etkinliği yalnızca arka plan servisinin
belleğinde tutulur.

## Günlükler ve tanılama

Masaüstü uygulaması `%LOCALAPPDATA%\kotilo\logs\kotilo.log` dosyasına dönen bir
günlük yazar (her açılışta döner, ~1 MB'lık en fazla 5 dosya tutulur). Açılış/kapanış,
terminal başlatma hataları, hook hataları ve arayüz hata mesajları gibi şeyleri
kaydeder; terminal girdi/çıktısını, pano içeriğini, dosya içeriklerini ya da ajan
prompt/yanıtlarını asla kaydetmez. Arka plan servisi kendi günlük dosyalarını
`%LOCALAPPDATA%\kotilo\hub\logs` klasöründe tutar (14 gün).

Bir sorun olduğunda **Tanılama topla**'yı kullanın (Ayarlar → Hakkında ve tanılama
ya da komut paletinde **Yardım: Tanılama topla**). Günlükleri ve hassas olmayan bazı
uygulama durumlarını `%LOCALAPPDATA%\kotilo\diagnostics\` altında bir zip dosyasına
toplar (son 5 tanesi tutulur). Bununla ne yapacağınız için bkz.
[Sorun bildirme](troubleshooting.md#sorun-bildirme). **Yardım: Günlük klasörünü aç**
(ya da Hakkında bölümündeki düğme) günlük klasörünü doğrudan Gezgin'de açar.

Beklenmeyen bir çökme boş bir pencere yerine, kendi **Yeniden yükle** ve **Tanılama
topla** düğmeleri olan bir kurtarma ekranı gösterir. **Yeniden yüklemek çalışan tüm
terminalleri ve ajanları kapatır**; bunlar kaldığı yerden devam etmez, yeniden başlar.

## Gezinme

En soldaki şerit uygulamanın ekranları arasında geçiş yapar. Her düğmenin ipucunda
kısayolu yazar; `Alt+1` … `Alt+9` her yerden (terminal odaktayken bile) çalışır:

| Kısayol | Ekran | Ne işe yarar |
|---|---|---|
| `Alt+1` | Çalışma alanı | Dosyalar, terminaller, ajanlar, görüntüleyici; bkz. [Düzen ve paneller](#düzen-ve-paneller) |
| `Alt+2` | Genel bakış | Etkin blok, bugün ve bu hafta, limitler, son çıktılarıyla canlı oturumlar, proje ilerlemesi; bkz. [Genel bakış](#genel-bakış) |
| `Alt+3` | Genel bakış | Görev kontrol Genel bakış'a taşınmadan önce onu açıyordu |
| `Alt+4` | Kullanım | Günlük token/maliyet, 5 saatlik bloklar, dağılımlar |
| `Alt+5` | Raporlar | Günün rakamları, beklemeler, dışa aktarılabilir maliyet raporları |
| `Alt+6` | Projeler | Todo dosyası ilerlemesi, git durumu, görünen adlar ve müşteriler |
| `Alt+7` | Görevler | Kendi notlarınız ve yapılacaklarınız |
| `Alt+8` | Oturumlar | Geçmiş ve çalışan ajan oturumları; birine devam edin, bkz. [Oturumlar](#oturumlar) |
| `Alt+9` | Dikte | Konuşma modelleri ve dikte geçmişi |
| `Ctrl+,` | Ayarlar | Tüm ayarlar (şeridin en altında) |

`Ctrl+1` … `Ctrl+9` çalışma alanları arasında geçiş için ayrılmıştır.

## Arka plan servisi

Kullanım, maliyet, limitler, bildirimler, projeler, görevler ve ajan entegrasyonları
Kotilo'ın arka plan servisi tarafından yürütülür. Uygulama açılırken servisi
(gizli olarak) başlatır, durursa yeniden başlatır. Servise ulaşılamadığında bu
ekranlarda **Arka plan servisi çalışmıyor** yazar; terminaller, dosyalar ve
görüntüleyici çalışmaya devam eder. Servis yalnızca `127.0.0.1` üzerinden dinler ve
yalnızca erişim anahtarını (kendi veri klasöründe durur) taşıyan istekleri kabul eder.

## Düzen ve paneller

Çalışma alanı ekranı üç ana sütuna ayrılır: **Gelen kutusu**/**Çalışma alanları** (sol),
**Terminal** (orta), **Görüntüleyici** (sağ); altta da bir durum çubuğu vardır. Sol
sütun kendi içinde dikey olarak [gelen kutusu](#gelen-kutusu) (üst) ve
Alanlar | Dosyalar | Worktrees (alt) olarak bölünür. En sağda [Zaman akışı](#zaman-akışı) şeridi durur.
Yeni kurulumda Görüntüleyici ve Zaman akışı kapalı başlar: Görüntüleyici bir dosya açılınca,
Zaman akışı sağ şeritteki düğmesiyle açılır. Klavye odağının bulunduğu panelin başlığının
yanında renkli bir çizgi vardır.

- Boyutlandırmak için sütunlar (ya da gelen kutusu/Çalışma alanları) arasındaki
  boşluğu sürükleyin. Boyutlar yeniden açılışta korunur.
- Bir sütunu tümüyle aç/kapat: `Ctrl+Shift+B` (sol sütun), `Ctrl+Shift+J` (Terminal),
  `Ctrl+Shift+U` (Görüntüleyici). Terminal dışında `Ctrl+B` ve `Ctrl+J` de aynı işi yapar;
  odaktaki terminal bu tuşları kendisi alır. Gizlenen sütun arka planda çalışmaya devam eder
  (gizli bir terminal işlemini ve geçmişini korur); yeniden açınca yalnızca görünür
  olur.
- Pencere konumunu, boyutunu ve her panelin boyutunu/görünürlüğünü hatırlar.

## Çalışma alanları

**Çalışma alanı eklemek:** Çalışma alanları panelinin başlığındaki **+**'ya tıklayın
(klasör seçici açılır; birden çok klasör seçebilirsiniz), Gezgin'den pencereye bir
klasör sürükleyin ya da komut paletinde **Çalışma alanları: Çalışma alanı ekle…**'yi
kullanın. Aynı klasör iki kez eklenemez. Projeler ekranında henüz çalışma alanı
olmayan bir projenin **Çalışma alanı olarak ekle** düğmesi vardır.

**Çalışma alanları arasında geçiş:** çalışma alanının adına ya da yanındaki **○/●**
düğmesine tıklayın (● = etkin) veya listedeki N'inci çalışma alanına geçmek için
`Ctrl+1`…`Ctrl+9`'a basın. Ağaç yalnızca *etkin* çalışma alanı için açık gösterilir;
başka birine geçince arayüzde kapanır (açık klasörleri hatırlanır, geri dönünce
yeniden açılır). Terminaller ve görüntüleyici sekmeleri çalışma alanına özeldir ve
başka birine geçtiğinizde arka planda açık kalır.

**Gruplar:** Çalışma alanlarını kendi gruplarınıza ayırabilirsiniz (ör. *İş*,
*Kişisel*, *Oyunlar*). Alanlar sekmesinde bir çalışma alanına sağ tıklayın → **Gruba
taşı…** gruplarınızı, **Yeni grup…** ve **Gruptan çıkar** seçeneklerini gösterir; boş
alana sağ tıklayınca da **Yeni grup…** çıkar. Grup başlığına sağ tıklayarak grubu
yeniden adlandırabilir, silebilir (içindeki çalışma alanları grupsuz kalır) ya da
taşıyabilirsiniz. Başlığa tıklayınca (ya da üzerindeyken Enter, ←/→) grup kapanır;
bu durum hatırlanır ve kapalı bir grupta cevap bekleyen ajan varsa başlıkta kırmızı
bir sayı görünür. Grubu olmayan çalışma alanları en altta **Grupsuz** başlığı altında
listelenir. Files başlığındaki hızlı geçiş listesi ve `Ctrl+1`…`Ctrl+9` aynı sırayı
izler (kapalı gruplar da sayılır). **Yukarı/Aşağı taşı** çalışma alanını kendi grubu
içinde taşır.

**Dosya ağacı:**
- Klasörler dosyalardan önce, büyük/küçük harf ayırmadan alfabetik sıralanır.
- Bir dosyaya tek tıklamak onu seçer (görüntüleyici değişmez); çift tıklamak (ya da
  Enter) onu *italik* bir önizleme sekmesinde açar; bu sekme bir sonraki önizlediğiniz
  dosyayla değişir. `Ctrl`+tıklama (ya da `Ctrl+Enter`) kalıcı (italik olmayan) bir
  sekmede açar. Önizleme sekmesinde yazmaya başlamak onu otomatik olarak sabitler.
- Klavye: `↑`/`↓` seçimi taşır, `←`/`→` kapatır/açar, `Enter` açar (çift tıklama
  ile aynı; `Ctrl+Enter` = yeni sabit sekme), `F2` yeniden adlandırır, `Delete` siler.
- Bir dosyaya ya da klasöre sağ tıklayınca: Yeni dosya, Yeni klasör, Yeniden adlandır,
  Sil (Geri Dönüşüm Kutusu'na taşır), Yolu kopyala, Göreli yolu kopyala, Gezginde
  göster, **Burada terminal aç** (o klasörde ya da dosyanın klasöründe yeni terminal
  sekmesi) ve **Panodaki görseli buraya kaydet**.
- Bir çalışma alanının kök satırına sağ tıklayınca: Etkinleştir, Yeni dosya/klasör,
  Yeniden adlandır (yalnızca görünen ad; diskteki klasöre dokunmaz), Kaldır (diskten
  hiçbir şey silmez; kaydedilmemiş dosyalar varsa önce kaydetmeyi/atmayı sorar),
  Gezginde aç, Panodaki görseli buraya kaydet, Yukarı taşı/Aşağı taşı.
- **Varsayılan olarak gizlenenler:** `.git`, `node_modules`, `dist`, `target`,
  `.DS_Store`. Listeyi Ayarlar → Dosyalar'dan düzenleyin. Desenler her derinlikte
  uygulanan **yalnızca ada bakan glob**'lardır (örn. `*.log`); `/` ya da `\` içeren
  veya `!` ile başlayan desen reddedilir. Deponuzun `.gitignore` dosyalarının (ve
  `.git/info/exclude`) yok saydığı her şeyi de gizlemek için **.gitignore'a uy**'u
  açın; çalışma alanı kökünden aşağıya doğru bakılır, kökün üstündeki `.gitignore`
  dosyaları dikkate alınmaz.
- Ağaç, dosyalar diskte değiştikçe (bir ajan oluşturduğunda, git işlemlerinde vb.)
  genellikle bir saniye içinde kendini günceller.
- Panel başlığındaki **süzme kutusu**: etkin çalışma alanında bulanık arama için dosya
  adının bir kısmını yazın; bir sonuca tıklamak onu ağaçta gösterip seçer, `Esc`
  kutuyu temizler.
- **Panodaki görseli buraya kaydet**: bir ekran görüntüsü aldıktan sonra (örn.
  `Win+Shift+S`) bir klasöre (ya da çalışma alanı köküne) sağ tıklayıp bu komutu
  seçin veya ağaçta bir klasör seçiliyken `Ctrl+V`'ye basın. Görsel
  `screenshot-YYYYMMDD-HHMMSS.png` olarak kaydedilir (aynı saniyede çakışırsa `-2`
  gibi bir ek alır), ağaçta seçilir ve çalışma alanına göre yolu panoya kopyalanır
  (görsel yapıştırmayı kabul etmeyen bir ajana yolu yapıştırabilmeniz için); bunu
  Ayarlar → Dosyalar'dan kapatabilirsiniz. Panoda görsel yoksa "Panoda görsel yok"
  uyarısı çıkar ve hiçbir şey yazılmaz.

## Görüntüleyici

- Sekmeler çalışma alanına özeldir; kaydedilmemiş bir sekmede `●` noktası görünür. Bir
  sekmeyi kapatmak için orta tıklayın ya da `×`'e tıklayın.
- **Önizleme ve sabit sekmeler:** önizleme sekmesi italik gösterilir ve bir sonraki
  önizlediğiniz dosyayla değişir; sabit sekme açık kalır. Önizleme sekmesinde
  düzenleme yapmak onu otomatik olarak sabitler.
- **Metin/kod dosyaları** Monaco'da açılır: `Ctrl+S` kaydeder. Kodlama (UTF-8, UTF-8
  BOM, UTF-16 LE/BE ya da salt okunur yedek olarak ANSI) ve satır sonları (LF/CRLF)
  açılışta algılanır ve kaydederken aynen korunur; CRLF bir dosyayı düzenleyip
  kaydetmek onu LF'ye çevirmez. Karışık satır sonları olan bir dosya uyarı gösterir ve
  baskın satır sonuyla kaydedilir. `Shift+Alt+F` JSON (Monaco'nun kendi
  biçimlendiricisi) ve XML biçimlendirir.
  - 5 MB'tan büyük dosyalar ve kodlaması kayıpsız çözülemeyen dosyalar nedenini
    açıklayan bir uyarıyla **salt okunur** açılır; salt okunur bir dosyada `Ctrl+S`
    kaydetmek yerine bildirim gösterir. 50 MB'tan büyük dosyalar metin olarak hiç
    açılmaz; görsel/PDF/diğer ikili okumalar 100 MB ile sınırlıdır.
  - Dosya diskte değişirse (örn. bir ajan düzenlerse): yerel değişikliği olmayan belge
    sessizce yeniden yüklenir; kaydedilmemiş değişikliği olan belge **Yeniden yükle**
    (düzenlemelerinizi atar), **Benimkini tut** (sonraki kayıtta sizin sürümünüz
    yazılır) ve **Karşılaştır** (diskteki sürümle yan yana fark) seçenekleri olan bir
    şerit gösterir.
- **Markdown** (`.md`): sekmelerin altındaki kip seçici **Düzenle** / **Önizleme** /
  **Bölünmüş** arasında geçiş yapar. Önizleme GitHub tarzı Markdown'ı (tablolar, görev
  listeleri) sözdizimi renklendirilmiş kod bloklarıyla gösterir; göreli görsel yolları
  çalışma alanına göre çözülür; göreli bir `.md` bağlantısı görüntüleyicide açılır,
  `#bağlantı` o başlığa kaydırır, `https://` bağlantıları varsayılan tarayıcınızda
  açılır. `Ctrl+Shift+M` Düzenle/Önizleme arasında geçiş yapar.
  - `mermaid` kod blokları diyagram olarak, GitHub uyarıları (`> [!NOTE]`, `TIP`,
    `IMPORTANT`, `WARNING`, `CAUTION`) renkli kutu olarak çizilir.
  - **Anahat** düğmesi başlıkları önizlemenin yanında listeler; önizleme genişse kendiliğinden
    görünür. Bölünmüş kipte anahat yoktur.
  - **Ajana not:** önizlemede metin seçin, **Ajan için not ekle**'ye tıklayın, neyin
    değişmesi gerektiğini yazıp Enter'a basın. Bu çalışma alanındaki ajanın mesaj kutusunda
    **1 not** görünür; tıklayınca notlar mesaja alıntı olarak eklenir, göndermek size kalır.
    Notlar yalnızca bellekte tutulur.
- **CSV ve TSV**: **Tablo** (ilk satır başlıktır; virgül, noktalı virgül ya da sekme
  algılanır) ve **Kaynak**.
- **HTML** (`.html`/`.htm`): Kaynak (Monaco) / Önizleme kipleri. Önizleme, betikleri
  varsayılan olarak kapalı, korumalı bir iframe'de gösterilir (bir onay kutusu o sekme
  için betikleri açar); göreli CSS/görsel başvuruları dosyanın klasörüne göre çözülür.
- **Görseller** (png, jpg, jpeg, gif, webp, bmp, ico) ve **SVG**: Sığdır / %100 /
  yakınlaştırma (`Ctrl`+fare tekerleği ya da +/− düğmeleri), saydamlığın arkasında dama
  deseni ve genişlik × yükseklik ile dosya boyutunu gösteren bir alt bilgi. SVG'nin
  ayrıca Kaynak kipi (düz metin/XML düzenleme) vardır.
- **PDF**: sayfalar tembel yüklenerek tek tek gösterilir; sayfa numarası kutusu,
  yakınlaştırma düğmeleri, Genişliğe sığdır ve `Ctrl+F` ile belge içi metin araması
  (eşleşen sayfalar arasında atlar; sayfa içinde vurgulama yoktur).
- **Diğer her şey** (ikili dosyalar, `.exe`, `.lnk`, tanınmayan türler vb.): "Önizleme
  yok" ve **Varsayılan uygulamayla aç** düğmesi (çalıştırılabilir dosyalar/kısayollar
  için gösterilmez; onlar için yalnızca Gezginde göster sunulur).
- **Geniş oku** (oklu düğme) görüntüleyiciyi terminalin üstüne yayar. Terminalin boyutu
  değişmez, içindeki program yeniden çizilmez; **Terminale dön** ya da `Esc` geri getirir.
- **İzle** (göz düğmesi, varsayılan kapalı) ajanın çalışma alanında düzenlediği dosyayı,
  ajan dosyadan dosyaya geçtikçe gösterir. Başka bir sekme açınca ya da yazmaya başlayınca
  durur.
- **Çalışma alanı dışındaki dosyalar:** ajanın başka bir yere yazdığı dosya (örneğin
  `~/.claude/plans` altındaki bir plan) terminaldeki yolundan ya da ajanın Biten satırından
  açılır.
  - **Salt okunur** açılır. **Düzenlemeyi aç** yalnızca o dosya için, Kotilo kapanana kadar
    düzenlemeyi açar; **Yeniden kilitle** bitirir. Bu sekmeler yeniden açılışta geri gelmez.
  - Yalnızca belge ve görseller açılır: Markdown, düz metin, log, JSON, YAML, TOML, CSV,
    TSV, görsel ve PDF.
  - Giriş bilgisi ya da anahtar içerebilen dosyalar (`.env`, `auth.json`, `.claude.json`,
    SSH anahtarları, sertifikalar gibi) hiç açılmaz ve bağlantı olmaz.
  - Böyle bir belgenin içindeki bağlantı ve görseller başka dosyalara götürmez.
- Kaydedilmemiş bir sekmeyi kapatmak, kaydedilmemiş sekmesi olan bir çalışma alanını
  kaldırmak ya da kaydedilmemiş sekme varken uygulamayı kapatmak önce kaydetmeyi ya da
  atmayı sorar.

## Terminaller

- Her çalışma alanının kendi terminal sekmeleri vardır. **+** düğmesi (yanındaki
  **▾** açılır menüsüyle) varsayılan kabuğunuzla ya da algılanan herhangi bir profille
  (PowerShell 7 `pwsh`, Windows PowerShell, `cmd`, Git Bash, WSL; hangileri
  kuruluysa) yeni bir sekme açar. **Yeni ajan ▶** menüsü, ayarladığınız ajan
  komutlarından birini (varsayılan: `claude`, `codex`) çalıştıran bir sekme başlatır;
  Ayarlar → Ajanlar'da ajan komutu listesini boşaltırsanız gizlenir.
- **Ajan sekmeleri uygulama yeniden açılınca kendiliğinden başlamaz.** Geri yüklenen
  bir ajan sekmesi ajanı hemen başlatmak yerine "`<komut>` başlat / Yalnızca kabuğu
  başlat" seçeneklerini gösterir.
- Çalışma alanı ya da ekran değiştirmek arka plandaki terminalleri durdurmaz; çalışmaya
  devam eder ve geçmişlerini (10.000 satır) korurlar.
- **Kopyala/yapıştır** Windows Terminal kurallarını izler: seçim varsa `Ctrl+C`
  kopyalar (ve seçimi kaldırır), yoksa SIGINT (kesme) gönderir; `Ctrl+V` yapıştırır;
  `Ctrl+Shift+C`/`Ctrl+Shift+V` seçimden bağımsız olarak her zaman kopyalar/yapıştırır.
  Sağ tıklama seçim varsa kopyalar, yoksa yapıştırır. Fareyle seçileni otomatik olarak
  panoya kopyalamak için Ayarlar → Terminal'de **Seçince kopyala**'yı açın.
- **Yapıştırma uyarısı:** düz bir kabuğa (claude/codex gibi "bracketed paste"
  kullanan tam ekran bir TUI'ye değil) çok satırlı metin yapıştırmak "Terminale N satır
  yapıştırılsın mı?" onayını gösterir: Enter yapıştırır, Esc vazgeçer; bir de "Bir daha
  sorma" kutusu vardır. Ayarlar → Terminal'den kapatabilirsiniz.
- **Tıklanabilir bağlantılar:** terminal çıktısındaki bir dosya yoluna (örn.
  `src/foo.ts:42`, satır numarası dahil) `Ctrl`+tıklayınca görüntüleyicide o satırda
  açılır (çalışma alanı dışındaki bir belge salt okunur açılır, bkz.
  [Görüntüleyici](#görüntüleyici)); bir `https://` adresine `Ctrl`+tıklayınca tarayıcınızda açılır. Fareyle
  üzerine gelince bir ipucu hangisi olduğunu söyler. Bağlantıya düz tıklamak ise
  seçenekleri gösterir (açmak ya da bağlantıyı veya yolu kopyalamak); terminaldeki program
  fareyi kendisi kullanırken gösterilmez.
- **Programlardan panoya (OSC 52):** tmux, vim, bir SSH oturumu ve diğer terminal
  programları panoya metin koyabilir; panoyu asla okuyamazlar. Ayarlar → Terminal'deki
  **Programların panoya kopyalamasına izin ver** ile kapatabilirsiniz.
- **Sekme menüsü** (bir sekmeye sağ tıklayın ya da odaktaki terminal için komut paleti):
  **Son çıktıyı kopyala** son 1.000 satırı kopyalar; **Terminali sıfırla** çöken bir
  programın açık bıraktığı fare raporlamasını, özel tuş kiplerini ve alternatif ekranı
  kabuğu yeniden başlatmadan kapatır.
- Terminal içi arama: `Ctrl+Shift+F`.
- Kabuk dışında hâlâ çalışan bir işlemi olan sekmeyi kapatmak onay ister ve çalışan
  işlemleri listeler.
- **Komut satırı simgeleri:** Bilgisayarınızda bir Nerd Font yüklüyse (oh-my-posh,
  starship gibi prompt'lar için), terminaller onu varsayılan yazı tipinin önünde kullanır;
  Windows Terminal'de kullandığınız varsa önce o seçilir. Hangisinin kullanıldığı Ayarlar →
  Terminal'de yazar; kendi yazı tipinizi girerek değiştirebilirsiniz.
- **Resimler:** Terminale resim çizen programlar (sixel, örneğin
  `fastfetch --logo-type sixel`, ya da iTerm satır içi resimleri) çalışır. Windows'un kendi
  konsol katmanı resimleri sildiği için Kotilo, Windows Terminal'in kullandığı Microsoft
  konsol katmanını (ConPTY) yanında getirir. Bir terminal sorun çıkarırsa Ayarlar →
  Terminal'de **Paketle gelen konsol katmanını (ConPTY) kullan** seçeneğini kapatıp Kotilo'yu
  yeniden başlatın.
- **Renkler:** Terminaller varsayılan olarak uygulamanın temasını kullanır (bkz.
  [Temalar ve dil](#temalar-ve-dil)). Ayarlar → Terminal → **Renk şeması** ile onlara ayrı
  bir şema verebilirsiniz: listedeki temalardan biri, Campbell ya da Windows Terminal'dan
  aldığınız bir şema. **Windows Terminal'dan içe aktar…** Windows Terminal'in bildiği şemaları
  (kendi şemalarınızı ve One Half Dark gibi hazır gelenleri) listeler; istediklerinizi
  işaretleyin. Renkleri Kotilo'ya kopyalanır; Windows Terminal'in ayarları yalnızca okunur,
  hiç değiştirilmez. İçe aktarılan şemalar düğmenin üstünde **Kaldır** ile birlikte listelenir.
  Değişiklik açık sekmelere hemen yansır.

### Yan yana iki bölme

Terminal paneli iki sekmeyi yan yana gösterebilir; örneğin aynı anda çalışan iki ajan.
Bölmenin yolları:

- Bir sekmeye sağ tıklayıp **Sağa böl**'ü seçin: o sekme sağ yarıda açılır, etkin sekme
  solda kalır.
- Bir sekmeyi terminal alanının sağ yarısına sürükleyin (sürüklerken "Sağda açmak için
  buraya bırakın" alanı çıkar).
- Bir ajanın başlık şeridindeki bölme düğmesine tıklayın: o ajan solda kalır, yanındaki
  sekme (tek sekmeyse yeni bir terminal) sağda açılır.

Her yarının ince bir başlık satırı, ayrıca kendi başlık şeridi ve mesaj
kutusu vardır. Tek bölmeye dönmek için:

- bir yarının başlık satırındaki **×** o yarıyı kaldırır (sekmesi sekme olarak açık
  kalır);
- sekme menüsündeki **Bölmeyi kapat** sol yarıyı bırakır;
- başlık şeridindeki bölme düğmesi (artık **Bölmeyi kapat**) kendi yarısını kaldırır;
- yarılardan birinin sekmesini kapatmak da diğerini panelde tek başına bırakır.

Bölmek hiçbir terminali kapatmaz ya da çoğaltmaz. Bölme yeniden açılışta hatırlanır;
[Zaman akışı](#zaman-akışı) en son odaklanan yarıyı izler. Başlık şeridindeki bölme düğmesi yalnızca ajan
bölmelerinde vardır; düz kabuk sekmeleri sekme menüsüyle ya da sürükleyerek bölünür.

### Hızlı komutlar

Hızlı komutlar sık çalıştırdığınız kabuk komutları ve ajan istemleridir; bir kez kaydedilir,
tek tıkla başlatılır. Ayarlar → **Hızlı komutlar**'dan yönetin: **Ekle** türü (**Kabuk
komutu** ya da **Ajan istemi**), bir ad, komut ya da istem metnini ve nerede
kullanılabileceğini (**Tüm çalışma alanları** ya da tek bir çalışma alanı klasörü) sorar.
Her satırda **Düzenle** ve **Sil** vardır. Bir ajanın mesaj alanından kaydedilen istemler
(bkz. [Mesaj kutusu](#mesaj-kutusu)) aynı listedir, burada da görünürler.

Şuradan çalıştırın:

- terminal paneli başlığındaki **şimşek düğmesi**: önce komutlar, sonra istemler, en altta
  **Hızlı komutları yönet…**;
- [komut paleti](#komut-paleti-ve-hızlı-açma): komutlar için **Çalıştır: <ad>**, istemler
  için **İstem: <ad>**. Yalnızca etkin çalışma alanında kullanılabilenler listelenir.

Nereye gider:

- Bir **kabuk komutu**, geçerli terminalde düz bir kabuk çalışıyorsa oraya yazılır ve
  çalıştırılır (Enter). Geçerli sekmede bir ajan çalışıyorsa ya da sekme kapanmışsa komut
  yeni bir sekmede başlar; böylece hiçbir zaman ajanın girdisine düşmez. Komut tek satırdır.
- Bir **ajan istemi**, geçerli sekmedeki ajanın (yoksa çalışma alanında çalışan ilk ajanın)
  mesaj alanına konur. Hiçbir şey gönderilmez: okur, gerekirse düzenler ve siz gönderirsiniz.
  Çalışma alanında ajan çalışmıyorken istemler menüde soluk görünür.

Hızlı komutlar kayıtlı istemlerinizle birlikte uygulamanın `settings.json` dosyasında
durur; tanılama zip'lerinde yalnızca sayıları bulunur.

## Ajanlar

### Ajan durumları

Her ajan şu durumlardan birindedir. Durumlar yalnızca renkle değil, şekil ya da
hareketle de ayrılır; renge bakmadan da ayırt edilebilir:

| Durum | Renk | Anlamı |
|---|---|---|
| Çalışıyor | Amber, dönen | Etkin olarak çalışıyor |
| İzin bekliyor | Kırmızı-turuncu, nabız gibi atan | Bir aracı onaylamanızı ya da reddetmenizi bekliyor |
| Cevap bekliyor | Kırmızı-turuncu, nabız gibi atan | Turunu bitirdi ve size bir şey sordu |
| Bitti | Mavi | Bitirdi; henüz bakmadınız |
| Boşta | Yeşil | Bitirdi ve gördünüz |
| Hata | Kırmızı-turuncu, ⚠ ile | Tur bir hata ya da limitle bitti |

"Cevap bekliyor" ve "Hata" arka plan servisinden gelir; bu yüzden ajanın
entegrasyonu gerekir (aşağıya bakın).

**Bitti** durumu Kotilo dışında başlatılan oturumlarda da çalışır: arka plan servisi her
oturuma en son ne zaman baktığınızı, yeniden başlatmalardan sonra da hatırlar. Ajanın
sekmesini açtığınızda, [gelen kutusundaki](#gelen-kutusu) satırına tıkladığınızda ya da
ona yeni bir istem gönderdiğinizde iş görülmüş sayılır.

### Gelen kutusu

**Gelen kutusu** (sol sütunun üstü) her ajanı bir kez listeler: bütün çalışma
alanlarındaki Kotilo terminallerinde çalışanları ve başka yerde başlatılan oturumları.
Başlığın altındaki satır onları sayar; durum çubuğu aynı sayıları gösterir. Bölümler (en
uzun bekleyen üstte):

- **Sizi bekliyor**: izin ya da cevap bekleyen veya hatayla duran ajanlar. Bu bölüm
  kapatılamaz. İzni doğrudan satırda cevaplayın (bkz. [İzin kartı](#izin-kartı)); bulunduğunuz
  çalışma alanından ayrılmazsınız.
- **Çalışan**: çalışan araç ve hedefi.
- **Biten, görülmedi**: ajanın son yanıtından bir satır ve son turda yazdığı dosyaların
  adları (ikisi, gerisi "+n"). Ada tıklamak dosyayı açar, satır listede kalır;
  dosya adı bildirilmediyse çalıştırdığı komut sayısı (Codex dosyaları çoğu zaman komutla yazar).
  **İncele**, ajanı zaman akışı ve ilk değişen dosyanın farkıyla açar.
- **Boşta** olanlar tek satırın arkasında kapalı durur; **Göster** açar.

Bir satıra tıklamak o çalışma alanına ve terminal sekmesine geçer; biten iş görülmüş
sayılır. **Kotilo dışındaki** oturumun cevap düğmesi yoktur: onu kendi terminalinde
cevaplayın. Biten satırına tıklamak onu görüldü sayar. **Süz** kutusu proje, ajan, sekme adı,
dal ya da komutla arar. Önizleme satırı ekrandaki terminalden okunur; asla günlüğe yazılmaz
ya da saklanmaz.

Klavye: paletteki **Ajanlar: Gelen kutusuna git** odağı oraya taşır; `J` / `K` satırlar
arasında gezer, `Enter` odaktaki isteğe izin verir, `Esc` reddeder. `Ctrl+Shift+A` sizi
bekleyen sıradaki ajana geçer. Her terminal sekmesi ve çalışma alanı listesi buna uyan bir
durum noktası gösterir.

**Ajanlar nasıl izlenir:**
- Entegrasyonu kurulu bir ajan (bkz. [Desteklenen ajanlar](#desteklenen-ajanlar))
  prompt'ları, izin isteklerini ve bitişleri hook'ları üzerinden bildirir.
- Özel bir ajan Agent Integration Protocol ile bildirir (bkz.
  [Özel ajanlar](#özel-ajanlar)).
- İkisi de yoksa ajan, işlem adından (tanımındaki **Çalıştırılabilir dosya adları**)
  ve basit bir "çıktı varsa çalışıyor, ~3 sn sessizlik boşta" kuralıyla tanınır; o
  zaman yalnızca `Çalışıyor`/`Boşta` gösterir, tanımındaki bir ekran kuralı terminal
  ekranında bir soruyu tanımadıkça.

**Ajan başlatma:** Terminal panelindeki **Yeni ajan ▶** ve paletteki **Ajanlar: Yeni …**
kurulu her ajanı (programı `PATH`'te bulunan), ardından **Ayarlar → Ajanlar → Ajan
komutları**'ndaki, hiçbir ajanın karşılamadığı komutları listeler.

### Ajan başlığı ve çerçeve

Bir terminal sekmesinde ajan çalışırken terminalin üstünde bir başlık şeridi çıkar:
ajan ve proje, dal ve model, durum ve ne kadar sürdüğü, context penceresinin
doluluğu, oturumun token'ları (model fiyatı biliniyorsa tahmini maliyeti) ve ajanın en
çok dolmuş plan limiti. Tire, ajanın o değeri bildirmediği anlamına gelir. Terminal
renkli bir çerçeve de alır: çalışırken ince amber bir kenar, sizi beklerken daha
belirgin kırmızı-turuncu bir kenar ve parıltı. Başlık terminalden odağı
asla almaz; ajan izin beklerken durum etiketi [izin kartını](#izin-kartı) açar.

### İzin kartı

Bir ajan izin istediğinde **Ajanlar** panelindeki (sol sütunun altı) satırı **Bekleyen**
bölümüne geçer ve altında bir kart gösterir: komut, dosya ya da araç; istek riskli
görünüyorsa bir risk etiketi (dosya siliyor, veritabanına yazıyor, ağ erişimi, paket
kuruyor, uzak depoya gönderiyor) ve eşleşen [izleme kuralının](#izleme-kuralları) adı.
Bütün çalışma alanlarındaki ajanları oraya geçmeden buradan cevaplayabilirsiniz. Hiçbir
şey terminali örtmez; ajanın terminaldeki kendi sorusu da her zamanki gibi çalışır.

Sol sütun gizliyse ajanın başlığındaki **İzin bekliyor** etiketine tıklayın; aynı kart
orada açılır. `Esc` ya da dışarıya tıklamak kartı cevap göndermeden kapatır.

| Düğme | Gönderilen | Etkisi |
|---|---|---|
| **İzin ver** | ajanın kendi tuşu, örn. `1` (Claude Code, Codex) | Yalnızca bu isteğe izin verir |
| **Reddet** | örn. `Esc` | Reddeder; ajana bunun yerine ne yapması gerektiğini söyleyin |
| **Ayrıntılar** | hiçbir şey | Tam komutu, çalışma dizinini, izleme kuralını ve ajan sunuyorsa kendi "hep izin ver" seçeneğini gösterir |
| **Terminalde cevapla** | hiçbir şey | Terminale gider; tuşları doğrulanmamış ajanlarda ve ayrıntısız isteklerde çıkar |

Tuşlar her ajanın tanımından gelir; [Desteklenen ajanlar](#desteklenen-ajanlar)
tablosu bunları listeler. Cursor CLI'da kart, sorusu terminal ekranında tanındığında
komut ayrıntısı olmadan çıkar.

Düğmeler ajanın kendi tuşlarına onun terminalinde basar; sonuç, ajanın sorusunu
kendiniz cevaplamakla tamamen aynıdır. Kotilo Deck'i kullandığınızda da her istek bir kez
cevaplanır. Satır ardından cevabın ne olduğunu yazar:

- **gönderildi**: tuş terminale iletildi;
- **doğrulandı**: ajan devam etti ya da sorusu ekrandan kalktı;
- **ajan cevabı kabul etmedi**: aynı soru yaklaşık dört saniye sonra hâlâ ekrandadır;
  yanındaki düğme sizi terminale götürür.

Odak paneldeki kartın içindeyken `Enter` izin verir, `Esc` reddeder. Bir izleme kuralı
eşleştiyse `Enter` kapalıdır ve **İzin ver**'e tıklarsınız; risk etiketi tek başına tuşları
değiştirmez. Kart odağı yalnızca başka hiçbir yerde değilken alır, terminalden ya da bir
metin kutusundan asla almaz. Ajan size seçenekli bir soru sorduğunda satır bunu yazar ve
sizi terminale götürür.

### Mesaj kutusu

Her ajan terminalinin altında bir mesaj kutusu (composer) vardır. Terminale her zaman
doğrudan da yazabilirsiniz; mesaj kutusu uzun mesajlar, dosyalar, görseller, dikte ve
tekrar kullandığınız istemler içindir. Odağı kendiliğinden asla almaz ve terminale ait
tuşları yakalamaz.

- `Enter` gönderir, `Shift+Enter` yeni satır açar, `Esc` odağı terminale geri verir.
- **Dosyalar:** `@` ve bir dosya adının bir kısmını yazınca çalışma alanından öneriler
  gelir; `↑`/`↓` seçer, `Enter` ya da `Tab` çalışma alanına göre yolu ekler, `Esc`
  listeyi kapatır.
- **Görseller:** bir görsel yapıştırın (`Ctrl+V`, örneğin `Win+Shift+S`'den sonra).
  Çalışma alanındaki `.kotilo/attachments/` klasörüne PNG olarak kaydedilir (klasör
  gerekince oluşturulur), bir etiket olarak görünür ve mesajın sonuna `@<yol>` olarak
  eklenir. İlk seferde bir ipucu, görsellerin commit'lenmemesi için `.kotilo/`
  satırını `.gitignore`'a eklemenizi önerir; Kotilo `.gitignore`'u kendisi asla
  düzenlemez.
- **Mikrofon:** mesaja dikte etmek için mikrofona tıklayın, bitirmek için yeniden
  tıklayın; metin imlecin olduğu yere gelir, göndermeden önce düzenleyebilirsiniz.
  [Dikte](#dikte)'nin konuşma modelini ve ayarlarını kullanır, genel dikte kısayolu
  kapalıyken de çalışır. Hiçbir şey Windows ya da pano üzerinden yapıştırılmaz.
- **Kayıtlı istemler:** yer imi düğmesi kayıtlı istemlerinizi açar. **Mesajı istem
  olarak kaydet** o anki metni saklar (ilk satırı başlık olur); bir isteme tıklayınca
  imlecin olduğu yere eklenir, listeyi süzebilir ya da **×** ile silebilirsiniz. Liste bu
  çalışma alanında kullanılabilen istemleri gösterir; kabuk komutları ve klasöre bağlı
  kayıtlar [Hızlı komutlar](#hızlı-komutlar)'da yönetilir. Kayıtlı istemler sizin metninizdir ve uygulamanın `settings.json` dosyasında durur
  (bkz. [Veri konumları](#veri-konumları)); Kotilo'ın sakladığı tek istem metni
  budur, o da yalnızca siz kaydettiğiniz için. Tanılama zip'lerinde yalnızca sayıları
  bulunur.

**Gönderme nasıl çalışır:** mesaj ajanın terminaline tek bir yapıştırma olarak gider,
kısa bir an sonra da `Enter` gelir; tıpkı yapıştırıp `Enter`'a basmışsınız gibi.
"Bracketed paste" anlayan ajanlar (Claude Code, Codex ve diğer tam ekran TUI'ler) çok
satırlı bir mesajı tek parça alır; anlamayan bir programda çok satırlı mesaj önce
bilinen yapıştırma uyarısını gösterir (bkz. [Terminaller](#terminaller)).

### Ajan entegrasyonları

**Ayarlar → Ajanlar → Ajan entegrasyonları**'nı açın. Her ajanın bir kartı vardır:
avatarı, programının `PATH`'te olup olmadığı, durumu (kurulu değil, kurulu ve güncel,
güncelleme gerekiyor, ayar dosyası okunamıyor), ayar dosyasının yolu ve **Kur** /
**Onar** / **Kaldır** düğmeleri. Claude Code entegrasyonu ayrıca gelen kutusunun
**⋯** menüsünden, o panelin üstündeki uyarı şeridinden ve komut paletinden
kurulabilir. **Tanımları yeniden yükle**, bir özel ajanın dosyasını elle
düzenledikten sonra tüm ajan tanımlarını yeniden okur.

Kart, kurulu hook'ların neden sessiz kalabileceğini de söyleyebilir:
- *Ajan yeni hook'ları ancak siz onayladıktan sonra çalıştırır* (Codex): ajanı açıp
  Kotilo hook'larını onaylayın (Codex'te `/hooks` ekranında). Kotilo bunları
  sizin yerinize asla onaylamaz.
- *Hook'lar yalnızca Gemini'de güvendiğiniz klasörlerde çalışır*: Gemini CLI, kullanıcı
  düzeyindekiler dahil hook'ları yalnızca güvenilen klasörlerde çalıştırır.
- *Hook'lar ajanın kendi ayarlarında kapalı*: ajanın kendi anahtarı tüm hook'ları
  kapatıyor (Gemini `hooksConfig.enabled`, Qwen `disableAllHooks`, Droid
  `hooksDisabled`).

Her kayıt `%LOCALAPPDATA%\kotilo\hub\bin\kotilo-hook.exe` dosyasını çağırır. Her
ajan için kurulum:
- Bir şey yazmadan önce zaman damgalı bir yedek alır (`<dosya>.kotilo-backup-<zaman>`,
  asıl dosyanın yanında); yedeğin yolu kurulumdan sonra gösterilir.
- Dosyadaki diğer her şeyi korur: kendi ayarlarınızı, başka araçların aynı olaylar
  için eklediği hook'ları, ilgisiz anahtarları.
- Tekrar çalıştırılabilir: yeniden kurmak (ya da yeni bir Kotilo sürümünden sonra
  **Güncelle**) yalnızca Kotilo'ın kendi kayıtlarını değiştirir; **Kaldır** yalnızca
  Kotilo'ın kayıtlarını siler, gerisine dokunmaz.
- Okuyamadığı bir dosyaya dokunmayı reddeder (ve bunu bildirir); anlamadığı bir
  dosyayı asla yeniden yazmaz.

Hook yardımcısı her zaman sessizce çıkar ve hiçbir şey yazdırmaz; bu yüzden bir ajanı
bozamaz. Arka plan servisine bildirir; Kotilo dışında başlatılan oturumlar da
görünür (gelen kutusu bunları **Kotilo dışında** diye işaretler). Prompt
ve yanıt metni gönderilmeden önce silinir; yalnızca uzunluğu kalır.

### Desteklenen ajanlar

| Ajan | Entegrasyonun yazdığı yer | İzin kartı tuşları | Kullanım | Sınırlar |
|---|---|---|---|---|
| Claude Code | `~/.claude/settings.json` | `1` · `2` (hep) · `Esc` | Konuşma kayıtlarından | Plan limitleri status line yardımcısıyla: Ayarlar → Ajanlar → Claude Code → **Plan limitlerini göster (status line)** (yalnız Pro/Max) |
| Codex CLI | `~/.codex/hooks.json` | `1` · `2` (hep, sunulduğunda) · `Esc` | Oturum dosyalarından, plan limitleriyle | Hook'ları `/hooks`'ta onaylayın; "cevap bekliyor" sinyali yok |
| GitHub Copilot CLI | `~/.copilot/hooks/agenthub.json` (kendi dosyası) | `1` · `Esc` | Yalnızca düzgün bir `/exit`'ten sonra; maliyet yok (Copilot premium istek faturalar) | Plan limiti yok |
| Gemini CLI | `~/.gemini/settings.json` | `1` · `Esc` | Sohbet kayıtlarından | Hook'lar yalnızca güvenilen klasörlerde çalışır; bir retten sonra kart sonraki prompt'a kadar kalır |
| Qwen Code | `~/.qwen/settings.json` | `1` · `2` (hep) · `Esc` | Sohbet kayıtlarından | — |
| Factory Droid | `~/.factory/hooks.json` (ya da `settings.json`'daki `hooks`) | henüz yok — terminalde cevaplayın | Oturum ayarlarından | Değişiklik bir sonraki oturumda geçerli olur |
| OpenCode (v2) | `~/.config/opencode/plugins/` içinde bir eklenti | `Enter` · `Esc` | Veritabanından | Henüz bir terminal sekmesine bağlanmıyor; kurulumdan sonra OpenCode'u yeniden başlatın |
| Cursor CLI | `~/.cursor/hooks.json` | `y` · `Esc` | Veri yok | İzin soruları ekranda tanınır, ayrıntısız |

Gemini CLI, Qwen Code, Factory Droid ve Cursor CLI belgelerine göre yapıldı ve henüz
gerçek bir kurulumda denenmedi. Bir ajan tuşlarını değiştirdiyse **Terminalde
cevapla**'yı kullanın.

### Özel ajanlar

Başka herhangi bir ajan CLI'ı kod yazmadan eklenebilir. **Ayarlar → Ajanlar**'da
**Özel ajan ekle**'yi seçin; sihirbaz şunları sorar:

1. **Ad**: bir kimlik (küçük harf, rakam ve `-`; yerleşik bir ajanın kimliği olamaz),
   görünen ad, avatar harfi ve rengi.
2. **Başlatma**: **Yeni ajan**'ın çalıştırdığı komut, argümanları ve ajanı terminalde
   tanıyan, kurulu olup olmadığını söyleyen çalıştırılabilir dosya adları.
3. **İzin tuşları** (isteğe bağlı): kartın **İzin ver**, **Her zaman izin ver**
   ve **Reddet** için gönderdiği tuşlar. Tuş yazımı: bir karakter (`y`, `1`), adlı bir
   tuş (`Enter`, `Esc`, `Tab`, `Space`, `Up`, `Down`, `Left`, `Right`),
   `Ctrl+<harf>` ya da boşlukla ayrılmış birkaçı (`Down Enter`). Tuş yoksa kart
   yalnızca **Terminalde cevapla**'yı sunar.
4. **Ekran kuralları** (isteğe bağlı): ajan ekranının son satırları üzerindeki bir
   düzenli ifade, eşleştiği sürece bir durum belirler — *izin bekliyor*, *cevap
   bekliyor*, *çalışıyor* ya da *bitti* — ajanın kendisinin bildirmediği sorular için.
   Yeni çıktı gelince ya da siz yazınca bitebilir. Lookaround ve geri başvuru
   desteklenmez.
5. **Bağlantı**: ajanın (ya da bir sarmalayıcı betiğin) durumunu bildirmek için
   çalıştırdığı komutlar.

Tanım `%APPDATA%\kotilo\adapters\<id>\adapter.json` olarak kaydedilir; kartındaki
**Düzenle** ve **Sil** onu değiştirir ya da kaldırır. Hatalı bir tanım (örneğin elle
düzenlenmiş bir dosya) hatasıyla listelenir ve düzeltilene kadar yok sayılır.

**Agent Integration Protocol.** Özel bir ajan, Kotilo ile gelen hook aracıyla
(`%LOCALAPPDATA%\kotilo\hub\bin\kotilo-hook.exe`) bildirir:

```
kotilo-hook --agent <id> --event <olay> [--session <id>] [--json <payload>]
```

| Olay | Anlamı |
|---|---|
| `session-start` | Bir oturum başladı (payload'daki `cwd` projeyi belirler) |
| `working` | Ajan bir tur üzerinde çalışıyor |
| `waiting-permission` | İzin gerekiyor (`tool`, `command` ya da `path`; izin kartı bunları gösterir) |
| `waiting-input` | Cevabınızı bekliyor |
| `done` | Tur bitti |
| `error` | Tur başarısız oldu (`kind`: `usageLimit`, `rateLimit`, `overloaded`, `auth`, `api`) |
| `session-end` | Oturum bitti |
| `usage` | Token sayıları (`model`, `inputTokens`, `outputTokens`, isteğe bağlı `cachedTokens`, `costUsd`) |

Bir Kotilo terminalinin içinde araç olayları o sekmeye bağlar. Hiçbir şey
yazdırmaz ve her zaman başarılı çıkar, bu yüzden ajanı bozamaz; arka plan servisi
kapalıysa olayı saklar ve sonra teslim eder. Prompt, cevap ve soru metni asla
saklanmaz. Bir program aynı olayları doğrudan arka plan servisine de gönderebilir
(veri klasöründeki `port.json`'daki port ve token ile `POST /v1/events`; ikisi de her
açılışta değişir).

### Program durumu ve yardımcı ajanlar

**Program durumu.** Herhangi bir program, adaptör olmadan da sekmesinde durum
gösterebilir: bir OSC 7501 kaçış dizisi yazması yeter, örneğin
`printf '\e]7501;state=working:app=gece-yedegi\a'`. Durumlar: `working`, `blocked`
(sizi bekliyor; bildirim gelir), `done`, `idle`, `error`; boş `state=` durumu temizler.
Program bitince (örneğin çöken bir betik) çalışıyor ve bekliyor durumları boşta olur.
`app`, ajan listesinde görünen addır. Sekmede Claude Code ya da Kotilo hook'u olan
başka bir ajan çalışırken bu diziler yok sayılır. Ayarlar → Terminal → "Programların durumunu bildirmesine
izin ver" ile kapatılır. Ayrıntılar: `docs/agent-protocol.md` §8.

**Yardımcı ajanlar.** Bir ajan, her Kotilo terminalinin PATH'inde bulunan
`kotilo-cli` ile başka ajanları yardımcı olarak başlatabilir. Ajanınıza örneğin şunu
söyleyin: "`kotilo-cli help` çalıştır, sonra diff'imi incelemesi için bir Codex
yardımcısı başlat ve sonucu bana bildirsin." Yardımcı, ana ajanın hemen sağında yeni
bir sekmede ("└" işareti ve adıyla) odağı çalmadan açılır ve ajan listesinde ana
ajanın altında görünür; istediğiniz an izleyebilir ya da devralabilirsiniz.

| Komut | Ne yapar |
|---|---|
| `kotilo-cli run <ajan> [--name A] [--task METİN]` | Kotilo'da tanımlı bir ajanı (`codex`, `gemini`, `claude-code`, …) normal başlatma komutuyla açar; başka bir şey başlatılamaz |
| `kotilo-cli send <ad\|parent> <metin>` | Metni yardımcıya (yardımcıdaysanız ana ajana) yazar ve Enter'a basar; hedef sizi bekliyorsa reddedilir |
| `kotilo-cli wait <ad>` | Yardımcı gönderilen işi bitirene (çıkış 0), sizi bekleyene (2) ya da kapanana (3) kadar bekler; süre dolunca 124 |
| `kotilo-cli read <ad> [--lines N]` | Yardımcının terminalinin sonunu yazdırır |
| `kotilo-cli ls` | Yardımcılarınızı ve durumlarını listeler |

Bir ajan yalnız kendi başlattığı yardımcılara ve kendi ana ajanına ulaşabilir.
Yardımcı sekmeler yeniden açılışta geri gelmez; ana ajan kapanınca normal sekmeye
döner. Kotilo gönderilen ve okunan metni saklamaz. Komut Ayarlar → Ajanlar → "Ajanların
yardımcı ajan başlatmasına izin ver" ile kapatılır.

### Bildirimler

Arka plan servisi çalışırken ne zaman bildirim gösterileceğine o karar verir;
**Ayarlar → Bildirimler**'deki kuralları (izin gerektiğinde, cevabınız beklendiğinde,
iş bittiğinde, ajan sessiz kaldığında, hatırlatmalar, hatalar ve limitler, tamamlanan
todo maddeleri, context dolmak üzereyken), sessiz saatleri ve **Rahatsız etme**'yi
kullanır. Uygulama Windows bildirimini gösterir ve görev çubuğu simgesini yakıp
söndürür. O ajanın terminali odaktaki pencerede görünüyorsa bildirim gösterilmez.
**Ayarlar → Ajanlar → Bildirimler** tüm ajan bildirimlerini kapatır.

- **Biten iş hatırlatması:** **Bakmadığım biten işleri hatırlat** açıksa (Ayarlar →
  Bildirimler, varsayılan kapalı), biten bir tura belirlenen süre (varsayılan 30 dakika)
  boyunca bakmadığınızda bir bildirim daha gelir: "<proje>: Bakmadığın bitmiş iş var". Her
  tur için yalnızca bir kez gelir, yeniden başlatmadan sonra da tekrarlanmaz.
- **Döndüğünüzde özet:** Fare ve klavyeye en az 10 dakika dokunmadıktan sonra bilgisayara
  döndüğünüzde, olanları tek bir bildirim özetler; örneğin "Sen yokken: 2 iş bitti, 1 iş seni
  bekliyor". Yalnızca bekleyen bir şey varsa gelir; Rahatsız etme ya da sessiz saatlerde
  gelmez. Siz yokken gelen tek tek bildirimler yine de gösterilir. Ayarlar → Ajanlar'daki
  **Döndüğümde özet göster** ile kapatabilir ya da süreyi (1–240 dakika) değiştirebilirsiniz.
- **Görev çubuğu rozeti:** Kotilo'nun görev çubuğu düğmesi, henüz bakmadığınız biten işlerle
  sizi bekleyen ajanların (izin, cevap ya da hata) toplamını gösterir; her ajan bir kez
  sayılır. Bekleyen bir şey varken turuncu, yalnızca biten iş varken mavidir; sayı sıfıra
  inince kaybolur.

Arka plan servisi çalışmıyorsa uygulama kendi kuralına döner: pencere odakta değilken
bir ajan `İzin bekliyor` ya da `Bitti` durumuna geçince bildirim gösterir. Bildirime
tıklamak panele götürmez (Windows bildirimleri burada bunu desteklemiyor); bunun
yerine `Ctrl+Shift+A`'yı kullanın.

### İzleme kuralları

İzleme kuralları riskli araç çağrılarını işaretler: bir `.env` dosyasını okumak,
`git push --force`, mutlak bir yolda `rm -rf` gibi. Hiçbir şeyi **engellemez**: kararı
ajanın kendi izin sistemi verir, hook çağrıyı her zaman geçirir; böylece Kotilo kapalı
ya da yanlış ayarlı olsa bile ajan durmaz. Eşleşme üç yerde görünür:

- **İzin kartı:** kart o çağrı içinse risk etiketinin üstünde "Kural: <ad>" etiketi; böyle
  bir isteğe `Enter` izin vermez, tıklama verir.
- **Zaman çizelgesi:** araç satırında küçük bir uyarı işareti; üzerine gelince kural adı.
- **Bildirim:** çağrı sana sormadan çalıştıysa "<kural> · <araç>". İzin isteyen çağrı
  ikinci bir bildirim üretmez; kural adı izin bildirimine eklenir. Aynı kural ve oturum
  için 5 dakikada en fazla bir bildirim gelir; sessiz saatler ve Rahatsız etme geçerlidir.
  Komutun kendisi bildirimde yer almaz.

Kurallar her araç çağrısında denetlenir; izin listenin veya "her şeye izin ver" kipinin
sormadan geçirdikleri de dahil. Claude Code, Codex, Gemini, Droid, Qwen ve OpenCode
çağrıyı çalışmadan önce bildirir, uyarı çağrı başlarken gelir. Cursor ve GitHub Copilot
yalnızca sonra bildirir; onlarda uyarı iş olduktan sonra gelir.

**Ayarlar → Bildirimler → İzleme kuralları** özelliği kapatır; her hazır kuralı (gizli
dosyalar, zorla push, git değişikliklerini silme, geniş silme, veritabanı tablosu silme,
indirileni kabuğa verme) ve bildirimini ayrı ayrı açıp kapatır; kendi kurallarını
eklemeni sağlar: ad, araç adları, komut deseni (düzenli ifade) ve yol desenleri (glob);
doldurduğun alanların hepsi tutmalıdır. **Bir komutu dene** örnek bir komutun hangi
kurallara takılacağını gösterir.

Bir proje kendi kurallarını `.kotilo/watch.json` dosyasında getirebilir. Bu kurallar
ancak aynı bölümde o proje için **Bu projenin kurallarını kullan** anahtarını açtıktan
sonra uygulanır; böylece klonladığın bir depo kendiliğinden bildirim gönderemez. Proje
kuralları yalnızca uyarı ekler, seninkileri kapatamaz. Sınırlar: 64 KB, 50 kural.

```json
{
  "rules": [
    { "id": "prod-db", "name": "Canlı veritabanı",
      "command": "psql\\s+.*prod\\.example\\.com", "notify": true },
    { "id": "migrations", "name": "Migration dosyaları", "paths": ["db/migrations/**"] }
  ]
}
```

Eşleşmeyle ilgili hiçbir şey diske yazılmaz; logda yalnızca kural kimliği geçer.

### Kotilo Deck

[Kotilo Deck](https://github.com/kotilo-dev/kotilo-deck) ayrı bir ikinci ekran pano
uygulamasıdır. Aynı bilgisayarda çalışıyorsa Kotilo ona kendiliğinden, hiçbir ayar
gerektirmeden bağlanır: Deck'teki Agent Status bileşeni ajanlarınızı, sizi bekleyen izin
isteklerini ve bugünkü token ile maliyeti gösterir; onaylamayı ya da reddetmeyi Deck'ten
yapabilirsiniz. Deck'teki karar izin kartıyla tam olarak aynı yoldan geçer: ajanın kendi
"izin ver" ya da "reddet" tuşunu o terminale gönderir ve ajanın satırı sonucu gösterir.
Kartın yalnızca terminalde cevaplanabilen istekleri (sorular, tuşları doğrulanmamış
ajanlar) Deck'te düğmesiz, bekliyor olarak görünür. Başka terminallerdeki ajanlar yalnızca
durumlarını gösterir.

- **Pomodoro:** Deck'te bir sayaç çalışırken durum çubuğu evresini ve kalan süreyi gösterir.
- **Open Kotilo desktop:** Deck'teki bu düğme `kotilo://open` bağlantısını açar ve bu pencereyi
  öne getirir.
- **Gizlilik:** Bağlantı bu bilgisayarın dışına çıkmaz (`127.0.0.1`). İki uygulama da
  `~/.kotilo/companion.token` içindeki anahtarı göndermeden bildiğini kanıtlar; böylece başka
  bir program kendini Deck gibi gösteremez. Kotilo, Kotilo Deck 1.0.1 ya da üstünü gerektirir.
- **Ayarlar → Modüller → Kotilo Deck ve Pomodoro** bağlantıyı açar ya da kapatır (yeni kurulumda
  kapalıdır); bağlantı durumu Ayarlar → Ajanlar'da görünür. Deck yoksa hiçbir şey değişmez ve hata olarak bildirilmez.

## Zaman akışı

Çalışma alanı ekranının sağ kenarındaki Zaman akışı şeridi, odaktaki terminaldeki
ajanın ne yaptığını gösterir. Etkin sekmeyi izler ([bölünmüşken](#yan-yana-iki-bölme)
en son odaklanan yarıyı); o sekmede ajan oturumu yoksa çalışma alanı klasörünün en son
etkin oturumunu gösterir. Üstündeki ok düğmesiyle ya da komut paletindeki **Görünüm:
Zaman Akışını Aç/Kapat** ile gizleyip gösterin (henüz klavye kısayolu yok); sol
kenarını sürükleyerek genişliğini değiştirin. Görünürlük ve genişlik hatırlanır.

- **Plan:** ajanın güncel yapılacaklar listesi ve ilerlemesi (örneğin `3 / 5`);
  Claude Code'un TodoWrite aracıyla tuttuğu liste.
- **Etkinlik:** ajanın araç çağrıları, en yenisi üstte: türüne göre bir harf simgesi
  (okuma, düzenleme, yazma, komut, arama, alt görev), dosya (projeye göre yol) ya da
  komut, çalışıyor / bitti / başarısız / reddedildi durumu ve süresi. **Yeni istem**
  çizgisi her prompt'unuzun başladığı yeri gösterir.
- **Değişen dosyalar:** çalışma alanının `HEAD`'e göre commit edilmemiş git
  değişiklikleri (değişti, eklendi, silindi, yeniden adlandırıldı, izlenmiyor) ve
  `+eklenen −silinen` satır sayıları. Ajanın düzenlediği ya da yazdığı dosyalar önce
  gelir; başka yolla, ajanın kabuk komutlarıyla da yapılan değişiklikler **Diğer
  değişiklikler** altındadır. Liste diskteki dosya değişikliklerinden sonra ve yenile
  düğmesiyle tazelenir; uygulama dışında yapılan bir commit ya da checkout bir sonraki
  dosya değişikliğinde ya da elle yenileyince görünür.

Değişen bir dosyaya tıklamak görüntüleyicide bir **fark sekmesi** açar,
`<ad> (fark)`: solda `HEAD`, sağda çalışma kopyanız, salt okunur. İkili dosyalarda ve
2 MB'tan büyük `HEAD` sürümlerinde fark yerine bir not çıkar. Fark sekmeleri yeniden
açılışta geri gelmez.

**İnceleme notları:** bir fark sekmesinde çalışma kopyasının bir satırının üzerine gelip
kenardaki **+** işaretine tıklayın (ya da satırları seçip **C**'ye basın veya sağ tık →
**İnceleme notu ekle**), ajanın neyi değiştirmesi gerektiğini yazıp Enter'a basın. Notlar
satırlarının altında durur ve dosya değişince onları izler; satırları kalmayan bir not
**Satırlar değişti** olarak işaretlenir. **Çözüldü** notu katlar, **Yeniden aç** geri
getirir. Fark başlığındaki **N notu gönder…** çalışma alanının terminallerinde çalışan
ajanları listeler ve çalışma alanının tüm açık notlarını (bütün dosyalar) dosya, satır ve
kodla birlikte tek bir istem olarak o ajanın mesaj alanına koyar; okuyup siz gönderirsiniz.
Hâlâ açık olan notlar bir sonraki sefer yine gider. Değişen dosyalar listesi her dosyanın
açık notlarını gösterir. Notlar yalnızca bellekte tutulur, yeniden açılışta kaybolur.

Etkinlik ve plan ajanın hook'larından gelir ve yalnızca arka plan servisinin
belleğinde yaşar: oturum başına son 200 araç çağrısı tutulur, oturum bittikten 10
dakika sonra silinir ve arka plan servisi yeniden başlarsa kaybolur. Dosya içerikleri
ve araç çıktıları bunun parçası değildir. Araçları yalnızca bittikten sonra bildiren
ajanlar (Copilot CLI, Cursor CLI) yalnızca bitmiş kayıtlar gösterir. Değişen dosyalar
çalışma alanında salt okunur `git` çalıştırılarak bulunur; bu yüzden `git`'in `PATH`'te
olması gerekir.

## Genel bakış

Genel bakış ekranı (`Alt+2`, ayrıca `Alt+3`) sayıları bir bakışta gösterir: bir özet satırı
(ajanlar; kaçı sizi bekliyor, çalışıyor ya da bitti), kalan süresi, harcama hızı ve
tahminiyle etkin 5 saatlik blok, bugün ve bu hafta, plan limitleri, canlı oturumlar ve todo
dosyalarından proje ilerlemesi.

Maliyetler fiyat tablosundan (Ayarlar → Kullanım ve maliyet) yapılan yerel
tahminlerdir, resmî rakamlar değildir. Limitler ajanın kendi son bildirimidir ve yerel
tahmin olarak gösterilir.

### Canlı oturumlar

[Gelen kutusundaki](#gelen-kutusu) her ajan bir kartta; sizi bekleyenler önce gelir. Burası
eskiden Görev kontrol ekranıydı. Süzgeç **Tümü**, **Sizi bekliyor**, **Çalışıyor** ya da
**Bitti** gösterir; **Tümünü görüldü say** (bakılmamış iş varken görünür) bütün Bitti'leri tek
seferde temizler.

Her kart projeyi, ajanı ve çalışma alanını, durumu ve ne kadar sürdüğünü, bir de önizleme
gösterir: o ajanın terminalinin boş olmayan son beş satırı; ekran açıkken ve pencere
görünürken yaklaşık saniyede bir tazelenir. Önizleme ekrandaki terminalden okunur; asla
günlüğe yazılmaz ya da saklanmaz. Bekleyen kart, gelen kutusundaki İzin ver / Reddet
düğmelerini taşır. **Aç** ajanın sekmesine götürür.

Kotilo dışında başlatılan oturumların önizlemesi ve cevap düğmesi yoktur; kartları arka plan
servisinin bildiklerini gösterir (bekleyen bir izin, ajanın son bildirimi ya da çalışan aracı).

## Worktree'ler

Worktree'ler, birden çok ajanın aynı repoda birbirinin dosyalarına dokunmadan çalışmasını
sağlar. Her ajan kendi git worktree'sini alır – reponun kendi dalında ikinci bir kopyası –
ve karşılaştırma, birleştirme ve temizliği Kotilo'dan yaparsınız. Her ajanla çalışır.

**Başlatmak için:** workspace'in sağ tık menüsünde, terminalin **Yeni ajan** menüsünde, komut
paletinde ya da sol sütundaki **Worktrees** sekmesinde **Worktree'de yeni ajan…**. Bir ad
verip ajanı seçin. Kotilo, ana kopyanın güncel commit'inden başlayarak `kotilo/<ad>` dalında
`.kotilo/worktrees/<ad>` klasörünü oluşturur (önek Ayarlar → Terminal'de) ve orada ajanı
çalıştıran bir terminal sekmesi açar. Sekme, ajan başlığı ve Genel bakış'taki oturum kartı dalı rozet
olarak gösterir. Kotilo `.kotilo/` klasörünü reponun kendi `info/exclude` dosyasıyla git'ten
gizler, yalnızca `.kotilo/docs.toml` hariç ([Doküman denetimi](#doküman-denetimi)); `.gitignore` dosyanız değişmez. Worktree dosyaları dosya ağacında ve hızlı açmada
görünmez.

Worktree'ler için workspace'in reponun en üst klasörü olması ve en az bir commit gerekir.

**Worktrees sekmesi** (sol sütun, Alanlar ve Dosyalar'ın yanında): her worktree için bir satır;
dal, içinde çalışan ajanlar, commit edilmemiş dosyalar, ana dalın önünde/gerisinde olan
commit'ler ve değişen satırlar. Workspace içinde başka araçların oluşturduğu worktree'ler
(örneğin `.claude/worktrees/`) yalnızca terminal ve karşılaştırma için listelenir.

- **Karşılaştır**, worktree'nin değişikliklerini (commit'ler ve commit edilmemiş işler) ana
  daldan ayrıldığı noktaya göre listeler; her dosya diff görünümünde açılır, inceleme notları
  her zamanki gibi çalışır.
- **Birleştir**, dalı ana kopyada kendi ana dalına alır: birleştirme commit'i ya da tek bir
  squash commit'i olarak. Hiçbir şey push edilmez. Ana kopyada ya da worktree'de commit
  edilmemiş değişiklik varken reddeder (önce ajandan commit etmesini isteyin). Çakışma olursa
  birleştirme geri alınır ve dosyalar listelenir; bunları bir terminalde çözün (örneğin ana
  dalı worktree'ye birleştirerek) ve tekrar deneyin.
- **Kaldır**, worktree'nin terminal sekmelerini kapatır, sonra klasörü ve isterseniz dalı
  siler. Commit edilmemiş değişikliği ya da birleştirilmemiş commit'i olan worktree için ek
  onay istenir.

Worktree ajanlarının oturumları Kullanım, Oturumlar ve Projeler'de ana projeye sayılır;
Oturumlar'dan sürdürülen bir oturum terminali kendi worktree'sinde açar.

## Doküman denetimi

Doküman denetimi, artık koda uymayan dokümanları bulur: bir dokümanın andığı ama artık var
olmayan yolları ve son güncellemeden ya da gözden geçirmeden sonra kodu değişmiş dokümanları.
Ajan talimat dosyaları (`CLAUDE.md`, `AGENTS.md`, …) en üstte listelenir, çünkü oradaki yanlış
bir yol her ajanı yanıltır.

**Açmak için:** workspace'in sağ tık menüsünde **Dokümanları denetle** ya da komut paletinde
**Dokümanlar: Denetle**. Dokümanlar sekmesi görüntüleyicide açılır ve dosyalar değiştikçe
kendiliğinden yeniden denetler. Bulgusu olan doküman dosyaları dosya ağacında bir nokta alır:
eksik yol için kırmızı, eskimiş için sarı (noktaları Ayarlar → Dosyalar'dan, doküman
denetiminin tamamını Ayarlar → [Modüller](#modüller)'den kapatabilirsiniz).

**Neler bağlantı sayılır:** göreli bir Markdown linki (`[api](../hub/Api.cs)`), ilk satırında
`file=` olan bir kod bloğu (```` ```ts file=src/api.ts ````), satır içi koddaki bir yol
(`` `src/api.ts` ``, yalnızca var olup olmadığına bakılır) ve `.kotilo/docs.toml` içinde bir
dokümanın `covers` listesi. Başka Markdown dosyalarına giden linkler ve git'in yok saydığı
yollar sayılmaz.

```toml
# .kotilo/docs.toml – bu dosyayı commit edin, takımınız ve CI aynı sonucu görsün
[[doc]]
path = "docs/api.md"
covers = ["src/api/**", "schema/api.json"]   # glob'lar, repo köküne göre
reviewed = "3f2c1ab…"                        # "Gözden geçirildi say" yazar
```

Kapsanan bir dosya, dokümanın başlangıç noktasından sonraki bir commit'te değiştiyse doküman
**eskimiştir**. Başlangıç noktası **Gözden geçirildi say** ile kaydedilen commit'tir; yoksa
dokümanı değiştiren son commit. Commit edilmemiş değişiklikler sayılmaz. Her eskimiş doküman
nedenini gösterir: commit'ler ve değişen dosyalar (bir dosyaya tıklayınca başlangıç
noktasından bu yana diff'i açılır).

- **Dokümanı aç** dokümanı açar; eksik bir yola tıklamak dokümanı o satırda açar.
- **Gözden geçirildi say**, güncel commit'i dokümanın `reviewed` değeri olarak
  `.kotilo/docs.toml` içine yazar (dosya gerekirse oluşturulur, yorumlar korunur). Bu
  değişikliği diğerleri gibi commit edin.
- **Ajanla güncelle…**, workspace'te çalışan ajanlardan birinin composer'ına eksik yolları ve
  eskime nedenini içeren bir istem yazar. Siz göndermeden hiçbir şey gitmez; ajanın
  değişiklikleri zaman akışında görünür.

**Komut satırında ve CI'da:** Kotilo, uygulamanın yanına `kotilo-docs` kurar (Windows:
`%LOCALAPPDATA%\kotilo\kotilo-docs.exe`); her sürümde ayrıca platform başına bağımsız bir kopya
bulunur. Bir repoda `kotilo-docs check` çalıştırın: her bulgu için bir satır yazar
(`docs/api.md:12: missing src/old.ts (link)`) ve bir şey bulursa 1, bulmazsa 0, hata olursa 2
ile çıkar. `--json` raporun tamamını yazar, `--missing-only` / `--stale-only` daraltır,
`kotilo-docs reviewed <doküman>` ise **Gözden geçirildi say** ile aynı işi yapar.

## Kullanım

Son 30 günün günlük kullanımı token ya da maliyet olarak, ajana göre süzülebilir; son
7 günün 5 saatlik blokları; ve son 30 günün projeye, modele ya da ajana göre dağılımı.
Fiyatı olmayan bir model (örneğin Codex modelleri) "—" gösterir; maliyetini tahmin
etmek için onu `pricing.json`'a ekleyin.

**Gün | Hafta** grafiği son 12 haftaya çevirir (pazartesiden pazara; içinde
bulunulan hafta yarımdır). Yanındaki değişim, bu haftanın şimdiye kadarki kısmını
geçen haftanın aynı günleriyle karşılaştırır.

**Tepsi.** Tepsi simgesi her zaman görünür. İpucu ve menüsü bugünkü token ve
maliyeti, aktif 5 saatlik bloğu ve kalan süresini, plan limitlerinizi ve izin ya da
yanıt bekleyen ajanları gösterir; birine tıklayınca o ajan açılır. İpucu yalnızca en
yüksek limiti gösterir (Windows ipuçlarını 127 karakterde keser; Linux tepsilerinde
ipucu yoktur, menü aynısını gösterir). Pencereyi kapatmak, Ayarlar → Hakkında ve tanılama →
"Pencere kapatılınca sistem tepsisinde çalışmaya devam et" açık değilse uygulamadan
çıkar.

## Ajan bağlamı

Ajan bağlamı, bir ajanın siz bir şey yazmadan önce workspace'te neleri aldığını gösterir:
talimat dosyaları (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, …), kural dosyaları, beceriler ve
MCP sunucuları, kabaca bir token tahminiyle. Yalnızca okur; hiçbir şeyi değiştirmez.

**Açmak için:** workspace'in sağ tık menüsünde **Ajan bağlamı…**, komut paletinde **Ajan:
Bağlamı göster** ya da bir ajan panelinin **Ajan bağlamı** düğmesi (o ajanla açılır). Üstten
başka bir ajan seçebilirsiniz; varsayılan olarak workspace'te çalışan ajan gösterilir.

- **Her zaman yüklü** dosyalar her oturumun başında gösterilen sırayla okunur; `@` ile içe
  aktarılan dosyalar onları aktaran dosyanın altında listelenir. **Gerektiğinde** okunan
  dosyalar (örneğin bir alt klasördeki `CLAUDE.md`) ajan o klasörde çalışınca okunur.
- **Beceriler** yalnızca ad ve açıklamalarıyla sayılır; ajan bir beceriyi kullanana kadar
  yalnızca bunları yükler.
- **MCP sunucuları** taşıma türünü, çalıştırılan programın adını ya da sunucunun adresini
  (yalnız host) ve kaç gizli değerin saklandığını gösterir. Gizli değerler (`env`,
  `headers`, …), argümanlar ve URL yolları yapılandırma dosyasından hiç çıkmaz; yalnızca
  anahtar adları görünür. İki yerde tanımlı bir sunucu, kazanan tanım tarafından gölgelenmiş
  olarak işaretlenir. `~/.claude.json`'dan yalnızca MCP sunucu listeleri okunur.
- Bir dosyaya tıklayınca açılır; workspace dışındaki bir dosya (örneğin
  `~/.claude/CLAUDE.md`) sekmede salt okunur önizleme olarak açılır.
- Token sayıları karakter ÷ 4'tür: 20 000 token'lık bir `AGENTS.md`'yi fark etmeye yeter,
  kesin sayı değildir. MCP araç tanımları sayılmaz. Codex talimatları 32 KiB'den sonra
  okumayı bırakır; bu sınırı aşan dosyalar **sınır aşıldı** olarak işaretlenir.

Bir ajanın hangi dosyaları okuduğu adaptörünün (`adapter.json`) `context` bölümünden gelir;
bu bölümü olmayan bir kullanıcı adaptörü "bağlam verisi yok" gösterir.

## Raporlar

- **Günlük özet**: günün rakamları (etkin süre, oturumlar, token, maliyet, bekleme).
  Kotilo günün yazılı özetini henüz çıkarmıyor.
- **Beklemeler**: son 7 günde ajanları ne kadar beklettiğiniz: toplamlar, ortalama ve
  ortanca, izin ve cevap beklemeleri, günün saatine ve projeye göre, en uzun
  beklemeler.
- **Maliyet**: müşteriye, projeye, ajana ya da modele göre gruplanan bir tarih
  aralığı; **CSV'ye aktar** ve **Excel'e aktar** düğmeleriyle. Müşteri etiketleri
  Projeler ekranında verilir.

## Projeler

Projeler ajan etkinliğinden bulunur; **Proje klasörü ekle…** henüz etkinliği olmayan
bir klasörü izlemeye alır. Her proje todo ilerlemesini (Ayarlar → Projeler'deki todo
dosyası desenine uyan dosyalardan), sıradaki açık maddeyi, son etkinliği ve git
durumunu (dal, değişen dosyalar, ileride/geride) gösterir. Bir proje seçince todo
dosyaları listelenir; **Aç** dosyayı görüntüleyicide açar, açık bir maddeye tıklamak
onu kendi satırında açar (ikisi de yalnızca proje çalışma alanlarınızdan biriyse).
**Proje ayrıntıları** altında görünen ad, müşteri (maliyet raporlarında kullanılır)
verebilir ve projeyi gizleyebilirsiniz.

## Görevler

Proje todo dosyalarından ayrı, kişisel notlar ve yapılacaklar. **Hızlı ekle**'ye yazıp
Enter'a basın; ilk satır başlık, gerisi ayrıntıdır. Görevlerin bitiş tarihi ve saati,
önceliği ve projesi olabilir. Açık, tamamlanan ya da tümüne göre süzün; metinde ya da
projede arayın. Gecikmiş ve bugünkü görevler işaretlenir.

## Oturumlar

Arka plan servisinin son 7, 30 ya da 90 günde gördüğü her ajan oturumu, en yenisi üstte:
ajan, model, proje klasörü, en son ne zaman etkin olduğu, token'lar, tahmini maliyet ve ne
kadar sürdüğü. Arama projede, klasörde, modelde, ajanda ve oturum kimliğinde eşleşir;
**Bu çalışma alanı** klasörü etkin çalışma alanında olan oturumları bırakır; projeye,
ajana göre ya da hiç gruplamadan listeleyin.

**Devam et**, oturumun klasöründe yeni bir terminal sekmesi açar ve ajanın kendi devam
komutunu çalıştırır; örneğin `claude --resume <id>`, `codex resume <id>`,
`gemini --resume <id>`, `copilot --resume <id>`, `cursor-agent --resume <id>`,
`droid --resume <id>`, `qwen --resume <id>` ya da `opencode --session <id>`; düğmenin ipucu
tam komutu gösterir. Klasör henüz bir çalışma alanında değilse çalışma alanı olarak eklenir.
Hâlâ çalışan bir oturum bunun yerine durumunu gösterir: Kotilo'nun terminallerinden birinde
çalışıyorsa **Git** ona atlar; başka bir terminalde çalışan bir oturuma o bitene kadar devam
edilemez. **Kopyala…** devam komutunu, oturum kimliğini ya da klasörü kopyalar. Liste yalnızca
üst veri tutar (istem ya da yanıt yok). Klasör, Kotilo'nun oturum için bulduğu proje köküdür
(git kökü); oturumlarını alt klasör başına tutan bir ajan, projenin daha içinde başlatılmış bir
oturumu bulamayabilir. Özel ajanlar `adapter.json`'daki `launch.resumeArgs` ile Devam et
sunabilir.

## Dikte

Dikte, konuşmayı bu bilgisayarda metne çevirir; ses hiçbir zaman saklanmaz.

**Canlı dikte.** İmleci metnin gideceği yere koyun (bir editör, sohbet kutusu ya da
terminal; bu uygulamada veya başka bir uygulamada) ve kısayolu kullanın, varsayılan
`Ctrl+Alt+D`:

- Konuşurken kısayolu **basılı tutun**; bırakınca biter.
- Başlatmak için **bir kez basın**; bitirmek için yine basın.
- `Esc` ya da ekrandaki ✕ iptal eder.

Ekranın altındaki küçük pencere ses seviyesini, süreyi ve aşamayı (dinleniyor, yazıya
dökülüyor, yapay zekâ düzeltmesi, sonuç) gösterir. Odağı hiç almaz; metin, başladığınız
pencereye gider. Kayıt, Ayarlar → Dikte'deki en uzun süre dolunca (varsayılan 5 dakika)
kendiliğinden durur.

Metin, Ayarlar → Dikte'deki seçime göre yapıştırılır (pano sonra eski haline döner) ya da
yazılır; terminallerde Shift+Insert kullanılır. Yönetici olarak çalışan bir pencere bu
uygulamadan girdi alamaz; o zaman metin panoda bırakılır ve pencere bunu söyler.
`Ctrl+Alt+Shift+D` son dikteyi yeniden yapıştırır. İsteğe bağlı çıktılar: pano ve bir
Markdown dosyası. Türkçe ve İngilizce tanınır (ya da otomatik); kelime listesindeki
sözcükler orada yazıldığı gibi yazılır.

İlk dikte için bir konuşma modeli gerekir: bu ekrandan indirin (Large daha isabetlidir ve
ekran kartıyla hızlıdır; Small daha hafiftir). Ekran kısayolu da gösterir, başka bir
program kullanıyorsa uyarır ve dikte geçmişini tutar (kopyalama, silme, temizleme;
kapatılabilir).

## Yapay zekâ sağlayıcıları

Kotilo'ın kendi yapay zekâ işleri – **asistan** ve **dikte
düzenleme** – Ayarlar → Yapay zekâ'da seçtiğiniz sağlayıcıda çalışır. Her özelliğin kendi
sağlayıcısı ve isteğe bağlı bir modeli vardır; model boş kalırsa sağlayıcının varsayılanı
kullanılır.

- **Ajan CLI'ları.** Kurulu ajanlarınız (Claude Code, Codex, Copilot, OpenCode, …) kendi
  oturumunuzla, araçlar kapalı olarak arka planda çalışır. Bu çalıştırmalar kendi
  aboneliğinizi ya da kotanızı kullanır ve oturum olarak görünmez. **Doğrulanmadı**
  işaretli ajanların arka plan komutu belgelerinden alınmıştır; kurulu sürümle henüz
  denenmemiştir. OpenCode için yapılandırılmış bir sağlayıcı gerekir: ücretsiz "Console" katmanı
  OpenCode uygulamasının dışından gelen çalıştırmaları reddeder.
- **OpenAI uyumlu uç noktalar.** OpenAI sohbet API'sini konuşan her sunucu: **Ollama**
  (`http://127.0.0.1:11434/v1`), **LM Studio** (`http://127.0.0.1:1234/v1`) ya da
  **llama.cpp** (`http://127.0.0.1:8080/v1`) üzerinden yerel bir model veya barındırılan bir
  API. **Uç nokta ekle…** bir ad, temel URL (hazır ayarlar yalnızca URL'yi doldurur),
  varsayılan model (uç nokta kaydedilince **Modelleri getir** sunucudaki modelleri
  listeler) ve isteğe bağlı bir API anahtarı ister. Uç noktalar hemen kaydedilir; bu
  bilgisayardakiler **Yerel** rozeti alır.

**Anahtarlar** doğrudan Windows Kimlik Bilgileri Yöneticisi'ne gider. Ayar dosyasına ya da
günlüklere asla yazılmaz; uygulama yalnızca **Anahtar kayıtlı** gösterir. **Anahtarı
kaldır** onu siler; bir uç noktayı silmek anahtarını da siler ve onu kullanan özellikler
bir ajan CLI'ına geçer.

**Dene**, sabit bir "Reply with OK" istemi gönderir ve süreyi ya da neden başarısız
olduğunu (kurulu değil, oturum açılmamış, ulaşılamıyor, anahtar reddedildi, zaman aşımı,
…) gösterir. Yanıtın kendisi hiç gösterilmez ve saklanmaz; bir ajan CLI'ını denemek kendi
kotanızı kullanır.

**Tamamen yerel** rozeti, açık olan her yapay zekâ özelliği bu bilgisayardaki
(`localhost`) bir uç noktayı kullandığında görünür; hiçbir şey dışarı çıkmaz. Konuşma
tanıma (Whisper) her zaman yerelde çalışır. İstemler ve yanıtlar asla günlüğe yazılmaz ya
da saklanmaz; günlüğe yalnızca sağlayıcı, süre ve sonuç düşer.

## Asistan

Asistan, gün içinde aklınıza takılan kısa sorular için küçük bir sohbet penceresidir ("son
commit'i nasıl geri alırım?", "bu regex ne yapıyor?"). Genel amaçlı bir sohbettir:
oturumlarınızı, dosyalarınızı, terminallerinizi ya da kullanımınızı görmez; yapay zekâ
araçlar kapalıyken çalışır.

Asistanı **Ayarlar → [Modüller](#modüller)**'den açın (yeni kurulumda kapalıdır). **Ayarlar →
Yapay zekâ** bölümündeki **Asistan** satırında bir **Kısayol** seçin (varsayılan `Ctrl+Alt+Space`) ve kaydedin.
Kısayol her uygulamadan çalışır ve pencereyi açıp kapatır. Aynı satırdaki **Asistanı aç**
düğmesi ve maskotun sağ tık menüsündeki **Asistanı aç** da pencereyi açar. Kısayolu başka bir
uygulama kullanıyorsa alanın altında bunu söyleyen bir uyarı çıkar; o zaman başka bir kısayol
seçin. Dikte kısayollarıyla da aynı olamaz. Sağlayıcı ve model de aynı satırdan
seçilir.

Penceredeki tuşlar:

| Tuş | Ne yapar |
|---|---|
| `Enter` | Gönderir |
| `Shift+Enter` | Yeni satıra geçer |
| `↑` (mesaj kutusu boşken) | Son soruyu düzenlemenizi sağlar: soru ve yanıtı silinir, metin kutuya geri gelir |
| `Esc` | Yazılmakta olan yanıtı durdurur; yanıt yoksa pencereyi kapatır |
| `Ctrl+N` | Yeni sohbet başlatır |

Yanıtlar yazıldıkça akar; Markdown, tablo ve renklendirilmiş kod desteklenir. Kod
bloklarının ve yanıtların kendi kopyalama düğmesi vardır. Yanıt sürerken **Durdur** onu
keser, o ana kadar yazılanı bırakır. Bir sorun çıkarsa (ajan CLI'ı kurulu değil ya da
oturum açılmamış, sunucuya ulaşılamıyor, süre doldu…) hata o sorunun altında görünür;
çözümü ayarlardaysa yanında **Ayarlar → Yapay zekâ** düğmesi de olur.

**Hiçbir şey kaydedilmez.** Pencere her açıldığında yeni bir sohbet başlar; sohbet yalnızca
pencere açıkken vardır, kapanınca kaybolur. Kotilo ne mesajları ne yanıtları ne de bir
başlığı veritabanına, ayarlara ya da günlüğe yazar (günlüğe yalnızca sağlayıcı, süre, sonuç
ve karakter sayıları düşer). Her soruda o ana kadarki sohbet, seçtiğiniz sağlayıcıya
gönderilir; pencerenin altındaki satır da bunu hatırlatır ("Hiçbir şey kaydedilmez · araçlar
kapalı · … sağlayıcısına gider").

**Ajan CLI'ları kendi kopyalarını tutabilir.** Asistan bir ajan CLI'ı üzerinden çalışıyorsa o
CLI sohbeti kendi oturum dosyalarına yazabilir; bu, Kotilo'nun elinde değildir. Kotilo
destekleyen CLI'ları (Claude Code, Codex, Qwen Code) oturum dosyası bırakmadan başlatır;
OpenAI uyumlu uç noktalar da bu bilgisayarda bir şey bırakmaz. Diğerlerinde pencerenin
altında bir uyarı görünür: GitHub Copilot CLI, OpenCode ve Gemini CLI için "… bu sohbetin
bir kopyasını kendi oturum dosyalarında saklar", durumun bilinmediği Cursor ve Factory Droid
için "… saklayabilir". Bu sizin için önemliyse asistana başka bir sağlayıcı seçin.

## Maskot

Kotilo'nun robot salyangozu masaüstünde durup ajanlarınızın genel durumunu gösterebilir;
böylece uygulamayı açmadan bir ajanın sizi bekleyip beklemediğini görürsünüz. Varsayılan
olarak kapalıdır: **Ayarlar → [Modüller](#modüller)** bölümünden
ya da bir ajan ilk kez çalışmaya başladığında çıkan tek seferlik öneride **Aç** ile açılır.

Salyangozun çekirdeği ve antenleri, Kotilo dışında başlatılan oturumlar dahil tüm ajanlar
arasındaki en acil durumun rengini alır:

| Salyangoz | Anlamı |
|---|---|
| Kırmızı çekirdek, atan bir hale ve "!" | Bir ajan izninizi bekliyor |
| Kırmızı çekirdek ve "!" (halesiz) | Bir ajan hatayla durdu |
| Kırmızı çekirdek ve "?" | Bir ajan cevabınızı bekliyor |
| Kehribar, ter damlalarıyla | Ajanlar çalışıyor ve bu 5 saatlik bloğun kullanım eşiğinizi aşacağı öngörülüyor |
| Kehribar, yürüyor | Ajanlar çalışıyor |
| Mavi, kısa bir zıplama | Bir ajan uzun bir turu bitirdi (yalnızca "Biten işi kutlasın" açıksa) |
| Mavi, sakin duruyor | Henüz bakmadığınız biten iş var |
| Soluk, "Zz" | Çalışan bir şey yok ya da rahatsız etme / sessiz saatler açık |

Salyangoza **tıklayınca** Kotilo öne gelir: bekleyen bir izin, cevap ya da hata varsa en
uzun süredir bekleyen ajan açılır; terlerken Kullanım sayfası açılır; sakin maviyken en uzun
süredir bakılmayı bekleyen biten iş açılır. **Sağ tıkla** **1 saat
gizle**, **Maskotu kapat**, **Maskot ayarları…** ve asistan açıksa **Asistanı aç** seçenekleri
gelir. Görev çubuğu boyunca
**sürükleyerek** yerini değiştirebilirsiniz; yeri hatırlanır.

Ayarlar: **Boyut** (Küçük, Orta, Büyük), **Yerleşim** ("Görev çubuğunda yürüsün" ya da sağ
altta "Köşede otursun") ve **Biten işi kutlasın**. Gizliyken bölümde "… saatine kadar gizli"
yazısı ve **Şimdi göster** düğmesi görünür.

Salyangoz yalnızca ajanlar çalışırken yürür, diğer zamanlarda işlemci kullanmadan durur.
Birincil monitörde kalır, tam ekran bir uygulama, oyun ya da sunum açıkken gizlenir ve
Windows animasyon efektleri kapalıysa (Ayarlar → Erişilebilirlik → Görsel efektler) yürümez.

## Komut paleti ve hızlı açma

- `Ctrl+Shift+P` (ya da hızlı açma kutusunda ilk karakter olarak `>`) **komut
  paletini** açar: kayıtlı her komutta bulanık arama yapar; komutlar "Kategori:
  Başlık" olarak gruplanır ve sağda kısayolu gösterilir. Boş sorgu en son
  kullandığınız komutları önce gösterir.
- `Ctrl+P` **hızlı açmayı** açar (etkin çalışma alanında bulanık dosya araması). Boş
  sorgu etkin çalışma alanının açık sekmelerini, en son kullanılan önce olmak üzere
  listeler. `Enter` vurgulanan dosyayı önizleme sekmesinde açar (çift tıklama gibi);
  `Ctrl+Enter` sabit sekmede açar. Arama iç dizin sınırına takılırsa sonuçların eksik
  olabileceğini söyleyen bir uyarı çıkar.
- İkisi aynı pencereyi paylaşır: dosya kipindeyken `>` yazmak komut kipine geçirir,
  komut kipinde baştaki `>`'yi silmek dosya kipine döndürür.
- **Terminal odaktayken `Ctrl+P` farklı davranır**; kesin kurallar için bkz.
  [Kısayollar](keybindings.md).
- Paletin **Git** kategorisi her ekranı açar; **Yardım** kategorisi bu kılavuzu,
  Kısayollar'ı, Sorun giderme'yi ya da Hakkında'yı açar (**F1** ile aynı içerik).
- **Çalıştır** ve **İstem** girdileri [hızlı komutlarınızdır](#hızlı-komutlar).

## Durum çubuğu

Soldan sağa: etkin çalışma alanının adı, git dalı (detached HEAD durumundaysa 7
karakterlik kısa SHA; git deposu değilse hiçbir şey) ve sağda, etkin belgenin
kodlaması/satır sonu (bir metin dosyası açıkken), durum başına ajan sayıları (hiç ajan
yoksa tamamen gizlenir) ve **?** yardım düğmesi. Git dalı çalışma alanı
değiştirdiğinizde, pencere odağa geldiğinde ve pencere odaktayken 5 saniyede bir
yenilenir (odak dışındayken yoklama durur).

## Ayarlar

`Ctrl+,`, gezinme şeridinin altındaki dişli ya da komut paletiyle açılır.
Bölüm listesi soldadır.

**Uygulama bölümleri — değişiklikler hemen uygulanır:**

| Bölüm | Ayarlar |
|---|---|
| Görünüm | Tema (Koyu, Açık, Sistem), Koyu tema ve Açık tema (bkz. [Temalar ve dil](#temalar-ve-dil)), Dil (Windows ile aynı, English, Türkçe), Arka plan opaklığı (%30–100: %100'ün altında masaüstü pencere arka planından ve terminallerden görünür, yazılar Windows Terminal'deki gibi net kalır), Arka planı bulanıklaştır (akrilik, yalnızca Windows), Arayüz ölçeği (%90–200: paneller, menüler ve sayfalar Windows ekran ölçeklemesi gibi büyür; terminal ve editör kendi font boyutunda kalır; komut paletinde **Arayüzü büyüt / küçült / Arayüz ölçeğini sıfırla** da var), Arayüz fontu (**Yüklü fontlar…** listesinden seçilir ya da kurulu herhangi bir fontun adı yazılır; boş = yerleşik font, ad bulunamazsa da o kullanılır) |
| Editör | Monaco için editör yazı tipi ailesi ve boyutu (8–32) |
| Terminal | Terminal yazı tipi ailesi (varsayılan Geist Mono) ve boyutu (8–32), açık tüm terminallere anında uygulanır; varsayılan kabuk ("Otomatik" sırasıyla pwsh → Windows PowerShell → cmd → Git Bash → WSL seçer); seçince kopyala; çok satırlı yapıştırmadan önce uyar; renk şeması (Uygulamayla aynı, bir tema ya da içe aktarılmış bir şema), Windows Terminal'dan içe aktar…; programların panoya kopyalamasına izin ver (OSC 52) |
| Hızlı komutlar | Her çalışma alanı ya da tek klasör için kayıtlı kabuk komutları ve ajan istemleri (bkz. [Hızlı komutlar](#hızlı-komutlar)) |
| Dosyalar | Gizlenen desenler (yalnızca ada bakan glob'lar; `/`, `\` içeren ya da `!` ile başlayan desen reddedilir), .gitignore'a uy, panodaki görsel kaydedilince yolu kopyala |
| Ajanlar | "Yeni ajan ▶" için ajan komutları, ajan bildirimlerini aç/kapat, Döndüğümde özet göster (varsayılan açık) ve süresi (varsayılan 10 dakika), [Ajan entegrasyonları](#ajan-entegrasyonları), [özel ajanlar](#özel-ajanlar) |
| Hakkında ve tanılama | Sürüm ve derleme, lisans (Apache-2.0), proje bağlantıları (kaynak kod, sorunlar, tartışmalar – derlemede bir depo varsa), iletişim, **Güncellemeleri denetle**, **Açılışta güncellemeleri denetle** (varsayılan açık: açılıştan birkaç saniye sonra bir kez denetler; bulunan güncelleme **Yükle ve yeniden başlat** / **Sonra** seçenekli bir bildirim gösterir), aranabilir açık kaynak lisansları listesi, **Tanılama topla**, **Sürüm bilgisini kopyala**, **Yardımı aç**, **Ayrıntılı günlük** (günlük düzeyini `info`'dan `debug`'a çevirir; ara sıra olan bir sorunu yeniden oluşturmadan önce açın), **Günlük klasörünü aç** |

**Arka plan servisi bölümleri — Değişiklikleri kaydet ile kaydedilir:** Bildirimler
(kurallar, biten iş hatırlatması ve süresi, sessiz saatler, Rahatsız etme, bildirim dili), Kullanım ve maliyet
(kullanım uyarıları, fiyat tablosu), Projeler (todo dosyası deseni,
proje klasörleri, git durumu), Dikte (model, dil,
temizleme, çıktılar, geçmiş) ve Yapay zekâ (özellik başına sağlayıcı ve model, bkz.
[Yapay zekâ sağlayıcıları](#yapay-zekâ-sağlayıcıları); uç noktalar hemen kaydedilir). Bunlar bir
taslağı düzenler: **Değişiklikleri kaydet**
taslağı gönderir, **Vazgeç** atar; servis bir değeri reddederse alan ve bölümü işaretlenir. Bu
bölümler arka plan servisine ihtiyaç duyar; servis yoksa yerlerinde bir uyarı
görünür.

### Modüller

Kotilo'nun çekirdeği ajanlar, izinler ve dosyalardır. **Ayarlar → Modüller** geri kalanını açıp
kapatır; değişiklik hemen, yeniden başlatmadan uygulanır:

| Modül | Ne ekler | Yeni kurulumda |
|---|---|---|
| Kişisel görevler | [Görevler](#görevler) sayfası | Açık |
| Dikte (Windows) | [Dikte](#dikte) sayfası, mesaj kutusundaki mikrofon, `Ctrl+Alt+D` | Açık |
| Doküman denetimi | Dosya ağacındaki noktalar ve [Dokümanlar](#doküman-denetimi) sekmesi | Kapalı |
| Asistan | [Asistan](#asistan) penceresi, `Ctrl+Alt+Space` | Kapalı |
| Maskot (Windows) | Masaüstündeki [salyangoz](#maskot) | Kapalı |
| Kotilo Deck ve Pomodoro | [Kotilo Deck](#kotilo-deck) bağlantısı ve durum çubuğundaki sayaç | Kapalı |

Kapalı modülün sayfası, palet komutu, kısayolu ve arka plan işi olmaz; genel kısayolunu başka
programlar kullanabilir. Verisi ve seçenekleri silinmez, modülü yeniden açınca yerinde durur.
**Seçenekler** modülün ayarlarını açar. Diğer ekranlar `Alt` numaralarını korur. Kotilo'yu
güncellemek açık olan bir modülü kapatmaz.

Günlükler bu bilgisayarda kalır; yukarıdakilerin hiçbiri kendiliğinden bir şey
göndermez.

## Temalar ve dil

**Tema:** Kip Koyu (varsayılan), Açık ya da Sistem (Windows'un uygulama kipini izler)
olabilir. Altında koyu kipte ve açık kipte kullanılacak temayı ayrı ayrı seçersiniz; Sistem
kipi Windows değiştikçe bu iki seçiminiz arasında geçer. Temalar:

- **Koyu:** Kotilo Dark (varsayılan), Catppuccin Mocha, Macchiato ve Frappé, Tokyo Night,
  Tokyo Night Storm ve Moon, Rosé Pine ve Rosé Pine Moon, Dracula, Nord, One Dark, Gruvbox
  Dark, Solarized Dark, GitHub Dark, Kanagawa Wave ve Dragon, Everforest Dark.
- **Açık:** Kotilo Light (varsayılan), Catppuccin Latte, Tokyo Night Day, Rosé Pine Dawn, One
  Light, Gruvbox Light, Solarized Light, GitHub Light, Kanagawa Lotus, Everforest Light.

Tema tüm uygulamayı, editörün arka planını ve [kendi şemaları](#terminaller) yoksa
terminalleri renklendirir. Kotilo, uygulamadaki metin ve durum renklerini okunur kalsınlar
diye gerektiğinde biraz ayarlar; terminal renkleri ise temanın tanımladığı gibi kullanılır.
Ajan renkleri ve maskot kendi renklerini korur. Değiştirmek (Ayarlar → Görünüm ya da komut
paletinde varsayılan kısayolu olmayan **Temayı değiştir**) hemen uygulanır; yeniden başlatma
gerekmez.

**Dil:** İngilizce ya da Türkçe; "Windows ile aynı", Windows Türkçeyi tercih ediyorsa
Türkçe, değilse İngilizce kullanır. Tüm arayüz ve bu yardım bir anda değişir.
Bildirimler arka plan servisinin bildirim dilini kullanır (Ayarlar → Bildirimler).
