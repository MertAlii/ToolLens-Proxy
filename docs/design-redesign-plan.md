# ToolLens yeniden tasarım planı

> Hazırlayan: `claude-designer`, UI/UX ve hareket tasarımı sorumlusu
> Kapsam: `frontend/src` görsel dili, 4 sayfa, Ayarlar modalı, sağa yaslı Copilot paneli, Terminal çekmecesi
> Yöntem: `frontend-design` SKILL.md'deki iki geçişli stüdyo süreci (Pass 1 plan, Pass 2 acımasız öz eleştiri)
> Kural: Bu belge yalnızca plandır. `frontend/` ve `src/` dosyalarını `coordinator` uyguluyor.

---

## Pass 1: Teşhis ve tek görsel kimlik

### 1. Mevcut arayüz neden amatör görünüyor?

`home-white.png`, `home-amoled.png`, `guard-amoled.png` ve `settings-amoled.png` ekran görüntülerini, Seline, Intercom ve Antigravity referanslarıyla yan yana koyduğumuzda sorun tek bir renk ya da tek bir bileşen değil. Sorun, **her şeyin aynı ağırlıkta bağırması**. Somut teşhisler:

| # | Belirti | Nerede | Neden amatör duruyor |
|---|---|---|---|
| 1 | Kart içinde kart. Tarama alanı bir kartın içinde, KPI'lar bir kartın içinde, Guard KPI'ları kart içindeki dört ayrı kutuda. | `ScanPage.tsx` `glass-card`, `GuardPage.tsx` hero | Seline ekranda en fazla 3 kap kullanır. Bizde 8–10 kap var. Göz, nereye bakacağını bilemiyor. Bu tam olarak "SaaS kart kiti" klişesi. |
| 2 | Her yerde aynı `--radius-card: 12px`. | `tokens.css` | Hiyerarşi yok. Buton, giriş alanı, kart ve modal aynı köşe dilini konuşuyor. macOS'ta kontrol 6–8px, grup 10px, pencere 12–14px olur. |
| 3 | Sayılar ve etiketler monospace (`mono-num`): "1 clients", "ENFORCE", "Hazır", "0 korumalı". | KPI şeridi, kenar çubuğu | Monospace küçük veri etiketi, üretilmiş arayüzün en bilinen işaretlerinden biri. Seline sayıları orantılı bir sans fontla ve `tabular-nums` ile yazar. Bizde ise terminal estetiği gösterge paneline sızmış. |
| 4 | Aynı durum üç kez tekrarlanıyor. ENFORCE kenar çubuğu hapında, Guard başlığında "CANLI · ENFORCE" rozetinde ve segment kontrolünde. | `AppShell.tsx`, `GuardPage.tsx` | Gereksiz tekrar güveni azaltır. Bilgi bir kez, doğru yerde verilmeli. |
| 5 | Türkçe ve İngilizce karışık: "Blocked", "SSE Events", "TOFU Pins", "1 clients", "korumalı" (küçük harf), "Live Proxy Attack Test Passed". | Guard KPI'ları, kenar çubuğu | Yarım kalmış bir çeviri gibi duruyor. Bu tek başına bile "bitmemiş ürün" hissi veriyor. |
| 6 | Rengin anlamı yok. Guard'da `0` mavi, `3` kırmızı, `4` yeşil. Ekosistem çubukları yeşil ve mavi dolgu. | `GuardPage.tsx`, `ScanBentoGrid.tsx` | Renk durumu değil, süsü taşıyor. Güvenlik ürününde kırmızı yalnızca gerçek tehdit anlamına gelmeli. |
| 7 | Her olay satırı kırmızı çerçeveli ayrı bir kutu, her satırda bir "AI'a Sor" butonu, her satırda büyük harfli `BLOCK` rozeti. | `GuardEventFeed.tsx` | Alarm yorgunluğu. Intercom gelen kutusunda satırlar çerçevesizdir. Seçim ve hover ile ayrışırlar, eylem sağ panelde olur. |
| 8 | Boş alan yönetimi yok. "Yerel MCP İstemcileri" kartında tek satır ve 200px boşluk var. "Son Taramalar" tam genişlikte boş bir kart. | Genel Bakış | Boş durum bir davet olmalı. Şu an kocaman ölü bir alan. |
| 9 | Disabled birincil buton soluk mavi (`Taramayı Başlat`). | `btn-primary:disabled` | Bozukmuş gibi görünüyor. macOS'ta disabled buton nötr griye döner. Mavi değil. |
| 10 | AMOLED aslında "gri koyu tema": `--bg-panel: #111114` kutular `#000` zemin üzerinde gri bloklar oluşturuyor. Kartlar ayrıca kenarlık da alıyor. | `tokens.css [data-theme="dark"]` | Antigravity referansında yüzeyler neredeyse siyahtır (`#0E0E11` civarı). Grup ayrımı ince çizgiyle yapılır, gri dolgu ile yapılmaz. |
| 11 | Varsayılan Tailwind paleti. `#2563eb`, `#16a34a`, `#dc2626`, `#d97706`. | `tokens.css` | Her Tailwind projesiyle aynı renkler. Marka yok. |
| 12 | Tip ölçeği sıkışık. H1 22px, alt başlık 12px, kart başlığı 14px, KPI 20px mono. 600 ağırlığı her yerde. | Tüm sayfalar | Hiyerarşi ağırlıkla değil boyut ve renkle kurulmalı. Şu an her başlık aynı kalınlıkta, hiçbiri öne çıkmıyor. |
| 13 | Üst şeritte yalnız başına duran bir "Copilot" butonu ve sayfa başlığının sağında süzülen "Auto" hapı. | `AppShell.tsx`, `ScanPage.tsx` | Bütün bir satırı tek bir butona harcıyor. "Auto" ise giriş alanından kopuk duruyor. |
| 14 | Ayarlar'da aynı işi yapan iki kontrol var. `A-` / `A+` ile 4'lü segment aynı yazı boyutunu değiştiriyor. Ayrıca alt bilgide "Kapat" ve "Kaydet" butonları var. | `SettingsModal.tsx`, `AppearanceSection.tsx` | macOS ve Antigravity ayarları anında uygulanır. Kaydet butonu web formu refleksi. Çift kontrol ise kararsızlık gösteriyor. |
| 15 | Rive slotları 30px boyutunda, başlığın yanında küçük bir dekor olarak duruyor. | `RiveSlot name="scan-radar"` | Animasyon bir şey anlatmıyor. Sadece dönüyor. (Ayrıntılar `rive-design-prompts.md` belgesinde.) |
| 16 | Tüm büyük harfli etiketler: "RESMİ AÇIK KAYNAK HEDEFLER", "BLOCK", "PİN_TOFU". Ayrıca "Tara →" link okları. | `ScanBentoGrid.tsx`, `GuardEventFeed.tsx` | `frontend-design` SKILL.md'nin açıkça saydığı şablon izleri. |

