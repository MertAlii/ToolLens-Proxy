export type LegalTab = "privacy" | "terms" | "ai";
export type LegalLang = "tr" | "en";

export interface LegalBullet {
  label?: string;
  text: string;
}

export interface LegalSection {
  id: string;
  number: string;
  title: string;
  tocLabel: string;
  paragraphs: string[];
  bullets?: LegalBullet[];
  note?: string;
}

export interface LegalDocument {
  id: LegalTab;
  title: string;
  subtitle: string;
  version: string;
  effectiveDate: string;
  bannerStatus: "info" | "warning";
  bannerTitle: string;
  bannerDescription: string;
  summaryTitle: string;
  summaryPoints: string[];
  sections: LegalSection[];
}

export const LEGAL_VERSION = "v3.3.4";
export const LEGAL_EFFECTIVE_DATE: Record<LegalLang, string> = {
  tr: "23 Aralık 2026",
  en: "December 23, 2026",
};

function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function countLegalDocumentWords(doc: LegalDocument): number {
  let total = 0;
  total += countWords(doc.title);
  total += countWords(doc.subtitle);
  total += countWords(doc.bannerTitle);
  total += countWords(doc.bannerDescription);
  total += countWords(doc.summaryTitle);
  for (const pt of doc.summaryPoints) total += countWords(pt);
  for (const sec of doc.sections) {
    total += countWords(sec.number);
    total += countWords(sec.title);
    for (const p of sec.paragraphs) total += countWords(p);
    if (sec.bullets) {
      for (const b of sec.bullets) {
        if (b.label) total += countWords(b.label);
        total += countWords(b.text);
      }
    }
    if (sec.note) total += countWords(sec.note);
  }
  return total;
}

export function estimateReadingMinutes(wordCount: number): number {
  return Math.max(1, Math.round(wordCount / 210));
}

