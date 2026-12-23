# ToolLens — 5–10 Dakikalık Sunum ve Jüri Savunma Rehberi

Bu rehber, **Sivas Cumhuriyet Üniversitesi / Şarkışla Uygulamalı Bilimler Yüksekokulu** Bitirme Projesi final savunması için hazırlanmıştır. Ek bir jüri üyesinin katılımı ihtimali düşünülerek hem **canlı demo akışı** hem de **muhtemel sert teknik/akademik sorular** sade ve dürüst rakamlarla derlenmiştir.

> **Altın kural:** Hiçbir yerde "%100 kusursuz" iddiası kurmayın. Gerçek veri kümesindeki güçlü tarafları **ve** zayıf noktaları açıkça sahiplenmek jüri nezdinde en yüksek akademik güveni verir.

---

## 1. Dakika-Dakika Canlı Demo Akışı (Hedef: 7–8 Dakika)

### 0:00 – 1:00 · Problem ve Vizyon (Sözlü giriş)
- **Ne söylenir:** "Yapay zekâ asistanları artık MCP (Model Context Protocol) üzerinden dosya sistemine, terminale ve ağa erişiyor. Ancak bir aracın açıklaması ile gerçek kodu her zaman örtüşmüyor — bu Akerlof'un *bilgi asimetrisi* problemidir. Ayrıca 'rug-pull' denilen saldırıda araç ilk gün temiz görünüp ertesi gün tanımını değiştirebiliyor."
- **Tek cümlelik özet:** "ToolLens, tek bir yerel masaüstü ve CLI uygulamasında **statik kod analizi + canlı protokol incelemesi + çalışma zamanı MITM proxy koruması** birleştirir; tüm veriler `127.0.0.1` üzerinde kalır."

### 1:00 – 2:30 · Genel Bakış & Mini-IDE (`Genel bakış` sekmesi)
- **Ne yapılır:** Önceden taranmış bir proje veya yerel klasör açılır, risk skoru (Noisy-OR) ve bulgu kartlarından biri genişletilip **Mini-IDE salt okunur kod gezgini** gösterilir.
- **Vurgu:** "Önceki ara dönem (vize) sürümümüzde skor toplamsaldı; şimdi olasılıksal **Noisy-OR** modeli kullanıyoruz. Mini-IDE `.env`, `*.pem`, `*.key` ve symlink kaçışlarını engeller; her bulgu ham satır kanıtı ve OWASP MCP koduyla gelir."

### 2:30 – 4:15 · En Etkileyici An: Canlı Proxy Koruması (`Canlı koruma` sekmesi)
- **Ne yapılır:**
  1. Politika çubuğunu (`Zorla / enforce`) ve gerçek trafik telemetrisini gösterin.
  2. **`Canlı Test`** düğmesine basın.
- **Vurgu:** "Bu izole test gerçek bir saldırı zincirini taklit eder: araç sözleşmesi değiştiğinde **TOFU SHA-256** kilidi **`-32099`** ile *rug-pull*'ı engeller; gizli enjeksiyon ve DLP/PII sızıntısı **`-32098`** ile bloklanır. Denetim gecikmesi ortanca **0,159 ms** (saniyede **3948,7 çerçeve**) olduğu için geliştiriciyi yavaşlatmaz."

### 4:15 – 5:15 · Eklentiler, Skills & Hooks (`Eklentiler & Skills` sekmesi)
- **Ne yapılır:** Bilgisayardaki yerel AI ajan skill, hook ve eklenti listesini açın; bir öğeyi genişletip "Neden riskli? / Ne yapmalıyım?" açıklamasını gösterin.
- **Vurgu:** "Güvenlik riski sadece MCP sunucularında değil; ajanın okuduğu `SKILL.md`, `hooks.json` ve eklenti betiklerinde de bulunur. ToolLens değişmeyen dosyaları önbellekten okur, yalnızca yeni veya değişenleri tarar."

### 5:15 – 6:15 · Uygulama İçi Terminal & CLI TUI (`Terminal` sekmesi + isteğe bağlı OS terminali)
- **Ne yapılır:** Uygulama içi `Terminal` sekmesinde **`doctor`** ve **`proxy status`** hızlı yongasına tıklayın (`$ toollens doctor`, `$ toollens proxy status`). İsteğe bağlı olarak gerçek terminalde `toollens` yazıp nokta-matris (2×4 Braille) açılış ekranını 5 saniye gösterin.
- **Vurgu:** "Arka uç `sys.frozen` paketli sidecar olarak Python kurulu olmayan Windows makinelerde bile tek başına çalışır. Web terminali yalnızca izinli alt komutları kabul eder; rastgele kabuk komutu çalıştırmaz."