**Özet teşhis:** ToolLens şu an "bir güvenlik aracının gösterge paneli şablonu" gibi duruyor. Seline'ı sakin yapan şey beyaz değil. **Kap sayısının azlığı, tek bir vurgu rengi ve sayıların tipografik ağırlığı.** Intercom'u temiz yapan şey **eylemin sağ panelde toplanması**. Antigravity ayarlarını iyi yapan şey **satır tabanlı gruplar ve anında uygulama**. Biz bu üç dersin hiçbirini uygulamamışız. Sadece görünüşlerini taklit etmişiz.

### 2. Tek görsel kimlik: Hassas Optik Güvenlik Enstrümanı

ToolLens bir "dashboard" değil, bir **ölçüm aletidir**. Bir MCP sunucusunu merceğin altına koyar, odaklar ve bir okuma verir. Kimliğin bütün kararları bu metafordan çıkar:

- **Mercek ve okuma:** Her ekranın tek bir "okuması" vardır. Genel Bakış'ta son taramanın kararı, Canlı Koruma'da proxy durumu, Benchmark'ta Precision. O okuma büyük ve sakin yazılır. Geri kalan her şey küçük ve gridir.
- **Kalibrasyon ölçeği (imza motifi):** İnce, kılcal bir çentik cetveli (`.tl-scale`). Mercek odak halkasındaki ya da kumpas üzerindeki derecelendirme gibidir. **Yalnızca gerçek bir ölçüm gösterildiğinde** kullanılır. Bütün cesaretimizi buraya harcıyoruz. Gerisi sessiz kalır.
- **macOS masaüstü zanaatı:** 13px gövde metni, sistem benzeri kontroller, `⌘`/`Ctrl` kısayolları, anında uygulanan ayarlar, üst bar yok.
- **Seline sakinliği:** Ekranda en fazla 3 kap, gölge yok, renk yalnızca durum için.
- **Steep editoryal disiplini:** Başlıklar cümle düzeninde, etiket yerine açık cümleler, büyük harf yok, gereksiz üst etiket (eyebrow) yok.
- **Intercom yaslı Copilot:** Sağda sabit bir panel. Satıra tıklamak bağlamı Copilot'a taşır. Satır başına buton yok.
- **Antigravity AMOLED ayarları:** İki bölmeli modal, satır tabanlı gruplar, saf siyah zemin.

### 3. Renk token'ları

Altı temel token var. Bunların adları Copilot widget sözleşmesiyle (`copilot-generative-ui-prompt.md`) **birebir aynı**. Böylece aynı değişkenler hem uygulamayı hem Copilot widget'larını boyar.

| Token | Rol | Light | AMOLED Dark |
|---|---|---|---|
| `--bg` | Pencere zemini (canvas, kenar çubuğu) | `#FAFAFA` | `#000000` |
| `--surface` | Kap yüzeyi (liste grubu, modal, Copilot paneli) | `#FFFFFF` | `#0E0E11` |
| `--subtle` | Hover, seçili satır, segment izi, kod zemini | `#F2F2F4` | `#17171B` |
| `--border` | Kılcal çizgi (1px) | `#E6E6EA` | `#1F1F25` |
| `--fg` | Birincil metin, okuma rakamları | `#111113` | `#F2F2F4` |
| `--muted` | İkincil metin, eksen, açıklama | `#6B6B76` | `#8E8E98` |
| `--accent` | Tek vurgu: birincil eylem, odak halkası, link | `#0057FF` | `#3D8BFF` |

> [!IMPORTANT]
> `--accent` "Optik Mavi"dir. Tailwind `#2563EB` değil. Bu renk mercek kaplamasının soğuk mavisine yakındır. Light zeminde `#0057FF` beyaz üzerinde yaklaşık 5.5:1, AMOLED'de `#3D8BFF` siyah üzerinde yaklaşık 6.3:1 kontrast verir. Vurgu **yalnızca** şu yerlerde kullanılır: birincil buton, klavye odak halkası, metin linkleri, seçili segment içindeki aktif metin, Copilot'un bağlam rozeti. Grafikler ve sayılar vurgu rengi almaz.

**Durum (severity) token'ları:** Bunlar marka rengi değildir, yalnızca anlam taşır.

| Token | Light metin | Light zemin (`*-bg`) | AMOLED metin | AMOLED zemin (`*-bg`) |
|---|---|---|---|---|
| `--safe` / `--safe-bg` | `#12805C` | `#E8F5EF` | `#34C77B` | `#0B2017` |
| `--caution` / `--caution-bg` | `#A15C00` | `#FBF1E1` | `#F5A524` | `#261A06` |
| `--high` / `--high-bg` | `#C2410C` | `#FCEDE5` | `#FF7A45` | `#2A130A` |
| `--critical` / `--critical-bg` | `#D1242F` | `#FCEBEC` | `#FF5257` | `#2B0D0F` |

Zemin tonları alfa değil **opak** hex'tir. Böylece AMOLED üzerinde siyahın içine "sis" gibi yayılmazlar ve widget'larda öngörülebilir olurlar. Light metin renklerinin hepsi beyaz üzerinde en az 4.9:1 kontrast verir.

**Geriye dönük takma adlar.** Geçiş sırasında hiçbir bileşen kırılmasın diye eski adlar yeni token'lara bağlanır. Bu takma adlar faz 3'te silinecek:

```css
--bg-canvas: var(--bg);       --bg-sidebar: var(--bg);
--bg-panel: var(--surface);   --bg-surface: var(--surface);
--bg-subtle: var(--subtle);   --bg-hover: var(--subtle);
--ink-strong: var(--fg);      --ink-primary: var(--fg);
--ink-secondary: var(--muted);--ink-muted: var(--muted);
--hairline: var(--border);    --system-blue: var(--accent);
```

**Kaldırılanlar:** `--card-shadow` (`none` yapılır; kaplar gölgesiz olur, yalnızca modal ve popover gölge alır), `--bar-fill-*`, `--tabs-pill-shadow`, `--mono-icon-filter`, alfa tabanlı `*-bg` değerleri.

### 4. Tipografi

- **UI fontu: `Instrument Sans`** (OFL lisanslı). Türkçe karakterlerin tamamını destekler. Ağırlık ekseni 400–700, genişlik ekseni 75–100 arasıdır. Adı ve çizimi doğrudan "enstrüman" metaforundan geliyor. Inter veya sistem fontu gibi varsayılan bir seçim değil. `frontend/public/fonts/` altına **self-host** edilir. CDN kullanılmaz.
  - Yedek zincir: `"Instrument Sans", -apple-system, "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif`
  - Sayılar her yerde `font-variant-numeric: tabular-nums` ile yazılır.
