(function () {
  "use strict";

  const STORAGE_LANG = "toollens_site_lang";
  const SUPPORTED_LANGS = ["en", "tr", "de", "es", "ja", "zh"];

  const TRANSLATIONS = {
    en: {
      pageTitle: "ToolLens — Local-First MCP Security Workbench & Runtime Guard",
      "nav.features": "Capabilities",
      "nav.arch": "Architecture",
      "nav.benchmark": "Benchmark",
      "nav.download": "Download",
      "nav.docs": "Docs →",
      "nav.cta": "Download",
      "hero.badge": "ToolLens v1.3.0 · Windows Setup + macOS 27 UI →",
      "hero.title": "Security clarity before your AI <em>trusts any tool</em>.",
      "hero.subtitle":
        "Inspect MCP servers, Agent Skills, and live JSON-RPC traffic 100% locally. Catch rug-pulls, hidden instructions, and secret leaks before they reach your model.",
      "hero.ctaPrimary": "Download v1.3.0 Setup",
      "hero.ctaSecondary": "View on GitHub →",
      "art1.kicker": "Empirical Benchmark · N=36",
      "art1.title": "Real-World MCP Evaluation",
      "art1.colMetric": "Metric",
      "art1.colValue": "v1.0+",
      "art2.kicker": "Runtime Guard Proxy",
      "art2.title": "Mid-Flight Interception",
      "art2.ev1": "SHA-256 contract drift blocked against TOFU pin.",
      "art2.ev2": "Hidden ANSI/ZW directive & secret token quarantined.",
      "art3.kicker": "Docked AI Copilot",
      "art3.title": "Policy-Gated Triage",
      "art3.answer": "Detected MCP03 hidden directive in weather_tool. Wrap client config with ToolLens proxy?",
      "art3.placeholder": "Ask Copilot about this screen...",
      "spot.eyebrow": "Three Core Pillars",
      "spot.title": "Deterministic rules meet <em>real-time enforcement</em>.",
      "spot.lead":
        "Built for AI security researchers and daily coding setups across Cursor, Claude, Codex, Antigravity, VS Code, and Windsurf.",
      "spot.c1Title": "Runtime Proxy",
      "spot.c1Body":
        "Atomic 7-client config wrapping, SHA-256 TOFU pinning, -32099 rug-pull kill switch, and -32098 injection/DLP quarantine on stdio & HTTP/SSE.",
      "spot.c1Link": "Inspect proxy flow →",
      "spot.c2Title": "Tree-sitter AST",
      "spot.c2Body":
        "Multi-language AST extraction across Python, TypeScript, JavaScript, and Go with zero RegExp.exec false positives and Static == Live == Proxy parity.",
      "spot.c2Link": "Explore AST parity →",
      "spot.c3Title": "Skills & Hooks",
      "spot.c3Body":
        "Audits SKILL.md, plugins, hooks, .cursorrules, CLAUDE.md, and AGENTS.md against hidden Unicode tags, curl|sh downloaders, and credential theft.",
      "spot.c3Link": "See skill scanner →",
      "arch.eyebrow": "4-Layer Security Engine",
      "arch.title": "One canonical pipeline from <em>AST to live wire</em>.",
      "arch.lead":
        "Every layer feeds a strictly monotonic Noisy-OR risk model and honest insufficient_evidence safeguards.",
      "arch.tAst": "Static AST",
      "arch.tProxy": "Runtime Proxy",
      "arch.tSkills": "Skills & Hooks",
      "arch.tHoney": "Docker Honeypot",
      "arch.s1Title": "Text & JSON Hashing",
      "arch.s1Desc": "Sorted SHA-256 contract hashing + NFKC homoglyph folding.",
      "arch.s2Title": "Hop-by-Hop Validation",
      "arch.s2Desc": "Blocks RFC1918, metadata, and IPv6-mapped redirects.",
      "arch.s3Title": "Epistemic Noisy-OR",
      "arch.s3Desc": "Emits insufficient_evidence instead of fake 0/100 safe.",
      "arch.s4Title": "CLI, Ollama & BYOK",
      "arch.s4Desc": "Policy-gated Copilot with balanced tool approvals.",
      "dl.eyebrow": "Install & Run",
      "dl.title": "Ready in seconds on <em>Windows, macOS & Linux</em>.",
      "dl.lead": "Choose the zero-Python Windows Setup Wizard or run directly via uv from source.",
      "dl.winTitle": "ToolLens-Setup-1.3.0-x64.exe",
      "dl.winBody":
        "Next -> Next -> Finish Windows Setup Wizard bundling the Tauri v2 desktop app, standalone backend sidecar, and global toollens CLI on PATH.",
      "dl.winCta": "Download Windows Setup →",
      "dl.cliTitle": "Run with uv (macOS / Linux / Windows)",
      "dl.cliBody":
        "Install ToolLens cleanly in an isolated Python 3.12 environment or launch the local web workbench immediately.",
      "dl.copy": "Copy",
      "dl.copied": "Copied",
      "footer.desc": "Local-first MCP security scanner, AST analyzer, and real-time runtime proxy. MIT Licensed.",
      "footer.colProduct": "Product",
      "footer.colDocs": "Documentation",
      "footer.colClients": "Clients",
      "footer.colProject": "Project",
    },
    tr: {
      pageTitle: "ToolLens — Yerel Öncelikli MCP Güvenlik Platformu ve Çalışma Zamanı Koruması",
      "nav.features": "Yetenekler",
      "nav.arch": "Mimari",
      "nav.benchmark": "Benchmark",
      "nav.download": "İndir",
      "nav.docs": "Belgeler →",
      "nav.cta": "İndir",
      "hero.badge": "ToolLens v1.3.0 · Windows Kurulum + macOS 27 Arayüzü →",
      "hero.title": "Yapay zekanız araca güvenmeden önce <em>tam görünürlük</em>.",
      "hero.subtitle":
        "MCP sunucularını, Agent Skill dosyalarını ve canlı JSON-RPC trafiğini %100 yerelde denetleyin. Rug-pull, gizli talimat ve anahtar sızıntılarını modele ulaşmadan durdurun.",
      "hero.ctaPrimary": "v1.3.0 Kurulumu İndir",
      "hero.ctaSecondary": "GitHub'da İncele →",
      "art1.kicker": "Ampirik Benchmark · N=36",
      "art1.title": "Gerçek Dünya MCP Değerlendirmesi",
      "art1.colMetric": "Metrik",
      "art1.colValue": "v1.0+",
      "art2.kicker": "Çalışma Zamanı Proxy",
      "art2.title": "Uçuş Anı Müdahale",
      "art2.ev1": "TOFU pinine karşı SHA-256 sözleşme sapması engellendi.",
      "art2.ev2": "Gizli ANSI/ZW yönergesi ve gizli belirteç karantinaya alındı.",
      "art3.kicker": "Yerleşik AI Copilot",
      "art3.title": "Politika Kontrollü Analiz",
      "art3.answer": "weather_tool içinde MCP03 gizli yönergesi tespit edildi. İstemci ToolLens proxy ile sarılsın mı?",
      "art3.placeholder": "Copilot'a bu ekran hakkında sor...",
      "spot.eyebrow": "Üç Temel Sütun",
      "spot.title": "Deterministik kurallar ve <em>gerçek zamanlı koruma</em>.",
      "spot.lead":
        "Cursor, Claude, Codex, Antigravity, VS Code ve Windsurf kurulumları için yerel güvenlik mühendisliği.",
      "spot.c1Title": "Çalışma Zamanı Proxy",
      "spot.c1Body":
        "7 istemci için atomik sarma, SHA-256 TOFU sabitleme, -32099 rug-pull durdurucu ve -32098 enjeksiyon/DLP karantinası.",
      "spot.c1Link": "Proxy akışını incele →",
      "spot.c2Title": "Tree-sitter AST",
      "spot.c2Body":
        "Python, TypeScript, JavaScript ve Go genelinde sıfır RegExp.exec yanlış pozitifi ve Static == Live == Proxy tutarlılığı.",
      "spot.c2Link": "AST eşitliğini keşfet →",
      "spot.c3Title": "Skills & Hooks",
      "spot.c3Body":
        "SKILL.md, eklenti, hook, .cursorrules, CLAUDE.md ve AGENTS.md dosyalarını gizli Unicode ve kimlik hırsızlığına karşı tarar.",
      "spot.c3Link": "Skill tarayıcısını gör →",
      "arch.eyebrow": "4 Katmanlı Güvenlik Motoru",
      "arch.title": "AST'den canlı hatta tek <em>kanonik boru hattı</em>.",
      "arch.lead":
        "Her katman kesinlikle monoton Noisy-OR risk modelini ve dürüst yetersiz kanıt korumasını besler.",
      "arch.tAst": "Statik AST",
      "arch.tProxy": "Çalışma Zamanı Proxy",
      "arch.tSkills": "Skills & Hooks",
      "arch.tHoney": "Docker Honeypot",
      "arch.s1Title": "Metin & JSON Özetleme",
      "arch.s1Desc": "Sıralı SHA-256 sözleşme özeti + NFKC homoglyph katlama.",
      "arch.s2Title": "Adım Adım SSRF Koruması",
      "arch.s2Desc": "RFC1918, metadata ve IPv6 eşlemeli yönlendirmeleri engeller.",
      "arch.s3Title": "Epistemik Noisy-OR",
      "arch.s3Desc": "Sahte 0/100 güvenli yerine insufficient_evidence üretir.",
      "arch.s4Title": "CLI, Ollama ve BYOK",
      "arch.s4Desc": "Dengeli araç onaylarıyla politika kontrollü Copilot.",
      "dl.eyebrow": "Kur ve Çalıştır",
      "dl.title": "<em>Windows, macOS ve Linux</em> üzerinde saniyeler içinde hazır.",
      "dl.lead": "Python gerektirmeyen Windows kurulum sihirbazını veya uv CLI kurulumunu seçin.",
      "dl.winTitle": "ToolLens-Setup-1.3.0-x64.exe",
      "dl.winBody":
        "İleri -> İleri -> Bitir Windows kurulum sihirbazı; Tauri v2 masaüstü uygulamasını, bağımsız arka ucu ve PATH üzerinde toollens CLI'ı kurar.",
      "dl.winCta": "Windows Kurulumu İndir →",
      "dl.cliTitle": "uv ile Çalıştır (macOS / Linux / Windows)",
      "dl.cliBody": "İzole Python 3.12 ortamında ToolLens'i kurun veya yerel web arayüzünü hemen başlatın.",
      "dl.copy": "Kopyala",
      "dl.copied": "Kopyalandı",
      "footer.desc": "Yerel öncelikli MCP güvenlik tarayıcısı, AST analizörü ve çalışma zamanı proxy'si. MIT Lisanslı.",
      "footer.colProduct": "Ürün",
      "footer.colDocs": "Belgeler",
      "footer.colClients": "İstemciler",
      "footer.colProject": "Proje",
    },
    de: {
      pageTitle: "ToolLens — Lokale MCP-Sicherheitsworkbench & Runtime-Proxy",
      "nav.features": "Funktionen",
      "nav.arch": "Architektur",
      "nav.benchmark": "Benchmark",
      "nav.download": "Download",
      "nav.docs": "Doku →",
      "nav.cta": "Download",
      "hero.badge": "ToolLens v1.3.0 · Windows-Setup + macOS-27-UI →",
      "hero.title": "Sicherheitsklarheit, bevor Ihre KI <em>einem Tool vertraut</em>.",
      "hero.subtitle":
        "Prüfen Sie MCP-Server, Agent Skills und Live-JSON-RPC-Traffic zu 100 % lokal. Stoppen Sie Rug-Pulls, versteckte Anweisungen und Secret-Leaks.",
      "hero.ctaPrimary": "v1.3.0 Setup laden",
      "hero.ctaSecondary": "Auf GitHub ansehen →",
      "spot.eyebrow": "Drei Kernpfeiler",
      "spot.title": "Deterministische Regeln treffen <em>Echtzeit-Schutz</em>.",
      "spot.c1Title": "Runtime-Proxy",
      "spot.c2Title": "Tree-sitter AST",
      "spot.c3Title": "Skills & Hooks",
      "arch.eyebrow": "4-Schichten-Sicherheits-Engine",
      "arch.title": "Eine kanonische Pipeline vom <em>AST bis zum Live-Stream</em>.",
      "dl.eyebrow": "Installieren & Starten",
      "dl.title": "In Sekunden bereit auf <em>Windows, macOS & Linux</em>.",
      "dl.winCta": "Windows-Setup laden →",
      "dl.copy": "Kopieren",
      "dl.copied": "Kopiert",
    },
    es: {
      pageTitle: "ToolLens — Banco de Seguridad MCP Local y Proxy en Tiempo Real",
      "nav.features": "Capacidades",
      "nav.arch": "Arquitectura",
      "nav.benchmark": "Benchmark",
      "nav.download": "Descargar",
      "nav.docs": "Docs →",
      "nav.cta": "Descargar",
      "hero.badge": "ToolLens v1.3.0 · Instalador Windows + UI macOS 27 →",
      "hero.title": "Claridad de seguridad antes de que tu IA <em>confíe en una herramienta</em>.",
      "hero.subtitle":
        "Inspecciona servidores MCP, Agent Skills y tráfico JSON-RPC en vivo 100% en local. Bloquea rug-pulls, instrucciones ocultas y fugas de secretos.",
      "hero.ctaPrimary": "Descargar Setup v1.3.0",
      "hero.ctaSecondary": "Ver en GitHub →",
      "spot.eyebrow": "Tres Pilares",
      "spot.title": "Reglas deterministas y <em>protección en tiempo real</em>.",
      "spot.c1Title": "Proxy en Tiempo Real",
      "spot.c2Title": "AST Tree-sitter",
      "spot.c3Title": "Skills y Hooks",
      "arch.eyebrow": "Motor de 4 Capas",
      "arch.title": "Un pipeline canónico del <em>AST al flujo en vivo</em>.",
      "dl.eyebrow": "Instalar y Ejecutar",
      "dl.title": "Listo en segundos en <em>Windows, macOS y Linux</em>.",
      "dl.winCta": "Descargar Setup Windows →",
      "dl.copy": "Copiar",
      "dl.copied": "Copiado",
    },
    ja: {
      pageTitle: "ToolLens — ローカルファースト MCP セキュリティ & ランタイムガード",
      "nav.features": "機能",
      "nav.arch": "アーキテクチャ",
      "nav.benchmark": "ベンチマーク",
      "nav.download": "ダウンロード",
      "nav.docs": "ドキュメント →",
      "nav.cta": "ダウンロード",
      "hero.badge": "ToolLens v1.3.0 · Windows セットアップ + macOS 27 UI →",
      "hero.title": "AIがツールを<em>信頼する前に</em>、確かな安全性を。",
      "hero.subtitle":
        "MCPサーバー、Agent Skills、JSON-RPC通信を100%ローカルで検査。ラグプルや隠し指示、認証情報の漏洩をリアルタイムに遮断します。",
      "hero.ctaPrimary": "v1.3.0 Setup をダウンロード",
      "hero.ctaSecondary": "GitHub で見る →",
      "spot.eyebrow": "3つのコア機能",
      "spot.title": "決定論的ルールと<em>リアルタイム防御</em>の融合。",
      "spot.c1Title": "ランタイムプロキシ",
      "spot.c2Title": "Tree-sitter AST",
      "spot.c3Title": "Skills & Hooks",
      "arch.eyebrow": "4層セキュリティエンジン",
      "arch.title": "ASTからライブ通信まで<em>単一の正規パイプライン</em>。",
      "dl.eyebrow": "インストール",
      "dl.title": "<em>Windows・macOS・Linux</em> で数秒で開始。",
      "dl.winCta": "Windows Setup を取得 →",
      "dl.copy": "コピー",
      "dl.copied": "コピー済み",
    },
    zh: {
      pageTitle: "ToolLens — 本地优先的 MCP 安全工作台与运行时守护代理",
      "nav.features": "核心能力",
      "nav.arch": "系统架构",
      "nav.benchmark": "基准测试",
      "nav.download": "下载",
      "nav.docs": "文档 →",
      "nav.cta": "下载",
      "hero.badge": "ToolLens v1.3.0 · Windows 安装包 + macOS 27 界面 →",
      "hero.title": "在 AI <em>信任任何工具</em>之前，先看清安全边界。",
      "hero.subtitle":
        "100% 本地审计 MCP 服务器、Agent Skills 与实时 JSON-RPC 流量，在到达模型前拦截 Rug-Pull 突变、隐藏指令与密钥泄露。",
      "hero.ctaPrimary": "下载 v1.3.0 安装包",
      "hero.ctaSecondary": "在 GitHub 查看 →",
      "spot.eyebrow": "三大核心支柱",
      "spot.title": "确定性规则结合<em>实时运行时拦截</em>。",
      "spot.c1Title": "运行时代理",
      "spot.c2Title": "Tree-sitter AST",
      "spot.c3Title": "Skills 与 Hooks",
      "arch.eyebrow": "四层安全引擎",
      "arch.title": "从 AST 到实时通信的<em>统一规范流水线</em>。",
      "dl.eyebrow": "安装与运行",
      "dl.title": "在 <em>Windows、macOS 与 Linux</em> 上秒级就绪。",
      "dl.winCta": "下载 Windows 安装程序 →",
      "dl.copy": "复制",
      "dl.copied": "已复制",
    },
  };

  const ARCH_PANELS = {
    ast: {
      title: "Tree-sitter Multi-Language AST",
      body: "Parses Python, TypeScript, JavaScript, and Go MCP servers into canonical ToolContracts, routing every description, schema, and handler literal through OWASP MCP01-MCP10 rules.",
      bullets: [
        "100.0% Precision and 0.0% FPR across 36 external MCP servers",
        "Distinguishes RegExp.exec() from real child_process.exec() sinks",
        "Canonicalizes ANSI, zero-width, BiDi, Tag chars, and Cyrillic/Greek homoglyphs",
      ],
      code: `$ toollens scan ./mcp-server --sarif -o report.sarif
Verdict: Critical Risk | Score: 86.2 / 100
Tools: 4 | Files: 12 | Findings: 2
  [CRITICAL] MCP03-HIDDEN-INSTRUCTION (server.py:42)
  [HIGH]     MCP01-ENV-SECRET-ACCESS  (server.py:78)`,
    },
    proxy: {
      title: "Real-Time MITM Runtime Guard",
      body: "Sits inline between 7 local AI clients and stdio or HTTP/SSE MCP servers. Enforces TOFU SHA-256 pins, blocks batch tool-smuggling, and emits instant SSE & OS alerts.",
      bullets: [
        "-32099 Kill Switch on mid-session schema/description mutation (Rug-Pull)",
        "-32098 Quarantine on obfuscated prompt injections & DLP secret leaks",
        "Atomic backup + diff preview + 1-click restore across all 7 AI clients",
      ],
      code: `$ toollens proxy --live-test --json
{
  "passed": true,
  "rug_pull_code": -32099,
  "injection_code": -32098,
  "dlp_code": -32098,
  "events_persisted": 3
}`,
    },
    skills: {
      title: "Agent Skills, Plugins & Hooks",
      body: "Discovers Antigravity, Claude Code, Codex, Cursor, Windsurf, and VS Code extensions, caching unchanged files and marking verified clean artifacts explicitly as Safe.",
      bullets: [
        "Expands ${PLUGIN_ROOT}, ${CLAUDE_PLUGIN_ROOT}, and UTF-8 BOM files cleanly",
        "Catches curl|sh, iwr|iex, powershell -enc, and ~/.ssh credential harvesting",
        "Per-client deduplicated Cross-Server Lethal Trifecta & tool-name shadowing",
      ],
      code: `$ toollens skills --json
{
  "files_scanned": 242,
  "skill_findings": [],
  "verdict": "safe"
}`,
    },
    honeypot: {
      title: "Hardened Rootless Docker Honeypot",
      body: "Executes untrusted stdio targets inside a locked-down container with decoy .env, .ssh/id_rsa, and .aws/credentials canary files while gracefully falling back if Docker is stopped.",
      bullets: [
        "--rm --read-only --cap-drop=ALL --security-opt=no-new-privileges",
        "--pids-limit=64 --memory=256m --cpus=0.5 --network=none",
        "8s TTL cache with 2.0s bounded daemon check and sandbox_observed CONFIRMED findings",
      ],
      code: `$ toollens honeypot --json
{
  "status": "ready",
  "available": true,
  "hardening": ["cap-drop=ALL", "read-only", "network=none"]
}`,
    },
  };

  let currentLang = detectLang();

  function normalizeLang(raw) {
    if (!raw) return null;
    const base = String(raw).trim().toLowerCase().split(/[-_]/)[0];
    return SUPPORTED_LANGS.includes(base) ? base : null;
  }

  function detectLang() {
    try {
      const saved = normalizeLang(localStorage.getItem(STORAGE_LANG));
      if (saved) return saved;
    } catch (_) {
      // ignore
    }
    const nav = navigator.language || "en";
    return normalizeLang(nav) || "en";
  }

  function t(key) {
    const dict = TRANSLATIONS[currentLang] || TRANSLATIONS.en;
    return dict[key] || TRANSLATIONS.en[key] || key;
  }

  function applyLang(lang, persist) {
    currentLang = normalizeLang(lang) || "en";
    document.documentElement.lang = currentLang;
    document.title = t("pageTitle");
    if (persist) {
      try {
        localStorage.setItem(STORAGE_LANG, currentLang);
      } catch (_) {
        // ignore
      }
    }
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key) el.textContent = t(key);
    });
    document.querySelectorAll("[data-i18n-html]").forEach((el) => {
      const key = el.getAttribute("data-i18n-html");
      if (key) el.innerHTML = t(key);
    });
    const sel = document.getElementById("lang-select");
    if (sel && sel.value !== currentLang) sel.value = currentLang;
  }

  function selectArch(tabKey) {
    const panel = ARCH_PANELS[tabKey];
    if (!panel) return;
    document.querySelectorAll(".arch-tab").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.getAttribute("data-arch") === tabKey));
    });
    const titleEl = document.getElementById("arch-panel-title");
    const bodyEl = document.getElementById("arch-panel-body");
    const listEl = document.getElementById("arch-panel-bullets");
    const codeEl = document.getElementById("arch-panel-code");
    if (titleEl) titleEl.textContent = panel.title;
    if (bodyEl) bodyEl.textContent = panel.body;
    if (codeEl) codeEl.textContent = panel.code;
    if (listEl) {
      listEl.innerHTML = "";
      panel.bullets.forEach((b) => {
        const li = document.createElement("li");
        li.textContent = "— " + b;
        listEl.appendChild(li);
      });
    }
  }

  function wireCopy() {
    const btn = document.getElementById("copy-cli-btn");
    const cmd = document.getElementById("cli-install-cmd");
    if (!btn || !cmd) return;
    btn.addEventListener("click", () => {
      const text = cmd.textContent || "";
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
      btn.textContent = t("dl.copied");
      window.setTimeout(() => {
        btn.textContent = t("dl.copy");
      }, 1500);
    });
  }

  function init() {
    const sel = document.getElementById("lang-select");
    if (sel) {
      sel.addEventListener("change", (e) => applyLang(e.target.value, true));
    }
    document.querySelectorAll(".arch-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-arch");
        if (key) selectArch(key);
      });
    });
    wireCopy();
    applyLang(currentLang, false);
    selectArch("ast");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