const PRIVACY_TR: LegalDocument = {
  id: "privacy",
  title: "ToolLens Gizlilik Politikası",
  subtitle:
    "Yerel öncelikli veri işleme mimarisi, ~/.toollens depolama haritası, sıfır telemetri taahhüdü ve KVKK/GDPR uyumluluk ilkeleri.",
  version: LEGAL_VERSION,
  effectiveDate: LEGAL_EFFECTIVE_DATE.tr,
  bannerStatus: "info",
  bannerTitle: "Yerel Öncelikli Mimari ve Sıfır Telemetri",
  bannerDescription:
    "ToolLens; tarama raporlarını, canlı proxy günlüklerini, sabitlenmiş araç sözleşmelerini ve Copilot sohbet geçmişini yalnızca kendi cihazınızdaki ~/.toollens dizininde saklar. Geliştiriciye veya üçüncü taraf analitik servislerine otomatik veri gönderimi yapılmaz.",
  summaryTitle: "Temel Gizlilik Özet İlkeleri",
  summaryPoints: [
    "Varsayılan olarak hiçbir kullanım metriği, hata raporu veya kaynak kodu parçası cihazınız dışına iletilmez.",
    "Harici ağ istekleri yalnızca GitHub, OSV, Playwright doküman taraması veya güncelleme denetimi gibi kullanıcı tetiklemeli işlemler sırasında yapılır.",
    "Yerel CLI ve Ollama kullanımında istemler cihazınızda kalır; bulut API anahtarı (BYOK) tercih edildiğinde veri doğrudan ilgili sağlayıcıya aktarılır.",
    "Kayıtlı API anahtarları kullanıcı arayüzüne açık metin olarak döndürülmez; DLP politikaları hassas verilerin sızmasını sınırlar.",
  ],
  sections: [
    {
      id: "purpose-scope",
      number: "Madde 1",
      title: "Amaç ve Kapsam",
      tocLabel: "Amaç ve Kapsam",
      paragraphs: [
        "1.1. İşbu Gizlilik Politikası, ToolLens masaüstü uygulaması, yerel web arayüzü, komut satırı aracı (CLI) ve canlı güvenlik proxy bileşenlerinin (birlikte \"ToolLens\" veya \"Yazılım\") çalıştırılması sırasında işlenen teknik verilerin, yapılandırma dosyalarının, güvenlik tarama kayıtlarının ve kullanıcı tercihlerinin hangi ilkelerle işlendiğini, korunduğunu ve silindiğini açıklamak amacıyla hazırlanmıştır.",
        "1.2. ToolLens; Model Context Protocol (MCP) sunucularını, yapay zekâ istemci eklentilerini, skill dosyalarını, hook tanımlarını ve yerel yapılandırmaları denetlemek için geliştirilmiş açık kaynaklı, yerel öncelikli (local-first) bir güvenlik aracıdır. Geliştirme ve bakım ekibi, merkezi bir kullanıcı veri tabanı, hesap yönetim sistemi veya bulut tabanlı rapor toplama altyapısı işletmemektedir.",
        "1.3. Bu politika, Yazılımı yerel bilgisayarında kullanan bireysel geliştiricileri, güvenlik araştırmacılarını, akademik kullanıcıları ve kurumsal ekipleri kapsar. Üçüncü taraf yapay zekâ sağlayıcıları, kaynak kodu barındırma platformları veya kullanıcının bağladığı harici MCP sunucuları tarafından yürütülen veri işleme faaliyetleri ilgili üçüncü tarafların kendi gizlilik politikalarına tabidir.",
      ],
    },
    {
      id: "storage-map",
      number: "Madde 2",
      title: "Yerel Öncelikli Mimari ve ~/.toollens Depolama Haritası",
      tocLabel: "Yerel Depolama",
      paragraphs: [
        "2.1. ToolLens, tüm kalıcı çalışma verilerini kullanıcının işletim sistemi kullanıcı dizini altında oluşturulan ~/.toollens klasöründe (Windows ortamında %USERPROFILE%\\.toollens) saklar. İşlem yapılan proje klasörleri ve kaynak dosyalar yalnızca kullanıcının açıkça belirttiği yollardan okunur; varsayılan olarak merkezi bir sunucuya kopyalanmaz.",
        "2.2. Depolama dizinindeki temel bileşenler ve işlevleri aşağıda detaylandırılmıştır:",
      ],
      bullets: [
        {
          label: "toollens.db",
          text: "Tarama geçmişi, risk puanları, güvenlik bulguları, çıkarılan MCP araç sözleşmeleri, kayıtlı projeler, Copilot sohbet oturumları ve canlı koruma olay günlüklerinin tutulduğu yerel SQLite veri tabanıdır. Performans amacıyla WAL (toollens.db-wal ve toollens.db-shm) yardımcı dosyaları geçici olarak oluşturulabilir.",
        },
        {
          label: "pins.json",
          text: "Sabitlenmiş MCP araç tanımlarının kriptografik özetlerini (hash/imza bilgilerini) ve onaylanan şema sürümlerini barındıran dosyadır. Çalışma zamanında rug-pull ve sessiz araç mutasyonu girişimlerini (-32099) tespit etmek için kullanılır.",
        },
        {
          label: "settings.json (ve çalışma zamanı ayar dosyaları)",
          text: "Kullanıcı tercihleri, dil, tema, ilk kurulum onayı, koruma politikası, DLP modu ve isteğe bağlı yapay zekâ sağlayıcı yapılandırmaları yerel ayar katmanında tutulur. Masaüstü/web arayüzü çalışma zamanında bu ayarları settings.json şemasıyla uyumlu olarak web_settings.json ve çekirdek CLI varsayılanları için config.json dosyalarına atomik biçimde yazar.",
        },
        {
          label: "workspaces/",
          text: "Uzak GitHub depoları, paketlenmiş MCP sunucuları veya Docker Honeypot dinamik analizleri için oluşturulan geçici ve izole çalışma klasörlerini içerir. Kullanıcı bu klasörü dilediği zaman güvenle temizleyebilir.",
        },
        {
          label: "benchmarks/",
          text: "Etiketli tespit doğruluğu veri setlerinin yerel önbelleğini ve Precision, Recall, F1, FPR gibi ölçüm çıktılarını içeren benchmark raporlarını barındırır.",
        },
        {
          label: "Yardımcı Durum Dosyaları",
          text: "skill_cache.json yerel eklenti ve skill tarama önbelleğini, trifecta_state.json çapraz sunucu toksik akış izleme durumunu ve notifications.json yerel uygulama içi bildirim kayıtlarını saklar.",
        },
      ],
      note: "Kullanıcı, ~/.toollens dizininin erişim izinlerini işletim sistemi düzeyinde kendi kullanıcı hesabıyla sınırlamalı ve tam disk şifrelemesi (BitLocker, FileVault veya LUKS) kullanmalıdır.",
    },
    {
      id: "zero-telemetry",
      number: "Madde 3",
      title: "Sıfır Telemetri Taahhüdü",
      tocLabel: "Sıfır Telemetri",
      paragraphs: [
        "3.1. ToolLens, hiçbir koşulda gizli veya varsayılan olarak etkinleştirilmiş telemetri, kullanım izleme pikseli, davranışsal analitik, cihaz parmak izi toplama veya otomatik çökme raporu (crash reporting) mekanizması içermez.",
        "3.2. Tarama sonuçları, keşfedilen yerel MCP istemci yolları, eklenti adları, API uç noktaları, sistem ortam değişkenleri, kullanıcı adı veya IP adresi bilgileri ToolLens geliştiricilerine gönderilmez. Yazılım internet bağlantısı olmadan statik analiz, AST incelemesi, YARA kural eşleştirmesi ve yerel proxy koruma işlevlerini eksiksiz yerine getirir.",
        "3.3. Arayüzde üretilen tüm log kayıtları yalnızca yerel bellek halkasında (ring buffer) ve kullanıcının yerel dosyalarında tutulur; hassas sorgu parametreleri (?token=, ?api_key=, ?key=) kayıt öncesinde otomatik olarak maskelenir.",
      ],
    },
    {
      id: "external-network",
      number: "Madde 4",
      title: "Kullanıcı Tetiklemeli Harici Ağ İstekleri",
      tocLabel: "Harici Ağ İstekleri",
      paragraphs: [
        "4.1. ToolLens, yalnızca kullanıcının başlattığı veya ayarlarda açıkça etkinleştirdiği işlevler kapsamında belirli harici servislere ağ isteği gönderir. Bu istekler sırasında yalnızca işlemin teknik olarak gerektirdiği minimum veri (hedef URL, paket adı/sürümü veya sürüm sorgusu) iletilir.",
      ],
      bullets: [
        {
          label: "GitHub (github.com / api.github.com)",
          text: "Kullanıcı bir GitHub deposunu tarama hedefi olarak girdiğinde depo meta verilerini ve kaynak kodunu indirmek için kullanılır. Ayrıca isteğe bağlı doküman araştırması sırasında resmi README ve güvenlik bülteni içerikleri okunur.",
        },
        {
          label: "OSV Zafiyet Veri Tabanı (api.osv.dev)",
          text: "Taranan projedeki açık kaynak paket adları ve sürüm numaraları üzerinden bilinen CVE ve güvenlik uyarılarını doğrulamak için kullanılır. Kaynak kod içeriği OSV servisine gönderilmez.",
        },
        {
          label: "Playwright Başsız Tarayıcı Fallback",
          text: "Doküman araştırması ve Playwright seçeneği kullanıcı tarafından açık bırakılmışsa, JavaScript ile oluşturulan herkese açık doküman sayfalarını yerel olarak okumak amacıyla çalışır. İstekler SSRF koruması altında sınırlandırılır.",
        },
        {
          label: "GitHub Releases Güncelleme Denetimi",
          text: "Başlangıçta otomatik güncelleme denetimi etkinse veya kullanıcı Ayarlar ekranından elle kontrol tetiklerse yalnızca en güncel sürüm etiketini öğrenmek için GitHub Releases uç noktasına salt okunur istek yapılır; kullanıcı onayı olmadan kurulum başlatılmaz.",
        },
      ],
      note: "Tamamen çevrimdışı (air-gapped) ortamlarda çalışmak için Ayarlar ve ilk kurulum ekranından 'Doküman Araştırması', 'Playwright' ve 'Otomatik Güncelleme Denetimi' seçeneklerini kapatabilirsiniz.",
    },
    {
      id: "ai-providers",
      number: "Madde 5",
      title: "Yapay Zekâ Sağlayıcıları ve Veri Aktarım Sınırları",
      tocLabel: "AI Veri Sınırları",
      paragraphs: [
        "5.1. ToolLens Copilot ve yapay zekâ destekli doğrulama (AI Triage) özellikleri modüler bir sağlayıcı mimarisiyle çalışır. Veri aktarım sınırı doğrudan kullanıcının seçtiği sağlayıcı türüne göre belirlenir:",
      ],
      bullets: [
        {
          label: "Yerel Modeller ve CLI Araçları (Ollama / Yerel CLI)",
          text: "Ollama (127.0.0.1:11434) gibi tamamen yerel çalışan çıkarım motorları kullanıldığında istemler, bulgu özetleri ve bağlam verileri makinenizden dışarı çıkmaz. Antigravity, Claude Code, Codex CLI veya Gemini CLI gibi yerel komut satırı araçları kullanıldığında veri akışı, ilgili CLI aracının kendi oturum ve bulut veri işleme politikalarına tabidir.",
        },
        {
          label: "BYOK Bulut API Sağlayıcıları (OpenAI, Anthropic, Gemini API, Groq, Özel API)",
          text: "Kullanıcı kendi API anahtarını (Bring Your Own Key) tanımlayarak harici bir bulut modelini seçtiğinde yalnızca gönderilen Copilot iletisi, kullanıcının açıkça eklediği proje/bulgu bağlamı veya AI doğrulama için gerekli özet kanıt parçaları doğrudan seçilen sağlayıcının API uç noktasına TLS üzerinden iletilir.",
        },
        {
          label: "Yedek / Paralel Havuz (Fallback Pool)",
          text: "Kullanıcı birden fazla sağlayıcıyı yedek havuza eklediyse, birincil sağlayıcının kota veya zaman aşımına düşmesi halinde aynı görev bağlamı yalnızca kullanıcının havuzda onayladığı sonraki sağlayıcıya yönlendirilir.",
        },
      ],
      note: "Üçüncü taraf bulut API sağlayıcılarına kişisel veri, müşteri sırrı, parola, erişim anahtarı veya regüle edilmiş üretim verisi göndermeden önce ilgili sağlayıcının veri saklama ve model eğitimi hükümlerini kontrol etmeniz zorunludur.",
    },
    {
      id: "keys-dlp",
      number: "Madde 6",
      title: "API Anahtarı, Kimlik Bilgisi ve DLP Güvenliği",
      tocLabel: "Anahtar ve DLP",
      paragraphs: [
        "6.1. ToolLens'e girilen API anahtarları yalnızca yerel yapılandırma dosyasında saklanır ve üçüncü taraf bir sunucuya aracılık etmek için kullanılmaz. Web arayüzü, /api/system/settings yanıtlarında açık API anahtarını geri döndürmez; yalnızca anahtarın mevcut olduğunu belirten boolean bir bayrak (has_api_key) iletir.",
        "6.2. Yerel API sunucusu yalnızca loopback arayüzü üzerinde (127.0.0.1) dinleme yapacak şekilde tasarlanmıştır ve masaüstü oturumlarda rastgele oluşturulan IPC doğrulama belirteci (X-ToolLens-Token) ile korunur.",
        "6.3. Veri Sızıntısı Önleme (DLP) katmanı; canlı proxy üzerinden geçen araç argümanlarını ve yanıtlarını gizli anahtar kalıpları, bearer belirteçleri, özel anahtar blokları ve hassas kimlik desenleri açısından tarar. Seçilen dlp_mode ayarına göre bu desenler engellenebilir (block) veya maskelenebilir (redact).",
        "6.4. Bununla birlikte, hiçbir yerel dosya saklama mekanizması işletim sistemi hesabının ele geçirilmesine, zararlı yazılımlara veya fiziksel erişime karşı mutlak koruma sağlamaz. API anahtarlarınıza en az ayrıcalık (least privilege) ve harcama limiti uygulamanız önerilir.",
      ],
    },
    {
      id: "proxy-logs",
      number: "Madde 7",
      title: "Canlı Proxy Trafik Kayıtları ve Hassas Veri İşleme",
      tocLabel: "Proxy Kayıtları",
      paragraphs: [
        "7.1. Canlı Koruma (Live Guard) etkinleştirildiğinde ve kullanıcı yerel yapay zekâ istemci yapılandırmalarını (ör. Claude, Codex, Cursor, Antigravity) ToolLens proxy'si ile sarmaladığında, istemci ile MCP sunucusu arasındaki JSON-RPC araç çağrıları yerel olarak denetlenir.",
        "7.2. Güvenlik kararlarının açıklanabilirliğini sağlamak, rug-pull tespitlerini doğrulamak ve çapraz sunucu toksik akış analizini yürütmek amacıyla olay zaman damgası, sunucu adı, yöntem adı, politika kararı (izin verildi / engellendi / onay bekliyor) ve tetiklenen kural kodu yerel olarak kaydedilir.",
        "7.3. MCP araç çağrılarının kendisi dosya içerikleri, SQL sorguları veya hassas iş verileri taşıyabileceğinden, Canlı Koruma kayıtlarına yalnızca yetkili yerel kullanıcının erişebilmesini sağlamak kullanıcının sorumluluğundadır. Test ve simülasyon kayıtları arayüzde ayrı olarak etiketlenir ve tek tıkla temizlenebilir.",
      ],
    },
    {
      id: "retention-deletion",
      number: "Madde 8",
      title: "Veri Saklama Süreleri, Dışa Aktarım ve Kalıcı Silme",
      tocLabel: "Saklama ve Silme",
      paragraphs: [
        "8.1. ToolLens verileri tamamen kullanıcının kendi diskinde tutulduğu için saklama süresi üzerinde tam kontrol kullanıcıya aittir. Veriler, kullanıcı tarafından silinene veya ilgili önbellek temizlenene kadar yerel cihazda kalır.",
        "8.2. Kullanıcı, tarama raporlarını SARIF, JSON veya HTML biçiminde dışa aktarabilir ve güvenlik denetimi, CI/CD arşivi veya akademik inceleme süreçlerinde kendi kontrolünde saklayabilir.",
        "8.3. Kalıcı silme için şu yöntemler kullanılabilir:",
      ],
      bullets: [
        {
          label: "Tekil Kayıt Silme",
          text: "Arayüz üzerinden tarama geçmişi kayıtları, Copilot sohbet oturumları, sabitlenmiş araç sözleşmeleri (pins) ve simülasyon/test olayları ayrı ayrı kaldırılabilir.",
        },
        {
          label: "Önbellek ve Geçici Alan Temizliği",
          text: "~/.toollens/workspaces ve skill_cache.json dosyaları silinerek geçici çalışma kopyaları ve eklenti önbelleği sıfırlanabilir.",
        },
        {
          label: "Tam Sıfırlama",
          text: "ToolLens kapatıldıktan sonra ~/.toollens dizininin tamamen silinmesi, tüm yerel veri tabanlarını, ayarları, kayıtlı API anahtarlarını ve log dosyalarını cihazdan kalıcı olarak kaldırır. Sarmalanmış istemci yapılandırmaları varsa silme işleminden önce 'Geri yükle' (Restore) seçeneğinin çalıştırılması önerilir.",
        },
      ],
    },
    {
      id: "kvkk-gdpr",
      number: "Madde 9",
      title: "6698 Sayılı KVKK ve GDPR İlkeleri",
      tocLabel: "KVKK ve GDPR",
      paragraphs: [
        "9.1. ToolLens yerel cihazda çalışan bir yazılım olduğundan, olağan kullanım senaryolarında geliştiriciler 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) veya Avrupa Birliği Genel Veri Koruma Tüzüğü (GDPR) kapsamında veri işleyen ya da merkezi veri sorumlusu konumunda değildir. Cihazınızda işlenen tüm kişisel veriler açısından veri sorumlusu doğrudan kullanıcı veya kullanıcının bağlı olduğu kurumdur.",
        "9.2. Yazılım tasarımı; veri minimizasyonu, amaçla sınırlılık, yerel işleme (privacy by design and by default), şeffaflık ve saklama kontrolü ilkeleri gözetilerek yapılandırılmıştır.",
        "9.3. Kullanıcılar KVKK Madde 11 ve GDPR Madde 15–20 kapsamındaki erişim, düzeltme, silme, kısıtlama ve taşınabilirlik haklarını yerel veri tabanı ve dışa aktarım araçları sayesinde herhangi bir üçüncü tarafa başvurmadan doğrudan cihazları üzerinde kullanabilir. Harici bir LLM API sağlayıcısına veri aktarıldığında ise ilgili sağlayıcının KVKK/GDPR veri işleme ek sözleşmeleri (DPA) geçerlidir.",
      ],
    },
    {
      id: "changes-contact",
      number: "Madde 10",
      title: "Değişiklikler ve İletişim",
      tocLabel: "Değişiklik ve İletişim",
      paragraphs: [
        "10.1. Bu Gizlilik Politikası; yeni güvenlik analiz modüllerinin eklenmesi, yerel depolama şemasının güncellenmesi veya yasal gereksinimlerin değişmesi halinde güncellenebilir. Güncel sürüm numarası ve yürürlük tarihi her zaman uygulama içindeki 'Yasal Belgeler' penceresinin üst bölümünde açıkça gösterilir.",
        "10.2. ToolLens, Sivas Cumhuriyet Üniversitesi bünyesinde geliştirilen ve açık kaynak MIT Lisansı altında sunulan bir yazılım projesidir. Gizlilik uygulamaları, güvenlik açıklarının sorumlu biçimde bildirilmesi (responsible disclosure) veya belgeye ilişkin sorularınız için projenin resmi GitHub deposu üzerindeki Issue / Security Advisory kanallarını kullanabilirsiniz.",
        "10.3. Güvenlik açığı bildirimlerinde özel anahtar, kişisel veri veya üçüncü taraflara ait gizli sistem bilgisi paylaşılmaması rica olunur.",
      ],
      note: "Yürürlük Tarihi: 23 Aralık 2026 · Sürüm: v3.3.4 · Lisans: MIT · Sivas Cumhuriyet Üniversitesi",
    },
  ],
};