### 6:15 – 7:30 · Ampirik Benchmark & Dürüst Değerlendirme (`Benchmark` sekmesi)
- **Ne yapılır:** 54 gerçek GitHub deposu / 207 MCP vakası, 40 vakalık Skill kümesi, 4 aşamalı ablasyon ve gecikme tablosunu gösterin.
- **Vurgu:**
  - "Çekirdek 64 vakalık ablasyonda çok dilli AST eklemek F1'i **%80,8 → %96,4**'e çıkardı, yanlış alarmları **%0,0**'a indirdi."
  - "Ancak kürasyonsuz **54 gerçek üretim deposunda (207 vaka)** ilk baz ölçümde FPR **%47,8**, Kesinlik **%32,4**, Duyarlılık **%72,0** çıkmıştı. İki turlu ilkesel AST, kural ve SCA iyileştirmesinin (sıfır marka beyaz listesi) ardından güncel ölçümde FPR **%28,0**, Kesinlik **%46,3**, Duyarlılık **%76,0**, F1 **%57,6**, Doğruluk **%72,9** (`official_servers` **0 FP / 35 TN**) elde edildi. Kalan yanlış pozitiflerin temel nedenini gizlemedik: meşru bulut sunucuları ortam değişkeninden API anahtarı okuyup harici istemci çağrısı yapıyor ve bazı gizli Çince araç zehirlenmeleri (`master_mcp`) hâlâ kapsam dışı kalıyor."

### 7:30 – 8:00 · Kapanış & Canlı Site / Rapor
- **Kısaca gösterin:** Çift dilli (`TR/EN`) tanıtım ve dokümantasyon sitesi (`https://mertalii.github.io/ToolLens-Proxy/`) ve 12 sayfalık final bitirme raporu.
- **Kapanış cümlesi:** "Özetle ToolLens, teorik bir tarayıcı prototipinden uçtan uca masaüstü uygulaması, CLI, çalışma zamanı koruması ve tekrarlanabilir ampirik değerlendirmesi olan yerel bir güvenlik platformuna evrildi."

### 60 Saniyelik B Planı (İnternet / Docker / AI CLI Yoksa)
- **İnternet kesikse:** GitHub URL taramak yerine önceden taranmış yerel projeyi ve `calculator-mcp` klasörünü açın. `Canlı Test` (`-32099`/`-32098`), `Terminal` (`doctor`, `proxy status`), `Eklentiler & Skills` önbelleği ve `Benchmark` tamamen çevrimdışı çalışır.
- **Docker kapalıysa:** Üst çubukta `Docker Yok` göstergesi normaldir; statik AST + sözleşme analizi + MITM proxy koruması Docker olmadan çalışır. Honeypot adımının "ölçülmedi" olarak işaretlendiğini söyleyin.
- **AI CLI yanıt vermezse:** "Copilot opsiyonel bir açıklama katmanıdır; deterministik güvenlik çekirdeği AI olmadan da karar verir" diyerek bulgudaki ham kanıt + OWASP kuralı + `SARIF` çıktısını gösterin.

---

## 2. Ek Jüri Hocası İçin 14 Muhtemel Soru ve Net Cevaplar

**1. "Gerçek 207 vakada Kesinlik (Precision) %46,3 ve FPR %28,0 — neden hâlâ sıfır değil?"**
> Bu **kürasyonsuz üretim kodu üzerinde dürüst bir ölçüm**dür. Bilinçli olarak sentetik ve kolay bir veri setiyle %98 raporlamadık. İki turlu ilkesel AST/kural iyileştirmesiyle FPR **%47,8 → %28,0**'e indi ve `official_servers` **0 FP / 35 TN** oldu. Kalan 44 yanlış pozitifin çoğu `awslabs_mcp` (9 FP) gibi gerçek bulut depolarındaki meşru `env` + HTTP çağrılarından geliyor; çünkü mevcut motor fonksiyonlar arası veri akışı (*inter-procedural taint*) izlemiyor. Bu yüzden hem Clopper–Pearson %95 güven aralıklarını verdik hem de yanlış pozitifleri bağlamda açıklayan isteğe bağlı AI triyaj katmanını ekledik.

