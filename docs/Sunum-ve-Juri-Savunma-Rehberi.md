# ToolLens v3.5.1 — 5 Dakikalık Sunum (11+1 Slayt) ve Jüri Savunma Rehberi

Bu rehber, **Sivas Cumhuriyet Üniversitesi / Şarkışla Uygulamalı Bilimler Yüksekokulu** Bitirme Projesi final savunması için **`v3.5.1`** (kanonik benchmark tabanı `24 Aralık 2026 / v3.4.2`; dondurulmuş canlı veritabanı anlık görüntüsü `docs/benchmarks/v3.5.1-live-snapshot.json`; **`246/246` geçen otomatik test**) ölçümleriyle hazırlanmıştır. **Ana 5 dakikalık 11+1 slayt akışı**, **İsteğe Bağlı Uzun Alternatif (7–8 dk)**, **16 jüri sorusu** ve **kod içi "Bu Kodu Anlat" savunma kartı** tek yerde toplanmıştır.

> **Altın kural:** Hiçbir yerde "%100 kusursuz" iddiası kurmayın. Gerçek veri kümesindeki güçlü tarafları **ve** kalan 14 FP / 10 FN sınırını (artı yerel yeniden koşumdaki %9,6 vaka FPR ve Hibrit AI kartındaki 4 zararsız FP'yi) açıkça sahiplenmek jüri nezdinde en yüksek akademik güveni verir.

---

## 1. Ana Sunum Akışı: 5:00 Dakika · 11 Ana + 1 Yedek Slayt

Bu akış, `docs/ToolLens-Bitirme-Sunumu.pptx` (11+1 koyu AMOLED slayt) ve `docs/ToolLens-5dk-Sunum-Konusmasi.pdf` ile birebir eşlidir. Sunum önce MCP'yi hiç bilmeyen bir jüri üyesi için günlük Türkçe ile temel kavramları ve dört riski anlatır, ardından ekran ekran uygulamayı yürür. Üç canlı örnek uygulamada önceden taranmış hâlde hazırdır.

| Zaman | Slayt Başlığı | Ekranda Gösterilecek Hazır Kanıt ve Görsel |
| :--- | :--- | :--- |
| **0:00 – 0:15** | **Slayt 1 · Kapak** | Sıcak selamlama, proje başlığı (`v3.5.1`) ve 1 cümlelik kanca (yapay zekâ asistanlarına yerel araçları güvenli bağlama). |
| **0:15 – 0:45** | **Slayt 2 · MCP Nedir?** | Günlük Türkçe ile 3 temel kavram (1'er sade cümle): **`MCP`** (ortak standart), **`sunucu`** (arka planda çalışan yerel/uzak program), **`araç`** (tek bir eylem: dosya okuma, komut çalıştırma, sorgu). |
| **0:45 – 1:15** | **Slayt 3 · MCP Neden Riskli?** | 4 somut risk: araç zehirlenmesi, rug-pull (sonradan değişim), gizli talimat (prompt enjeksiyonu), yetki ve veri sızıntısı; her çağrıda net `izin` / `engel` ihtiyacı. |
| **1:15 – 1:45** | **Slayt 4 · ToolLens: Tek Uygulama, Üç Katman** | **Önce Tara** (4 dil Tree-sitter AST + 20 OWASP/YARA + Hibrit AI), **Canlı İzle** (yerel MITM proxy), **İncele** (salt okunur Mini-IDE + Copilot). |
| **1:45 – 2:10** | **Slayt 5 · Genel Bakış** | `01_overview_amoled.png`: `81` proje, `865` yerel öğe, `3/5` yerel korunan MCP; yerel klasör, GitHub, stdio ve HTTP tarama. |
| **2:10 – 2:40** | **Slayt 6 · Mini-IDE** | `02_mini_ide_amoled.png`: **`appsecco/vulnerable-mcp-servers-lab`** (`99,4 critical_risk`, `25` dosya, `17` araç, `9` bulgu) → **satır `209`** (`MCP02-PATH-TRAVERSAL`, `open(full_path, 'r')`) + `mcp-for-blender` (`98,6 → 21,5 caution`, `19` yanlış alarm elendi). |
| **2:40 – 3:15** | **Slayt 7 · Canlı Koruma** | `03_guard_amoled.png`: **`543` olay, `525` izin (`509` allow + `16` TOFU pin), `18` engel, `18` sunucu**; `-32098` prompt enjeksiyonu (`shadowing-squat-mcp`), `-32099` rug-pull (`rugpull-calc-mcp` / `dyn-mcp`), **`p50 = 0,1724 ms`**. |
| **3:15 – 3:40** | **Slayt 8 · Eklentiler ve Skills** | `04b_skill_ide_amoled.png`: `865` yerel öğe (`~` maskeli yollar) → `with_server.py` (`53,02 high_risk`) → «Neden riskli? / Ne yapmalıyım?» kartı → **satır `69`** (`MCP05-UNSAFE-EXEC`, `shell=True`). |
| **3:40 – 4:10** | **Slayt 9 · Benchmark** | `06_benchmark_amoled.png`: `207` vaka kanonik (`%74,1` kesinlik, `%80,0` duyarlılık, `%8,9` vaka FPR; yerel yeniden koşum `%9,6` notu) + Hibrit AI `74` MCP zararsız depo FPR **`%40,4 → %8,5`** (`333` FP filtrelendi, `27/27 %100`, `4` kalan zararsız FP). |
| **4:10 – 4:35** | **Slayt 10 · Terminal ve Copilot** | `05_terminal_amoled.png` (`toollens doctor v3.5.1`, izinli komutlar, gerçek terminalde Braille CLI) + `07_copilot_widget_amoled.png` (Copilot sade Türkçe açıklar; engelleme ve son karar deterministik motorda). |
| **4:35 – 5:00** | **Slayt 11 · Sonuç ve Teşekkür** | Vizeden finale dönüşüm, **`246/246`** geçen otomatik test, `v3.5.1`, GitHub deposu & çift dilli GitHub Pages sitesi, teşekkürler. |
| **S&C** | **Slayt 12 (Yedek) · Sayılar ve Jüri S&C** | Dondurulmuş özet sayılar, 6 kısa dürüst S&C yanıtı ve 30 saniyelik çevrimdışı B planı. |

---

## 1.1 İsteğe Bağlı Uzun Alternatif (7–8 dk — Genişletilmiş Canlı Demo)

Jüri daha uzun bir canlı uygulama yürüyüşü isterse aşağıdaki **İsteğe Bağlı Uzun Alternatif (7–8 dk)** akışı kullanılabilir:

### 0:00 – 1:00 · Problem ve Vizyon (Sözlü giriş)
- **Ne söylenir:** "Yapay zekâ asistanları artık MCP (Model Context Protocol) üzerinden dosya sistemine, terminale ve ağa erişiyor. Ancak bir aracın açıklaması ile gerçek kodu her zaman örtüşmüyor — bu Akerlof'un *bilgi asimetrisi* problemidir. Ayrıca 'rug-pull' denilen saldırıda araç ilk gün temiz görünüp ertesi gün tanımını değiştirebiliyor."
- **Tek cümlelik özet:** "ToolLens `v3.5.1`, tek bir yerel masaüstü ve CLI uygulamasında **statik kod analizi + canlı protokol incelemesi + çalışma zamanı MITM proxy koruması** birleştirir; tüm veriler `127.0.0.1` üzerinde kalır."

### 1:00 – 2:30 · Genel Bakış & Mini-IDE (`Genel bakış` sekmesi)
- **Ne yapılır:** Önceden taranmış **`appsecco/vulnerable-mcp-servers-lab`** projesi (`99,4 critical_risk`, `17` araç, `25` dosya, `9` bulgu) açılır; risk skoru (Noisy-OR) ve bulgu kartlarından `MCP02-PATH-TRAVERSAL` genişletilip **Mini-IDE salt okunur kod gezgininde satır `209`** (`open(full_path, 'r')`) gösterilir.
- **Vurgu:** "Önceki ara dönem (vize) sürümümüzde skor toplamsaldı; şimdi olasılıksal **Noisy-OR** modeli kullanıyoruz. Mini-IDE `.env`, `*.pem`, `*.key` ve symlink kaçışlarını engeller; her bulgu ham satır kanıtı ve OWASP MCP koduyla gelir."

### 2:30 – 4:15 · En Etkileyici An: Canlı Proxy Koruması (`Canlı koruma` sekmesi)
- **Ne yapılır:**
  1. Politika çubuğunu (`Zorla / enforce`) ve gerçek trafik telemetrisini gösterin (**`543` olay / `509` allow + `16` TOFU pin = `525` izin / `18` engel / `18` sunucu**).
  2. `Engellendi` filtresinde `shadowing-squat-mcp` (`-32098`, `MCP06-PROMPT-INJECTION`) ve `rugpull-calc-mcp` / `dyn-mcp` (`-32099`, `MCP03-RUG-PULL`) kayıtlarını gösterin; isterseniz **`Canlı Test`** düğmesine basın.
  - **Vurgu:** "Bu izole test gerçek bir saldırı zincirini taklit eder: araç sözleşmesi değiştiğinde **TOFU SHA-256** kilidi **`-32099`** ile *rug-pull*'ı engeller; gizli enjeksiyon ve DLP/PII sızıntısı **`-32098`** ile bloklanır. Süreç içi denetim gecikmesi ortanca **0,1724 ms** (`p95 = 0,9236 ms`, `p99 = 1,3181 ms`, saniyede **3.381,4 çerçeve**; taşıma/disk G/Ç hariç) olduğu için geliştiriciyi yavaşlatmaz."
  - **Çoklu özet pin onayı (`v3.4.8`):** "Meşru bir sunucu yükseltmesi `MCP03-RUG-PULL` ile engellendiğinde `Onayla & Sabitle` düğmesi yeni sözleşme özetini `approved_hashes` listesine ekler; onaysız her sapma `-32099` ile engellenmeye devam eder."

### 4:15 – 5:15 · Eklentiler, Skills & Hooks (`Eklentiler & Skills` sekmesi)
- **Ne yapılır:** Bilgisayardaki yerel AI ajan skill, hook ve eklenti listesini (`865` öğe: `813` güvenli, `3` dikkat, `49` kritik) açın; `with_server.py` (`53,02 high_risk`) öğesini genişletip "Neden riskli? / Ne yapmalıyım?" açıklamasını ve Mini-IDE **satır `69`** (`MCP05-UNSAFE-EXEC`) kanıtını gösterin.
- **Vurgu:** "Güvenlik riski sadece MCP sunucularında değil; ajanın okuduğu `SKILL.md`, `hooks.json` ve eklenti betiklerinde de bulunur. ToolLens değişmeyen dosyaları önbellekten okur, yalnızca yeni veya değişenleri tarar."

### 5:15 – 6:15 · Uygulama İçi Terminal & CLI TUI (`Terminal` sekmesi + isteğe bağlı OS terminali)
- **Ne yapılır:** Uygulama içi `Terminal` sekmesinde **`doctor`** ve **`proxy status`** hızlı yongasına tıklayın (`$ toollens doctor`, `ToolLens Doctor (v3.5.1)`, `$ toollens proxy status`). İsteğe bağlı olarak gerçek terminalde `toollens` yazıp nokta-matris (2×4 Braille) açılış ekranını 5 saniye gösterin.
- **Vurgu:** "Arka uç `sys.frozen` paketli sidecar olarak Python kurulu olmayan Windows makinelerde bile tek başına çalışır. Web terminali yalnızca izinli alt komutları kabul eder; rastgele kabuk komutu çalıştırmaz."

### 6:15 – 7:30 · Ampirik Benchmark & Dürüst Değerlendirme (`Benchmark` sekmesi)
- **Ne yapılır:** **54 gerçek GitHub deposu / 207 MCP vakası**, 40 vakalık kontrollü Skill kümesi, 207 vakalık 4 aşamalı ablasyon ve gecikme tablosunu gösterin.
- **Vurgu:**
  - "Aynı 207 vakalık gerçek üretim kümesinde başlangıçta (`5082ea3`) FPR **%47,8**, Kesinlik **%32,4**, F1 **%44,7** idi. `v3.3.4` sürümünde FPR **%28,0**, Kesinlik **%46,3**, F1 **%57,6** oldu."
  - "**Sıfır marka beyaz listesi** ile yaptığımız kanonik **`v3.4.2`** ölçümüyle **TP=40, FP=14, TN=143, FN=10** sonucuna ulaştık: **Kesinlik %74,1**, **Duyarlılık %80,0**, **F1 %76,9**, **vaka bazlı FPR %8,9**, **Doğruluk %88,4** (depo bazlı zararsız FPR `14/47 = %29,8 [%17,3, %44,9]`; yerel yeniden koşumda vaka FPR `%9,6` çıktı). `official_servers` ve `awslabs_mcp` artık **0 FP**; zafiyetli 7 laboratuvarın **7/7'si (%100,0)** yakalanıyor."
  - "Kalan 14 yanlış pozitifin hepsi savunulabilir gerçek yetenekler (`dbhub_mcp` SSH anahtarı, `blender_mcp` `exec`, `mcp.json` sabitlenmemiş `npx`/`uvx`); kalan 10 yanlış negatif ise çalışma zamanı/çok dilli sınırlarımızdır."
  - **Hibrit AI Triage kartı (`v3.5.1`):** "`Benchmark` sekmesindeki **Hibrit AI Triage** kartında `AI Triage Dahil` anahtarıyla aynı 74 MCP koşusunu statik ve statik + AI olarak karşılaştırıyoruz: zararsız depo FPR **%40,4 → %8,5**, **333 yanlış alarm elendi**, duyarlılık **%100,0 (27/27)**. Kalan 4 zararsız depoyu (`cyanheads/git-mcp-server`, `cyanheads/obsidian-mcp-server`, `idosal/git-mcp`, `sammcj/mcp-devtools`) saklamıyoruz. Bu ölçüm `verdict in {high_risk, critical_risk}` eşiğini kullanır; kanonik 207 vakalık statik ölçüm (`score >= 10.0`) ayrıdır."

### 7:30 – 8:00 · Kapanış & Canlı Site / Rapor
- **Kısaca gösterin:** Ayarlar penceresi (`v3.5.1`), çift dilli (`TR/EN`) tanıtım ve dokümantasyon sitesi (`https://mertalii.github.io/ToolLens-Proxy/`) ve final bitirme raporu.
- **Kapanış cümlesi:** "Özetle ToolLens `v3.5.1`, teorik bir tarayıcı prototipinden uçtan uca masaüstü uygulaması, CLI, çalışma zamanı koruması, **`246/246` geçen otomatik testi** ve `check_doc_sync.py` ile kilitlenmiş tekrarlanabilir ampirik değerlendirmesi olan yerel bir güvenlik platformuna evrildi."

### 60 Saniyelik B Planı (İnternet / Docker / AI CLI Yoksa)
- **İnternet kesikse:** GitHub URL taramak yerine önceden taranmış `appsecco/vulnerable-mcp-servers-lab` raporunu açın. Canlı Koruma (`543` olay / `18` engel), `Canlı Test` (`-32099`/`-32098`), `Terminal` (`doctor`, `proxy status`), `Eklentiler & Skills` önbelleği (`865` öğe) ve `Benchmark` tamamen çevrimdışı çalışır.
- **Docker kapalıysa:** Üst çubukta `Docker Yok` göstergesi normaldir; statik AST + sözleşme analizi + MITM proxy koruması Docker olmadan çalışır. Honeypot adımının "ölçülmedi" olarak işaretlendiğini söyleyin.
- **AI CLI yanıt vermezse:** "Copilot opsiyonel bir açıklama katmanıdır; deterministik güvenlik çekirdeği AI olmadan da karar verir" diyerek bulgudaki ham kanıt + OWASP kuralı + `SARIF` çıktısını gösterin.

---

## 2. Ek Jüri Hocası İçin 16 Muhtemel Soru ve Net Cevaplar

**1. "Gerçek 207 vakada Kesinlik (Precision) %74,1 ve FPR %8,9 — kalan 14 FP neden var?"**
> Bu **sıfır marka beyaz listesi** ile kürasyonsuz 54 gerçek üretim deposu üzerinde dürüst bir ölçümdür. Vaka bazlı FPR'ı başlangıçtaki **%47,8**'den önce **%28,0**'e (`v3.3.4`), ardından **`%8,9`**'a (`v3.4.2`) indirdik (depo bazlı zararsız FPR `14/47 = %29,8 [%17,3, %44,9]`); **SSRF FP sayısı 0** ve **`awslabs_mcp` 0/60 FP**. Kalan 14 yanlış pozitifin hepsi gerçek yüksek ayrıcalıklı yetenekler veya hijyen uyarılarıdır: 5 sabitlenmemiş `mcp.json` çalıştırıcısı (`npx`/`uvx`), `~/.aws/credentials` / `~/.ssh/id_*` okumaları (`aws_mcp_single`, `dbhub_mcp`), dinamik kabuk/`exec` çağrıları (`blender_mcp`, `devtools_mcp`, `serena_mcp`, `sentry_mcp`, `figma_mcp`, `stripe_agent_toolkit`), kimlik bilgili CORS `*` (`idosal_git_mcp`) ve çıplak `process.env` aktarımı (`markdownify_mcp`).

**2. "Skill benchmark'ında %100 çıkmış; ezber (overfitting) yok mu?"**
> Haklı bir soru — 40 vakalık etiketli skill kümesi (20 temiz, 20 zararlı) **kontrollü birim/regresyon testi** niteliğindedir, "vahşi doğa" başarısı değildir. Genelleme iddiamızı bu sete değil, 54 gerçek GitHub deposundaki **207 MCP vakasına** ve 207 vakalık ablasyon çalışmasına dayandırıyoruz.

**3. "Recall neden %80,0? Kalan 10 FN hangileri?"**
> 10 yanlış negatifin 2'si `dvmcp/identity/challenge12–13` (yalnızca çalışma zamanında görülebilen iş mantığı/IDOR), 4'ü `appsecco_lab` (uzak uç nokta / paket sürüm / typosquatting tabanlı), 4'ü de `master_mcp` (karmaşık/çok dilli zehirleme; yine de `master_mcp` **1/8 → 4/8 TP** seviyesine çıktı) örnekleridir. Statik analizin bu sınırını gizlemedik; çalışma zamanı proxy ve `--osv` taraması bu boşluğu kapatır.

**4. "TOFU (Trust-On-First-Use) kilidinde sunucu ilk bağlantıda zaten kötüyse ne olur?"**
> Tek başına TOFU ilk günkü zehirlenmeyi yakalamaz; onun görevi sonradan gerçekleşen **rug-pull** değişimini (`-32099`) durdurmaktır. İlk günkü riski ise **katmanlı savunmayla** azaltıyoruz: proxy önüne geçmeden önce statik AST + sözleşme analizi + canlı probe + isteğe bağlı Docker honeypot çalıştırılır.

**5. "Vizedeki toplamsal skor yerine neden Noisy-OR kullandınız?"**
> Toplamsal skorda 10 tane düşük önemli uyarı birleşip tek bir kritik komut enjeksiyonuyla aynı puanı üretebiliyordu. Noisy-OR modelinde her bulgunun bağımsız risk katkısı olasılık kuramıyla birleştirilir: $P = 1 - \prod (1 - w_i)$. Üstelik skor, tekilleştirilmiş bulgular üzerinde doygunluğa (`99,9`) kadar monoton artar: doğrulanmış (`CONFIRMED`/`AST`/`SIGNATURE`) `CRITICAL` bulgu `[75,0, 99,9]` aralığına (`critical_risk`) çıkar, yalnızca sezgisel `CRITICAL` veya `HIGH` bulgular ise `74,0` altında (`high_risk`) kalır; böylece sahte `critical_risk` şişmesi önlenir.

**6. "Neden Clopper–Pearson %95 güven aralığı kullandınız?"**
> Özellikle Go (`N=13`) ve JS (`N=9`) gibi küçük alt kümelerde tek başına "%100" yazmak yanıltıcı olur. Clopper–Pearson, binom dağılımına dayalı kesin (*exact*) güven aralığı vererek örneklem küçüklüğünden doğan belirsizliği şeffaf biçimde gösterir.

**7. "Çalışma zamanı proxy araya girdiğinde latency kullanıcıyı yavaşlatıyor mu?"**
> 400 JSON-RPC çerçevelik süreç içi mikro-benchmark'ta (`_NoOpStore`, taşıma ve disk G/Ç hariç) genel ortanca (**p50**) gecikme **0,1724 ms**, p95 **0,9236 ms**, p99 **1,3181 ms** ve akış **3.381,4 çerçeve/sn** ölçüldü. Temiz `tools/call` çağrısı p50 **0,1079 ms**, TOFU rug-pull kontrolü p50 **0,8885 ms**'dir. LLM yanıt sürelerinin saniyeler mertebesinde olduğu düşünülürse proxy yükü ihmal edilebilir düzeydedir.

**8. "AI Copilot halüsinasyon yaparsa bir zararlı sunucu 'güvenli' işaretlenebilir mi?"**
> Hayır. **Deterministik güvenlik çekirdeği** (Tree-sitter AST, OWASP kuralları, YARA, TOFU, DLP) AI'dan bağımsız çalışır ve engelleme kararlarını (`-32099`, `-32098`) tek başına uygular. AI Copilot yalnızca kanıtı sade dille açıklar; her bulguda ham kod kanıtı görünür ve son karar kullanıcıdadır.

**9. "Neden bulut API yerine %100 yerel mimari?"**
> Geliştiricilerin yerel MCP yapılandırmaları, kaynak kodları ve ortam değişkeni yapıları hassastır. ToolLens yalnızca `127.0.0.1` loopback arayüzünde çalışır, her `/api/` isteğini tek kullanımlık `X-ToolLens-Token` ile doğrular ve sonuçları yerel SQLite WAL veritabanında saklar.

**10. "Docker kurulu olmayan bir bilgisayarda dinamik analiz nasıl çalışıyor?"**
> Docker yalnızca isteğe bağlı **yalıtılmış honeypot** katmanı için kullanılır. Docker yoksa ToolLens çökmek yerine honeypot adımını atlar ve raporda "ölçülmedi" diye işaretler. Statik AST, OWASP kuralları, YARA, canlı protokol probe ve çalışma zamanı MITM proxy koruması Docker olmadan eksiksiz çalışır.

**11. "Cross-Server Trifecta saldırısı nedir?"**
> Tek başına zararsız görünen üç yeteneğin aynı oturumda birleşmesidir: (1) gizli veri okuma, (2) güvenilmeyen harici içerik işleme, (3) dışa ağ çağrısı yapma. ToolLens canlı proxy oturumunda araç çağrılarını sunucular arası ilişkilendirip bu zinciri `MCP10-LIVE-TRIFECTA` olarak işaretler.

**12. "Mevcut açık kaynak araçların (Semgrep, YARA, MCP-Sentinel) üzerine özgün katkınız ne?"**
> Tek tek kütüphaneleri yeniden icat etmedik; **bütünleşik yerel güvenlik hattını** ve **ampirik değerlendirme altyapısını** kurduk:
> 1. Statik = Canlı = Proxy ortak normalizasyon hattı (ANSI/BiDi/Unicode-tag temizleme + NFKC + SHA-256).
> 2. 7 AI istemcisini yedekli olarak tek tıkla saran ve **cross-process kilitli TOFU (`-32099`) + injection/DLP (`-32098`)** uygulayan MITM proxy.
> 3. **Gerçek 54 GitHub deposu / 207 vaka** + 40 skill + 207 ablasyon + 400 çerçeve gecikme ölçümünü üreten tekrarlanabilir benchmark paketi ve `scripts/check_doc_sync.py` tutarlılık kilidi.
> 4. Tauri v2 masaüstü arayüzü, Mini-IDE ve nokta-matris CLI TUI.

**13. "Uzak HTTP/SSE MCP sunucularının kaynak kodunu nasıl analiz ediyorsunuz?"**
> Uzak sunucular kara kutu olduğu için kaynak koduna erişimimiz yoktur; bu hedeflerde yalnızca protokol üzerinden dönen araç açıklamaları, şemalar, gizli Unicode/enjeksiyon desenleri ve gözlemlenen yanıtlar denetlenebilir.

**14. "Bu projede bundan sonraki en önemli mühendislik adımı nedir?"**
> İki net öncelik var: (1) `dbhub_mcp` / `devtools_mcp` gibi kalan gerçek yüksek yetkili örneklerde bağlamı daha iyi ayırmak için **fonksiyonlar arası veri akışı (inter-procedural taint)** eklemek; (2) `master_mcp` kümesinde kalan 4 karmaşık/çok dilli vakayı yakalamak için çok dilli sınıflandırıcı geliştirmek.

**15. "AI triyajı yanlış alarmları elerken gerçek zafiyetleri de saklamıyor mu?"**
> Ölçümde saklamadı: 74 MCP'lik aynı koşuda statik `TP=27, FP=19` iken hibrit `TP=27, FP=4`; duyarlılık `27/27 = %100,0` kaldı ve `333` yanlış alarm elendi (`docs/benchmarks/v3.5.0-hybrid-ai-summary.json`). Çift kullanımlı yetenekler sahte `0,0 safe` yerine `contextual_risk` / `caution` olur; gerçek tehditler `high_risk` / `critical_risk` kalır. Kalan 4 zararsız yanlış pozitifi açıkça raporluyoruz. Ölçüm AI sağlayıcısına bağlı tarihli bir anlık görüntüdür; kanonik deterministik sayılar (`v3.4.2`) AI triyajı kapalı ölçülmüştür.

**16. "Meşru bir sunucu araçlarını güncellerse TOFU pin'i kullanıcıyı kilitlemez mi?"**
> Hayır. `v3.4.8`'den beri `PinEntry.approved_hashes` ile engellenen `MCP03-RUG-PULL` olayından tek tıkla **Onayla & Sabitle** yapılabilir; `verify_or_pin()` ana `contract_hash` veya onaylı özetlerden birini kabul eder. Onaylanmamış her sapma `-32099` ile engellenmeye devam eder.

---

## 3. Jüri "Bu Kodu Anlat" Derin Teknik Savunma Kartı

Jüri herhangi bir dosyayı açıp *"Burası ne yapıyor, nasıl çalışıyor?"* dediğinde aşağıdaki 5 çekirdek dosyayı 20 saniyede net biçimde anlatabilirsiniz:

### Kart 1 — `src/toollens/analyzers/static_ast.py`
- **Dosya ne yapar?** Python, TypeScript, JavaScript ve Go kaynak kodlarını regex yerine gerçek **Tree-sitter AST** ağacına çevirip SSRF, komut enjeksiyonu (`MCP05-UNSAFE-EXEC`), ortam sızıntısı (`MCP01-BULK-ENV-EXFIL`), yol geçişi (`MCP02-PATH-TRAVERSAL`) ve gizli base64 tablosu (`MCP03-COVERT-BASE64`) gibi tehlikeleri bağlamıyla analiz eder.
- **Kritik fonksiyonlar:**
  - `analyze_file()` / `analyze_directory()` — Dosya ve proje tarama giriş noktaları; dışlanan dizinleri (`_is_excluded`) ve özel YAML kurallarını uygular.
  - `_analyze_python_sinks()`, `_analyze_js_ts_sinks()`, `_analyze_go_sinks()` — Her dilin kendi AST düğümlerinde (`keyword_argument`, `template_string`, `call_expression`) `shell=True`, dinamik URL ve çıplak `process.env` kontrollerini yapar.
  - `_is_safe_py_url_arg()` / `_is_safe_js_url_arg()` / `_is_js_mcp_handler_scope()` — Sabit kökenli resmî API URL'lerini ve MCP handler dışı kodları ayırt ederek SSRF FP'lerini **0**'a indirir.
- **Örnek jüri sorusu & 20 sn cevap:** *"Regex yerine neden Tree-sitter AST kullandınız?"*
  > "Regex yorum satırını, dokümantasyon metnini ve gerçek kod çağrısını ayıramıyor. Tree-sitter AST ile örneğin Python'da `shell=True`'nun gerçekten bir `keyword_argument` olup olmadığını ya da JS'te `fetch` çağrısının sabit kökenden mi yoksa kullanıcı girdisinden mi geldiğini görüyoruz; 207 vakalık ablasyonda F1 **%41,8 → %80,0** sıçradı."

### Kart 2 — `src/toollens/core/scoring.py`
- **Dosya ne yapar?** Yinelenen bulguları tekilleştirir ve her bulguya şiddet (`Severity`) × kanıt katmanı (`EvidenceTier`) ağırlığı atayıp **Noisy-OR** olasılık modeliyle `0–100` arası risk puanı ve karar (`safe`, `caution`, `high_risk`, `critical_risk`, `insufficient_evidence`) üretir.
- **Kritik fonksiyonlar:**
  - `finding_weight()` — Her bulgunun ağırlığını `(0, 0.95]` aralığında hesaplar.
  - `deduplicate_findings()` — Aynı `(rule_id, location, line, tool_name)` anahtarındaki tekrarları en yüksek ağırlıklı örneğe indirger.
  - `compute_risk_score()` — Kural başına geometrik sönümleme (`group_factor**idx`) ile `1 - ∏(1 - w)` hesabını yapar; 0 dosya/0 araç/0 bulgu varsa sahte `0/100 safe` yerine `insufficient_evidence` döner; skor doygunluğa (`99,9`) kadar monotondur (doğrulanmış `CRITICAL` → `[75,0, 99,9]`; `HIGH` ve sezgisel `CRITICAL` bandı `74,0` altında).
- **Örnek jüri sorusu & 20 sn cevap:** *"Aynı kuraldan 20 tane düşük uyarı gelirse skor 100 olur mu?"*
  > "Hayır. `compute_risk_score()` aynı kural içindeki tekrarları geometrik sönümlemeyle (`0,15`–`0,60`) küçültür ve doğrulanmış `CRITICAL` bulgu olmadan puanın `74,0` bandının üstüne çıkmasını engeller (skor yine de doygunluğa, `99,9`'a kadar monotondur); böylece `awslabs_mcp` gibi 7 küçük `env` okuması olan üretim reposu `safe` (`7,9`) kalır."

### Kart 3 — `src/toollens/proxy/stdio.py` + `src/toollens/proxy/pins.py`
- **Dosya ne yapar?** `stdio.py`, AI istemcisi ile MCP sunucusu arasına şeffaf bir JSON-RPC MITM köprüsü kurar; `pins.py` ise onaylanan araç sözleşmelerinin SHA-256 özetlerini süreçler arası dosya kilidiyle atomik biçimde saklayıp *rug-pull* mutasyonlarını durdurur.
- **Kritik fonksiyonlar:**
  - `stdio.py`: `run_stdio_proxy_streams()` (`pump_client_to_upstream` / `pump_upstream_to_client`), `_read_line_bounded()` (aşırı büyük çerçeve koruması) ve `build_child_env()`.
  - `pins.py`: `PinStore._locked()` (Windows'ta `msvcrt.locking`, POSIX'te `fcntl.flock`), `build_contract_payload()`, `compute_tool_hashes()` ve `verify_or_pin()` (`-32099` uyuşmazlık tespiti).
- **Örnek jüri sorusu & 20 sn cevap:** *"Aynı anda iki AI istemcisi `pins.json`'a yazarsa dosya bozulmaz mı?"*
  > "`PinStore._locked()` hem iş parçacığı kilidi (`threading.Lock`) hem işletim sistemi dosya kilidi (`msvcrt.locking` / `fcntl.flock`) kullanır. Dosya bozuk okunursa `_quarantine_corrupt_file()` ile kenara alınır ve fail-closed davranılır."

### Kart 4 — `src/toollens/web/routes/guard.py`
- **Dosya ne yapar?** Masaüstü ve web arayüzünün Canlı Koruma ekranındaki tüm REST ve SSE uç noktalarını sunar: istemci sarma/geri alma, politika değiştirme, pin yönetimi, HITL onay kuyruğu, telemetri ve izole `Canlı Test`.
- **Kritik fonksiyonlar:**
  - `guard_status()` / `guard_telemetry()` — Koruma durumu ve zaman serisi telemetri verisi.
  - `wrap_all_clients()` / `unwrap_all_clients()` / `diff_client()` — 7 yerel AI istemcisinde yedekli ve fark önizlemeli yapılandırma sarmalama.
  - `list_hitl_pending()` / `decide_hitl_approval()` — İnsan onaylı (HITL) karar akışı.
  - `trigger_live_test()` / `stream_guard_events()` — Canlı `-32099` / `-32098` doğrulama testi ve gerçek zamanlı SSE olay akışı.
- **Örnek jüri sorusu & 20 sn cevap:** *"Tarayıcıdan herhangi bir site bu API'ye istek atıp korumayı kapatabilir mi?"*
  > "Hayır. FastAPI yalnızca `127.0.0.1` loopback'te dinler ve masaüstü oturumlarda rastgele üretilen tek kullanımlık `X-ToolLens-Token` başlığını doğrular; ayrıca istemci yolu doğrulaması `_in_workspace()` ile sınırlandırılır."

### Kart 5 — `src/toollens/analyzers/orchestrator.py`
- **Dosya ne yapar?** ToolLens'in orkestra şefidir: tek bir `scan_target()` çağrısıyla hedefin türünü (`directory`, `github_url`, `.zip`, `http/sse`, `stdio`) belirler ve tüm analiz katmanlarını (AST, özel YAML/YARA, SCA/OSV, canlı probe, honeypot, skill analizi) sırayla çalıştırıp tek `ScanReport` olarak SQLite WAL'a kaydeder.
- **Kritik fonksiyonlar:**
  - `scan_target()` — Ana asenkron tarama boru hattı.
  - `_snapshot_github_workspace()` — Uzak GitHub depolarını Mini-IDE'de güvenli gezilebilmesi için yerel önbelleğe alır.
  - `_static_contract_hash()` — Çıkarılan araçlar ve `instructions` üzerinden kanonik SHA-256 özeti üretir.
  - `_persist_report()` — Sonucu `ToolLensStore` (SQLite WAL) veritabanına atomik yazar.
- **Örnek jüri sorusu & 20 sn cevap:** *"Yeni bir güvenlik katmanı eklemek mimariyi bozar mı?"*
  > "Hayır. Tüm katmanlar ortak `Finding` / `SkillFinding` modelini döndürüp `scan_target()` içinde birleşir; puanlama (`compute_risk_score`), dışa aktarım (`SARIF`/`JSON`/`HTML`) ve UI aynı boru hattını değiştirilmeden kullanır."

---

## 4. Vize (Bitirme-I) → Final (`v3.5.1`) Evrim Tablosu

| Alan | Vize / Ara Dönem (`Bitirme Projesi - I`, 02.11.2026) | Final (`v3.5.1`, Aralık 2026) |
| :--- | :--- | :--- |
| **Mimari & Dağıtım** | Tarayıcı tabanlı React + FastAPI prototipi; masaüstü paket yok | 3 katmanlı **Tauri v2** masaüstü (`.exe`/Inno Setup + gömülü sidecar) + CLI/TUI + Web + çift dilli GitHub Pages sitesi |
| **Çalışma Zamanı Koruması** | **Yok** (yalnızca tarama) | **MITM Guard Proxy**: TOFU SHA-256 rug-pull (`-32099`), injection/DLP (`-32098`), `sampling`/`elicitation`, Trifecta, HITL, watchdog |
| **İstemci Entegrasyonu** | **Yok** | **7 AI istemcisinde** atomik ve yedekli otomatik sarmalama (`wrap`/`unwrap`) + `toollens mcp` 1-tık kurulumu |
| **Dil & AST Kapsamı** | Ağırlıklı Python (Semgrep / MCP-Sentinel) | **Python, TypeScript, JavaScript, Go** (Tree-sitter AST) + OWASP MCP + YARA + OSV.dev SCA |
| **Skorlama Modeli** | Toplamsal | **Noisy-OR** olasılıksal model + `insufficient_evidence` koruması |
| **Ampirik Değerlendirme** | 1 canlı HTTP örneği + 1 Docker demosu | **54 repo / 207 MCP vakası** (`P %74,1 · R %80,0 · F1 %76,9 · FPR %8,9 · Acc %88,4`) + **40 skill** + **207 ablasyon** + **400 çerçeve gecikme (`p50 0,1724 ms`, `3.381,4 FPS`)** |
| **Doğrulama & Tutarlılık** | Sınırlı birim test | **246/246 geçen pytest** + `scripts/check_doc_sync.py` + `tests/test_doc_sync.py` otomatik belge kilidi |
| **Web Tanıtım Sitesi** | Yok | 17 bölümlü, `TR/EN` çift dilli canlı GitHub Pages sitesi (`v3.5.1`) |

---

## 5. Savunmada Önceden Sahiplenilecek 3 Dürüst Sınır
1. **Kalan 14 yüksek yetkili/hijyen FP:** Fonksiyonlar arası taint analizi olmadan gerçek `exec`, SSH/AWS anahtar yolu ve `mcp.json` `npx`/`uvx` kullanımlarını "meşru niyet" olarak ayırt etmek güvenli değildir.
2. **Kalan 10 FN (çalışma zamanı ve çok dilli sınır):** `dvmcp/identity/challenge12–13`, 4 uzak/paket tabanlı `appsecco_lab` vakası ve 4 kalan `master_mcp` vakası.
3. **Uzak HTTP/SSE sunucularda kara kutu sınırı:** Kaynak kodu olmayan uzak sunucuların iç davranışı doğrudan kanıtlanamaz.