const PRIVACY_EN: LegalDocument = {
  id: "privacy",
  title: "ToolLens Privacy Policy",
  subtitle:
    "Local-first data processing architecture, ~/.toollens storage map, zero-telemetry commitment, and KVKK/GDPR privacy principles.",
  version: LEGAL_VERSION,
  effectiveDate: LEGAL_EFFECTIVE_DATE.en,
  bannerStatus: "info",
  bannerTitle: "Local-First Architecture & Zero Telemetry",
  bannerDescription:
    "ToolLens stores scan reports, live proxy logs, pinned tool contracts, and Copilot chat threads exclusively inside ~/.toollens on your machine. No usage telemetry or source code is transmitted automatically to the maintainers or third-party analytics services.",
  summaryTitle: "Core Privacy Highlights",
  summaryPoints: [
    "No usage analytics, crash telemetry, device fingerprinting, or source code leaves your machine automatically.",
    "External network calls happen only for user-initiated actions such as GitHub scans, OSV checks, Playwright docs research, or update checks.",
    "Local CLI and Ollama workflows keep prompts on-device; BYOK cloud API providers receive only the message and context you choose to send.",
    "Stored API keys are never echoed back in plaintext to the UI; DLP policies help limit accidental secret exposure.",
  ],
  sections: [
    {
      id: "purpose-scope",
      number: "Article 1",
      title: "Purpose and Scope",
      tocLabel: "Purpose & Scope",
      paragraphs: [
        "1.1. This Privacy Policy describes how technical data, configuration files, security scan records, and user preferences are handled, protected, and deleted during operation of the ToolLens desktop application, local web interface, command-line interface (CLI), and live runtime proxy components (collectively, \"ToolLens\" or the \"Software\").",
        "1.2. ToolLens is an open-source, local-first security console designed to inspect Model Context Protocol (MCP) servers, AI client plugins, skill definitions, hooks, and local client configurations. The maintainers do not operate a central user database, mandatory cloud account service, or remote report collection backend.",
        "1.3. This policy covers individual developers, security researchers, academic users, and organizations running the Software on their own devices. Any processing conducted independently by third-party AI providers, source-code hosting platforms, or external MCP servers connected by the user is governed by those third parties' own privacy policies.",
      ],
    },
    {
      id: "storage-map",
      number: "Article 2",
      title: "Local-First Architecture and ~/.toollens Storage Map",
      tocLabel: "Local Storage",
      paragraphs: [
        "2.1. ToolLens stores all persistent application data inside the ~/.toollens directory under the user's operating system home folder (%USERPROFILE%\\.toollens on Windows). Project directories and source files are read strictly from paths explicitly supplied by the user and are not uploaded to any central server.",
        "2.2. The primary files and subdirectories inside ~/.toollens serve the following functions:",
      ],
      bullets: [
        {
          label: "toollens.db",
          text: "Local SQLite database holding scan history, risk scores, security findings, extracted MCP tool contracts, registered projects, Copilot chat sessions, and live guard event logs. Standard SQLite WAL helper files (toollens.db-wal and toollens.db-shm) may appear while the app is running.",
        },
        {
          label: "pins.json",
          text: "Stores cryptographic hashes and approved schema snapshots for pinned MCP tool definitions, enabling real-time detection of rug-pull attempts and silent tool description mutations (-32099).",
        },
        {
          label: "settings.json (and runtime settings files)",
          text: "Represents user preferences such as interface language, theme, onboarding consent, protection policy, DLP mode, and optional AI provider settings. At runtime, the desktop/web layer atomically persists these settings to web_settings.json alongside core CLI defaults in config.json, compatible with the settings.json schema.",
        },
        {
          label: "workspaces/",
          text: "Contains temporary and isolated staging directories created when scanning remote GitHub repositories, packaged MCP servers, or running Docker Honeypot dynamic inspections. Users may safely clear this directory at any time.",
        },
        {
          label: "benchmarks/",
          text: "Stores cached labeled evaluation datasets and benchmark run outputs including Precision, Recall, F1, and False Positive Rate (FPR) reports.",
        },
        {
          label: "Auxiliary Runtime State",
          text: "skill_cache.json caches local plugin and skill inspection results, trifecta_state.json tracks cross-server toxic flow state, and notifications.json stores local in-app alerts.",
        },
      ],
      note: "Users should restrict filesystem permissions on ~/.toollens to their own OS account and enable full-disk encryption (such as BitLocker, FileVault, or LUKS) on machines handling sensitive repositories or credentials.",
    },
    {
      id: "zero-telemetry",
      number: "Article 3",
      title: "Zero-Telemetry Commitment",
      tocLabel: "Zero Telemetry",
      paragraphs: [
        "3.1. ToolLens contains no hidden or default-enabled telemetry, tracking pixels, behavioral analytics, device fingerprinting, or automated crash reporting mechanisms.",
        "3.2. Scan verdicts, discovered local MCP client paths, plugin identifiers, API endpoints, environment variables, OS usernames, or IP addresses are never transmitted to ToolLens maintainers. Static analysis, AST inspection, YARA rule evaluation, and local proxy enforcement operate fully offline without requiring internet access.",
        "3.3. Runtime logs produced by the backend remain solely inside an in-memory ring buffer and local files; sensitive URL query parameters (?token=, ?api_key=, ?key=) are automatically redacted before recording.",
      ],
    },
    {
      id: "external-network",
      number: "Article 4",
      title: "User-Initiated External Network Requests",
      tocLabel: "Network Requests",
      paragraphs: [
        "4.1. ToolLens performs outbound network requests strictly when triggered by an explicit user action or an optional setting enabled by the user. Only the minimum technical payload required to complete that request is transmitted.",
      ],
      bullets: [
        {
          label: "GitHub (github.com / api.github.com)",
          text: "Contacted when you scan a GitHub repository URL to retrieve repository metadata and source files, or during Docs Research to inspect public READMEs and security advisories.",
        },
        {
          label: "OSV Vulnerability Database (api.osv.dev)",
          text: "Queried using open-source package names and versions extracted during a scan to match known CVEs and security advisories. Proprietary source code is not transmitted to OSV.",
        },
        {
          label: "Playwright Headless Browser Fallback",
          text: "Runs locally only when both Docs Research and Playwright are enabled, allowing retrieval of JavaScript-rendered public documentation pages under SSRF-restricted guards.",
        },
        {
          label: "GitHub Releases Update Check",
          text: "When automatic startup update checks are enabled or triggered manually from Settings, a read-only request fetches the latest release tag. ToolLens never downloads or installs updates silently without user confirmation.",
        },
      ],
      note: "For air-gapped or strictly offline operation, disable Docs Research, Playwright, and Automatic Update Check during onboarding or within Settings.",
    },
    {
      id: "ai-providers",
      number: "Article 5",
      title: "AI Providers and Data Transfer Boundaries",
      tocLabel: "AI Boundaries",
      paragraphs: [
        "5.1. ToolLens Copilot and optional AI-assisted triage operate through a modular provider layer. Data boundaries depend directly on which provider category you select:",
      ],
      bullets: [
        {
          label: "Local Models & CLI Tools (Ollama / Local CLIs)",
          text: "When using a fully local inference engine such as Ollama (127.0.0.1:11434), prompts, findings summaries, and attached context never leave your machine. When invoking local CLI tools (Antigravity, Claude Code, Codex CLI, or Gemini CLI), downstream data handling is governed by the session settings and privacy terms of the respective CLI vendor.",
        },
        {
          label: "BYOK Cloud API Providers (OpenAI, Anthropic, Gemini API, Groq, Custom API)",
          text: "When you supply your own API key (Bring Your Own Key) and select a cloud provider, only your Copilot message, explicitly attached project/finding context, or concise evidence excerpts required for AI triage are transmitted directly over TLS to that provider's endpoint.",
        },
        {
          label: "Fallback / Parallel Provider Pool",
          text: "If you configure additional providers in the fallback pool, requests that encounter quota or timeout errors are routed only to the next provider you explicitly approved in that pool.",
        },
      ],
      note: "Before sending personal data, customer secrets, credentials, or regulated production records to any cloud LLM API, verify that provider's retention, zero-data-retention (ZDR), and model-training policies.",
    },
    {
      id: "keys-dlp",
      number: "Article 6",
      title: "API Key, Credential, and DLP Security",
      tocLabel: "Keys & DLP",
      paragraphs: [
        "6.1. API keys saved in ToolLens are stored locally and are never relayed through a ToolLens-operated proxy server. The local API omits raw keys from /api/system/settings responses, exposing only a boolean indicator (has_api_key).",
        "6.2. The local backend binds exclusively to the loopback interface (127.0.0.1) and protects API routes in desktop sessions using an ephemeral IPC verification token (X-ToolLens-Token).",
        "6.3. The Data Loss Prevention (DLP) module scans tool arguments and responses flowing through Live Guard for secret patterns, bearer tokens, private keys, and sensitive credentials. Depending on the configured dlp_mode, matching content can be blocked (block) or redacted (redact).",
        "6.4. Nevertheless, local plaintext storage cannot fully defend against compromised OS accounts, malware, or physical access. Users should enforce least-privilege scopes, rotation policies, and spending caps on all API keys.",
      ],
    },
    {
      id: "proxy-logs",
      number: "Article 7",
      title: "Live Proxy Traffic Logs and Sensitive Data Handling",
      tocLabel: "Proxy Logs",
      paragraphs: [
        "7.1. When Live Guard is active and you choose to wrap local AI client configurations (such as Claude, Codex, Cursor, or Antigravity) with the ToolLens proxy, JSON-RPC tool calls between the client and MCP servers are inspected locally in real time.",
        "7.2. To explain blocking decisions, verify rug-pull detections, and evaluate cross-server toxic flows, ToolLens logs event timestamps, server identifiers, method names, policy verdicts (allowed, blocked, or pending approval), and triggered rule IDs locally.",
        "7.3. Because MCP tool traffic may carry file snippets, database queries, or confidential business context, users are responsible for securing access to their local profile and clearing unneeded event logs. Simulated attack-test events are explicitly labeled and can be cleared with a single action.",
      ],
    },
    {
      id: "retention-deletion",
      number: "Article 8",
      title: "Data Retention, Export, and Permanent Deletion",
      tocLabel: "Retention & Deletion",
      paragraphs: [
        "8.1. Because all data resides on the user's own storage, retention duration is entirely under user control. Records persist locally until deleted or cleared by the user.",
        "8.2. Scan reports can be exported locally in SARIF, JSON, or HTML formats for auditing, CI/CD archival, or academic review.",
        "8.3. Permanent deletion may be performed at three levels:",
      ],
      bullets: [
        {
          label: "Individual Record Deletion",
          text: "Remove specific scan history items, Copilot chat threads, pinned tool contracts, or synthetic test events directly inside the UI.",
        },
        {
          label: "Cache & Staging Cleanup",
          text: "Delete ~/.toollens/workspaces and skill_cache.json to clear temporary repository copies and plugin scan caches.",
        },
        {
          label: "Complete Removal",
          text: "Close ToolLens and delete the entire ~/.toollens directory to permanently erase all databases, settings, saved API keys, and logs. If local AI client configs are wrapped, run Restore first so clients point directly to their original server commands.",
        },
      ],
    },
    {
      id: "kvkk-gdpr",
      number: "Article 9",
      title: "KVKK (Law No. 6698) and GDPR Principles",
      tocLabel: "KVKK & GDPR",
      paragraphs: [
        "9.1. Because ToolLens runs locally on your machine, its maintainers generally do not act as a central data controller or data processor under Turkish Law No. 6698 (KVKK) or the EU General Data Protection Regulation (GDPR) for routine desktop use. The user or their employing organization remains the controller for any personal data processed on their device.",
        "9.2. The architecture adheres to privacy-by-design and privacy-by-default principles, including data minimization, purpose limitation, local processing, transparency, and user-controlled retention.",
        "9.3. Data-subject rights under KVKK Article 11 and GDPR Articles 15–20 (access, rectification, erasure, restriction, and portability) can be exercised directly on-device using the built-in export and deletion controls. Transfers to external LLM APIs remain subject to the respective provider's Data Processing Addendum (DPA).",
      ],
    },
    {
      id: "changes-contact",
      number: "Article 10",
      title: "Amendments and Contact",
      tocLabel: "Amendments & Contact",
      paragraphs: [
        "10.1. This Privacy Policy may be updated when new inspection modules are introduced, local storage schemas evolve, or regulatory requirements change. The current version and effective date are always displayed prominently at the top of the Legal Documents dialog.",
        "10.2. ToolLens is an open-source project developed at Sivas Cumhuriyet University and distributed under the MIT License. For privacy inquiries, documentation clarifications, or responsible vulnerability disclosure, please use the official GitHub repository's Issues or Security Advisory channels.",
        "10.3. When filing public reports, never include raw API keys, private credentials, or confidential third-party data.",
      ],
      note: "Effective Date: December 23, 2026 · Version: v3.3.4 · License: MIT · Sivas Cumhuriyet University",
    },
  ],
};