- **Kod fontu: `JetBrains Mono`**. **Yalnızca** gerçek kod için kullanılır: JSON-RPC hata kodları (`-32099`), dosya yolları, komutlar, hash'ler, Terminal çekmecesi. Sayı, etiket ya da durum için kullanılmaz.
- **Okuma rakamları** (karar puanı, Precision): `Instrument Sans`, `font-stretch: 87.5%`, ağırlık 500. Hafif dar ve sakin bir rakam, kalın ve bağıran bir rakam değil.

**Tip ölçeği** (taban 13px, macOS gövde boyutu; oran yaklaşık 1.2):

| Token | px (ölçek 1.0) | Ağırlık | Satır yüksekliği | Kullanım |
|---|---|---|---|---|
| `--text-caption` | 11 | 500 | 14 | Eksen, zaman damgası, kısayol tuşu |
| `--text-meta` | 12 | 400 | 16 | İkincil açıklama, tablo yardımcı metni |
| `--text-body` | 13 | 400 | 18 | Gövde, satır, kontrol |
| `--text-title` | 15 | 600 | 20 | Bölüm başlığı (liste grubu, modal bölümü) |
| `--text-page` | 22 | 600 | 28 | Sayfa başlığı (her sayfada bir kez) |
| `--text-readout` | 32 | 500 | 36 | KPI şeridi rakamları |
| `--text-verdict` | 56 | 500 | 56 | Ekranın tek okuması (karar puanı, Precision) |

Ağırlık kuralı şöyle: gövdede 400, vurguda 500, başlıkta 600. 700 kullanılmaz. Başlık harf aralığı `-0.011em`, okuma rakamlarında `-0.02em`.

**Yazı boyutu ölçekleme:** `html { font-size: calc(13px * var(--ui-scale)); }`. Tüm tip token'ları `rem` cinsinden tanımlanır (`--text-body: 1rem`, `--text-caption: 0.846rem` vb.). `--ui-scale` değerleri: `Küçük 0.923`, `Normal 1`, `Büyük 1.077`, `Çok büyük 1.154`. Boşluklar `px` olarak kalır. Böylece metin büyüdüğünde yerleşim dağılmaz, yalnızca satırlar yükselir. Tarayıcı yakınlaştırması da ayrıca desteklenir.

### 5. Boşluk, köşe ve çizgi kuralları

- **Izgara:** 4px. Kullanılan adımlar yalnızca `4 · 8 · 12 · 16 · 24 · 32 · 48`.
- **Kap iç boşluğu:** 16px (yoğun liste) veya 20px (okuma alanı). Sayfa yatay boşluğu 32px, 900px altında 16px.
- **Köşe hiyerarşisi** (iç içe geçen her katmanda köşe artar):

| Token | Değer | Kullanım |
|---|---|---|
| `--r-xs` | 4px | `kbd`, satır içi kod, durum noktası kabı |
| `--r-sm` | 6px | Segment içindeki seçim, küçük ikon butonu, satır hover zemini |
| `--r-md` | 8px | Buton, giriş alanı, select |
| `--r-lg` | 10px | Liste grubu, KPI şeridi, widget |
| `--r-xl` | 14px | Modal, Copilot kompozitör kabı |
| `--r-full` | 999px | Yalnızca toggle anahtarı ve durum noktası |

- **Hap (pill) yasağı:** Durum hapları kaldırılıyor. Durum her zaman `●` nokta ve cümle düzeninde bir kelime ile gösterilir (`● Engellendi`). Renk nokta ve metindedir, zemin yoktur.
- **Çizgi:** Ayrım her zaman 1px `--border` ile yapılır. Gölge yalnızca katmanlarda kullanılır: modal `0 24px 64px -16px rgb(0 0 0 / .28)`, popover `0 8px 24px -8px rgb(0 0 0 / .18)`. AMOLED'de gölge yerine `--border` kullanılır.
- **Hareket:** `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`. Basma 120ms, giriş 200ms, çıkış 140ms. Sayfa yüklenirken kademeli (stagger) giriş animasyonu **yok**. Hareket yalnızca kullanıcının eylemine yanıt verir: çekmece açılması, satır seçimi, kararın oturması. `prefers-reduced-motion` açıkken tüm geçişler 0ms olur ve Rive state'leri son karede durur.

### 6. Kabuk (Shell) mimarisi

Üst bar yok. Üç sütun ve bir çekmece var:

```
┌────────────┬──────────────────────────────────────────┬──────────────────────┐
│ Sidebar    │ Canvas (içerik max 1040px, sola yaslı)    │ Copilot (yaslı)      │
│ 224px      │                                          │ 368px · 320–440      │
│ --bg       │ --bg                                     │ --surface            │
│            │                                          │ sol kenar --border   │
│            │                                          │                      │
│            ├──────────────────────────────────────────┤                      │
│            │ Terminal çekmecesi (yalnızca canvas)      │                      │
│            │ kapalı 28px · açık 240px (160–480)       │                      │
└────────────┴──────────────────────────────────────────┴──────────────────────┘
```

- Kenar çubuğu ve canvas aynı `--bg` rengindedir. Ayrım 1px dikey çizgiyle yapılır (Seline gibi). Kenar çubuğu ayrı bir gri blok değildir.
- Copilot paneli açıkken canvas daralır, üzerine binmez. 1180px altında Copilot sağdan kayan bir sheet olur. 900px altında kenar çubuğu soldan kayan bir çekmece olur.
- Canvas içeriği, Copilot açıkken bile **sola yaslı** kalır ve `max-width: 1040px` ile sınırlanır. Ortalanmış içerik, Copilot açılıp kapandığında zıplıyor.

**Kenar çubuğu:**

```
┌────────────────────────┐
│ [◎] ToolLens           │  marka: 20px logo + 15px/600 isim
│                        │
│ ▣ Genel bakış      D   │  kısayol harfi yalnızca hover'da (11px --muted)
│ ◈ Canlı koruma  ●  G   │  ● = proxy canlıysa 6px --safe noktası (tek durum göstergesi)
│ ⬡ Eklentiler       S   │
│ ▤ Benchmark        B   │
│                        │
│          (boşluk)      │
│                        │
│ ─────────────────────  │
│ ⌁ Copilot        ⌘I    │  Copilot anahtarı buraya taşındı (üst şerit kalktı)
│ ›_ Terminal      ⌘J    │
│ ⚙ Ayarlar        ⌘,    │
│ ─────────────────────  │
│ ● Docker  ● AI 1       │  11px --muted, tıklanınca Ayarlar › Ortam açılır
└────────────────────────┘
```

- `ENFORCE` hapı **kaldırıldı**. Politika bilgisi yalnızca Canlı Koruma sayfasında görünür. Kenar çubuğunda sadece "canlı mı" noktası kalır.
- Aktif öğe stili: `--subtle` zemin, `--r-sm` köşe, metin `--fg` ve 500 ağırlık. Vurgu rengi kullanılmaz. Pasif öğeler `--muted` renktedir.

