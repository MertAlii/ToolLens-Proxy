# ToolLens Rive tasarım spesifikasyonları ve promptları

> Hazırlayan: `claude-designer`
> Hedef: `rive/*/scene.rml` içindeki 4 ilkel sahneyi, "Hassas Optik Güvenlik Enstrümanı" kimliğine uygun 5 stüdyo kalitesinde sahneyle değiştirmek.
> Kullanım: Her spesifikasyondaki İngilizce prompt bloğu Rive Editor'da bir tasarımcıya, Rive AI'a ya da ayrı bir Rive oturumuna olduğu gibi yapıştırılabilir.
> Token kaynağı: `docs/design-redesign-plan.md` §3.

---

## 1. Mevcut sahneler neden basit ve amatör görünüyor?

Dört dosya da (`toollens-splash-lens`, `guard-shield`, `scan-radar`, `copilot-orb`) aynı kalıbı tekrarlıyor: **bir `Ellipse`, bir `Polygon`, bir `TrimPath` yayı ve ölçeği 0.92 ile 1.08 arasında gidip gelen bir "nefes" döngüsü.** Somut sorunlar:

| # | Sorun | Kanıt | Sonuç |
|---|---|---|---|
| 1 | **Tüm keyframe'ler `interpolationType="linear"`.** | Dört dosyada da her `KeyFrameDouble` linear. | Ease ve yay (spring) yok. Hareket mekanik ve ucuz görünüyor. Apple ve Emil Kowalski hassasiyeti yavaşlayan çıkış eğrisinden gelir. |
| 2 | **Renkler sabit kodlanmış ve temayı bilmiyor.** | `FF2563EB`, `FF22C55E`, `FF93C5FD`. | AMOLED'de doygun Tailwind mavisi parlıyor, Light'ta yeşil kalkan sönük kalıyor. Ayrıca yeni `--accent` (`#0057FF` / `#3D8BFF`) ile uyuşmuyor. |
| 3 | **İlkel geometri metafor taşımıyor.** | "İris" 6 köşeli bir `Polygon` stroke. "Kalkan" yeşil bir altıgen. | Bunlar ikon değil, yer tutucu. Gerçek bir diyafram, örtüşen ve dönen kanatlardan (blade) oluşur. Altıgen kalkan ise her güvenlik şablonunun klişesi. |
| 4 | **Durumlar arasında anlam farkı yok.** | `guard-shield`: `EnforcePulse` ve `AttackBlockedAlert`, ikisi de ölçek ve opaklık nabzı. Fark yalnızca hızda. | Kullanıcı "engellendi" anını "normal"den ayıramıyor. Bir saldırının durdurulması fiziksel bir olay gibi hissettirmeli: sapma, kırılma, geri sekme. |
| 5 | **Sonsuz döngüler dikkat çalıyor.** | `IdleSweep` ve `EnforcePulse` sürekli loop. | `frontend-design` SKILL.md'ye göre kullanıcı tetiklemediği hareket yalnızca dikkat çekmek için ve az kullanılmalı. Sürekli nabız atan bir ikon gürültüdür. |
| 6 | **Artboard boyutu ile render boyutu uyumsuz.** | `SplashLens` 200×200, `GuardShield` 120×120 ama uygulamada 30–34px render ediliyor. | 2–3px stroke'lar 30px'te alt piksele düşüp bulanıklaşıyor. Detaylar kayboluyor, geriye bulanık bir halka kalıyor. |
| 7 | **Işık ve malzeme yok.** | Tek `SolidColor` dolgu, gradyan, maske ya da specular ışık yok. | "Optik" bir ürünün animasyonunda cam, kırılma ve kenar parlaması olmalı. Şu an düz bir vektör ikon görüyoruz. |
| 8 | **Reduced-motion ve statik son kare tanımlı değil.** | Girişler arasında `reducedMotion` yok. | Erişilebilirlik ayarı açık olsa bile döngüler devam ediyor. |

**Sonuç:** Mevcut sahneler "animasyonlu ikon"; bizim ihtiyacımız ise **durumu fiziksel olarak anlatan küçük enstrüman mekanizmaları**.

---

## 2. Ortak sahne kuralları (5 sahnenin hepsi için)