const TERMS_TR: LegalDocument = {
  id: "terms",
  title: "ToolLens Kullanıcı Sözleşmesi ve Hizmet Koşulları (EULA)",
  subtitle:
    "MIT açık kaynak lisansı, izinli ve yasaklı kullanımlar, otomatik analiz sınırları, yapılandırma yedekleme sorumluluğu ve garanti reddi.",
  version: LEGAL_VERSION,
  effectiveDate: LEGAL_EFFECTIVE_DATE.tr,
  bannerStatus: "warning",
  bannerTitle: "İnsan Doğrulaması ve Yasal Kullanım Koşulu",
  bannerDescription:
    "ToolLens yalnızca sahibi olduğunuz veya açık yazılı izinle denetlemeye yetkili olduğunuz sistemlerde kullanılmalıdır. Otomatik analizler %100 güvenlik garantisi vermez; üretim ortamından önce kod ve izinleri insan gözüyle doğrulayın.",
  summaryTitle: "Sözleşmenin Öne Çıkan Hükümleri",
  summaryPoints: [
    "ToolLens açık kaynak MIT Lisansı altında \"OLDUĞU GİBİ\" (AS-IS) sunulur; açık veya zımni garanti içermez.",
    "Yazılım yalnızca yetkili güvenlik denetimi, geliştirme, eğitim ve savunma amaçlarıyla kullanılabilir.",
    "Otomatik tarayıcılar yanlış pozitif (FP) ve yanlış negatif (FN) sonuçlar üretebilir; kritik kararlar insan onayına tabidir.",
    "İstemci yapılandırmaları sarmalanırken zaman damgalı yedek oluşturulur; düzenli yedek ve geri yükleme doğrulaması kullanıcı sorumluluğundadır.",
  ],
  sections: [
    {
      id: "parties-acceptance",
      number: "Madde 1",
      title: "Taraflar, Kapsam ve Kabul",
      tocLabel: "Taraflar ve Kabul",
      paragraphs: [
        "1.1. İşbu Kullanıcı Sözleşmesi ve Son Kullanıcı Lisans Koşulları (\"Sözleşme\"), ToolLens açık kaynak yazılımını (masaüstü arayüzü, yerel web sunucusu, CLI araçları, proxy bileşenleri ve belgeler dahil) indiren, kuran, çalıştıran veya herhangi bir biçimde kullanan gerçek veya tüzel kişi (\"Kullanıcı\") ile proje geliştiricileri arasında geçerlidir.",
        "1.2. İlk kurulum ekranındaki onay kutusunun işaretlenmesi veya Yazılımın herhangi bir bileşeninin kullanılması, bu Sözleşmenin, Gizlilik Politikasının ve Yapay Zekâ ve Güvenlik Sorumluluk Reddi metninin eksiksiz okunduğu ve kabul edildiği anlamına gelir.",
        "1.3. Sözleşme hükümlerini kabul etmeyen Kullanıcı, Yazılımı kurmamalı, çalıştırmamalı ve yerel cihazındaki kopyalarını kaldırmalıdır.",
      ],
    },
    {
      id: "license-ip",
      number: "Madde 2",
      title: "Açık Kaynak MIT Lisansı ve Fikri Mülkiyet",
      tocLabel: "Lisans ve Fikri Mülkiyet",
      paragraphs: [
        "2.1. ToolLens kaynak kodu ve dağıtım paketleri, aksi açıkça belirtilen üçüncü taraf bileşenler saklı kalmak kaydıyla MIT Lisansı kapsamında sunulur. Kullanıcı, telif hakkı bildirimini ve lisans metnini tüm kopyalarda veya önemli bölümlerde korumak koşuluyla Yazılımı kullanma, kopyalama, değiştirme, birleştirme, yayınlama ve dağıtma hakkına sahiptir.",
        "2.2. \"ToolLens\" proje adı, logosu, özgün görsel kimlik unsurları ve resmi sürüm etiketleri üzerinde proje sahiplerinin ve Sivas Cumhuriyet Üniversitesi bünyesindeki katkıcıların atıf hakları saklıdır. Çatallanan (fork) veya değiştirilen sürümler, resmi ToolLens dağıtımı gibi sunulamaz ve kaynak projeyi yanıltıcı biçimde temsil edemez.",
        "2.3. Kullanıcının ToolLens ile taradığı kendi projeleri, kaynak kodları, raporları ve yapılandırmaları üzerindeki tüm fikri mülkiyet hakları tamamen Kullanıcıya veya ilgili hak sahiplerine aittir.",
      ],
    },
    {
      id: "permitted-use",
      number: "Madde 3",
      title: "İzinli Kullanım Kapsamı",
      tocLabel: "İzinli Kullanım",
      paragraphs: [
        "3.1. Kullanıcı, ToolLens'i yürürlükteki mevzuata ve işbu Sözleşmeye uygun olarak yalnızca aşağıdaki amaçlarla kullanabilir:",
      ],
      bullets: [
        {
          label: "Yetkili Güvenlik Denetimi",
          text: "Mülkiyetinizde bulunan veya yazılı izin aldığınız MCP sunucularının, skill dosyalarının, eklentilerin ve hook tanımlarının statik ve dinamik güvenlik analizini yapmak.",
        },
        {
          label: "Çalışma Zamanı Koruma",
          text: "Kendi geliştirme istasyonunuzda çalışan AI istemcilerinde (Antigravity, Claude, Codex, Cursor vb.) canlı proxy koruması, sözleşme sabitleme (pinning) ve DLP kuralları uygulamak.",
        },
        {
          label: "Akademik Araştırma ve Eğitim",
          text: "Üniversite dersleri, tez çalışmaları, benchmark karşılaştırmaları ve güvenlik mühendisliği eğitimlerinde izole test ortamları üzerinde değerlendirme yapmak.",
        },
        {
          label: "CI/CD ve Savunma Otomasyonu",
          text: "Kurum içi yazılım geliştirme hatlarında SARIF/JSON çıktıları üreterek erken aşama zafiyet incelemesini desteklemek.",
        },
      ],
    },
    {
      id: "prohibited-use",
      number: "Madde 4",
      title: "Yasaklı Kullanımlar",
      tocLabel: "Yasaklı Kullanımlar",
      paragraphs: [
        "4.1. Kullanıcı, ToolLens'i veya onun ürettiği analiz/saldırı testi bileşenlerini doğrudan ya da dolaylı olarak aşağıdaki amaçlarla kullanamaz:",
      ],
      bullets: [
        {
          label: "Yetkisiz Tarama ve Saldırı",
          text: "Açık izin bulunmayan üçüncü taraf sistemlere, HTTP uç noktalarına, kurumsal ağlara veya üretim ortamlarına karşı tarama, yük bindirme, zafiyet sömürme veya saldırı simülasyonu yürütmek.",
        },
        {
          label: "Zararlı İçerik Geliştirme",
          text: "Prompt injection yükleri, kötücül MCP araçları, veri sızdırma zincirleri veya güvenlik atlatma tekniklerini gerçek hedeflere zarar vermek üzere üretmek veya test etmek.",
        },
        {
          label: "Yasal ve Etik İhlaller",
          text: "Yürürlükteki siber güvenlik, bilişim suçları, kişisel veri koruma veya fikri mülkiyet yasalarını ihlal eden herhangi bir faaliyette bulunmak.",
        },
        {
          label: "Yanıltıcı Sertifikasyon",
          text: "ToolLens risk puanlarını veya otomatik raporlarını resmi bir güvenlik sertifikasyonu, yasal uygunluk belgesi veya garantili denetim onayı olarak üçüncü taraflara sunmak.",
        },
      ],
    },
    {
      id: "analysis-limitations",
      number: "Madde 5",
      title: "Otomatik Güvenlik Analizlerinin Sınırları (FP/FN)",
      tocLabel: "Analiz Sınırları",
      paragraphs: [
        "5.1. ToolLens; statik kod analizi (AST / Tree-sitter), imza ve desen eşleştirme (YARA), bağımlılık korelasyonu (OSV), araç sözleşmesi karşılaştırması ve isteğe bağlı dinamik korumalı alan (Docker Honeypot) tekniklerini bir arada kullanır. Bununla birlikte otomatik güvenlik analizi doğası gereği olasılıksal ve sezgisel sınırlar taşır.",
        "5.2. Yanlış Pozitif (False Positive — FP): Zararsız bir kod kalıbı, meşru otomasyon betiği veya test dosyası güvenlik bulgusu olarak işaretlenebilir ve risk puanını gereksiz yere yükseltebilir.",
        "5.3. Yanlış Negatif (False Negative — FN): Şifrelenmiş/gizlenmiş (obfuscated) zararlı mantık, sıfır gün (zero-day) açıkları, dinamik olarak indirilen uzak kod, mantıksal yetki hataları veya sosyal mühendislik temelli suistimaller tespit edilemeyebilir.",
        "5.4. \"Yetersiz kanıt\" (insufficient_evidence) sonucu güvenli anlamına gelmez; yalnızca hedef üzerinde güvenilir değerlendirme için yeterli dosya veya sözleşme okunamadığını bildirir. Sıfır (0) risk puanı dahi mutlak güvenlik garantisi olarak yorumlanamaz.",
        "5.5. Kanıt Katmanları ve Güvenilirlik: Bulgular; statik AST/desen analizi, araç sözleşmesi karşılaştırması, bağımlılık advisory eşleştirmesi ve dinamik korumalı alan gözlemi gibi farklı kanıt katmanlarında üretilir. Dinamik gözlem çalışmadığında (ör. Docker devre dışıyken) yalnızca statik kapsam değerlendirilir ve çalışma zamanında indirilen veya oluşturulan davranışlar görünmeyebilir.",
      ],
    },
    {
      id: "config-wrapping",
      number: "Madde 6",
      title: "İstemci Yapılandırma Sarmalama, Yedekleme ve Geri Yükleme Sorumluluğu",
      tocLabel: "Yapılandırma ve Yedek",
      paragraphs: [
        "6.1. Canlı Koruma kurulumu sırasında ToolLens, kullanıcının onayladığı yerel AI istemcilerinin (Antigravity, Claude, Codex, Cursor vb.) MCP yapılandırma dosyalarını düzenleyerek sunucu komutlarını ToolLens proxy üzerinden geçecek biçimde sarmalar (wrap).",
        "6.2. Yazılım, herhangi bir değişiklik yazmadan önce ilgili yapılandırma dosyasının zaman damgalı bir yedeğini oluşturur ve fark önizlemesi (diff preview) sunar. Değişikliklerin etkinleşmesi için ilgili AI istemcisinin yeniden başlatılması gerekir.",
        "6.3. Kritik çalışma ortamlarında sarmalama işleminden önce bağımsız harici yedek almak, diff çıktısını incelemek ve gerektiğinde 'Geri yükle' (Restore) işlevi ile orijinal yapılandırmanın sağlıklı biçimde geri döndüğünü doğrulamak tamamen Kullanıcının sorumluluğundadır. Bozuk veya özelleştirilmiş JSON şemalarının neden olabileceği istemci başlatma sorunlarından proje geliştiricileri sorumlu tutulamaz.",
        "6.4. İstemci yapılandırmaları birden fazla araç tarafından eşzamanlı düzenlendiğinde dosya çakışmaları meydana gelebilir; sarmalama veya geri yükleme sırasında ilgili AI istemcisinin kapatılması ve ardından yeniden başlatılması önerilir.",
      ],
    },
    {
      id: "third-party",
      number: "Madde 7",
      title: "Üçüncü Taraf Bileşenler",
      tocLabel: "Üçüncü Taraf",
      paragraphs: [
        "7.1. ToolLens, bazı gelişmiş analiz ve uyumluluk işlevleri için bağımsız açık kaynak veya harici yazılımlarla etkileşim kurar. Bu bileşenlerin lisansları, güvenlik güncellemeleri ve çalışma zamanı davranışları kendi geliştiricilerinin sorumluluğundadır:",
      ],
      bullets: [
        {
          label: "Docker",
          text: "İsteğe bağlı ağ-izole Honeypot korumalı alanı için kullanılır. Docker Desktop veya Docker Engine kurulumu ve kapsayıcı yalıtımının işletim sistemi güvenliği Kullanıcı tarafından yönetilir.",
        },
        {
          label: "Playwright",
          text: "JavaScript ile oluşturulan doküman sayfalarının başsız tarayıcıyla incelenmesini sağlar; Chromium/tarayıcı ikilileri kendi lisans koşullarına tabidir.",
        },
        {
          label: "Tree-sitter",
          text: "Çok dilli kaynak kodu ayrıştırma ve soyut sözdizimi ağacı (AST) tabanlı statik analiz için kullanılır.",
        },
        {
          label: "YARA",
          text: "Bilinen zararlı kalıplar, gizli anahtar imzaları ve şüpheli komut dizileri üzerinde kural tabanlı tarama yürütür.",
        },
        {
          label: "OSV (Open Source Vulnerabilities)",
          text: "Açık kaynak paket bağımlılıklarının bilinen güvenlik bültenleriyle eşleştirilmesi amacıyla kullanılan kamusal zafiyet veri tabanıdır.",
        },
      ],
    },
    {
      id: "as-is",
      number: "Madde 8",
      title: "\"Olduğu Gibi\" (AS-IS) Garanti Reddi",
      tocLabel: "Garanti Reddi",
      paragraphs: [
        "8.1. YÜRÜRLÜKTEKİ HUKUKUN İZİN VERDİĞİ AZAMİ ÖLÇÜDE, TOOLLENS \"OLDUĞU GİBİ\" (AS-IS) VE \"MEVCUT HALİYLE\" (AS-AVAILABLE) SUNULMAKTADIR. PROJE GELİŞTİRİCİLERİ, KATKICILAR VE SİVAS CUMHURİYET ÜNİVERSİTESİ; TİCARİ ELVERİŞLİLİK, BELİRLİ BİR AMACA UYGUNLUK, KESİNTİSİZ ÇALIŞMA, HATASIZLIK, ZARARLI YAZILIM TESPİTİNDE TAM İSABET VE HAK İHLALİ OLMAMASI DAHİL OLMAK ÜZERE AÇIK, ZIMNİ VEYA YASAL HİÇBİR GARANTİ VERMEZ.",
        "8.2. Yazılımın belirli bir işletim sistemi sürümü, harici AI istemcisi veya üçüncü taraf API servisiyle gelecekte uyumlu çalışacağı garanti edilmez.",
      ],
    },
    {
      id: "liability",
      number: "Madde 9",
      title: "Sorumluluğun Sınırlandırılması",
      tocLabel: "Sorumluluk Sınırı",
      paragraphs: [
        "9.1. Geliştiriciler, katkıcılar veya bağlı akademik kurumlar; Yazılımın kullanımından veya kullanılamamasından doğan hiçbir doğrudan, dolaylı, arızi, özel, cezai veya sonuçsal zarardan (veri kaybı, yapılandırma bozulması, hizmet kesintisi, kâr kaybı, güvenlik ihlali, yanlış pozitif/negatif analiz kaynaklı kayıplar veya yetkisiz üçüncü taraf eylemleri dahil) sözleşme, haksız fiil veya başka bir hukuki teori kapsamında sorumlu tutulamaz.",
        "9.2. Açık kaynak ve ücretsiz olarak sunulan bu Yazılımda risk değerlendirmesi, üretim ortamına alma kararı ve güvenlik kontrollerinin yeterliliği münhasıran Kullanıcının takdirinde ve sorumluluğundadır.",
        "9.3. Kullanıcı, işbu Sözleşmenin yasaklı kullanım hükümlerini ihlal etmesi veya yetkisiz hedefler üzerinde ToolLens çalıştırması nedeniyle üçüncü taraflarca yöneltilebilecek her türlü talep, iddia ve hukuki zarardan doğrudan sorumlu olduğunu kabul eder.",
      ],
    },
    {
      id: "updates-termination-law",
      number: "Madde 10",
      title: "Güncellemeler, Fesih ve Uygulanacak Hukuk",
      tocLabel: "Fesih ve Hukuk",
      paragraphs: [
        "10.1. Güncellemeler: Geliştiriciler, Yazılımı, analiz kurallarını ve işbu Sözleşme metnini dilediği zaman güncelleme hakkını saklı tutar. Yeni sürümler GitHub Releases üzerinden yayımlanır ve Kullanıcı tarafından isteğe bağlı olarak kurulur.",
        "10.2. Fesih: Kullanıcı, ToolLens kullanımını sonlandırarak, sarmalanmış istemci yapılandırmalarını geri yükleyerek ve yerel ~/.toollens dizinini kaldırarak Sözleşmeyi dilediği zaman sona erdirebilir. Sözleşme şartlarının ağır ihlali halinde Kullanıcının resmi lisans dışındaki destek veya topluluk kanallarına erişimi sonlandırılabilir.",
        "10.3. Uygulanacak Hukuk ve Yetki: Emredici tüketici veya yerel mevzuat hükümleri saklı kalmak kaydıyla, işbu Sözleşmenin yorumlanmasında ve uyuşmazlıkların çözümünde Türkiye Cumhuriyeti hukuku uygulanır ve yetkili merciler Sivas Mahkemeleri ve İcra Daireleridir. Herhangi bir hükmün geçersiz sayılması, kalan hükümlerin geçerliliğini etkilemez.",
      ],
      note: "Yürürlük Tarihi: 23 Aralık 2026 · Sürüm: v3.3.4 · Açık Kaynak MIT Lisansı",
    },
  ],
};