### 7. Sayfa wireframe'leri

Ortak sayfa başlığı kalıbı şöyle: solda başlık (`--text-page`) ve altında tek cümlelik açıklama (`--text-meta`, `--muted`), sağda **sayfanın tek birincil eylemi**. Başlığın yanında ikon veya Rive dekoru yok.

#### 7.1 Genel bakış (`ScanPage.tsx`)

Ekranın okuması: **son taramanın kararı**. Henüz tarama yoksa okuma alanında boş durum daveti görünür.

```
 Genel bakış
 MCP sunucularını, depoları ve yerel klasörleri tarayın.

 ┌──────────────────────────────────────────────────────────────────────────┐
 │ [⌥ GitHub]  github.com/modelcontextprotocol/servers        [⚙]  [ Tara ] │  44px komut alanı = mercek
 └──────────────────────────────────────────────────────────────────────────┘
   GitHub deposu algılandı. Honeypot kapalı.                                  12px --muted, alanın altında

 ┌─ Son karar ──────────────────────────────────────────────────────────────┐
 │  [scan-spectrum 64px]   72                          Dikkat               │
 │                         ╵╵╵╵╵╵╵╵╵│╵╵╵╵╵╵╵╵╵╵╵╵╵╵╵╵╵   3 yüksek, 5 orta bulgu│
 │                         0       risk puanı      100  server-filesystem    │
 │                                                       2 dakika önce  Raporu aç │
 └──────────────────────────────────────────────────────────────────────────┘

 ┌──────────────┬──────────────┬──────────────┐
 │ Korunan      │ Engellenen   │ Taranan      │   KPI şeridi: tek kap, 3 metrik
 │ 4 / 7        │ 3            │ 242          │   32px/500 rakam, 12px --muted etiket
 │ istemci      │ son 24 saat  │ eklenti      │
 └──────────────┴──────────────┴──────────────┘

 Son taramalar                         Tümü      Yerel istemciler            Yönet
 ──────────────────────────────────────────      ─────────────────────────────────
 ● server-filesystem     72  2 dk önce           Codex CLI        1 sunucu  Korunuyor
 ● server-memory         18  dün                 Claude Desktop   3 sunucu  Korumasız  Koru
 ● ./my-mcp              41  3 gün önce          Cursor           0 sunucu
```

- **Komut alanı** sayfanın tek "kontrol"üdür. Kart içinde değil, doğrudan canvas üzerindedir. Algılanan tür (`GitHub`, `HTTP/SSE`, `stdio`, `Yol`) alanın **içinde** solda küçük bir etiket olarak görünür. Ayrı "Auto" hapı kaldırıldı. `⚙` ikonu seçenekler popover'ını açar (Honeypot, Araştırma, Kimlik başlıkları). Odakta 3px `--accent` %24 opaklıkta halka çıkar.
- **Son karar** okuma alanı imza motifi `.tl-scale`'i kullanır. Puan rakamı `--text-verdict` ile `--fg` renginde yazılır. Karar kelimesi (`Güvenli`/`Dikkat`/`Kritik`) severity renginde ve 15px/600'dür. Renk bu ekranda yalnızca burada kullanılır.
- **KPI şeridi** 5 metrikten 3'e indirildi. "Docker Honeypot: Hazır" bir metrik değil, bir durumdur. Kenar çubuğunun altına taşındı. "Korumalı Proxy: 0" ile "Yerel MCP Sunucusu: 1" tek bir anlamlı metrikte birleşti: `Korunan 4 / 7 istemci`.
- **Alt listeler** kap içinde değil. Başlık, 1px çizgi ve satırlardan oluşur. Seline'ın liste dili budur, kart değildir.
- **Ekosistem ve resmi hedefler** bloğu kaldırıldı. Resmi hedefler, Son taramalar boşken boş durum davetinin içine taşındı: "Henüz tarama yok. Bir örnekle başlayın: `server-memory`, `server-filesystem`." Her biri tıklanınca taramayı başlatır. Ekosistem dağılımı Eklentiler sayfasına taşındı.
- Tarama sürerken: okuma alanındaki `scan-spectrum` taramayı gösterir, rakam `—` olur ve altında "Araçlar okunuyor… 4/12" yazar. Rapor gelince `ReportView` okuma alanının **altında** açılır. Ayrı bir sayfa açılmaz.

#### 7.2 Canlı koruma (`GuardPage.tsx`)

Ekranın okuması: **proxy durumu cümlesi ve 24 saatlik engelleme izi**.

```
 Canlı koruma                                  [ Enforce │ Audit │ Strict ]  [ Saldırı testi ]
 MCP araç çağrılarını gerçek zamanlı denetler ve rug-pull girişimlerini engeller.

 ┌──────────────────────────────────────────────────────────────────────────┐
 │ [guard-prism 96px]  Proxy dinliyor. 4 sunucu korunuyor.                   │
 │                     Son 24 saatte 3 çağrı engellendi, 61 çağrıya izin verildi.│
 │                     ▁▁▂▁▁▁▁▁█▁▁▁▁▁▁▁▂▁▁▁▁▁▁▁   24 saatlik engelleme izi   │
 └──────────────────────────────────────────────────────────────────────────┘

 Akış   İstemciler 7   Sözleşmeler 4   Toksik akışlar                 ● Bağlı
 ═════  ─────────────────────────────────────────────────────────────────────
 Zaman     Karar          Sunucu              Yöntem        Neden
 20:15:34  ● Engellendi   live-test-server    tools/call    Görünmez Unicode talimatı
 20:15:34  ● Engellendi   live-test-server    tools/call    Gizli talimat enjeksiyonu
 20:15:34  ● Engellendi   live-test-server    tools/list    Sözleşme değişti  f24cf1… → 5e530b…
 20:15:34  ● Sabitlendi   live-test-server    tools/list    İlk sözleşme kaydedildi
```

- **KPI kutuları kaldırıldı.** Dört renkli kutunun yerini tek bir durum cümlesi ve bir sparkline aldı. Sayılar cümlenin içinde, `tabular-nums` ve 500 ağırlıkla yazılır.
- **"CANLI · ENFORCE" rozeti kaldırıldı.** Politika yalnızca segment kontrolünde görünür. Canlılık bilgisi sekme satırının sağındaki `● Bağlı` göstergesindedir.
- **Olay akışı bir tablodur.** Satırlar çerçevesizdir ve 36px yüksekliktedir. Hover'da `--subtle` zemin alır. Satıra tıklanınca satır seçilir ve Copilot paneli o olayın bağlamıyla açılır ("Ne oldu?" kartı). Satır başına "AI'a Sor" ve açılır ok butonu **yok**. Ham neden kodları (`MCP03-UNICODE-STEGO`) insan dilinde yazılır. Kodun kendisi satırın detayında `JetBrains Mono` ile görünür.
- **Saldırı testi sonucu** büyük yeşil bir banner değil. Tablonun en üstüne geçici bir satır olarak eklenir: "Saldırı testi geçti: rug-pull `-32099` ve enjeksiyon `-32098` ile engellendi." Ayrıca `guard-prism` animasyonunda `blockRugPull` ve `blockInjection` tetiklenir.
- Sekmeler alt çizgi stilindedir: aktif sekme `--fg` rengi ve 2px `--fg` alt çizgi, pasifler `--muted`. Kutu içinde segment olarak çizilmez.