- **Tema:** Her artboard bir `ToolLensTheme` ViewModel'ine bağlanır. Color property'leri `accent`, `fg`, `muted`, `surface`, `bg`, `safe`, `caution`, `critical` adlarını taşır ve frontend bunları CSS token'larından besler. Data binding kullanılamayan runtime'lar için ek olarak bir `isDark` (`boolean`) girişi bulunur. Bu giriş, 0ms süreli bir blend state ile iki palet arasında geçiş yapar.
- **Erişilebilirlik:** Her state machine'de bir `reducedMotion` (`boolean`) girişi vardır. `true` olduğunda tüm geçişler 0ms olur, döngüler son kareye kilitlenir ve tetikleyiciler yalnızca son durumu gösterir.
- **Döngü yasağı:** Bekleme durumunda sürekli hareket yoktur. İzin verilen tek bekleme hareketi her 6–8 saniyede bir, 600ms süren **tek bir specular parlama**dır. Bu da `reducedMotion` açıkken kapanır.
- **Eğriler** (Rive'da Cubic veya Elastic interpolation olarak girilir):

| Ad | Rive ayarı | Kullanım |
|---|---|---|
| `ease-out-expo` | Cubic `0.22, 1, 0.36, 1` | Açılma, oturma, giriş |
| `ease-in-out-quart` | Cubic `0.76, 0, 0.24, 1` | Süpürme, tarama geçişi |
| `ease-drawer` | Cubic `0.32, 0.72, 0, 1` | Mekanik kanat hareketi |
| `spring-snappy` | Elastic, amplitude `1.0`, period `0.42` (yaklaşık stiffness 380, damping 30) | Kilitlenme, yerine oturma |
| `spring-rebound` | Elastic, amplitude `1.15`, period `0.32` (yaklaşık stiffness 520, damping 22) | Kötü paketin geri sekmesi |
| `exit-fast` | Cubic `0.4, 0, 1, 1` | Kaybolma (≤ 140ms) |

- **Stroke kuralı:** Render boyutunda en ince çizgi **1px**, ana çizgi **1.5px** olacak şekilde ölçeklenir. Her artboard'un render boyutu aşağıda verilmiştir. Artboard, render boyutunun tam 2 katı olarak tasarlanır (retina için).
- **Gölge ve glow yok.** Derinlik yalnızca gradyan, maske ve opaklıkla kurulur. Neon parlaması kullanılmaz.
- **Dosya adları:** `rive/<sahne>/scene.rml` ve dışa aktarılan `frontend/public/rive/<sahne>.riv`. State machine adı her sahnede `Main`. Frontend'deki `RiveSlot` bu adı kullanacak.

**Ortak palet** (ViewModel varsayılanları):

| Property | Light | AMOLED Dark |
|---|---|---|
| `bg` | `#FAFAFA` | `#000000` |
| `surface` | `#FFFFFF` | `#0E0E11` |
| `fg` | `#111113` | `#F2F2F4` |
| `muted` | `#6B6B76` | `#8E8E98` |
| `border` | `#E6E6EA` | `#1F1F25` |
| `accent` | `#0057FF` | `#3D8BFF` |
| `safe` | `#12805C` | `#34C77B` |
| `caution` | `#A15C00` | `#F5A524` |
| `critical` | `#D1242F` | `#FF5257` |
| `glass` (yeni, yalnızca Rive) | `#DCE6FF` @ 60% | `#1A2A4D` @ 70% |
| `specular` (yeni, yalnızca Rive) | `#FFFFFF` @ 90% | `#FFFFFF` @ 55% |

---

## 3. `toollens-splash-lens`: mekanik diyafram ve optik mercek

**Render:** Splash'ta 160px, uygulama içi logo yuvasında 20px (statik son kare). **Artboard:** 320×320.

### Görsel yön
Bir objektif lensinin önden görünüşü. Dışta ince, işlenmiş metal hissi veren bir **gövde halkası** var. Üzerinde 60 kılcal çentikten oluşan bir **odak ölçeği** bulunur. İçeride **7 kavisli diyafram kanadı** örtüşerek kapalı başlar. Yükleme ilerledikçe kanatlar dönerek açılır ve ortada derin, hafif mavi bir **cam göz** belirir. Açılma tamamlanınca camın üst-sol kenarında bir **specular ışık** 120° süpürür. Aynı anda camın içinde ince bir **kırılma halkası** (refraction ring) bir kez genişleyip söner. Bu, ToolLens'in "odaklandı" anıdır. Sahne logo ile aynı silüeti taşır, sonunda logoya dönüşebilir.

### Katman hiyerarşisi
```
Artboard SplashLens (320×320)
├── Housing (group)
│   ├── HousingRing          Ellipse 288, stroke 3 → border, iç gradyan surface→bg
│   ├── FocusScale           60 × Rectangle 1×8 (her 5.'si 1×14), muted @ 70%, radial dizilim
│   └── IndexMark            Triangle 6×6, accent, saat 12 yönünde
├── Aperture (group, clip: Ellipse 220)
│   ├── Blade_01 … Blade_07  Kavisli kanat path, fill fg @ 92% → muted gradyan, stroke 1 border
│   │                        her biri kendi pivotunda (gövde kenarı) dönüyor
│   └── BladeShadow          Ellipse 220, inner radial gradyan, bg @ 40% (örtüşme derinliği)
├── Glass (group, clip: ApertureOpening)
│   ├── GlassBody            Ellipse 140, radial gradyan glass → accent @ 18% → bg
│   ├── RefractionRing       Ellipse 96, stroke 1.5 accent @ 0→60%→0, scale 0.6→1.25
│   ├── InnerIris            Ellipse 44, fill fg @ 85% (göz bebeği)
│   └── Specular             Path (yay şeritli hilal), fill specular, TrimPath + rotation
└── LockTick                 Path (12 yönünde 2px çentik), accent, yalnızca ready'de görünür
```

### Motion timing
| Faz | Süre | Eğri | Ne oluyor |
|---|---|---|---|
| `Closed` | statik | — | Kanatlar kapalı, `FocusScale` %40 opak |
| `Opening` | `progress` 0→100'e bağlı (blend state, 1D) | `ease-drawer` | Kanatlar 0°'den 38°'ye döner, açıklık 0'dan 140px'e çıkar. `FocusScale` her 10% ilerlemede bir çentik `accent` rengine boyanır |
| `Ready` (tetikleyici) | 900ms | — | 0–260ms: kanatlar 38°'den 46°'ye `spring-snappy` ile oturur, hafif aşma (overshoot) yapar. 120–720ms: `Specular` 120° süpürür (`ease-in-out-quart`). 200–800ms: `RefractionRing` 0.6'dan 1.25'e büyür, opaklık 0→60→0 (`ease-out-expo`). 260ms: `LockTick` 0'dan 1'e ölçeklenir (`spring-snappy`) |
| `Rested` | statik + 7 saniyede bir 600ms specular | `ease-in-out-quart` | Splash kapanmadan önce bekleme |
| `Exit` (tetikleyici) | 240ms | `exit-fast` | Housing hariç her şey %0 opaklığa iner, Housing 0.92'ye küçülür |

### State machine girişleri (`Main`)
| Ad | Tür | Aralık / anlam |
|---|---|---|
| `progress` | `number` | 0–100. Backend ön yükleme yüzdesi (blend state ekseni) |
| `ready` | `trigger` | Yükleme bitti, kilitlenme anını oynat |
| `exit` | `trigger` | Splash kapanıyor |
| `isDark` | `boolean` | Palet seçimi (ViewModel yoksa) |
| `reducedMotion` | `boolean` | `true` ise doğrudan `Rested` son karesi |

### Kopyalanabilir prompt
```text
Design a Rive artboard named "SplashLens" (320×320, rendered at 160px and 20px) for ToolLens, a desktop MCP security scanner whose identity is a "precision optical security instrument" in clean minimalist craft.

SUBJECT: The front view of a precision camera lens with a mechanical iris aperture.
- Housing: a thin machined ring (Ø288, 3px stroke in {border}) with a subtle inner radial gradient from {surface} to {bg}. Around it, a focus scale of 60 hairline ticks (1×8px; every 5th tick 1×14px) in {muted} at 70% opacity, plus a small {accent} index triangle at 12 o'clock.
- Aperture: exactly 7 curved, overlapping iris blades clipped to a Ø220 circle, each rotating around its own pivot on the housing edge (true camera iris mechanics, not a polygon). Blade fill: gradient {fg} 92% → {muted}; 1px {border} edge; an inner radial shadow (bg 40%) to sell the overlap depth.
- Glass: revealed inside the opening — a Ø140 glass body with a radial gradient {glass} → {accent} 18% → {bg}; a Ø44 pupil in {fg} 85%; a crescent-shaped specular highlight in {specular}; and a Ø96 refraction ring (1.5px {accent}).
- A tiny 2px {accent} lock tick at 12 o'clock that appears only when ready.

THEME: Bind all colors to a ViewModel "ToolLensTheme" (accent, fg, muted, surface, bg, border, glass, specular). Defaults — Light: bg #FAFAFA, surface #FFFFFF, fg #111113, muted #6B6B76, border #E6E6EA, accent #0057FF, glass #DCE6FF@60%, specular #FFFFFF@90%. AMOLED Dark: bg #000000, surface #0E0E11, fg #F2F2F4, muted #8E8E98, border #1F1F25, accent #3D8BFF, glass #1A2A4D@70%, specular #FFFFFF@55%. Also add a boolean input "isDark" that switches palettes with a 0ms blend for runtimes without data binding.

STATE MACHINE "Main":
- Inputs: number "progress" (0–100), trigger "ready", trigger "exit", boolean "isDark", boolean "reducedMotion".
- "Opening": a 1D blend state driven by "progress": blades rotate 0°→38° (cubic 0.32,0.72,0,1), opening grows 0→140px, and one focus-scale tick turns {accent} per 10% of progress.
- On "ready" (900ms total): blades settle 38°→46° with an elastic spring (amplitude 1.0, period 0.42 — slight overshoot, no wobble after 260ms); specular sweeps 120° across the glass from 120ms to 720ms (cubic 0.76,0,0.24,1); refraction ring scales 0.6→1.25 while opacity goes 0→60%→0 from 200ms to 800ms (cubic 0.22,1,0.36,1); lock tick pops in at 260ms with the same spring.
- "Rested": fully static, except one 600ms specular glint every 7 seconds.
- On "exit": 240ms, everything except the housing fades to 0 and the housing scales to 0.92 (cubic 0.4,0,1,1).
- If "reducedMotion" is true, jump straight to the final "Rested" frame with no glint.

RULES: No glows, no drop shadows, no neon, no continuous spinning or breathing loops. Every keyframe must use the named cubic or elastic easing — never linear. Minimum stroke 1px at render size. The final frame must read as a calm, closed-loop logo mark at 20px.
```

---

## 4. `guard-prism`: optik prizma ve paket kapısı

**Render:** Canlı koruma okuma alanında 96px, kenar çubuğu durum noktasının yerinde 16px (statik). **Artboard:** 192×192.

### Görsel yön
Ortada dikey duran, keskin kenarlı bir **cam prizma** (üçgen kesitli, hafif izometrik). Soldan küçük, yuvarlatılmış dikdörtgen **paketler** (JSON-RPC mesajları, 10×6px kapsüller) yatay bir hat boyunca gelir. **Zararsız paketler** prizmaya girer, kırılarak hafifçe aşağı bükülür ve sağdan `fg` renginde sakin bir şekilde çıkar. Prizmanın içinden geçerken bir anlık ince bir `accent` spektrum çizgisi bırakırlar. **Kötü niyetli paket** (`-32099` rug-pull veya `-32098` enjeksiyon) prizma yüzeyine çarptığı an durur. Yüzeyde kısa ve keskin bir **çatlak deseni** belirir, paket 3–4 üçgen kıymığa bölünür ve kıymıklar `spring-rebound` ile geriye ve yukarı sekip söner. Prizma yüzeyi kırmızı değil, `critical` renginde 1px kenar çizgisiyle **bir kez** yanar ve söner. Politika moduna göre prizmanın geometrisi değişir: `audit` modunda prizma yarı saydamdır ve kötü paketi de geçirir ama işaretler. `enforce` normal moddur. `strict` modunda prizmanın önünde ikinci bir ince cam plaka belirir.

### Katman hiyerarşisi
```
Artboard GuardPrism (192×192)
├── Rail                    Line, 1px muted @ 40%, y=96, x 0→192 (paket hattı)
├── PacketLane (group)
│   ├── Packet_Benign_A/B/C Rounded rect 10×6 r3, fill fg @ 80%  (havuz: 3 adet yeniden kullanılır)
│   └── Packet_Malicious    Rounded rect 10×6 r3, fill critical, iç 1px specular çizgi
├── Prism (group, pivot merkez)
│   ├── PrismBack           Triangle path, fill glass, stroke 1 border
│   ├── PrismFace           Triangle path (ön yüz), linear gradyan glass → surface @ 0%
│   ├── PrismEdge           Path (ön kenar), stroke 1.5 fg @ 60%
│   ├── SpectrumTrail       Path (prizma içi kırılma yolu), stroke 1 accent, TrimPath
│   ├── Specular            Thin path along the top edge, specular, TrimPath
│   └── AlertEdge           PrismEdge kopyası, stroke 1.5 critical, opacity 0
├── StrictPlate             Rounded rect 4×72 r2, fill glass, stroke 1 border, opacity 0 (strict modunda)
├── CrackPattern            5 kırık çizgi path, stroke 1 critical, TrimPath 0
└── Shards (group)
    └── Shard_01 … Shard_04 Küçük üçgenler, fill critical
```

### Motion timing
| Olay | Süre | Eğri | Ne oluyor |
|---|---|---|---|
| `Idle` | statik + 8 saniyede bir specular | `ease-in-out-quart` | Prizma sabit, ray soluk |
| `allowPulse` (tetikleyici) | 720ms | — | 0–260ms: paket raydan prizmaya kayar (`ease-out-expo`). 260–440ms: prizma içinde `SpectrumTrail` çizilir (TrimPath 0→1), paket 6° aşağı bükülür. 440–720ms: paket sağdan çıkar ve %0 opaklığa iner (`exit-fast`). Birden fazla tetik gelirse 3 paketlik havuz sırayla kullanılır |
| `blockRugPull` (tetikleyici, `-32099`) | 900ms | — | 0–220ms: kırmızı paket yaklaşır (`ease-out-expo`). 220ms: çarpma, paket 0 hıza durur. 220–320ms: `CrackPattern` TrimPath 0→1 (`exit-fast`), `AlertEdge` opaklığı 0→100%. 300–820ms: 4 kıymık geri ve yukarı saçılır, ±40° döner, `spring-rebound` ile yavaşlar, opaklık 0'a iner. 320–900ms: `AlertEdge` ve `CrackPattern` söner (`ease-out-expo`). Prizma 1.5px sola itilip `spring-snappy` ile geri döner |
| `blockInjection` (tetikleyici, `-32098`) | 900ms | — | Rug-pull ile aynı, ancak çatlak yerine prizma yüzeyinde **yatay bir tarama çizgisi** paketi "okur" (0–180ms). Ardından paket kıymıklara değil, **toza** dağılır: 8 adet 1.5px nokta. Böylece iki engelleme türü görsel olarak ayırt edilebilir |
| `policy` değişimi | 320ms | `spring-snappy` | 0 audit: prizma opaklığı %45, `PrismEdge` kesik çizgi. 1 enforce: normal. 2 strict: `StrictPlate` 0'dan 1'e ölçeklenip prizmanın 18px önüne kayar |
| `throughput` | sürekli (blend) | — | 0–1 arası değer `Rail` opaklığını %20'den %60'a çıkarır. Trafik yoksa ray neredeyse görünmez |

### State machine girişleri (`Main`)
| Ad | Tür | Aralık / anlam |
|---|---|---|
| `policy` | `number` | `0` audit, `1` enforce, `2` strict |
| `allowPulse` | `trigger` | İzin verilen her `tools/call` / `tools/list` olayı (frontend saniyede en fazla 4 kez tetikler) |
| `blockRugPull` | `trigger` | `-32099` sözleşme değişikliği engellendi |
| `blockInjection` | `trigger` | `-32098` enjeksiyon veya DLP engellendi |
| `throughput` | `number` | 0–1, son 60 saniyelik normalize trafik |
| `isDark` | `boolean` | Palet seçimi |
| `reducedMotion` | `boolean` | `true` ise paket animasyonları yok, yalnızca `AlertEdge` 400ms yanıp söner |

> Eski `guard-shield` sözleşmesi uyumu: `state >= 2` yerine `blockRugPull`/`blockInjection`, `attackBlocked` yerine `blockRugPull` kullanılır. `RiveSlot` geçiş süresince iki ismi de eşler.

### Kopyalanabilir prompt
```text
Design a Rive artboard named "GuardPrism" (192×192, rendered at 96px; a static 16px variant must still read) for ToolLens's live MCP proxy guard. Identity: precision optical security instrument, Apple-grade restraint. Replace any notion of a "shield" with an optical glass prism acting as a packet gate.

SUBJECT:
- A horizontal packet rail (1px {muted} at 40%) runs through the center at y=96.
- A crisp vertical glass prism with a triangular cross-section in light isometric view sits at center: back face filled {glass} with a 1px {border} stroke; front face with a linear gradient {glass} → transparent; front edge 1.5px {fg} at 60%; a thin {specular} highlight along the top edge.
- Packets are tiny rounded capsules (10×6, radius 3). Benign packets are {fg} at 80%. A malicious packet is {critical} with a 1px inner {specular} line. Use a pool of 3 benign packets plus 1 malicious packet.
- Hidden until needed: a crack pattern (5 short jagged 1px {critical} strokes on the prism face), 4 small triangular {critical} shards, 8 dust dots (1.5px), a duplicate front edge "AlertEdge" in {critical}, and a "StrictPlate" (4×72, radius 2, {glass} fill, {border} stroke) that sits 18px in front of the prism.

THEME: Bind colors to ViewModel "ToolLensTheme" (accent, fg, muted, surface, border, critical, glass, specular). Light: fg #111113, muted #6B6B76, surface #FFFFFF, border #E6E6EA, accent #0057FF, critical #D1242F, glass #DCE6FF@60%, specular #FFFFFF@90%. AMOLED Dark: fg #F2F2F4, muted #8E8E98, surface #0E0E11, border #1F1F25, accent #3D8BFF, critical #FF5257, glass #1A2A4D@70%, specular #FFFFFF@55%. Add a boolean "isDark" fallback.

STATE MACHINE "Main":
- Inputs: number "policy" (0 audit, 1 enforce, 2 strict), trigger "allowPulse", trigger "blockRugPull", trigger "blockInjection", number "throughput" (0–1), boolean "isDark", boolean "reducedMotion".
- allowPulse (720ms): the packet slides from the left into the prism (0–260ms, cubic 0.22,1,0.36,1). Inside the prism a thin {accent} refraction trail draws via TrimPath while the packet bends 6° downward (260–440ms). The packet exits right and fades out (440–720ms, cubic 0.4,0,1,1). Cycle through the 3-packet pool so rapid triggers overlap gracefully.
- blockRugPull (900ms, JSON-RPC -32099): the red packet approaches (0–220ms, expo-out) and stops dead on the prism face. The crack pattern draws in 100ms, AlertEdge flashes to 100% once, and the packet shatters into 4 shards that ricochet back and up with ±40° spin, decelerating with an elastic spring (amplitude 1.15, period 0.32), then fade. The prism nudges 1.5px left and springs back (elastic amplitude 1.0, period 0.42). Everything returns to rest by 900ms.
- blockInjection (900ms, JSON-RPC -32098): same impact, but first a horizontal scan line sweeps the packet (0–180ms) and the packet dissolves into 8 dust dots instead of shards, so the two block types are visually distinct.
- policy (320ms elastic spring): audit = prism at 45% opacity with a dashed front edge (blocked packets pass through but flash AlertEdge); enforce = default; strict = StrictPlate scales in and slides into place.
- throughput: a blend on rail opacity from 20% to 60%.
- reducedMotion: no packet travel; a block shows only a 400ms AlertEdge flash.
- Idle is static except one 600ms specular glint every 8 seconds.

RULES: Never turn the whole prism red; red only appears on the attacking packet, the crack, and one edge flash. No glows, no shadows, no continuous pulsing, no linear keyframes. Minimum stroke 1px at render size.
```

---

## 5. `scan-spectrum`: optik spektrum taraması ve karar işareti

**Render:** Genel bakış "Son karar" okuma alanında 64px, liste satırında 16px (yalnızca statik karar işareti). **Artboard:** 128×128.

### Görsel yön
Apple'ın ses kaydı ve Siri spektrum disiplininde **17 ince dikey çubuk** (1.5px genişlik, 4px aralık) yatay bir sıra halinde durur. Tarama sırasında çubuklar soldan sağa ilerleyen bir **odak penceresi** içinde yükselir. Pencere bir mercek gibi davranır: içindeki çubuklar `accent` rengine boyanır ve uzar, dışındakiler `muted` renkte ve kısa kalır. Bu, "araçlar tek tek okunuyor" hissini verir. `progress` değeri pencerenin konumunu belirler. Tarama bitince çubuklar ortaya doğru **çöker**, tek bir noktada birleşir ve o noktadan **karar işareti** çizilir: `safe` için onay çizgisi, `caution` için ünlem, `critical` için çarpı. İşaret ince bir çember içinde `spring-snappy` ile oturur. Çember severity rengindedir, işaretin kendisi `fg` rengindedir. Böylece renk tek başına anlam taşımaz (renk körlüğü için).

### Katman hiyerarşisi
```
Artboard ScanSpectrum (128×128)
├── Bars (group, y=64)
│   └── Bar_01 … Bar_17     Rounded rect 3×(8..56) r1.5, fill muted @ 55%, pivot alt-orta değil merkez
├── FocusWindow             Rounded rect 36×64 r8, fill accent @ 6%, stroke 1 accent @ 25%, x progress'e bağlı
├── FocusMask               Bars üzerine clip; pencere içindeki barlara accent tint uygular
├── CollapseDot             Ellipse 6, fill fg, opacity 0
└── Verdict (group, opacity 0)
    ├── VerdictRing         Ellipse 56, stroke 1.5 (safe | caution | critical), TrimPath 0→1
    ├── MarkSafe            Path (onay), stroke 2.5 fg, cap round, TrimPath
    ├── MarkCaution         Path (ünlem çizgi + nokta), stroke 2.5 fg
    └── MarkCritical        2 Path (çarpı), stroke 2.5 fg
```

### Motion timing
| Faz | Süre | Eğri | Ne oluyor |
|---|---|---|---|
| `Idle` | statik | — | 17 çubuk sakin bir ses dalgası profilinde (ortada uzun, kenarlarda kısa), `muted` %40 |
| `Scanning` (`scanning=true`) | sürekli | — | Pencere `progress` 0→1 ile x=0'dan x=92'ye kayar (`ease-in-out-quart`, değer değişiminde 180ms yumuşatma). Pencere içindeki çubuklar 1.8 kat uzar ve `accent` rengine boyanır. Her çubuğun yüksekliği kendi fazında 1.1 saniyelik hafif dalgalanma yapar. Taramada sürekli hareket meşrudur çünkü kullanıcı bekliyor ve iş sürüyor |
| `Collapse` | 320ms | `ease-drawer` | `verdict` 1–3 olunca: çubuklar ortadaki çubuğa doğru kayar ve 0 yüksekliğe çöker. 240ms'de `CollapseDot` görünür |
| `Resolve` | 520ms | — | 0–280ms: `VerdictRing` TrimPath 0→1 (`ease-out-expo`). 120–420ms: ilgili işaret çizilir (TrimPath 0→1, `ease-out-expo`). 280–520ms: tüm grup 0.86'dan 1'e ölçeklenir (`spring-snappy`). `critical` kararında ek olarak 2px sağa sola tek bir titreme olur (`spring-rebound`, 1 periyot) |
| `Reset` | 200ms | `exit-fast` | `scanning` yeniden `true` olursa karar söner, çubuklar geri gelir |

### State machine girişleri (`Main`)
| Ad | Tür | Aralık / anlam |
|---|---|---|
| `scanning` | `boolean` | Tarama sürüyor (mevcut `scan-radar` sözleşmesiyle aynı ad) |
| `progress` | `number` | 0–1, okunan araç sayısı / toplam |
| `verdict` | `number` | `0` yok, `1` safe, `2` caution, `3` critical (mevcut sözleşmeyle aynı ad) |
| `isDark` | `boolean` | Palet seçimi |
| `reducedMotion` | `boolean` | Taramada pencere sabit kalır ve yalnızca renk değişir; karar doğrudan son karesinde görünür |

### Kopyalanabilir prompt
```text
Design a Rive artboard named "ScanSpectrum" (128×128, rendered at 64px; a 16px static verdict-mark variant must stay legible) for ToolLens's MCP server scanner. Identity: precision optical security instrument; reference the restraint of Apple's Voice Memos and Siri waveforms.

SUBJECT:
- 17 thin vertical bars (3px wide in the artboard = 1.5px at render size, 8px pitch), corner radius 1.5, centered vertically at y=64, idle heights forming a calm waveform profile (tallest in the middle, 8–56px), fill {muted} at 40–55%.
- A "focus window": a rounded rectangle 36×64 (radius 8) with {accent} at 6% fill and a 1px {accent} at 25% stroke. Bars inside the window get tinted {accent} through a clipping mask and grow 1.8×.
- A 6px {fg} collapse dot, hidden by default.
- A verdict group, hidden by default: a Ø56 ring (1.5px stroke colored {safe}, {caution} or {critical}) plus a 2.5px round-capped {fg} mark — checkmark (safe), exclamation (caution), or X (critical). The mark is always {fg} so color is never the only signal.

THEME: ViewModel "ToolLensTheme" (accent, fg, muted, safe, caution, critical). Light: fg #111113, muted #6B6B76, accent #0057FF, safe #12805C, caution #A15C00, critical #D1242F. AMOLED Dark: fg #F2F2F4, muted #8E8E98, accent #3D8BFF, safe #34C77B, caution #F5A524, critical #FF5257. Boolean "isDark" fallback.

STATE MACHINE "Main":
- Inputs: boolean "scanning", number "progress" (0–1), number "verdict" (0 none, 1 safe, 2 caution, 3 critical), boolean "isDark", boolean "reducedMotion".
- Idle: fully static.
- Scanning: the focus window's x position is driven by "progress" (0 → x=0, 1 → x=92), smoothed with 180ms of cubic 0.76,0,0.24,1. Bars inside the window lengthen and turn {accent}; each bar has a subtle, phase-offset 1.1s height oscillation (±12%), only while scanning.
- When verdict becomes 1–3 (scanning false): Collapse (320ms, cubic 0.32,0.72,0,1) — all bars slide toward the center bar and shrink to zero height; the collapse dot appears at 240ms. Then Resolve (520ms): the ring draws via TrimPath (0–280ms, cubic 0.22,1,0.36,1), the matching mark draws via TrimPath (120–420ms, same curve), and the whole group scales 0.86→1 with an elastic spring (amplitude 1.0, period 0.42). Critical only: one ±2px horizontal shake with an elastic spring (amplitude 1.15, period 0.32), one period only.
- If scanning becomes true again: the verdict fades out in 200ms (cubic 0.4,0,1,1) and the bars return.
- reducedMotion: no window travel and no oscillation (bars simply tint by progress); verdicts appear directly on their final frame.

RULES: No radar sweeps, no rotating arcs, no glow. No linear keyframes. Keep the silhouette quiet enough to sit beside a 56px numeric readout without competing with it.
```

---

## 6. `copilot-ink`: dokunsal mürekkep küresi ve dalga formu

**Render:** Copilot panel başlığında 20px, boş durumda 40px. **Artboard:** 80×80.

### Görsel yön
Organik, hafif viskoz bir **mürekkep damlası**. Kusursuz bir daire değil, 6 kontrol noktalı yumuşak bir blob. Sakin durumda neredeyse daireseldir ve `fg` renginde, mat bir taş gibi durur. **Düşünürken** (`mode=1`) blob'un kontrol noktaları yavaşça yer değiştirir ve içinde `accent` renginde ince bir **girdap** (tek bir kıvrımlı çizgi) döner. Mürekkebin suya düşmesi gibi. **Akış sırasında** (`mode=2`) blob yatayda bir **dalga formuna** açılır: 5 yumuşak tepe, yükseklikleri `level` (token akış hızı) ile oynar. Konuşan bir sesin ince izi gibi. **Araç çağrısında** (`toolCall`) blob kısa bir an damla gibi sıkışıp küçük bir uydu damla fırlatır ve damla geri emilir. "Bir şey yaptı" anlamına gelir. **Hata** (`mode=3`) durumunda blob kenarı `critical` rengine döner ve hafifçe sönükleşir. Gemini veya ChatGPT parlayan gradyan küresinin tersine **mat, mürekkep ve kâğıt hissi** taşır.

### Katman hiyerarşisi
```
Artboard CopilotInk (80×80)
├── InkBlob                 Path (6 vertex, cubic), fill fg, her vertex bone/constraint ile hareketli
│   └── InkSheen            Aynı path, linear gradyan specular @ 0→18% (üst-sol), mat parlama
├── Swirl                   Path (S-kıvrımı), stroke 1.5 accent, TrimPath, InkBlob'a clip
├── Wave (group, opacity 0)
│   └── WavePath            Path (5 tepe), stroke 2 fg, cap round; tepe yükseklikleri level'a bağlı
├── Satellite               Ellipse 6, fill fg, opacity 0
└── ErrorRim                InkBlob kopyası, stroke 1.5 critical, opacity 0
```

### Motion timing
| Durum | Süre | Eğri | Ne oluyor |
|---|---|---|---|
| `Idle` (`mode=0`) | statik | — | Blob Ø28, kusursuz daireden %4 sapma. Hareket yok |
| `Thinking` (`mode=1`) | 2.4 saniyelik döngü, yalnızca bu modda | `ease-in-out-quart` | Vertex'ler ±2.5px dolaşır. `Swirl` TrimPath ofseti 0→1 ve 180° döner. Geçiş Idle'dan 280ms'de `ease-out-expo` ile olur |
| `Streaming` (`mode=2`) | geçiş 360ms, sonra sürekli | geçiş `ease-drawer` | Blob yatayda Ø28'den 56×4 boyutuna yayılıp `WavePath`'e morph olur (blob opaklığı 1'den 0'a, wave 0'dan 1'e). Tepe yükseklikleri `level` 0–1 → 2–14px, her tepe 90ms faz farkıyla 140ms yumuşatma ile takip eder |
| `toolCall` (tetikleyici) | 560ms | — | 0–120ms: blob 0.88/1.1 ezilir (`exit-fast`). 120–320ms: `Satellite` sağ üstten 14px fırlar (`ease-out-expo`). 320–560ms: geri gelip emilir, blob `spring-snappy` ile 1/1'e döner |
| `Error` (`mode=3`) | 240ms | `ease-out-expo` | `ErrorRim` opaklığı 0→100%, blob opaklığı %60'a düşer, hareket durur |
| Geri dönüş (`mode=0`) | 320ms | `spring-snappy` | Wave tekrar blob'a toplanır |

### State machine girişleri (`Main`)
| Ad | Tür | Aralık / anlam |
|---|---|---|
| `mode` | `number` | `0` idle, `1` thinking, `2` streaming, `3` error |
| `level` | `number` | 0–1, son 300ms içindeki normalize token hızı (frontend 60ms'de bir günceller) |
| `toolCall` | `trigger` | `<tool_call>` başladığında |
| `isDark` | `boolean` | Palet seçimi |
| `reducedMotion` | `boolean` | Thinking sırasında statik girdap, streaming sırasında sabit yükseklikte dalga, toolCall animasyonu yok |

### Kopyalanabilir prompt
```text
Design a Rive artboard named "CopilotInk" (80×80, rendered at 20px in a panel header and 40px in an empty state) for ToolLens's docked security Copilot. It must feel tactile and matte — ink on paper — the opposite of glowing AI gradient orbs.

SUBJECT:
- InkBlob: a soft organic blob (Ø28) built from a 6-vertex cubic path, each vertex driven by bones or constraints so it can deform smoothly. Fill {fg}. Add a matte sheen: the same path with a linear gradient {specular} 0→18% from the top-left.
- Swirl: one S-curved 1.5px {accent} stroke clipped inside the blob, animated with TrimPath.
- Wave: a 2px round-capped {fg} path with 5 soft crests spanning 56px, hidden by default.
- Satellite: a 6px {fg} droplet, hidden by default.
- ErrorRim: a 1.5px {critical} outline of the blob, hidden by default.

THEME: ViewModel "ToolLensTheme" (fg, accent, critical, specular). Light: fg #111113, accent #0057FF, critical #D1242F, specular #FFFFFF@90%. AMOLED Dark: fg #F2F2F4, accent #3D8BFF, critical #FF5257, specular #FFFFFF@55%. Boolean "isDark" fallback.

STATE MACHINE "Main":
- Inputs: number "mode" (0 idle, 1 thinking, 2 streaming, 3 error), number "level" (0–1 token rate), trigger "toolCall", boolean "isDark", boolean "reducedMotion".
- Idle: static, a near-perfect circle (4% organic deviation). No breathing.
- Thinking (enter in 280ms, cubic 0.22,1,0.36,1): vertices wander ±2.5px over a 2.4s seamless loop (cubic 0.76,0,0.24,1); the swirl's trim offset travels 0→1 while rotating 180°, like a drop of ink curling in water.
- Streaming (enter in 360ms, cubic 0.32,0.72,0,1): the blob stretches horizontally and morphs into the Wave (crossfade blob→wave). Crest heights map "level" 0–1 to 2–14px, each crest following with a 90ms phase lag and 140ms smoothing.
- toolCall (560ms): squash to 0.88×1.1 (0–120ms, cubic 0.4,0,1,1); the satellite droplet flicks 14px to the top-right (120–320ms, expo-out); it is reabsorbed while the blob springs back to 1×1 (elastic amplitude 1.0, period 0.42).
- Error (240ms, expo-out): ErrorRim fades to 100%, blob opacity drops to 60%, all motion stops.
- Returning to idle: the wave gathers back into the blob in 320ms with the same elastic spring.
- reducedMotion: static swirl while thinking, fixed-height wave while streaming, no toolCall animation.

RULES: No glow, no rainbow gradients, no sparkles, no particle bursts. No linear keyframes. At 20px it must read as a single calm glyph that sits on the same baseline as 13px text.
```

---

## 7. `benchmark-seal`: hassas kalibrasyon kadranı ve mührü

**Render:** Benchmark okuma alanında 72px. **Artboard:** 144×144.

### Görsel yön
Bir laboratuvar kalibrasyon damgası ile bir hassas ölçüm kadranının birleşimi. Dışta **120 kılcal çentikli bir kadran halkası** var (her 10. çentik uzun). Üzerinde ince bir **ibre** (kumpas çenesi gibi ince bir üçgen) bulunur. Benchmark çalışırken ibre `precision` değerine doğru **mekanik olarak tarar**: hafif sönümlü salınımlarla, gerçek bir analog göstergenin yayı gibi. Hedef değer (≥ 95%) kadranda `accent` renginde tek bir çentikle işaretlidir. Sonuç doğrulandığında (`lock`) iç halka **damga** gibi 1.04'ten 1'e basılır ve kadranın dış kenarında **dişli bir mühür kenarı** (32 küçük diş) TrimPath ile çizilerek halkayı kapatır. Ortada küçük bir onay işareti belirir. Doğrulama başarısızsa (`failed`) ibre hedefin altında kalır, mühür kenarı çizilmez ve hedef çentiği `caution` renginde yanar. FPR ikinci, küçük bir iç yay olarak gösterilir: düşük FPR iyi olduğu için ters yönde dolar.

### Katman hiyerarşisi
```
Artboard BenchmarkSeal (144×144)
├── Dial (group)
│   ├── DialTicks           120 × Rectangle 1×5 (her 10.'u 1×9), muted @ 60%, 270° yay (-135°→+135°)
│   ├── TargetTick          Rectangle 1.5×12, accent, precision=95 konumunda
│   └── PrecisionArc        Arc path, stroke 2 fg, TrimPath 0→precision/100 (ibrenin arkasında iz)
├── FprArc                  Ellipse 76 üzerinde yay, stroke 1.5 muted, TrimPath ters yön (fpr 0–10% → 0–0.5)
├── Needle (group, pivot merkez)
│   ├── NeedleBody          İnce üçgen 2×52, fill fg
│   └── NeedleHub           Ellipse 8, fill surface, stroke 1.5 fg
├── Seal (group, opacity 0)
│   ├── SealRim             32 dişli yıldız-poligon path, stroke 1.5 accent, TrimPath 0→1
│   ├── SealInner           Ellipse 92, stroke 1 accent @ 40%
│   └── SealCheck           Path (onay), stroke 2 accent, cap round, TrimPath
└── FailMark                TargetTick kopyası, caution, opacity 0
```

### Motion timing
| Faz | Süre | Eğri | Ne oluyor |
|---|---|---|---|
| `Idle` | statik | — | İbre -135° konumunda (0%), çentikler %40 opak |
| `Measuring` (`running=true`) | `precision` değiştikçe | `spring-snappy` (sönümlü) | İbre açısı = -135° + `precision` × 2.7°. Değer her güncellendiğinde ibre gerçek bir analog gösterge gibi hafif aşma ve 1 sönümlü salınım yapar (~420ms). `PrecisionArc` ibreyi takip eder. `FprArc` aynı şekilde güncellenir |
| `lock` (tetikleyici, doğrulandı) | 1000ms | — | 0–160ms: `Dial` grubu 1.04'e büyür (`exit-fast`). 160–360ms: 1'e "basılır" (`spring-snappy`), damga hissi. 200–760ms: `SealRim` TrimPath 0→1, saat yönünde 32 dişi çizer (`ease-in-out-quart`). 520–800ms: `SealCheck` çizilir (`ease-out-expo`). 760–1000ms: `SealInner` opaklığı 0'dan %40'a çıkar. Sonra tamamen statik |
| `failed` (tetikleyici) | 600ms | — | İbre son değerde kalır. `FailMark` 0→100% opaklığa çıkar ve 2 kez yanıp söner (`ease-out-expo`). Mühür çizilmez |
| `Reset` (`running` tekrar `true`) | 240ms | `exit-fast` | Mühür ve onay söner, ibre 0'a döner (`ease-drawer`, 480ms) |

### State machine girişleri (`Main`)
| Ad | Tür | Aralık / anlam |
|---|---|---|
| `precision` | `number` | 0–100 (%) |
| `fpr` | `number` | 0–10 (%), 10'un üstü 10'a kırpılır |
| `target` | `number` | Varsayılan 95. `TargetTick` konumu |
| `running` | `boolean` | Benchmark çalışıyor |
| `lock` | `trigger` | Sonuçlar doğrulandı ve `precision >= target` |
| `failed` | `trigger` | `precision < target` veya doğrulama hatası |
| `isDark` | `boolean` | Palet seçimi |
| `reducedMotion` | `boolean` | İbre salınımsız atlar, mühür doğrudan son karede görünür |

### Kopyalanabilir prompt
```text
Design a Rive artboard named "BenchmarkSeal" (144×144, rendered at 72px) for ToolLens's detection benchmark page. Identity: a precision calibration instrument — part analog gauge, part laboratory verification stamp. Apple-grade restraint.

SUBJECT:
- Dial: 120 hairline ticks along a 270° arc from -135° to +135° (1×5px; every 10th tick 1×9px) in {muted} at 60%. A single 1.5×12px {accent} target tick sits at the value driven by "target" (default 95%). A 2px {fg} precision arc trails behind the needle via TrimPath.
- FprArc: a smaller inner arc (Ø76, 1.5px {muted}) that fills counter-clockwise for false-positive rate (0–10% maps to TrimPath 0–0.5).
- Needle: a slender 2×52 triangle in {fg} on a Ø8 hub ({surface} fill, 1.5px {fg} stroke) — like a caliper jaw, not a car speedometer.
- Seal (hidden): a 32-tooth serrated rim (1.5px {accent} stroke, drawn via TrimPath), an inner Ø92 ring at {accent} 40%, and a 2px round-capped {accent} checkmark.
- FailMark (hidden): a {caution} copy of the target tick.

THEME: ViewModel "ToolLensTheme" (fg, muted, surface, accent, caution). Light: fg #111113, muted #6B6B76, surface #FFFFFF, accent #0057FF, caution #A15C00. AMOLED Dark: fg #F2F2F4, muted #8E8E98, surface #0E0E11, accent #3D8BFF, caution #F5A524. Boolean "isDark" fallback.

STATE MACHINE "Main":
- Inputs: number "precision" (0–100), number "fpr" (0–10), number "target" (default 95), boolean "running", trigger "lock", trigger "failed", boolean "isDark", boolean "reducedMotion".
- Needle angle = -135° + precision × 2.7°. Every value change animates like a real damped analog movement: an elastic spring (amplitude 1.0, period 0.42) with one small overshoot, settling in about 420ms. The precision arc and FPR arc follow the same way.
- lock (1000ms): the dial presses up to 1.04 (0–160ms, cubic 0.4,0,1,1) and stamps back to 1.0 with the elastic spring (160–360ms). The serrated seal rim draws clockwise (200–760ms, cubic 0.76,0,0.24,1), the checkmark draws in (520–800ms, cubic 0.22,1,0.36,1), and the inner ring fades to 40% (760–1000ms). Then everything is perfectly still.
- failed (600ms): the needle holds, FailMark blinks twice (expo-out), and no seal is drawn.
- When running becomes true again: the seal fades out in 240ms and the needle returns to 0 over 480ms (cubic 0.32,0.72,0,1).
- reducedMotion: the needle jumps without oscillation and the seal appears on its final frame.

RULES: No glow, no confetti, no gold or metallic gradients, no linear keyframes. The seal must feel earned and quiet — a verified measurement, not a celebration.
```

---

## 8. Frontend entegrasyon notları (`coordinator` için)

| Sahne | `RiveSlot name` | Değiştirdiği | Bağlanan veri |
|---|---|---|---|
| `toollens-splash-lens` | `toollens-splash-lens` | aynı dosya, yeniden çizilecek | `SplashWelcome.tsx` ön yükleme yüzdesi → `progress`, hazır olunca `ready` |
| `guard-prism` | `guard-prism` | `guard-shield` | `useDataCache().guardEvents` SSE: `allow` → `allowPulse`, `-32099` → `blockRugPull`, `-32098` → `blockInjection`; `guardStatus.policy` → `policy` |
| `scan-spectrum` | `scan-spectrum` | `scan-radar` | `ScanPage` `scanning`, ilerleme olayları → `progress`, `report.verdict` → `verdict` |
| `copilot-ink` | `copilot-ink` | `copilot-orb` | `aiStream.ts` durumu → `mode`, token hızı → `level`, `<tool_call>` → `toolCall` |
| `benchmark-seal` | `benchmark-seal` | yeni | `BenchmarkPage` sonuçları → `precision`, `fpr`; doğrulama → `lock` / `failed` |

- `RiveSlot` her sahneye `isDark` (`resolvedTheme === "dark"`) ve `reducedMotion` girişlerini otomatik geçirmeli. ViewModel data binding destekleniyorsa CSS token değerlerini `getComputedStyle` ile okuyup `ToolLensTheme` instance'ına yazmalı.
- `RiveFallbacks.tsx` her sahne için **statik son kareyi** SVG olarak sağlamalı. Rive yüklenemezse veya `reducedMotion` açıksa SVG gösterilir.
- Geçiş süresince eski state machine adı (`State Machine 1`) ile yeni ad (`Main`) eşlenir. Eski sahne dizinleri yeni sahneler `.riv` olarak dışa aktarılınca silinir.