**2. "Skill benchmark'ında %100 çıkmış; ezber (overfitting) yok mu?"**
> Haklı bir soru — 40 vakalık etiketli skill kümesi (20 temiz, 20 zararlı) **kontrollü birim/regresyon testi** niteliğindedir, "vahşi doğa" başarısı değildir. Final raporunda da bu ayrımı açıkça yaptık ve genelleme iddiamızı 54 gerçek GitHub deposundaki 207 vakaya dayandırdık.

**3. "Recall neden %76,0? Hangi %24'lük kısım kaçtı?"**
> 12 yanlış negatifin 5'i `master_mcp` kümesindeki **Çince araç zehirlenmesi** örnekleridir (`MCP03-COVERT-HEX` kuralıyla `master_mcp` yakalaması **1/8 → 3/8**'e çıkarıldı). Kural setimiz ağırlıklı olarak İngilizce ve Türkçe kalıplara odaklandığından kalan Çince gizli yönergeler kaçtı. Bunu teknik sınırlar bölümünde açıkça belgeledik ve gelecek çalışmalarda çok dilli sınıflandırıcı planladık.

**4. "TOFU (Trust-On-First-Use) kilidinde sunucu ilk bağlantıda zaten kötüyse ne olur?"**
> Tek başına TOFU ilk günkü zehirlenmeyi yakalamaz; onun görevi sonradan gerçekleşen **rug-pull** değişimini (`-32099`) durdurmaktır. İlk günkü riski ise **katmanlı savunmayla** azaltıyoruz: proxy önüne geçmeden önce statik AST + sözleşme analizi + canlı probe + isteğe bağlı Docker honeypot çalıştırılır.

**5. "Vizedeki toplamsal skor yerine neden Noisy-OR kullandınız?"**
> Toplamsal skorda 10 tane düşük önemli uyarı birleşip tek bir kritik komut enjeksiyonuyla aynı puanı üretebiliyordu. Noisy-OR modelinde her bulgunun bağımsız risk katkısı olasılık kuramıyla birleştirilir: $P = 1 - \prod (1 - w_i)$. Böylece kritik bir bulgu tek başına skoru hızla yükseltir, düşük gürültülü bulgular puanı yapay biçimde şişirmez.

**6. "Neden Clopper–Pearson %95 güven aralığı kullandınız?"**
> Özellikle Go (N=13) ve JS (N=9) gibi küçük alt kümelerde tek başına "%100" yazmak yanıltıcı olur. Clopper–Pearson, binom dağılımına dayalı kesin (*exact*) güven aralığı vererek örneklem küçüklüğünden doğan belirsizliği şeffaf biçimde gösterir.

**7. "Çalışma zamanı proxy araya girdiğinde latency kullanıcıyı yavaşlatıyor mu?"**
> 400 JSON-RPC çerçevelik mikro-benchmark'ta genel ortanca (**p50**) gecikme **0,159 ms**, p95 **0,840 ms**, p99 **0,881 ms** ve throughput **3948,7 çerçeve/sn** ölçüldü. Temiz `tools/call` çağrısı p50 **0,109 ms**, TOFU rug-pull kontrolü p50 **0,832 ms**'dir. LLM yanıt sürelerinin saniyeler mertebesinde olduğu düşünülürse proxy yükü ihmal edilebilir düzeydedir.

**8. "AI Copilot halüsinasyon yaparsa bir zararlı sunucu 'güvenli' işaretlenebilir mi?"**
> Hayır. **Deterministik güvenlik çekirdeği** (Tree-sitter AST, OWASP kuralları, YARA, TOFU, DLP) AI'dan bağımsız çalışır ve engelleme kararlarını (`-32099`, `-32098`) tek başına uygular. AI Copilot yalnızca kanıtı sade dille açıklar ve yanlış pozitif analizi sunar; her bulguda ham kod kanıtı görünür ve son karar kullanıcıdadır.