#### 7.3 Eklentiler ve skills (`SkillsPage.tsx`)

Ekranın okuması: **riskli öğe sayısı ve tek bir dağılım çubuğu**.

```
 Eklentiler ve skills                                              [ Yeniden tara ]
 Claude, Codex ve Cursor'daki skill, hook ve eklentileri denetler.

 12 öğe dikkat istiyor. 230 öğe güvenli.
 ███████████████████████████████████████████████████████▌▌▌   tek ince çubuk (6px)
 ● Güvenli 230   ● Dikkat 9   ● Kritik 3

 [ ⌕ Ara…                    ]   [ Tümü │ Dikkat isteyen │ Güvenli ]   Kaynak: Tümü ▾

 Ad                         Kaynak          Tür      Karar        Son tarama
 ───────────────────────────────────────────────────────────────────────────
 ● shell-exec-hook          Claude Code     Hook     Kritik       bugün
   ▸ Kullanıcı onayı olmadan `curl | sh` çalıştırıyor.  Copilot'a sor   Düzeltmeyi göster
 ● pdf-reader               Codex           Skill    Dikkat       bugün
 ● git-helper               Cursor          Eklenti  Güvenli      dün
```

- Varsayılan filtre "Dikkat isteyen"dir. Kullanıcıya önce 230 güvenli öğeyi değil, 12 riskli öğeyi gösteriyoruz.
- Satır genişletildiğinde altında tek bir açıklama cümlesi ve iki metin eylemi görünür. Ayrı bir kart açılmaz.
- Dağılım çubuğu, eski yeşil ve mavi dolgulu iki çubuğun yerini aldı. Oranlar artık gerçek oranlar.

#### 7.4 Benchmark (`BenchmarkPage.tsx`)

Ekranın okuması: **Precision**. İmza motifi `.tl-scale` ikinci ve son kez burada kullanılır.

```
 Benchmark                                                    [ Benchmark'ı çalıştır ]
 ToolLens'in tespit doğruluğu, etiketli 412 örnek üzerinde ölçüldü.

 ┌──────────────────────────────────────────────────────────────────────────┐
 │ [benchmark-seal 72px]   98.6%                 Recall 95.1%    FPR 0.8%    │
 │                         ╵╵╵╵╵╵╵╵╵╵╵╵╵╵╵╵╵╵╵╵│╵  F1 96.8%      Süre 41 sn   │
 │                         Precision  hedef ≥ 95%                           │
 │                         Doğrulandı: 17 Aralık, veri seti v3, commit a1b2c3d │
 └──────────────────────────────────────────────────────────────────────────┘

 Kategori bazında                                   Karışıklık matrisi
 ──────────────────────────────────────────         ─────────────────────────
 MCP01 Araç zehirleme      ██████████████  100%                Tahmin +  Tahmin −
 MCP02 Rug-pull            █████████████▌   97%     Gerçek +     196        10
 MCP03 Gizli talimat       ████████████▌    94%     Gerçek −       3       203
 …
```

- Kategori çubukları tek renktir (`--fg` %80). Hedefin altında kalan kategori `--caution` noktası ve metniyle işaretlenir. Çubuğun kendisi boyanmaz.
- Doğrulama satırı Steep tarzı bir dipnottur. Tarih, veri seti ve commit tam cümle olarak yazılır, orta noktalarla birleştirilmez.

### 8. Ayarlar modalı: iki bölmeli, tek tema seçici

Antigravity referansındaki gibi: 760×560, `--surface` zemin, `--r-xl` köşe. Sol bölme `--bg` renginde.

```
┌──────────────────────┬───────────────────────────────────────────────────────┐
│ [⌕ Ayarlarda ara  ]  │ Görünüm                                            ✕  │
│                      │ ToolLens'in nasıl görüneceğini seçin.                 │
│ Genel                │                                                       │
│ Görünüm          ◀   │ Tema                                                  │
│ Copilot ve modeller  │  ┌──────┐   ┌──────┐   ┌──────┐                       │
│ Koruma ve proxy      │  │ ░░░░ │   │ ████ │   │ ░░██ │   88×56 küçük resim    │
│ Ortam                │  └──────┘   └──────┘   └──────┘                       │
│ Güncellemeler        │   Açık       Koyu      Otomatik                       │
│                      │                                                       │
│                      │ ┌───────────────────────────────────────────────────┐ │
│                      │ │ Yazı boyutu                  [Küçük│Normal│Büyük│Çok büyük] │
│                      │ │ Tüm arayüzdeki metni ölçekler.                     │ │
│                      │ ├───────────────────────────────────────────────────┤ │
│                      │ │ Dil                                  [ Sistem  ▾ ] │ │
│                      │ │ Türkçe, English veya sistem dili.                  │ │
│                      │ ├───────────────────────────────────────────────────┤ │
│                      │ │ Hareketi azalt                       [ Sistem  ▾ ] │ │
│                      │ │ Animasyonları ve Rive sahnelerini durdurur.        │ │
│                      │ └───────────────────────────────────────────────────┘ │
│ ToolLens 1.3.0       │                                                       │
└──────────────────────┴───────────────────────────────────────────────────────┘
```

- **Tek tema kontrolü:** Uygulamanın her yerinde tema yalnızca bu macOS tarzı 3'lü küçük resim seçicisiyle değiştirilir. Küçük resimler 88×56px boyutundadır, `--r-md` köşe alır, seçiliyken 2px `--accent` halka ve kalın etiketle işaretlenir. `ThemePickerCards.tsx` tek kaynaktır. Başka bir yerde (onboarding, kenar çubuğu, Genel sekmesi) Açık/Koyu kartı veya anahtarı **bulunmaz**. Otomatik küçük resim çapraz bölünmüş olarak çizilir (macOS gibi).
- **Yazı boyutu:** Yalnızca 4'lü segment var. `A-`/`A+` ve "100%" göstergesi kaldırıldı. Önizleme ayrı bir kutu değil. Değişiklik anında tüm modale yansıdığı için zaten önizleme oluyor.
- **Satır tabanlı gruplar:** Her ayar solda ad (13px/500) ve altında açıklama (12px `--muted`), sağda kontrolden oluşur. Gruplar `--r-lg` köşeli ve `--border` çizgili bir kap içindedir. Satırlar arasında 1px çizgi bulunur.
- **Anında uygulama:** "Kapat/Kaydet" alt bilgisi kaldırıldı. API anahtarı gibi doğrulama gerektiren alanlar kendi satırında "Doğrula" metin butonuna sahiptir. `Esc` ve `✕` modalı kapatır.
- Sol bölmede arama, eşleşen satırı vurgulayıp o bölüme atlar. Sürüm bilgisi sol bölmenin altında yer alır.