const TERMS_EN: LegalDocument = {
  id: "terms",
  title: "ToolLens Terms of Use & End-User License Agreement (EULA)",
  subtitle:
    "MIT open-source licensing, permitted and prohibited uses, automated inspection limitations, config backup responsibilities, and warranty disclaimer.",
  version: LEGAL_VERSION,
  effectiveDate: LEGAL_EFFECTIVE_DATE.en,
  bannerStatus: "warning",
  bannerTitle: "Human Review & Authorized Use Required",
  bannerDescription:
    "Use ToolLens strictly on systems you own or have explicit authorization to audit. Automated analysis cannot guarantee 100% security; always review tool source code, permissions, and proposed fixes before production deployment.",
  summaryTitle: "Key Terms Summary",
  summaryPoints: [
    "ToolLens is distributed under the open-source MIT License on an \"AS-IS\" basis without express or implied warranties.",
    "Use is restricted to authorized security auditing, software development, academic research, and defensive protection.",
    "Automated checks can produce false positives (FP) and false negatives (FN); critical decisions require human verification.",
    "Wrapping AI client configs creates a timestamped backup, yet users remain responsible for external backups and verifying restores.",
  ],
  sections: [
    {
      id: "parties-acceptance",
      number: "Article 1",
      title: "Parties, Scope, and Acceptance",
      tocLabel: "Parties & Acceptance",
      paragraphs: [
        "1.1. These Terms of Use and End-User License Agreement (\"Terms\") govern the access to and use of the ToolLens open-source software—including its desktop interface, local web backend, CLI utilities, live proxy components, and documentation—between the individual or entity installing or using it (\"User\") and the project maintainers.",
        "1.2. Checking the acceptance box during first-run onboarding or launching any component of the Software confirms that you have read, understood, and agreed to these Terms, the Privacy Policy, and the AI & Security Disclaimer.",
        "1.3. If you do not agree to these Terms, do not install, run, or retain copies of the Software on your machine.",
      ],
    },
    {
      id: "license-ip",
      number: "Article 2",
      title: "Open-Source MIT License and Intellectual Property",
      tocLabel: "License & IP",
      paragraphs: [
        "2.1. Except for separately licensed third-party components, ToolLens source code and releases are provided under the MIT License. You may use, copy, modify, merge, publish, and distribute the Software provided that the original copyright notice and permission notice remain included in all copies or substantial portions.",
        "2.2. Attribution and branding rights in the \"ToolLens\" name, logo, and official release identifiers remain reserved to the project authors and contributors at Sivas Cumhuriyet University. Modified builds or forks must not misrepresent themselves as official ToolLens releases.",
        "2.3. All intellectual property rights in the User's own repositories, source code, scan exports, and configurations remain solely with the User or their respective rights holders.",
      ],
    },
    {
      id: "permitted-use",
      number: "Article 3",
      title: "Permitted Scope of Use",
      tocLabel: "Permitted Use",
      paragraphs: [
        "3.1. Subject to applicable law and these Terms, you may use ToolLens solely for the following lawful purposes:",
      ],
      bullets: [
        {
          label: "Authorized Security Auditing",
          text: "Running static and dynamic security checks against MCP servers, skills, plugins, and hook definitions that you own or have written permission to assess.",
        },
        {
          label: "Local Runtime Protection",
          text: "Enabling Live Guard proxy protection, contract pinning, and DLP rules across your own desktop AI clients (such as Antigravity, Claude, Codex, and Cursor).",
        },
        {
          label: "Academic Research & Education",
          text: "Evaluating detection accuracy, running benchmarks, and demonstrating MCP security concepts in isolated classroom or research environments.",
        },
        {
          label: "Defensive CI/CD Workflows",
          text: "Generating SARIF or JSON reports inside internal pipelines to assist engineering review before releasing software.",
        },
      ],
    },
    {
      id: "prohibited-use",
      number: "Article 4",
      title: "Prohibited Uses",
      tocLabel: "Prohibited Uses",
      paragraphs: [
        "4.1. You may not use ToolLens, its findings, or its attack-simulation tests directly or indirectly for any of the following:",
      ],
      bullets: [
        {
          label: "Unauthorized Scanning or Exploitation",
          text: "Probing, stress-testing, scanning, or attacking third-party repositories, HTTP endpoints, networks, or production systems without explicit prior permission.",
        },
        {
          label: "Malicious Payload Development",
          text: "Crafting or testing prompt-injection payloads, malicious MCP tools, data-exfiltration chains, or bypass techniques intended to compromise real targets.",
        },
        {
          label: "Unlawful Conduct",
          text: "Violating any applicable cybersecurity, computer-misuse, data-protection, export-control, or intellectual-property statute.",
        },
        {
          label: "Misleading Certification",
          text: "Representing ToolLens risk scores or automated scan outputs as formal security certifications, regulatory compliance attestations, or guarantees of safety.",
        },
      ],
    },
    {
      id: "analysis-limitations",
      number: "Article 5",
      title: "Limitations of Automated Security Analysis (FP/FN)",
      tocLabel: "Analysis Limits",
      paragraphs: [
        "5.1. ToolLens combines AST/Tree-sitter static inspection, YARA rule matching, OSV dependency correlation, MCP tool-contract checks, and optional Docker Honeypot dynamic monitoring. Automated security analysis is inherently heuristic and incomplete.",
        "5.2. False Positives (FP): Benign automation scripts, legitimate testing code, or standard utility patterns may trigger alerts and inflate risk scores.",
        "5.3. False Negatives (FN): Heavily obfuscated malicious logic, zero-day vulnerabilities, dynamically fetched remote payloads, subtle authorization flaws, and social-engineering vectors may evade automated detection entirely.",
        "5.4. An \"insufficient_evidence\" verdict does not indicate safety; it explicitly signals that too few source files or tool contracts were reachable for a reliable assessment. Even a risk score of 0 is never a guarantee of absolute security.",
        "5.5. Evidence Tiers and Coverage: Findings originate across distinct evidence tiers including static AST/pattern rules, tool-contract comparison, dependency advisory correlation, and dynamic sandbox observation. Whenever dynamic sandboxing is unavailable (for example when Docker is disabled), only static coverage applies and runtime-fetched behaviors may remain unobserved.",
      ],
    },
    {
      id: "config-wrapping",
      number: "Article 6",
      title: "Client Configuration Wrapping, Backup, and Restore Responsibility",
      tocLabel: "Config & Backups",
      paragraphs: [
        "6.1. When Live Guard protection is activated, ToolLens modifies configuration files of selected local AI clients (such as Antigravity, Claude, Codex, or Cursor) to route MCP server invocations through the local ToolLens proxy.",
        "6.2. Prior to writing any modification, ToolLens creates a timestamped backup of the targeted file and offers a diff preview. Restarting the affected AI client is required for wrapping changes to take effect.",
        "6.3. Maintaining independent backups of critical environments, inspecting proposed diffs, and verifying Restore behavior remain the User's sole responsibility. Project maintainers are not liable for client startup errors arising from custom, malformed, or concurrently edited configuration files.",
        "6.4. Concurrent edits to client configuration files by multiple tools can cause conflicts; closing the affected AI client before wrapping or restoring and restarting it afterward is strongly recommended.",
      ],
    },
    {
      id: "third-party",
      number: "Article 7",
      title: "Third-Party Components",
      tocLabel: "Third-Party Tools",
      paragraphs: [
        "7.1. ToolLens integrates with or relies on independent open-source and external technologies. Their respective licenses, security patches, and behaviors remain governed by their upstream projects:",
      ],
      bullets: [
        {
          label: "Docker",
          text: "Powers the optional network-isolated Honeypot sandbox. Installation, engine upgrades, and host container isolation remain under User administration.",
        },
        {
          label: "Playwright",
          text: "Enables headless browser fallback for JavaScript-rendered documentation pages; downloaded browser binaries carry their own licenses.",
        },
        {
          label: "Tree-sitter",
          text: "Provides multi-language parsing and abstract syntax tree (AST) generation for static security analysis.",
        },
        {
          label: "YARA",
          text: "Performs signature and pattern-based matching across source files, skills, hooks, and secret patterns.",
        },
        {
          label: "OSV (Open Source Vulnerabilities)",
          text: "Public vulnerability database queried to correlate open-source package versions against published security advisories.",
        },
      ],
    },
    {
      id: "as-is",
      number: "Article 8",
      title: "\"As-Is\" Disclaimer of Warranties",
      tocLabel: "Warranty Disclaimer",
      paragraphs: [
        "8.1. TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, TOOLLENS IS PROVIDED \"AS IS\" AND \"AS AVAILABLE.\" THE AUTHORS, CONTRIBUTORS, AND SIVAS CUMHURIYET UNIVERSITY EXPRESSLY DISCLAIM ALL WARRANTIES—EXPRESS, IMPLIED, OR STATUTORY—INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, UNINTERRUPTED OPERATION, ERROR-FREE PERFORMANCE, COMPLETE THREAT DETECTION, AND NON-INFRINGEMENT.",
        "8.2. No guarantee is made that the Software will remain compatible with future operating system updates, AI client formats, or third-party APIs.",
      ],
    },
    {
      id: "liability",
      number: "Article 9",
      title: "Limitation of Liability",
      tocLabel: "Liability Limit",
      paragraphs: [
        "9.1. In no event shall the developers, contributors, or affiliated academic institutions be liable under contract, tort, strict liability, or any other legal theory for any direct, indirect, incidental, special, punitive, or consequential damages arising from use of or inability to use the Software—including data loss, corrupted configurations, downtime, lost profits, security breaches, false positives, false negatives, or unauthorized third-party actions.",
        "9.2. Because this Software is provided free of charge under an open-source license, risk acceptance and production readiness decisions rest exclusively with the User.",
        "9.3. You agree to remain solely responsible for any third-party claims, legal liabilities, or damages arising from your violation of the prohibited-use restrictions or from scanning systems without lawful authorization.",
      ],
    },
    {
      id: "updates-termination-law",
      number: "Article 10",
      title: "Updates, Termination, and Governing Law",
      tocLabel: "Updates & Law",
      paragraphs: [
        "10.1. Updates: Maintainers may update the Software, detection rules, and these Terms at any time. New builds are published through GitHub Releases for optional User installation.",
        "10.2. Termination: You may stop using ToolLens at any time by restoring any wrapped client configs and deleting ~/.toollens. Material breach of these Terms may result in termination of participation in project-managed community or support channels.",
        "10.3. Governing Law and Venue: Except where mandatory local consumer or statutory protections apply, these Terms are governed by the laws of the Republic of Türkiye, and disputes fall under the jurisdiction of the courts and enforcement offices of Sivas. If any clause is held unenforceable, the remaining provisions remain in full force.",
      ],
      note: "Effective Date: December 23, 2026 · Version: v3.3.4 · MIT Open-Source License",
    },
  ],
};