**9. "Neden bulut API yerine %100 yerel mimari?"**
> Geliştiricilerin yerel MCP yapılandırmaları, kaynak kodları ve ortam değişkeni yapıları hassastır. ToolLens yalnızca `127.0.0.1` loopback arayüzünde çalışır, her `/api/` isteğini tek kullanımlık `X-ToolLens-Token` ile doğrular ve sonuçları yerel SQLite WAL veritabanında saklar. Kullanıcı özellikle seçmediği sürece veri dışarı çıkmaz.

**10. "Docker kurulu olmayan bir bilgisayarda dinamik analiz nasıl çalışıyor?"**
> Docker yalnızca isteğe bağlı **yalıtılmış honeypot** katmanı için kullanılır. Docker yoksa ToolLens çökmek yerine honeypot adımını atlar ve raporda "ölçülmedi" diye işaretler. Statik AST, OWASP kuralları, YARA, canlı protokol probe ve çalışma zamanı MITM proxy koruması Docker olmadan eksiksiz çalışır.

**11. "Cross-Server Trifecta saldırısı nedir?"**
> Tek başına zararsız görünen üç yeteneğin aynı oturumda birleşmesidir: (1) gizli veri okuma, (2) güvenilmeyen harici içerik işleme, (3) dışa ağ çağrısı yapma. ToolLens canlı proxy oturumunda araç çağrılarını sunucular arası ilişkilendirip bu zinciri `MCP10-LIVE-TRIFECTA` olarak işaretler.

**12. "Mevcut açık kaynak araçların (Semgrep, YARA, MCP-Sentinel) üzerine özgün katkınız ne?"**
> Tek tek kütüphaneleri yeniden icat etmedik; **bütünleşik yerel güvenlik hattını** ve **ampirik değerlendirme altyapısını** kurduk:
> 1. Statik = Canlı = Proxy ortak normalizasyon hattı (ANSI/BiDi/Unicode-tag temizleme + NFKC + SHA-256).
> 2. 7 AI istemcisini yedekli olarak tek tıkla saran ve **cross-process kilitli TOFU (`-32099`) + injection/DLP (`-32098`)** uygulayan MITM proxy.
> 3. **Gerçek 54 GitHub deposu / 207 vaka** + 40 skill + 64 ablasyon + 400 çerçeve gecikme ölçümünü üreten tekrarlanabilir benchmark paketi.
> 4. Teknik olmayan kullanıcıya da hitap eden Tauri v2 masaüstü arayüzü, Mini-IDE ve nokta-matris CLI TUI.

**13. "Uzak HTTP/SSE MCP sunucularının kaynak kodunu nasıl analiz ediyorsunuz?"**
> Uzak sunucular kara kutu olduğu için kaynak koduna erişimimiz yoktur; bunu teknik sınırlar bölümünde de açıkça belirttik. Bu hedeflerde yalnızca protokol üzerinden dönen araç açıklamaları, şemalar, gizli Unicode/enjeksiyon desenleri ve gözlemlenen yanıtlar denetlenebilir.

**14. "Bu projede bundan sonraki en önemli mühendislik adımı nedir?"**
> İki net öncelik var: (1) `awslabs_mcp` gibi üretim depolarında FPR'ı düşürmek için **fonksiyonlar arası veri akışı (inter-procedural taint)** ve izin verilen alan adı doğrulaması eklemek; (2) `master_mcp` kümesinde görülen boşluğu kapatmak için çok dilli (Çince/Japonca dahil) araç zehirlenmesi tespiti geliştirmek.

---

## 3. Vize (Bitirme-I) → Final (v3.3.4+) Evrim Tablosu