### 9. Yaslı Copilot paneli (`AiAssistantDrawer.tsx`)

Intercom Copilot referansı esas alınır: asistan cevapları **balon değil, belge** gibi görünür.

```
┌──────────────────────────────────────┐
│ [ink 20] Copilot          Bağlam ▾ ⇥ │  başlık 44px: copilot-ink durumu, bağlam, paneli kapat
│          Canlı koruma › olay 20:15:34│  12px --muted bağlam yolu
├──────────────────────────────────────┤
│ Olayı inceledim, sözleşmeyi karşılaş- │
│ tırdım.                          ›   │  12px --muted araç izi (açılabilir)
│                                      │
│ Ne oldu                              │  15px/600
│ live-test-server, tools/list yanıtın-│
│ da araç tanımını sessizce değiştirdi.│
│ Proxy isteği -32099 ile durdurdu.    │
│                                      │
│ ┌ Rug-pull engellendi ─────────────┐ │  toollens-widget (en fazla 380px)
│ │ f24cf1…  →  5e530b…   2 alan değişti│
│ └──────────────────────────────────┘ │
│                                      │
│              ┌─────────────────────┐ │
│              │ Bu güvenli mi?      │ │  kullanıcı mesajı: sağda, --subtle balon
│              └─────────────────────┘ │
├──────────────────────────────────────┤
│ Önerilenler                       ✕  │
│  Sözleşmeyi sıfırla                  │  takip önerileri (Intercom "Follow ups")
│  Bu sunucuyu yeniden tara            │
├──────────────────────────────────────┤
│ ┌──────────────────────────────────┐ │
│ │ Bu sayfa hakkında sorun…      ↑  │ │  kompozitör: --r-xl, 1px --border
│ └──────────────────────────────────┘ │
└──────────────────────────────────────┘
```

- Panel her zaman **bulunduğunuz sayfanın bağlamını** taşır. Tablo satırına tıklamak bağlamı günceller. Kullanıcıya "hangi tarama?" diye sormaz.
- Asistan metni 13px ve 20px satır yüksekliğiyle, en fazla 72 karakter genişliğinde yazılır. `###` başlıkları 15px/600'dür.
- Değişiklik yapan araç çağrıları (`wrap_client`, `restore_client`, `reset_pin`) `balanced` politikada satır içi bir onay satırı olarak görünür: "Claude Desktop yapılandırması sarmalanacak. [Onayla] [Vazgeç]".
- Widget'lar `copilot-generative-ui-prompt.md` sözleşmesine uyar. Ortama yalnızca bu belgedeki 6 temel token ve severity token'ları enjekte edilir.

### 10. Terminal çekmecesi (`TerminalPanel.tsx`)

```
 kapalı (28px, canvas'ın altında, her zaman görünür):
 ├──────────────────────────────────────────────────────────────────────────┤
 │ ›_  proxy: tools/call live-test-server izin verildi (12 ms)          ⌃  │  12px mono, son satır
 └──────────────────────────────────────────────────────────────────────────┘

 açık (240px, 160–480 arası sürüklenebilir):
 ├═══════════════════ sürükleme tutamacı ═══════════════════════════════════┤
 │ Çıktı   Proxy günlüğü                                Temizle  Kopyala  ⌄ │
 │ $ toollens scan github.com/modelcontextprotocol/servers                   │
 │ ✓ 12 araç okundu                                                         │
 │ ! MCP03 gizli talimat: tools/read_file açıklaması                         │
 └──────────────────────────────────────────────────────────────────────────┘
```

- Çekmece yalnızca canvas sütununu kaplar. Kenar çubuğunun ve Copilot'un altına uzanmaz.
- Zemin Light'ta `--subtle`, AMOLED'de `#000` olur. Uygulamada `JetBrains Mono` font ailesinin göründüğü tek geniş alan burasıdır.
- `⌘J` ile açılır ve kapanır. `--ease-drawer` ile 220ms'de yükselir. Kapalı şerit, son satırı gösterdiği için "bir şey oluyor mu?" sorusunu sayfayı terk etmeden yanıtlar.

### 11. Dosya bazında uygulama kontrol listesi

Kural: **her dosya 450 satırın altında**. Satırlar mevcut sayımlara göre verilmiştir. Sıra, bağımlılık sırasıdır.