const AI_TR: LegalDocument = {
  id: "ai",
  title: "Yapay Zekâ ve Güvenlik Sorumluluk Reddi",
  subtitle:
    "Copilot karar destek sınırları, halüsinasyon riski, yama doğrulaması, HITL politika modları ve dolaylı istem enjeksiyonu uyarıları.",
  version: LEGAL_VERSION,
  effectiveDate: LEGAL_EFFECTIVE_DATE.tr,
  bannerStatus: "info",
  bannerTitle: "Yapay Zekâ Yalnızca Karar Destek Aracıdır",
  bannerDescription:
    "ToolLens Copilot ve AI doğrulama çıktıları; deterministik statik/dinamik analiz kanıtlarının yerine geçmez. Üretilen her açıklama, risk yorumu ve kod yaması uygulanmadan önce uzman insan tarafından doğrulanmalıdır.",
  summaryTitle: "Yapay Zekâ Kullanım Kuralları Özeti",
  summaryPoints: [
    "Güvenlik puanları deterministik motorlarca hesaplanır; yapay zekâ yalnızca özetleme, yorumlama ve çözüm taslağı üretir.",
    "Büyük dil modelleri halüsinasyon görebilir, bağlamı eksik okuyabilir ve gerçek bir zafiyeti yanlışlıkla güvenli işaretleyebilir.",
    "Önerilen kod yamaları ve yapılandırma değişiklikleri doğrudan üretim ortamına uygulanmadan önce incelenip test edilmelidir.",
    "audit, enforce, strict ve hitl politika modları risk profiline uygun seçilmeli; kritik altyapılarda bağımsız insan denetimi sürdürülmelidir.",
  ],
  sections: [
    {
      id: "decision-support",
      number: "Madde 1",
      title: "Karar Destek Niteliği",
      tocLabel: "Karar Destek",
      paragraphs: [
        "1.1. ToolLens içinde yer alan Copilot asistanı ve isteğe bağlı AI Doğrulama (AI Triage) modülü; bulguların özetlenmesi, teknik nedenlerin anlaşılır dille açıklanması, iyileştirme önerilerinin taslak olarak hazırlanması ve kullanıcı sorularının bağlama dayalı yanıtlanması amacıyla tasarlanmış yardımcı bir karar destek aracıdır.",
        "1.2. Yazılımın temel güvenlik puanlaması, AST kuralları, YARA eşleştirmeleri, OSV bağımlılık kontrolleri ve canlı proxy engelleme mekanizmaları deterministik motorlar tarafından yürütülür. Yapay zekâ modeli hiçbir zaman tek başına nihai güvenlik onayı, yasal uygunluk kararı veya üretim izni yerine geçmez.",
        "1.3. \"AI Yanlış Pozitif\" veya \"AI Doğrulandı\" etiketleri yalnızca modelin ilgili kanıt parçası üzerindeki tahmini değerlendirmesini yansıtır; gerçek güvenlik durumu her zaman kaynak kod ve çalışma zamanı davranışıyla teyit edilmelidir.",
        "1.4. Copilot'un ürettiği risk önceliklendirmeleri ve yönetici özetleri, resmi tehdit modellemesi belgelerinin veya uzman güvenlik denetim raporlarının yerine sunulamaz. Karar vericiler her bulgunun ham dosya konumunu, satır numarasını ve kanıt metnini doğrudan incelemelidir.",
      ],
    },
    {
      id: "hallucination-context",
      number: "Madde 2",
      title: "Halüsinasyon, Eksik Bağlam ve Yanlış Yorumlama Riski",
      tocLabel: "Halüsinasyon Riski",
      paragraphs: [
        "2.1. Büyük dil modelleri (LLM), eğitim verisi ve olasılıksal çıkarım doğaları gereği olgusal olarak yanlış, uydurma veya güncel olmayan bilgiler (halüsinasyon) üretebilir.",
        "2.2. Dosya boyutu sınırları, bağlam penceresi (context window) kesintileri, çok dosyalı dolaylı çağrı zincirleri veya ikili/şifreli bileşenler nedeniyle model tüm projeyi eksiksiz göremeyebilir. Bu durum, kritik bir açığın gözden kaçmasına ya da zararsız bir fonksiyonun tehlikeli sanılmasına yol açabilir.",
        "2.3. Kullanıcı, yapay zekâ tarafından öne sürülen CVE numaralarını, paket sürümlerini, kütüphane API imzalarını ve güvenlik standartı atıflarını resmi kaynaklarla doğrulamakla yükümlüdür.",
        "2.4. Aynı girdi farklı model sürümlerinde, sıcaklık/efor ayarlarında veya çalışma modlarında (Hızlı / Derin) birbiriyle çelişen yorumlar üretebilir. Model yanıtları deterministik değildir; bu nedenle bir kez \"güvenli\" olarak özetlenen kod parçası daha sonraki analizde veya farklı bir sağlayıcıda riskli olarak işaretlenebilir.",
      ],
    },
    {
      id: "patch-verification",
      number: "Madde 3",
      title: "Kod Yamalarının İnsan Doğrulaması",
      tocLabel: "Yama Doğrulaması",
      paragraphs: [
        "3.1. Copilot veya AI asistanı tarafından önerilen kod düzeltmeleri, politika JSON kuralları, Dockerfile yalıtım ayarları veya yapılandırma yamaları yalnızca başlangıç taslağı olarak ele alınmalıdır.",
        "3.2. Önerilen bir yama; mevcut iş mantığını bozabilir, yeni performans darboğazları yaratabilir, kimlik doğrulama akışlarını zayıflatabilir veya farklı bir güvenlik zafiyeti (regresyon) ortaya çıkarabilir.",
        "3.3. Herhangi bir değişikliği kalıcı hale getirmeden önce sürüm kontrol farkını (git diff) satır satır incelemek, birim/entegrasyon testlerini çalıştırmak ve izole bir hazırlık (staging) ortamında doğrulamak zorunludur.",
        "3.4. Özellikle bağımlılık yükseltme, izin kısıtlama, girdi doğrulama, komut çalıştırma sarmalayıcıları ve şifreleme ayarları içeren önerilerde geri dönüş (rollback) planı hazır bulundurulmalı; yama uygulandıktan sonra ToolLens yeniden taraması yapılarak bulgunun gerçekten giderildiği doğrulanmalıdır.",
      ],
    },
    {
      id: "hitl-policies",
      number: "Madde 4",
      title: "İnsan Onayı (HITL) ve Politika Modları",
      tocLabel: "HITL ve Modlar",
      paragraphs: [
        "4.1. ToolLens, canlı proxy koruması ve otomasyon riskini kullanıcının çalışma ortamına göre yönetebilmek için dört temel çalışma modu sunar. Seçilen modun güvenliği doğrudan kullanım bağlamıyla örtüşmelidir:",
      ],
      bullets: [
        {
          label: "audit (İzleme Modu)",
          text: "Şüpheli çağrıları veya sözleşme sapmalarını engellemeden yalnızca canlı akışa ve yerel günlüklere kaydeder. Yeni MCP sunucularını keşfetme ve yanlış pozitif analizi için uygundur; tek başına aktif koruma sağlamaz.",
        },
        {
          label: "enforce (Engelleme Modu — Varsayılan)",
          text: "Tespit edilen rug-pull / sözleşme mutasyonu girişimlerini (-32099) ve yüksek güvenli enjeksiyon / kural ihlallerini (-32098) gerçek zamanlı olarak durdurur. Günlük geliştirme kullanımı için dengeli güvenlik sağlar.",
        },
        {
          label: "strict (Sıkı Mod)",
          text: "Sabitlenmiş ve önceden onaylanmış sözleşmesi (pins.json) bulunmayan tüm araç çağrılarını da açık kullanıcı onayı gelene kadar engeller. Yüksek riskli veya üçüncü taraf MCP entegrasyonları için önerilir.",
        },
        {
          label: "hitl (Human-in-the-Loop — İnsan Onaylı Mod)",
          text: "Hassas dosya, ağ, komut yürütme veya politika değişikliği doğurabilecek araç çağrılarında işlemi duraklatarak açık insan onayı ister. Copilot tarafındaki \"Dengeli\" (balanced) politika da benzer şekilde dosya ve yapılandırma değişikliklerinden önce onay gerektirir.",
        },
      ],
      note: "Copilot eylem politikasını \"Tam otomatik\" (autonomous) olarak ayarlamak onay katmanını gevşetir ve istenmeyen dosya/yapılandırma değişiklikleri riskini artırır.",
    },
    {
      id: "indirect-injection",
      number: "Madde 5",
      title: "Kötücül MCP/Skill İçeriklerinden Doğan Dolaylı İstem Enjeksiyonu Riski",
      tocLabel: "İstem Enjeksiyonu",
      paragraphs: [
        "5.1. Taranan MCP sunucularının README dosyaları, araç açıklamaları (tool descriptions), parametre şemaları, yorum satırları, SKILL.md / AGENTS.md belgeleri veya canlı araç yanıtları; yapay zekâ modelini manipüle etmeyi amaçlayan gizli komutlar (dolaylı istem enjeksiyonu — indirect prompt injection) içerebilir.",
        "5.2. ToolLens, enjeksiyon kalıplarını sınırlamak için statik kurallar ve canlı koruma filtreleri uygular; ancak dil modellerinin güvenilmeyen veri ile sistem talimatını kusursuz biçimde ayırması teknik olarak garanti edilemez.",
        "5.3. Güvenilmeyen kaynaklardan gelen MCP/Skill dosyalarını taradıktan sonra AI açıklamalarında olağandışı bağlantılar, beklenmedik komut çalıştırma istekleri, API anahtarı sorma veya güvenlik uyarılarını küçümseme davranışları fark ederseniz işlemi hemen sonlandırın ve içeriği manuel olarak inceleyin.",
        "5.4. Birden fazla MCP sunucusunun aynı AI istemcisinde birlikte çalıştığı senaryolarda araç gölgeleme (tool shadowing) ve çapraz sunucu veri sızdırma (toxic flow) zincirleri oluşabilir; ToolLens'in 'Toksik akışlar' görünümünü ve sözleşme sabitleme kontrollerini düzenli olarak gözden geçirin.",
      ],
      bullets: [
        {
          label: "Görünmez ve Gizlenmiş Karakterler",
          text: "Sıfır genişlikli boşluklar, Unicode yön değiştirme karakterleri veya HTML yorum blokları içine gizlenmiş talimatlar insan gözüyle fark edilmeden dil modelini etkileyebilir.",
        },
        {
          label: "Rug-Pull ve Şema Kayması",
          text: "İlk incelemede zararsız görünen bir araç açıklaması daha sonraki güncellemede kötücül talimatlarla değiştirilebilir; bu nedenle pins.json sabitleme doğrulamasını aktif tutun.",
        },
        {
          label: "Savunmada Derinlik",
          text: "Mümkün olan tüm durumlarda en az ayrıcalık ilkesi uygulayın, hassas dizinleri MCP sunucularına bağlamayın ve güvenilmeyen eklentileri önce izole Docker Honeypot ortamında gözlemleyin.",
        },
      ],
    },
    {
      id: "third-party-llm",
      number: "Madde 6",
      title: "Üçüncü Taraf LLM Koşulları ve Kesintiler",
      tocLabel: "Üçüncü Taraf LLM",
      paragraphs: [
        "6.1. OpenAI, Anthropic, Google Gemini API, Groq veya özel uyumlu uç noktalar gibi harici sağlayıcılar üzerinden yapılan Copilot ve AI doğrulama çağrıları; ilgili sağlayıcının hizmet koşullarına, hız/kota sınırlarına (rate limits), bölgesel erişim kurallarına ve gizlilik politikalarına tabidir.",
        "6.2. Harici API kesintileri, model sürümlerinin kullanımdan kaldırılması (deprecation), fiyatlandırma değişiklikleri veya yerel Ollama kurulumlarındaki donanım kaynak yetersizlikleri nedeniyle yapay zekâ özellikleri geçici olarak çalışmayabilir. Bu durumlarda ToolLens'in deterministik tarama ve yerel koruma işlevleri bağımsız olarak çalışmaya devam eder.",
        "6.3. Yedek/paralel sağlayıcı havuzu kullanıldığında, bir sağlayıcının kesintisi veya kota aşımı nedeniyle görev otomatik olarak havuzdaki diğer sağlayıcıya yönlendirilebilir; bu nedenle havuza eklenen her sağlayıcının kurumsal güvenlik ve gizlilik onayına sahip olduğundan Kullanıcı sorumludur.",
      ],
    },
    {
      id: "critical-infra",
      number: "Madde 7",
      title: "Kritik Altyapıda Zorunlu Denetim",
      tocLabel: "Kritik Altyapı",
      paragraphs: [
        "7.1. Sağlık sistemleri, finansal işlem altyapıları, enerji/endüstriyel kontrol ağları (ICS/SCADA), kamu güvenliği yazılımları, savunma projeleri veya yüksek hacimli kişisel veri barındıran üretim sistemlerinde; ToolLens çıktıları ve yapay zekâ önerileri tek başına güvenlik doğrulaması olarak kullanılamaz.",
        "7.2. Bu tür ortamlarda bağımsız sızma testleri (penetration testing), resmi kod denetimleri, tehdit modellemesi, en az ayrıcalık mimarisi ve insan uzman onaylı değişiklik yönetimi süreçleri zorunludur.",
        "7.3. ISO/IEC 27001, SOC 2, NIST SSDF, GDPR veya KVKK gibi düzenleyici uyum çerçevelerine tabi kurumlar, otomatik araç çıktılarını yalnızca destekleyici kanıt olarak arşivlemeli ve nihai uygunluk beyanını yetkili denetçilerin onayına dayandırmalıdır.",
      ],
    },
    {
      id: "user-acknowledgment",
      number: "Madde 8",
      title: "Kullanıcı Beyanı ve Onayı",
      tocLabel: "Kullanıcı Beyanı",
      paragraphs: [
        "8.1. Kullanıcı, ToolLens'i ve yapay zekâ asistanını kullanmakla; otomatik güvenlik araçlarının ve dil modellerinin hata yapabileceğini, hiçbir risk puanının veya AI açıklamasının mutlak güvenlik garantisi oluşturmadığını, hassas verileri bulut API sağlayıcılarına göndermemenin kendi sorumluluğunda olduğunu ve kritik tüm teknik/güvenlik kararlarını bağımsız insan muhakemesiyle doğrulayacağını beyan ve kabul eder.",
        "8.2. Bu beyan, Kullanıcı Sözleşmesi ve Gizlilik Politikasının ayrılmaz bir parçasıdır ve uygulama sürümü güncellendiğinde yeni yürürlük tarihiyle birlikte kullanıcıların erişimine açık tutulur.",
        "8.3. Kullanıcı, kurum içi veya ekip kullanımında diğer kullanıcıların da aynı karar destek sınırlarını ve hassas veri hijyeni kurallarını bilmesini ve uygulamasını sağlamaktan sorumludur.",
      ],
      note: "Yürürlük Tarihi: 23 Aralık 2026 · Sürüm: v3.3.4 · ToolLens Karar Destek Uyarısı",
    },
  ],
};

