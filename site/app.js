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
      "hero.badge": "ToolLens v3.1.1 · MCP & Skill Security, YARA & HITL Proxy →",
      "hero.title": "Security clarity before your AI <em>trusts any tool</em>.",
      "hero.subtitle":
        "Inspect MCP servers, Agent Skills, and live JSON-RPC traffic 100% locally. Catch rug-pulls, hidden instructions, and secret leaks before they reach your model.",
      "hero.ctaPrimary": "Download v3.1.1 Setup",
      "hero.ctaSecondary": "View on GitHub →",
      "art1.kicker": "Empirical Benchmark · N=64",
      "art1.title": "Real-World MCP Evaluation",
      "art1.colMetric": "Metric",
      "art1.colValue": "v3.1.1",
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
        "Atomic 7-client config wrapping, locked SHA-256 TOFU pinning, -32099 rug-pull kill switch, and -32098 injection/DLP/PII redaction on stdio & Streamable HTTP.",
      "spot.c1Link": "Inspect proxy flow →",
      "spot.c2Title": "Tree-sitter AST & SCA",
      "spot.c2Body":
        "Multi-language AST extraction across Python, TypeScript, JavaScript, and Go plus custom YAML --rules and OSV.dev dependency CVE checks.",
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
      "dl.winTitle": "ToolLens-Setup-3.1.1-x64.exe",
      "dl.winBody":
        "Next → Next → Finish Windows Setup Wizard bundling the Tauri v2 desktop app, standalone backend sidecar, and global toollens CLI on PATH.",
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
      "footer.thesisPack": "Thesis Pack",
      "footer.releaseNotes": "v3.1.1 Release Notes",
      "footer.academic": "ToolLens v3.1.1 · Developed as a graduation thesis project at Sivas Cumhuriyet University",
    },
    tr: {
      pageTitle: "ToolLens — Yerel Öncelikli MCP Güvenlik Platformu ve Çalışma Zamanı Koruması",
      "nav.features": "Yetenekler",
      "nav.arch": "Mimari",
      "nav.benchmark": "Benchmark",
      "nav.download": "İndir",
      "nav.docs": "Belgeler →",
      "nav.cta": "İndir",
      "hero.badge": "ToolLens v3.1.1 · MCP ve Skill Güvenliği, YARA ve HITL Proxy →",
      "hero.title": "Yapay zekanız araca güvenmeden önce <em>tam görünürlük</em>.",
      "hero.subtitle":
        "MCP sunucularını, Agent Skill dosyalarını ve canlı JSON-RPC trafiğini %100 yerelde denetleyin. Rug-pull, gizli talimat ve anahtar sızıntılarını modele ulaşmadan durdurun.",
      "hero.ctaPrimary": "v3.1.1 Kurulumu İndir",
      "hero.ctaSecondary": "GitHub'da İncele →",
      "art1.kicker": "Ampirik Benchmark · N=64",
      "art1.title": "Gerçek Dünya MCP Değerlendirmesi",
      "art1.colMetric": "Metrik",
      "art1.colValue": "v3.1.1",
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
        "7 istemci için atomik sarma, kilitli SHA-256 TOFU sabitleme, -32099 rug-pull durdurucu ve -32098 enjeksiyon/DLP/PII maskeleme.",
      "spot.c1Link": "Proxy akışını incele →",
      "spot.c2Title": "Tree-sitter AST ve SCA",
      "spot.c2Body":
        "Python, TypeScript, JavaScript ve Go genelinde çok dilli AST çıkarımı, özel YAML --rules kuralları ve OSV.dev CVE taraması.",
      "spot.c2Link": "AST eşitliğini keşfet →",
      "spot.c3Title": "Eklentiler & Skills",
      "spot.c3Body":
        "SKILL.md, eklenti, hook, .cursorrules, CLAUDE.md ve AGENTS.md dosyalarını gizli Unicode ve kimlik hırsızlığına karşı tarar.",
      "spot.c3Link": "Skill tarayıcısını gör →",
      "arch.eyebrow": "4 Katmanlı Güvenlik Motoru",
      "arch.title": "AST'den canlı hatta tek <em>kanonik boru hattı</em>.",
      "arch.lead":
        "Her katman kesinlikle monoton Noisy-OR risk modelini ve dürüst yetersiz kanıt korumasını besler.",
      "arch.tAst": "Statik AST",
      "arch.tProxy": "Çalışma Zamanı Proxy",
      "arch.tSkills": "Eklentiler & Skills",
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
      "dl.winTitle": "ToolLens-Setup-3.1.1-x64.exe",
      "dl.winBody":
        "İleri → İleri → Bitir Windows kurulum sihirbazı; Tauri v2 masaüstü uygulamasını, bağımsız arka ucu ve PATH üzerinde toollens CLI'ı kurar.",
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
      "footer.thesisPack": "Tez Paketi",
      "footer.releaseNotes": "v3.1.1 Sürüm Notları",
      "footer.academic": "ToolLens v3.1.1 · Sivas Cumhuriyet Üniversitesi bitirme projesi olarak geliştirilmiştir",
    },
    de: {
      pageTitle: "ToolLens — Lokale MCP-Sicherheitsworkbench & Runtime-Proxy",
      "nav.features": "Funktionen",
      "nav.arch": "Architektur",
      "nav.benchmark": "Benchmark",
      "nav.download": "Download",
      "nav.docs": "Doku →",
      "nav.cta": "Download",
      "hero.badge": "ToolLens v3.1.1 · MCP- & Skill-Sicherheit, YARA & HITL-Proxy →",
      "hero.title": "Sicherheitsklarheit, bevor Ihre KI <em>einem Tool vertraut</em>.",
      "hero.subtitle":
        "Prüfen Sie MCP-Server, Agent Skills und Live-JSON-RPC-Traffic zu 100 % lokal. Stoppen Sie Rug-Pulls, versteckte Anweisungen und Secret-Leaks.",
      "hero.ctaPrimary": "v3.1.1 Setup laden",
      "hero.ctaSecondary": "Auf GitHub ansehen →",
      "art1.kicker": "Empirischer Benchmark · N=64",
      "art1.title": "Reale MCP-Evaluierung",
      "art1.colMetric": "Metrik",
      "art1.colValue": "v3.1.1",
      "art2.kicker": "Runtime-Guard-Proxy",
      "art2.title": "Echtzeit-Prüfung",
      "art2.ev1": "SHA-256-Vertragsänderung gegen TOFU-Pin blockiert.",
      "art2.ev2": "Versteckte ANSI/ZW-Anweisung & Secret isoliert.",
      "art3.kicker": "Lokaler AI-Copilot",
      "art3.title": "Richtlinienbasierte Analyse",
      "art3.answer": "MCP03-Anweisung in weather_tool erkannt. Client-Konfiguration mit ToolLens schützen?",
      "art3.placeholder": "Copilot zu dieser Ansicht fragen...",
      "spot.eyebrow": "Drei Kernpfeiler",
      "spot.title": "Deterministische Regeln treffen <em>Echtzeit-Schutz</em>.",
      "spot.lead":
        "Entwickelt für Sicherheitsforschung und tägliche Workflows mit Cursor, Claude, Codex, Antigravity, VS Code und Windsurf.",
      "spot.c1Title": "Runtime-Proxy",
      "spot.c1Body":
        "Atomares Wrapping für 7 Clients, gesperrtes SHA-256 TOFU-Pinning, -32099 Rug-Pull-Stopp und -32098 Injection-/DLP-/PII-Schutz.",
      "spot.c1Link": "Proxy-Ablauf prüfen →",
      "spot.c2Title": "Tree-sitter AST & SCA",
      "spot.c2Body":
        "Mehrsprachige AST-Analyse für Python, TypeScript, JavaScript und Go mit eigenen YAML-Regeln (--rules) und OSV.dev CVE-Prüfung.",
      "spot.c2Link": "AST-Parität entdecken →",
      "spot.c3Title": "Skills & Hooks",
      "spot.c3Body":
        "Prüft SKILL.md, Plugins, Hooks, .cursorrules, CLAUDE.md und AGENTS.md auf versteckte Unicode-Tags und Skript-Injection.",
      "spot.c3Link": "Skill-Scanner ansehen →",
      "arch.eyebrow": "4-Schichten-Sicherheits-Engine",
      "arch.title": "Eine kanonische Pipeline vom <em>AST bis zum Live-Stream</em>.",
      "arch.lead":
        "Jede Schicht speist ein streng monotones Noisy-OR-Risikomodell mit ehrlichem insufficient_evidence-Schutz.",
      "arch.tAst": "Statischer AST",
      "arch.tProxy": "Runtime-Proxy",
      "arch.tSkills": "Skills & Hooks",
      "arch.tHoney": "Docker-Honeypot",
      "arch.s1Title": "Text- & JSON-Hashing",
      "arch.s1Desc": "Sortiertes SHA-256-Hashing + NFKC-Homoglyph-Normalisierung.",
      "arch.s2Title": "Hop-für-Hop-SSRF-Schutz",
      "arch.s2Desc": "Blockiert RFC1918-, Metadaten- und IPv6-Weiterleitungen.",
      "arch.s3Title": "Epistemisches Noisy-OR",
      "arch.s3Desc": "Meldet insufficient_evidence statt falscher 0/100-Wertung.",
      "arch.s4Title": "CLI, Ollama & BYOK",
      "arch.s4Desc": "Richtliniengeführter Copilot mit Tool-Freigaben.",
      "dl.eyebrow": "Installieren & Starten",
      "dl.title": "In Sekunden bereit auf <em>Windows, macOS & Linux</em>.",
      "dl.lead": "Nutzen Sie den Windows-Installer ohne Python oder starten Sie direkt über uv.",
      "dl.winTitle": "ToolLens-Setup-3.1.1-x64.exe",
      "dl.winBody":
        "Windows-Installationsassistent mit Tauri-v2-Desktop-App, lokalem Backend-Sidecar und globaler toollens-CLI im PATH.",
      "dl.winCta": "Windows-Setup laden →",
      "dl.cliTitle": "Mit uv starten (macOS / Linux / Windows)",
      "dl.cliBody": "Installieren Sie ToolLens isoliert mit Python 3.12 oder starten Sie direkt die lokale Web-Oberfläche.",
      "dl.copy": "Kopieren",
      "dl.copied": "Kopiert",
      "footer.desc": "Lokaler MCP-Sicherheitsscanner, AST-Analysator und Runtime-Proxy. MIT-Lizenz.",
      "footer.colProduct": "Produkt",
      "footer.colDocs": "Dokumentation",
      "footer.colClients": "Clients",
      "footer.colProject": "Projekt",
      "footer.thesisPack": "Thesis-Paket",
      "footer.releaseNotes": "v3.1.1 Versionshinweise",
      "footer.academic": "ToolLens v3.1.1 · Abschlussarbeit an der Sivas Cumhuriyet Universität",
    },
    es: {
      pageTitle: "ToolLens — Banco de Seguridad MCP Local y Proxy en Tiempo Real",
      "nav.features": "Capacidades",
      "nav.arch": "Arquitectura",
      "nav.benchmark": "Benchmark",
      "nav.download": "Descargar",
      "nav.docs": "Docs →",
      "nav.cta": "Descargar",
      "hero.badge": "ToolLens v3.1.1 · Seguridad MCP/Skills, YARA y Proxy HITL →",
      "hero.title": "Claridad de seguridad antes de que tu IA <em>confíe en una herramienta</em>.",
      "hero.subtitle":
        "Inspecciona servidores MCP, Agent Skills y tráfico JSON-RPC en vivo 100% en local. Bloquea rug-pulls, instrucciones ocultas y fugas de secretos.",
      "hero.ctaPrimary": "Descargar Setup v3.1.1",
      "hero.ctaSecondary": "Ver en GitHub →",
      "art1.kicker": "Benchmark Empírico · N=64",
      "art1.title": "Evaluación MCP Real",
      "art1.colMetric": "Métrica",
      "art1.colValue": "v3.1.1",
      "art2.kicker": "Proxy de Protección",
      "art2.title": "Intercepción en Vuelo",
      "art2.ev1": "Cambio de contrato SHA-256 bloqueado frente al pin TOFU.",
      "art2.ev2": "Instrucción ANSI/ZW oculta y token secreto aislados.",
      "art3.kicker": "Copilot IA Local",
      "art3.title": "Análisis con Políticas",
      "art3.answer": "Se detectó una directiva MCP03 en weather_tool. ¿Envolver la configuración con ToolLens?",
      "art3.placeholder": "Pregunta a Copilot sobre esta vista...",
      "spot.eyebrow": "Tres Pilares",
      "spot.title": "Reglas deterministas y <em>protección en tiempo real</em>.",
      "spot.lead":
        "Diseñado para seguridad en IA y flujos diarios con Cursor, Claude, Codex, Antigravity, VS Code y Windsurf.",
      "spot.c1Title": "Proxy en Tiempo Real",
      "spot.c1Body":
        "Envoltura atómica para 7 clientes, fijado TOFU SHA-256, corte -32099 ante rug-pulls y redacción -32098 de inyecciones/DLP/PII.",
      "spot.c1Link": "Inspeccionar proxy →",
      "spot.c2Title": "AST Tree-sitter y SCA",
      "spot.c2Body":
        "Extracción AST en Python, TypeScript, JavaScript y Go, reglas YAML personalizadas (--rules) y CVE mediante OSV.dev.",
      "spot.c2Link": "Explorar paridad AST →",
      "spot.c3Title": "Skills y Hooks",
      "spot.c3Body":
        "Audita SKILL.md, plugins, hooks, .cursorrules, CLAUDE.md y AGENTS.md frente a etiquetas Unicode ocultas y robo de credenciales.",
      "spot.c3Link": "Ver escáner de skills →",
      "arch.eyebrow": "Motor de 4 Capas",
      "arch.title": "Un pipeline canónico del <em>AST al flujo en vivo</em>.",
      "arch.lead":
        "Cada capa alimenta un modelo Noisy-OR monótono con salvaguardas honestas de insufficient_evidence.",
      "arch.tAst": "AST Estático",
      "arch.tProxy": "Proxy en Vivo",
      "arch.tSkills": "Skills y Hooks",
      "arch.tHoney": "Honeypot Docker",
      "arch.s1Title": "Hashing de Texto y JSON",
      "arch.s1Desc": "Hash SHA-256 ordenado y normalización NFKC de homóglifos.",
      "arch.s2Title": "Validación SSRF Salto a Salto",
      "arch.s2Desc": "Bloquea redirecciones RFC1918, metadatos e IPv6 mapeado.",
      "arch.s3Title": "Noisy-OR Epistémico",
      "arch.s3Desc": "Emite insufficient_evidence en lugar de falsos 0/100 seguros.",
      "arch.s4Title": "CLI, Ollama y BYOK",
      "arch.s4Desc": "Copilot con aprobación balanceada de herramientas.",
      "dl.eyebrow": "Instalar y Ejecutar",
      "dl.title": "Listo en segundos en <em>Windows, macOS y Linux</em>.",
      "dl.lead": "Usa el instalador de Windows sin Python o ejecútalo directamente con uv.",
      "dl.winTitle": "ToolLens-Setup-3.1.1-x64.exe",
      "dl.winBody":
        "Asistente de instalación de Windows con app Tauri v2, backend local integrado y CLI toollens en PATH.",
      "dl.winCta": "Descargar Setup Windows →",
      "dl.cliTitle": "Ejecutar con uv (macOS / Linux / Windows)",
      "dl.cliBody": "Instala ToolLens en Python 3.12 aislado o abre la interfaz web local de inmediato.",
      "dl.copy": "Copiar",
      "dl.copied": "Copiado",
      "footer.desc": "Escáner de seguridad MCP local, analizador AST y proxy en tiempo real. Licencia MIT.",
      "footer.colProduct": "Producto",
      "footer.colDocs": "Documentación",
      "footer.colClients": "Clientes",
      "footer.colProject": "Proyecto",
      "footer.thesisPack": "Paquete de Tesis",
      "footer.releaseNotes": "Notas de v3.1.1",
      "footer.academic": "ToolLens v3.1.1 · Proyecto de tesis de grado en la Universidad Sivas Cumhuriyet",
    },
    ja: {
      pageTitle: "ToolLens — ローカルファースト MCP セキュリティ & ランタイムガード",
      "nav.features": "機能",
      "nav.arch": "アーキテクチャ",
      "nav.benchmark": "ベンチマーク",
      "nav.download": "ダウンロード",
      "nav.docs": "ドキュメント →",
      "nav.cta": "ダウンロード",
      "hero.badge": "ToolLens v3.1.1 · MCP・Skill セキュリティ、YARA & HITL プロキシ →",
      "hero.title": "AIがツールを<em>信頼する前に</em>、確かな安全性を。",
      "hero.subtitle":
        "MCPサーバー、Agent Skills、JSON-RPC通信を100%ローカルで検査。ラグプルや隠し指示、認証情報の漏洩をリアルタイムに遮断します。",
      "hero.ctaPrimary": "v3.1.1 Setup をダウンロード",
      "hero.ctaSecondary": "GitHub で見る →",
      "art1.kicker": "実証ベンチマーク · N=64",
      "art1.title": "実世界 MCP 評価",
      "art1.colMetric": "指標",
      "art1.colValue": "v3.1.1",
      "art2.kicker": "ランタイムガード",
      "art2.title": "通信中インターセプト",
      "art2.ev1": "TOFUピンに対するSHA-256契約変更を遮断。",
      "art2.ev2": "隠しANSI/ZW指示と機密トークンを隔離。",
      "art3.kicker": "内蔵 AI Copilot",
      "art3.title": "ポリシー制御トリアージ",
      "art3.answer": "weather_tool に MCP03 隠し指示を検出。ToolLens プロキシで保護しますか？",
      "art3.placeholder": "この画面について Copilot に質問...",
      "spot.eyebrow": "3つのコア機能",
      "spot.title": "決定論的ルールと<em>リアルタイム防御</em>の融合。",
      "spot.lead":
        "Cursor、Claude、Codex、Antigravity、VS Code、Windsurf 向けのローカルセキュリティ基盤。",
      "spot.c1Title": "ランタイムプロキシ",
      "spot.c1Body":
        "7クライアントの設定保護、ロック付きSHA-256 TOFU固定、-32099ラグプル遮断、-32098インジェクション/DLP/PIIマスク。",
      "spot.c1Link": "プロキシ動作を確認 →",
      "spot.c2Title": "Tree-sitter AST & SCA",
      "spot.c2Body":
        "Python・TypeScript・JavaScript・Go のAST解析、独自YAMLルール(--rules)、OSV.dev 脆弱性検査を統合。",
      "spot.c2Link": "AST解析を見る →",
      "spot.c3Title": "Skills & Hooks",
      "spot.c3Body":
        "SKILL.md・プラグイン・フック・.cursorrules・CLAUDE.md・AGENTS.md の隠しUnicodeや認証情報窃取を検査。",
      "spot.c3Link": "スキル検査を見る →",
      "arch.eyebrow": "4層セキュリティエンジン",
      "arch.title": "ASTからライブ通信まで<em>単一の正規パイプライン</em>。",
      "arch.lead": "すべての層が単調なNoisy-ORリスクモデルと誠実な証拠不足判定に統合されます。",
      "arch.tAst": "静的 AST",
      "arch.tProxy": "ランタイムプロキシ",
      "arch.tSkills": "Skills & Hooks",
      "arch.tHoney": "Docker ハニーポット",
      "arch.s1Title": "正規化 & ハッシュ",
      "arch.s1Desc": "ソート済みSHA-256契約ハッシュとNFKC同形異字正規化。",
      "arch.s2Title": "多段 SSRF 防御",
      "arch.s2Desc": "RFC1918・メタデータ・IPv6マップド転送を遮断。",
      "arch.s3Title": "Noisy-OR スコアリング",
      "arch.s3Desc": "偽の0/100安全ではなく insufficient_evidence を返却。",
      "arch.s4Title": "CLI・Ollama・BYOK",
      "arch.s4Desc": "ツール実行承認付きのポリシー制御 Copilot。",
      "dl.eyebrow": "インストール",
      "dl.title": "<em>Windows・macOS・Linux</em> で数秒で開始。",
      "dl.lead": "Python不要のWindowsインストーラー、またはuvから直接実行できます。",
      "dl.winTitle": "ToolLens-Setup-3.1.1-x64.exe",
      "dl.winBody":
        "Tauri v2デスクトップアプリ、独立バックエンド、PATH登録済みtoollens CLIを含むWindowsセットアップ。",
      "dl.winCta": "Windows Setup を取得 →",
      "dl.cliTitle": "uv で実行 (macOS / Linux / Windows)",
      "dl.cliBody": "分離されたPython 3.12環境にインストールし、ローカルWeb UIをすぐ起動できます。",
      "dl.copy": "コピー",
      "dl.copied": "コピー済み",
      "footer.desc": "ローカルファースト MCP セキュリティスキャナー・AST解析・ランタイムプロキシ。MITライセンス。",
      "footer.colProduct": "製品",
      "footer.colDocs": "ドキュメント",
      "footer.colClients": "クライアント",
      "footer.colProject": "プロジェクト",
      "footer.thesisPack": "卒業研究パック",
      "footer.releaseNotes": "v3.1.1 リリースノート",
      "footer.academic": "ToolLens v3.1.1 · Sivas Cumhuriyet 大学 卒業研究プロジェクト",
    },
    zh: {
      pageTitle: "ToolLens — 本地优先的 MCP 安全工作台与运行时守护代理",
      "nav.features": "核心能力",
      "nav.arch": "系统架构",
      "nav.benchmark": "基准测试",
      "nav.download": "下载",
      "nav.docs": "文档 →",
      "nav.cta": "下载",
      "hero.badge": "ToolLens v3.1.1 · MCP 与 Skill 安全、YARA 与 HITL 代理 →",
      "hero.title": "在 AI <em>信任任何工具</em>之前，先看清安全边界。",
      "hero.subtitle":
        "100% 本地审计 MCP 服务器、Agent Skills 与实时 JSON-RPC 流量，在到达模型前拦截 Rug-Pull 突变、隐藏指令与密钥泄露。",
      "hero.ctaPrimary": "下载 v3.1.1 安装包",
      "hero.ctaSecondary": "在 GitHub 查看 →",
      "art1.kicker": "实证基准测试 · N=64",
      "art1.title": "真实 MCP 评估",
      "art1.colMetric": "指标",
      "art1.colValue": "v3.1.1",
      "art2.kicker": "运行时守护代理",
      "art2.title": "实时流量拦截",
      "art2.ev1": "已拦截与 TOFU 指纹不符的 SHA-256 合约变更。",
      "art2.ev2": "已隔离隐藏 ANSI/零宽指令与敏感密钥。",
      "art3.kicker": "内置 AI Copilot",
      "art3.title": "策略受控研判",
      "art3.answer": "在 weather_tool 中发现 MCP03 隐藏指令，是否使用 ToolLens 代理保护该客户端？",
      "art3.placeholder": "向 Copilot 询问当前视图...",
      "spot.eyebrow": "三大核心支柱",
      "spot.title": "确定性规则结合<em>实时运行时拦截</em>。",
      "spot.lead": "面向 Cursor、Claude、Codex、Antigravity、VS Code 与 Windsurf 的本地安全工具链。",
      "spot.c1Title": "运行时代理",
      "spot.c1Body": "支持 7 大客户端原子配置封装、跨进程加锁 SHA-256 TOFU 固定、-32099 拦截与 -32098 注入/DLP/PII 脱敏。",
      "spot.c1Link": "查看代理流程 →",
      "spot.c2Title": "Tree-sitter AST 与 SCA",
      "spot.c2Body": "覆盖 Python、TypeScript、JavaScript 与 Go 的多语言 AST 分析，支持自定义 YAML --rules 与 OSV.dev 漏洞检查。",
      "spot.c2Link": "探索 AST 一致性 →",
      "spot.c3Title": "Skills 与 Hooks",
      "spot.c3Body": "审计 SKILL.md、插件、Hooks、.cursorrules、CLAUDE.md 与 AGENTS.md 中的隐藏 Unicode 与凭据窃取风险。",
      "spot.c3Link": "查看技能扫描器 →",
      "arch.eyebrow": "四层安全引擎",
      "arch.title": "从 AST 到实时通信的<em>统一规范流水线</em>。",
      "arch.lead": "每一层均汇总到严格单调的 Noisy-OR 风险模型，并提供诚实的证据不足判定。",
      "arch.tAst": "静态 AST",
      "arch.tProxy": "运行时代理",
      "arch.tSkills": "Skills 与 Hooks",
      "arch.tHoney": "Docker 蜜罐",
      "arch.s1Title": "文本与 JSON 哈希",
      "arch.s1Desc": "规范排序 SHA-256 合约哈希与 NFKC 同形字折叠。",
      "arch.s2Title": "逐跳 SSRF 校验",
      "arch.s2Desc": "拦截 RFC1918、元数据地址及 IPv6 映射重定向。",
      "arch.s3Title": "认知 Noisy-OR 评分",
      "arch.s3Desc": "无证据时返回 insufficient_evidence，避免虚假 0/100 安全。",
      "arch.s4Title": "CLI、Ollama 与 BYOK",
      "arch.s4Desc": "支持工具审批确认的本地安全 Copilot。",
      "dl.eyebrow": "安装与运行",
      "dl.title": "在 <em>Windows、macOS 与 Linux</em> 上秒级就绪。",
      "dl.lead": "可选择免 Python 的 Windows 安装程序，或通过 uv 直接从源码运行。",
      "dl.winTitle": "ToolLens-Setup-3.1.1-x64.exe",
      "dl.winBody": "Windows 安装向导内置 Tauri v2 桌面应用、独立本地后端及 PATH 中的全局 toollens CLI。",
      "dl.winCta": "下载 Windows 安装程序 →",
      "dl.cliTitle": "使用 uv 运行 (macOS / Linux / Windows)",
      "dl.cliBody": "在隔离的 Python 3.12 环境中安装 ToolLens，或立即启动本地 Web 工作台。",
      "dl.copy": "复制",
      "dl.copied": "已复制",
      "footer.desc": "本地优先的 MCP 安全扫描器、AST 分析器与实时运行时代理。MIT 许可。",
      "footer.colProduct": "产品",
      "footer.colDocs": "文档",
      "footer.colClients": "客户端",
      "footer.colProject": "项目",
      "footer.thesisPack": "论文资料包",
      "footer.releaseNotes": "v3.1.1 发布说明",
      "footer.academic": "ToolLens v3.1.1 · Sivas Cumhuriyet 大学毕业设计项目",
    },
  };

  const ARCH_PANELS = {
    ast: {
      title: "Tree-sitter Multi-Language AST & OSV SCA",
      body: "Parses Python, TypeScript, JavaScript, and Go MCP servers into canonical ToolContracts, routing every description, schema, and handler literal through OWASP MCP Top 10:2025 + custom YAML rules and OSV.dev CVE checks.",
      bullets: [
        "100.0% Precision and 0.0% FPR across 64 external MCP servers",
        "Distinguishes RegExp.exec() from real child_process.exec() sinks",
        "Canonicalizes ANSI, zero-width, BiDi, Tag chars, and Cyrillic/Greek homoglyphs",
      ],
      code: `$ toollens scan ./mcp-server --fail-on high --format sarif -o report.sarif
Verdict: Critical Risk | Score: 86.2 / 100
Tools: 4 | Files: 12 | Findings: 2
  [CRITICAL] MCP03-HIDDEN-INSTRUCTION (server.py:42)
  [HIGH]     MCP01-ENV-SECRET-ACCESS  (server.py:78)`,
    },
    proxy: {
      title: "Real-Time MITM Runtime Guard",
      body: "Sits inline between 7 local AI clients and stdio or Streamable HTTP/SSE MCP servers. Enforces cross-process locked TOFU SHA-256 pins, scans error/params/dict keys, and supports optional PII redaction.",
      bullets: [
        "-32099 Kill Switch on mid-session schema/description mutation (Rug-Pull)",
        "-32098 Quarantine or PII redaction on prompt injections & DLP secret leaks",
        "Surgical in-place wrap/unwrap preserving post-wrap user edits across 7 clients",
      ],
      code: `$ toollens proxy --live-test --json
{
  "passed": true,
  "rug_pull_code": -32099,
  "injection_code": -32098,
  "dlp_code": -32098,
  "events_persisted": 0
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
  "files_scanned": 339,
  "skill_findings": [],
  "verdict": "safe"
}`,
    },
    honeypot: {
      title: "Hardened Rootless Docker Honeypot",
      body: "Executes untrusted stdio targets inside a locked-down container without host pre-probing, using decoy .env, .ssh/id_rsa, and .aws/credentials canary files with guaranteed cleanup.",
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

  function wirePreviewToggle() {
    const img = document.getElementById("hero-app-preview");
    const lightBtn = document.getElementById("preview-light-btn");
    const darkBtn = document.getElementById("preview-dark-btn");
    if (!img || !lightBtn || !darkBtn) return;
    lightBtn.addEventListener("click", () => {
      img.setAttribute("src", "./assets/app-preview-light.png");
      lightBtn.classList.add("is-active");
      darkBtn.classList.remove("is-active");
    });
    darkBtn.addEventListener("click", () => {
      img.setAttribute("src", "./assets/app-preview-dark.png");
      darkBtn.classList.add("is-active");
      lightBtn.classList.remove("is-active");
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
    wirePreviewToggle();
    applyLang(currentLang, false);
    selectArch("ast");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