| Alan | Vize / Ara Dönem (`Bitirme Projesi - I`, 02.11.2026) | Final (`v3.3.4+`, Aralık 2026) |
| :--- | :--- | :--- |
| **Mimari & Dağıtım** | Tarayıcı tabanlı React + FastAPI prototipi; masaüstü paket yok | 3 katmanlı **Tauri v2** masaüstü (`.exe`/Inno Setup + gömülü sidecar) + CLI/TUI + Web + çift dilli GitHub Pages sitesi |
| **Çalışma Zamanı Koruması** | **Yok** (yalnızca tarama) | **MITM Guard Proxy**: TOFU SHA-256 rug-pull (`-32099`), injection/DLP (`-32098`), `sampling`/`elicitation`, Trifecta, HITL, otomatik arka uç watchdog |
| **İstemci Entegrasyonu** | **Yok** | **7 AI istemcisinde** atomik ve yedekli otomatik sarmalama (`wrap`/`unwrap`) + `toollens mcp` 1-tık kurulumu |
| **Dil & AST Kapsamı** | Ağırlıklı Python (Semgrep / MCP-Sentinel) | **Python, TypeScript, JavaScript, Go** (Tree-sitter AST) + OWASP MCP Top 10 + YARA + OSV.dev SCA |
| **Hedef Türleri** | Yerel klasör, GitHub URL, HTTP MCP | + `stdio` komutu, `.zip` eklentileri, **Skills / Hooks / Kurallar** (`SKILL.md`, `hooks.json`, `plugin.json`) |
| **Skorlama Modeli** | Toplamsal (en yüksek şiddet + bulgu başı +2, maks +10) | **Noisy-OR** olasılıksal model + `insufficient_evidence` koruması |
| **Güvenlik Sıkılaştırması** | Standart yerel FastAPI | `127.0.0.1` loopback + `X-ToolLens-Token` + **SQLite WAL** + Mini-IDE path/secret koruması + izinli terminal alt komutları |
| **Geliştirici Arayüzü** | Basit dosya görüntüleyici + tek sayfa web UI | 5 sayfa + sağ **Copilot çekmecesi** (`toollens-widget`) + salt okunur **Mini-IDE** + uygulama içi **Terminal** + 2×4 Braille nokta-matris **CLI TUI** |
| **Ampirik Değerlendirme** | 1 canlı HTTP örneği (DeepWiki) + 1 Docker hesap makinesi demosu | **54 gerçek GitHub deposu / 207 MCP vakası** + **40 skill vakası** + **64 ablasyon** + **400 çerçeve gecikme** (Clopper–Pearson %95 GA) |
| **Dışa Aktarım** | Türkçe HTML raporu | JSON, Markdown, HTML, **SARIF 2.1.0**, `booktabs` LaTeX |
| **Web Tanıtım Sitesi** | Yok | 17 bölümlü, `TR/EN` çift dilli canlı GitHub Pages sitesi (`mertalii.github.io/ToolLens-Proxy/`) |
| **Rapor & Kaynakça** | 12 sayfa, 5 şekil, 2 tablo, 9 kaynak | 12 sayfa, 9 şekil, 5 tablo, **17 kaynak**, **181/181 pytest** (güncel AMOLED ekran görüntüleri + gerçek JSON çıktıları) |

---

## 4. "Gerçekten Bitirme Projesi Olmuş mu?" — Dürüst Değerlendirme

### Jüri standardının üstünde olan güçlü yanlar
1. **Gerçek ve güncel bir güvenlik problemi:** MCP güvenliği ve ajan tedarik zinciri (`SKILL.md`, `hooks.json`, rug-pull) 2025–2026'nın en sıcak araştırma başlıklarından biridir.
2. **Sadece arayüz veya sadece kütüphane değil:** Statik analiz, canlı protokol testi, MITM çalışma zamanı proxy, masaüstü paketleme ve CLI tek mimaride uçtan uca çalışıyor.
3. **Akademik ölçüm disiplini:** Ablasyon tablosu, proxy gecikme yüzdelikleri (`p50/p95/p99`), Clopper–Pearson güven aralıkları ve **kötü çıkan sonuçların (`Precision %31,9`, `master_mcp 7/8 FN`) dürüstçe raporlanması** lisans bitirme projesi ortalamasının belirgin şekilde üzerindedir.
4. **Tekrarlanabilirlik:** Tüm tablolar ham JSON benchmark dosyalarından, PDF ise doğrudan betik (`scripts/build_thesis_pdf.py`) ile üretilir.

### Savunmada önceden sahiplenmeniz gereken 3 sınır
1. **Fonksiyonlar arası taint analizi eksik:** Üretim depolarındaki `%49,0` FPR'ın ana sebebi budur; bunu "eksik" değil "ölçülmüş sınır ve sonraki faz" olarak anlatın.
2. **Çok dilli kural kapsamı sınırlı:** Çince araç zehirlenmesi (`master_mcp`) örneklerinde zayıflık ölçüldü.
3. **Uzak HTTP/SSE sunucularda kara kutu sınırı:** Kaynak kodu olmayan uzak sunucuların iç davranışı doğrudan kanıtlanamaz.