const AI_EN: LegalDocument = {
  id: "ai",
  title: "AI & Security Disclaimer",
  subtitle:
    "Copilot decision-support boundaries, hallucination risk, patch verification, HITL policy modes, and indirect prompt injection notices.",
  version: LEGAL_VERSION,
  effectiveDate: LEGAL_EFFECTIVE_DATE.en,
  bannerStatus: "info",
  bannerTitle: "AI Assistance Is Decision-Support Only",
  bannerDescription:
    "ToolLens Copilot and AI triage outputs do not replace deterministic static/runtime inspection evidence or qualified human security review. Verify every explanation, verdict note, and suggested patch before applying changes.",
  summaryTitle: "AI Disclaimer Summary",
  summaryPoints: [
    "Security scores are calculated deterministically; AI features only explain, summarize, and draft remediation guidance.",
    "Large language models may hallucinate, miss cross-file context, or misclassify genuine vulnerabilities as benign.",
    "Always inspect and test proposed code patches or configuration edits before applying them in production.",
    "Select audit, enforce, strict, or hitl policy modes appropriately; critical infrastructure requires mandatory independent audits.",
  ],
  sections: [
    {
      id: "decision-support",
      number: "Article 1",
      title: "Decision-Support Nature",
      tocLabel: "Decision Support",
      paragraphs: [
        "1.1. The ToolLens Copilot assistant and optional AI Triage module are auxiliary decision-support tools designed to summarize findings, explain technical risks in plain language, draft remediation ideas, and answer context-aware questions about local projects.",
        "1.2. Core security scoring, AST analysis, YARA rule evaluation, OSV dependency checks, and live proxy blocking decisions are computed deterministically. AI outputs never constitute final security sign-off, regulatory certification, or production authorization on their own.",
        "1.3. Labels such as \"AI False Positive\" or \"AI Verified\" reflect only a model's heuristic estimate over a supplied evidence snippet; actual safety must always be confirmed against concrete source code and runtime behavior.",
        "1.4. Risk prioritizations and executive summaries drafted by Copilot cannot replace formal threat-modeling documentation or qualified security audit reports. Decision-makers must inspect the underlying file path, line number, and raw evidence text of each finding directly.",
      ],
    },
    {
      id: "hallucination-context",
      number: "Article 2",
      title: "Hallucination, Incomplete Context, and Misinterpretation Risk",
      tocLabel: "Hallucination Risk",
      paragraphs: [
        "2.1. Due to their probabilistic design, large language models (LLMs) can generate factually inaccurate, fabricated, or outdated statements (hallucinations).",
        "2.2. File-size limits, context-window truncation, multi-file call chains, and compiled or obfuscated artifacts may prevent a model from seeing the full codebase. Incomplete context can cause severe vulnerabilities to be overlooked or benign code to be flagged erroneously.",
        "2.3. Users must independently verify any CVE identifiers, package versions, library API signatures, or standards citations produced by an AI assistant against authoritative upstream documentation.",
        "2.4. The same input may yield inconsistent interpretations across different model versions, reasoning-effort settings, or speed modes (Fast / Deep). Model responses are non-deterministic; code previously summarized as benign may be flagged as risky in subsequent analyses or by another provider.",
      ],
    },
    {
      id: "patch-verification",
      number: "Article 3",
      title: "Human Verification of Code Patches",
      tocLabel: "Patch Verification",
      paragraphs: [
        "3.1. Code snippets, security policy JSON rules, Dockerfile sandboxing configs, and remediation diffs drafted by Copilot should always be treated as unverified starting drafts.",
        "3.2. Suggested edits can unintentionally alter business logic, degrade runtime performance, weaken authentication checks, or introduce new security regressions.",
        "3.3. Before committing or deploying any AI-generated change, inspect the full diff line by line, run automated unit and integration tests, and validate behavior inside an isolated staging environment.",
        "3.4. For patches affecting dependency upgrades, permission boundaries, input validation, shell execution wrappers, or cryptography, maintain a rollback plan and re-run ToolLens scans afterward to verify that the underlying finding is genuinely resolved.",
      ],
    },
    {
      id: "hitl-policies",
      number: "Article 4",
      title: "Human-in-the-Loop (HITL) and Policy Modes",
      tocLabel: "HITL & Modes",
      paragraphs: [
        "4.1. ToolLens offers four runtime protection modes so you can match guardrails to your operational risk profile:",
      ],
      bullets: [
        {
          label: "audit (Observation Mode)",
          text: "Logs suspicious tool calls and contract drift to the live stream and local database without blocking traffic. Suitable for onboarding discovery and false-positive tuning, but provides no active prevention.",
        },
        {
          label: "enforce (Blocking Mode — Default)",
          text: "Actively blocks detected rug-pull/contract-mutation attempts (-32099) and high-confidence injection or rule violations (-32098) in real time, providing balanced protection for daily development.",
        },
        {
          label: "strict (Strict Mode)",
          text: "Blocks all unpinned or unapproved tool invocations lacking a matching contract entry in pins.json until explicitly authorized. Recommended for untrusted or high-risk third-party MCP integrations.",
        },
        {
          label: "hitl (Human-in-the-Loop Mode)",
          text: "Pauses sensitive tool calls involving filesystem access, network egress, shell execution, or configuration changes until explicit human approval is granted. Similarly, the default Balanced Copilot policy asks for confirmation before modifying files or client settings.",
        },
      ],
      note: "Setting Copilot's action policy to Autonomous disables confirmation prompts and increases the risk of unintended file or configuration changes.",
    },
    {
      id: "indirect-injection",
      number: "Article 5",
      title: "Indirect Prompt Injection Risk from Malicious MCP/Skill Content",
      tocLabel: "Prompt Injection",
      paragraphs: [
        "5.1. README files, MCP tool descriptions, parameter schemas, code comments, SKILL.md / AGENTS.md documents, and live tool outputs originating from scanned targets may contain hidden instructions engineered to hijack an AI model (indirect prompt injection).",
        "5.2. While ToolLens deploys static rules and live guard filters to flag and block known injection patterns, no language model can mathematically guarantee complete separation between untrusted data and system instructions.",
        "5.3. If AI summaries of untrusted repositories suddenly include suspicious links, unexpected shell commands, requests for API keys, or language downplaying severe risks, stop the workflow immediately and inspect the underlying files manually.",
        "5.4. When multiple MCP servers operate inside the same AI client, tool-shadowing and cross-server exfiltration (toxic flow) chains can emerge; review ToolLens's Toxic Flows panel and pinned-contract checks regularly.",
      ],
      bullets: [
        {
          label: "Invisible and Obfuscated Characters",
          text: "Zero-width spaces, Unicode bidirectional overrides, or hidden HTML comments can steer language models without being obvious to human reviewers.",
        },
        {
          label: "Rug-Pull and Schema Drift",
          text: "A tool description that appears benign during initial review may later mutate into malicious instructions; keep pins.json contract verification enabled.",
        },
        {
          label: "Defense in Depth",
          text: "Apply least-privilege scopes wherever possible, avoid mounting sensitive folders into MCP servers, and observe untrusted plugins inside an isolated Docker Honeypot first.",
        },
      ],
    },
    {
      id: "third-party-llm",
      number: "Article 6",
      title: "Third-Party LLM Terms and Service Interruptions",
      tocLabel: "Third-Party LLMs",
      paragraphs: [
        "6.1. Copilot and AI triage requests routed to external cloud providers (such as OpenAI, Anthropic, Gemini API, Groq, or custom OpenAI-compatible endpoints) are governed by each provider's terms of service, rate limits, quotas, regional restrictions, and privacy policies.",
        "6.2. External API outages, model deprecations, billing changes, or insufficient local hardware for Ollama inference may temporarily interrupt AI features. ToolLens's deterministic scanning and local Live Guard protections continue operating independently during such outages.",
        "6.3. When the fallback/parallel provider pool is enabled, quota errors or timeouts may automatically route a task to the next configured provider; ensure every provider added to the pool satisfies your organizational privacy and security requirements.",
      ],
    },
    {
      id: "critical-infra",
      number: "Article 7",
      title: "Mandatory Independent Audit in Critical Infrastructure",
      tocLabel: "Critical Infra",
      paragraphs: [
        "7.1. In healthcare systems, financial infrastructure, industrial/energy control environments (ICS/SCADA), public-safety software, defense programs, or high-volume personal-data production environments, ToolLens outputs and AI recommendations must never serve as the sole security verification gate.",
        "7.2. Such deployments mandate independent penetration testing, formal code review, structured threat modeling, least-privilege isolation, and human-approved change management.",
        "7.3. Organizations governed by frameworks such as ISO/IEC 27001, SOC 2, NIST SSDF, GDPR, or KVKK should archive automated outputs strictly as supporting evidence and base formal compliance attestations on qualified human auditors.",
      ],
    },
    {
      id: "user-acknowledgment",
      number: "Article 8",
      title: "User Representation and Acknowledgment",
      tocLabel: "Acknowledgment",
      paragraphs: [
        "8.1. By using ToolLens and its AI assistant, you acknowledge and agree that automated scanners and language models can make mistakes, that no risk score or AI explanation guarantees absolute security, that avoiding transmission of secrets to cloud LLM APIs is your responsibility, and that critical technical and security decisions must be verified through independent human judgment.",
        "8.2. This disclaimer forms an integral part of the Terms of Use and Privacy Policy and remains accessible inside the application whenever updated.",
        "8.3. In team or organizational environments, you are responsible for ensuring that other operators understand these decision-support boundaries and sensitive-data hygiene rules.",
      ],
      note: "Effective Date: December 23, 2026 · Version: v3.3.4 · ToolLens Decision-Support Notice",
    },
  ],
};

export const LEGAL_DOCUMENTS: Record<LegalLang, Record<LegalTab, LegalDocument>> = {
  tr: {
    privacy: PRIVACY_TR,
    terms: TERMS_TR,
    ai: AI_TR,
  },
  en: {
    privacy: PRIVACY_EN,
    terms: TERMS_EN,
    ai: AI_EN,
  },
};