| # | Dosya | Eylem | Hedef LOC |
|---|---|---|---|
| 1 | `frontend/public/fonts/InstrumentSans-Variable.woff2`, `JetBrainsMono-Variable.woff2` | Ekle (self-host, OFL lisans dosyalarıyla birlikte) | — |
| 2 | `frontend/src/styles/tokens.css` (147) | Yeniden yaz: 7 temel token, severity, tip ölçeği `rem`, köşe, hareket, `--ui-scale`, geriye dönük takma adlar | ≤ 200 |
| 3 | `frontend/src/styles/base.css` (yeni) | `@font-face`, `html` ölçek, gövde, odak halkası, `.tl-scale` imza motifi, `prefers-reduced-motion` | ≤ 160 |
| 4 | `frontend/src/styles/glass.css` (399) | `controls.css` olarak yeniden adlandır, sadeleştir: `btn-*`, `field`, `segmented`, `tabs-underline`, `list-group`, `row`, `kbd`, `status-dot`. `glass-pill`, `bento-enter`, `--stagger` silinsin | ≤ 300 |
| 5 | `frontend/src/lib/theme.tsx` (265) | `uiScale` durumu (4 adım) ve `reducedMotion` (sistem/açık/kapalı), `data-theme` ile `--ui-scale` yazımı | ≤ 300 |
| 6 | `frontend/src/lib/i18n.ts` (415) | `i18n/tr.ts`, `i18n/en.ts`, `i18n/index.ts` olarak böl. Tüm İngilizce sızıntıları çevir ("Blocked", "SSE Events", "clients", "TOFU Pins") | her biri ≤ 260 |
| 7 | `frontend/src/components/layout/Sidebar.tsx` (yeni) | `AppShell` içinden çıkar. ENFORCE hapını kaldır, Copilot, Terminal ve Ayarlar alt grubunu ve durum satırını ekle | ≤ 180 |
| 8 | `frontend/src/components/layout/AppShell.tsx` (273) | Üst aksiyon şeridini sil. 3 sütun ve canvas içi Terminal yerleşimi, sola yaslı `max-width: 1040px`, `⌘J` kısayolu | ≤ 160 |
| 9 | `frontend/src/components/ui/PageHeader.tsx` (yeni) | Başlık, açıklama ve sağ eylem yuvası | ≤ 60 |
| 10 | `frontend/src/components/ui/Readout.tsx` (yeni) | Okuma rakamı ve `.tl-scale` cetveli, `value/min/max/target/tone` prop'ları | ≤ 140 |
| 11 | `frontend/src/components/ui/KpiStrip.tsx` (yeni) | Tek kap, 2–4 metrik | ≤ 90 |
| 12 | `frontend/src/components/ui/GlassPrimitives.tsx` (248) | `Primitives.tsx` olarak yeniden adlandır: `ToggleSwitch`, `Segmented`, `StatusDot`, `ListGroup`, `SettingRow` | ≤ 260 |
| 13 | `frontend/src/pages/ScanPage.tsx` (276) | Komut alanı (`CommandField.tsx` olarak ayır), son karar okuması, KPI şeridi, iki liste | ≤ 220 |
| 14 | `frontend/src/components/scan/CommandField.tsx` (yeni) | Tür algılama etiketi, seçenekler popover'ı, başlık satırları | ≤ 200 |
| 15 | `frontend/src/components/scan/ScanBentoGrid.tsx` (274) | **Sil.** Yerine `OverviewLists.tsx` (Son taramalar ve Yerel istemciler) | ≤ 200 |
| 16 | `frontend/src/components/scan/ReportView.tsx` (412) | `VerdictReadout.tsx` (≤ 120) ve `FindingsTable.tsx` (≤ 240) olarak böl | — |
| 17 | `frontend/src/pages/GuardPage.tsx` (259) | KPI kutularını sil. Durum cümlesi, sparkline, segment ve test butonu ekle | ≤ 200 |
| 18 | `frontend/src/components/guard/GuardEventFeed.tsx` (173) | Çerçevesiz tablo, satır seçimiyle Copilot bağlamı, insan dilinde nedenler | ≤ 220 |
| 19 | `frontend/src/components/guard/GuardPanels.tsx` (260) | Alt çizgi sekmeleri, istemci, sözleşme ve toksik akış tabloları aynı satır diliyle | ≤ 280 |
| 20 | `frontend/src/pages/SkillsPage.tsx` (303) | Dağılım çubuğu, arama ve filtre, genişleyebilir satırlar | ≤ 280 |
| 21 | `frontend/src/pages/BenchmarkPage.tsx` (336) | `Readout` ile Precision okuması, kategori çubukları, karışıklık matrisi | ≤ 300 |
| 22 | `frontend/src/components/layout/SettingsModal.tsx` (404) | Kabuk ve navigasyona indir. Bölümleri `settings/*Section.tsx` dosyalarına taşı. Alt bilgi butonlarını sil | ≤ 200 |
| 23 | `frontend/src/components/settings/AppearanceSection.tsx` (84) | Tek tema seçici, 4'lü yazı boyutu, dil, hareket | ≤ 140 |
| 24 | `frontend/src/components/ui/ThemePickerCards.tsx` (148) | macOS 88×56 küçük resimler, tek kaynak. Başka yerlerde kullanımı kaldır | ≤ 150 |
| 25 | `frontend/src/components/settings/AiProviderSection.tsx` (408) | `SettingRow` diline geçir. Sağlayıcı kartını `ProviderRow.tsx` olarak ayır | ≤ 280 |
| 26 | `frontend/src/components/layout/AiAssistantDrawer.tsx` (349) | Başlık, bağlam yolu, takip önerileri, kompozitör. Mesaj listesi `CopilotMessages.tsx` içinde | ≤ 300 |
| 27 | `frontend/src/components/layout/CopilotMessages.tsx` (155) | Belge tarzı asistan metni, araç izi satırı, onay satırı. Widget render'ı `coordinator`'ın `CopilotWidget`'ında | ≤ 260 |
| 28 | `frontend/src/components/layout/TerminalPanel.tsx` (286) | 28px kapalı şerit ve sürüklenebilir açık durum, canvas içi konum | ≤ 280 |
| 29 | `frontend/src/components/ui/RiveSlot.tsx` (103), `RiveFallbacks.tsx` (233) | Yeni sahne adları (`guard-prism`, `scan-spectrum`, `copilot-ink`, `benchmark-seal`), `isDark` girişi, reduced-motion'da statik son kare | ≤ 120 / ≤ 240 |
| 30 | `frontend/src/components/onboarding/SplashWelcome.tsx` (258) | Tema kartlarını kaldır (tema yalnızca Ayarlar'da). `toollens-splash-lens` sahnesini tek sahne olarak kullan | ≤ 200 |
| 31 | `docs/assets/*.png` | Uygulamadan sonra 4 ekran görüntüsünü Light ve AMOLED için yenile | — |

---

## Pass 2: Acımasız öz eleştiri ve keskinleştirilmiş mimari

`frontend-design` SKILL.md'nin istediği gibi Pass 1'i "benzer bir brief'e verilecek varsayılan cevap" testinden geçirdim. Bulduklarım ve yaptığım değişiklikler aşağıda:

### Eleştiri 1: KPI şeridi üç sayfada tekrar ediyordu
İlk taslakta Genel bakış, Canlı koruma ve Benchmark sayfalarının hepsi Seline tarzı bir KPI şeridiyle açılıyordu. Bu, Seline'ın görünüşünü kopyalayıp dersini atlamak demek. Üç sayfa aynı şablon olunca ürün yine "dashboard kit" gibi duruyor.
**Değişiklik:** KPI şeridi **yalnızca Genel bakış'ta** var ve 3 metrikle sınırlı. Canlı koruma bir **cümle ve sparkline** kullanıyor. Benchmark bir **okuma ve cetvel** kullanıyor. Eklentiler bir **dağılım çubuğu** kullanıyor. Dört sayfanın dört farklı okuma biçimi var. Her biri kendi verisinin doğasından geliyor.

### Eleştiri 2: İmza motifi her yere yayılınca imza olmaktan çıkıyordu
İlk taslakta `.tl-scale` cetveli Guard KPI'larında, Copilot widget'larında ve kenar çubuğunda da vardı. Her yerde olan bir motif süse dönüşür.
**Değişiklik:** Cetvel **sadece iki yerde** kullanılıyor: risk puanı okuması ve Benchmark Precision okuması. Yani yalnızca gerçek bir ölçek üzerinde gerçek bir ölçüm olduğunda. Copilot'un Risk Gauge widget'ı cetveli taklit etmez, yarım daire bir gösterge kullanır. Böylece uygulamanın kendi imzası widget'larla karışmaz.

### Eleştiri 3: Kap sayısı hâlâ fazlaydı
Pass 1'deki Genel bakış'ta komut alanı, son karar, KPI şeridi ve iki liste kartı vardı. Toplam 5 kap.
**Değişiklik:** Komut alanı kendi kenarlığı olan bir **giriş alanıdır**, kap değildir. Alt listeler başlık ve çizgiyle yazılır, kart değildir. Geriye **2 kap** kalıyor: son karar ve KPI şeridi. Kural her sayfa için geçerli: **en fazla 3 kap.** Canlı koruma'da 1, Benchmark'ta 1, Eklentiler'de 0 kap var.

### Eleştiri 4: Durum hapları kılık değiştirip geri gelmişti
İlk tablo taslağında `Korunuyor`/`Korumasız` için zeminli haplar vardı.
**Değişiklik:** Bütün durumlar `StatusDot` bileşeni ve metinden oluşuyor. Zemin rengi (`*-bg`) yalnızca iki yerde kullanılıyor: satır içi kritik uyarı satırında ve Copilot widget'larında. Uygulama yüzeyinde zeminli hap **sıfır**.

### Eleştiri 5: Vurgu rengi sızıyordu
Taslakta aktif kenar çubuğu öğesi, aktif sekme ve grafik çubukları da `--accent` alıyordu. Böylece mavi yine her yerdeydi.
**Değişiklik:** Aktif navigasyon `--subtle` zemin ve `--fg` metin kullanıyor. Aktif sekme `--fg` alt çizgi kullanıyor. Grafikler `--fg` %80 kullanıyor. Bir ekranda `--accent` rengini taşıyan öğe sayısı normalde **1–2** (birincil buton ve odak). Kullanıcı mavi gördüğünde orada tıklanacak bir şey olduğunu bilir.

### Eleştiri 6: AMOLED kontrastı ve katman ayrımı
`--surface: #0E0E11` ile `--bg: #000` arasındaki fark bazı OLED panellerde görünmeyebilir. O zaman kap sınırı yalnızca çizgiye kalır, bu da iyidir. Ancak `--border` değeri `#1F1F25` ilk taslakta `rgba(255,255,255,.06)` idi ve çok silikti.
**Değişiklik:** `--border` opak `#1F1F25` oldu. Bu değer `#000` üzerinde de `#0E0E11` üzerinde de aynı görünür. `--muted: #8E8E98` siyah üzerinde yaklaşık 6.4:1 kontrast verir (eski `#6e6e77` değeri yaklaşık 3.9:1 ile AA'nın altındaydı).

### Eleştiri 7: Yoğun ızgaralar ve Copilot genişliği
Kenar çubuğu 224px, Copilot 368px olunca 1280px ekranda canvas'a yaklaşık 688px kalıyor. İki sütunlu alt listeler ve 3'lü KPI bu genişlikte sıkışıyor.
**Değişiklik:** Canvas `container-type: inline-size` kullanıyor. 760px'in altında alt listeler tek sütuna, KPI şeridi 3'ten yatay kaydırılabilir satıra değil **dikey 3 satıra** iniyor. Olay tablosundaki "Neden" sütunu ise ikinci satıra kayıyor. Media query değil container query kullanıyoruz, çünkü sıkışmanın nedeni pencere değil Copilot paneli.

### Eleştiri 8: Kopya hâlâ sistem diliyle yazılmıştı
Taslakta "TOFU Pinler", "SSE Bağlı" ve "Proxy Policy" gibi ifadeler vardı.
**Değişiklik:** Kullanıcının dili kullanılıyor: "Sözleşmeler" (TOFU yalnızca açıklama metninde geçiyor), "Bağlı", "Koruma modu". Butonlar ne yapacaklarını söylüyor: "Tara", "Saldırı testi", "Benchmark'ı çalıştır", "Koru". Bir eylemin adı akış boyunca değişmiyor: "Koru" butonuna basınca bildirimde "Korunuyor" yazıyor.

### Eleştiri 9: Font seçimi riski
Instrument Sans güçlü ve konuya uygun bir seçim. Ancak self-host edilmezse Windows'ta Segoe UI'a düşer ve kimlik kaybolur.
**Değişiklik:** Font `woff2` variable dosyası olarak paketlenir ve `<link rel="preload">` ile yüklenir (yaklaşık 70 KB). `font-display: swap` kullanılır. Yedek fontun metrik farkını kapatmak için `size-adjust: 101%` tanımlanır. Kenar çubuğu ve rakamlar ilk karede zıplamaz.

### Eleştiri 10: Chanel testi, çıkarılan son aksesuar
Taslakta Genel bakış komut alanının altında "Dene: server-memory, server-filesystem" önerileri **her zaman** görünüyordu.
**Değişiklik:** Öneriler yalnızca hiç tarama yokken, boş durumun içinde görünüyor. İlk taramadan sonra bir daha görünmüyorlar. Ekranda kalıcı olan her öğe kendine yer kazandırmak zorunda.

### Keskinleştirilmiş son mimari (özet)

```
Kimlik        Hassas Optik Güvenlik Enstrümanı. Her ekranın tek bir okuması var.
Renk          --bg --surface --subtle --border --fg --muted + tek --accent (#0057FF / #3D8BFF)
              severity yalnızca anlam için; zeminli hap yok
Tip           Instrument Sans (UI ve rakam, tabular-nums), JetBrains Mono (yalnızca kod)
              13px taban, rem ölçek, --ui-scale ile 4 adım
İmza          .tl-scale cetveli, yalnızca risk puanı ve Precision okumasında
Kabuk         Sidebar 224 | Canvas sola yaslı ≤1040 + Terminal çekmecesi | Copilot 368
              üst bar yok; Copilot ⌘I, Terminal ⌘J, Ayarlar ⌘,
Sayfa başına  Genel bakış: komut alanı, son karar, KPI(3), iki liste
okuma         Canlı koruma: durum cümlesi, sparkline, olay tablosu
              Eklentiler: riskli sayısı, dağılım çubuğu, filtreli tablo
              Benchmark: Precision okuması, kategori çubukları, matris
Kap sınırı    Ekran başına en fazla 3 kap; gölge yalnızca modal ve popover'da
Ayarlar       2 bölme, satır grupları, tek tema seçici, 4'lü yazı boyutu, anında uygulama
Hareket       Yalnızca eyleme yanıt; sayfa girişinde stagger yok; reduced-motion = 0ms
```

> [!NOTE]
> Rive sahnelerinin ayrıntılı spesifikasyonları için `docs/rive-design-prompts.md`, Copilot widget sözleşmesi için `docs/copilot-generative-ui-prompt.md` belgelerine bakın. Bu üç belge aynı token adlarını kullanır.
