import { useState, useEffect, useRef } from 'react';
import { useLang } from '../../i18n/LangContext.jsx';
import Background from './Background';
import { Icon, Desk, Agent, Workflows, HelpCenter } from './Scenes';

const REPO = 'https://github.com/MertAlii/ToolLens-Proxy';
const RELEASE = 'https://github.com/MertAlii/ToolLens-Proxy/releases/tag/v3.5.1';
const DOCS = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/architecture.md';
const THESIS = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf';

const COPY = {
  en: {
    products: [
      {
        name: 'Scanner',
        icon: 'desk',
        href: '#scanner',
        text: 'Static AST analysis, 16 OWASP MCP01–MCP10 YAML rules, YARA, and OSV.dev SCA — all running locally.',
        duration: 26330,
      },
      {
        name: 'Live Proxy',
        icon: 'fibi',
        href: '#proxy',
        text: 'Real-time JSON-RPC MITM firewall blocking rug-pulls (-32099) and prompt injections (-32098) before they reach your model.',
        duration: 27194,
      },
      {
        name: 'Skills',
        icon: 'flow',
        href: '#skills',
        text: 'SHA-256 incremental scanning for local skills, plugins, hooks, and rules with batch AI false-positive triage.',
        duration: 14800,
      },
      {
        name: 'CLI & IDE',
        icon: 'book',
        href: '#download',
        text: 'Rotating dot-matrix TUI, jailed read-only Mini-IDE, and exportable SARIF 2.1.0, JSON, Markdown, and HTML reports.',
        duration: 14100,
      },
    ],
    menus: {
      Platform: [
        {
          heading: 'CORE ENGINE',
          items: [
            ['MCP Scanner', 'Tree-sitter AST, YAML & YARA', '#scanner', 'desk'],
            ['Runtime Proxy', 'TOFU rug-pull (-32099) & injection guard', '#proxy', 'fibi'],
            ['Skills & Hooks', 'Incremental audit with AI triage', '#skills', 'flow'],
            ['CLI & TUI', 'Rotating dot-matrix terminal workbench', '#insights', 'book'],
            ['Docker Honeypot', 'Hardened isolated dynamic probing', '#security', 'plus'],
          ],
        },
        {
          heading: 'CAPABILITIES',
          items: [
            ['AI Copilot', 'Local CLIs, Ollama, Groq & BYOK', '#copilot', 'sidebar'],
            ['OWASP MCP Top 10', '16 structured detection rules', '#scanner', 'desk'],
            ['Mini-IDE', 'Jailed read-only finding explorer', '#insights', 'book'],
            ['SARIF 2.1.0', 'CI-ready security gate exports', '#download', 'plus'],
            ['OS Alerts', 'Instant tray & desktop notifications', '#proxy', 'flow'],
          ],
        },
        {
          heading: 'ECOSYSTEM',
          items: [
            ['7 AI Clients', 'Auto-wrap local MCP configs', '#integrations', 'plus'],
            ['Live Benchmark', '54 repos · 247 labeled cases', '#benchmark', 'plus'],
          ],
        },
      ],
      Research: [
        {
          heading: 'EMPIRICAL STUDY',
          items: [
            ['Thesis Report (PDF)', 'Sivas Cumhuriyet Üniversitesi study', THESIS, 'book'],
            ['Benchmark Suite', '207 real MCP + 40 Skill cases', '#benchmark', 'plus'],
            ['Architecture Docs', '4-layer local-first design', DOCS, 'sidebar'],
          ],
        },
        {
          heading: 'VERIFICATION',
          items: [
            ['False-Positive Triage', 'Transparent Precision / Recall metrics', '#benchmark', 'plus'],
            ['MIT Source Code', 'Inspect every rule and analyzer', REPO, 'plus'],
          ],
        },
      ],
      Resources: [
        {
          heading: 'LEARN',
          items: [
            ['README (EN)', 'Quickstart & feature reference', `${REPO}/blob/main/README.md`, 'book'],
            ['README (TR)', 'Türkçe kurulum ve kullanım rehberi', `${REPO}/blob/main/README.tr.md`, 'book'],
            ['Architecture', 'Engine, proxy, web & desktop layers', DOCS, 'plus'],
          ],
        },
        {
          heading: 'PROJECT',
          items: [
            ['GitHub Releases', 'Download v3.5.1 installer & wheel', RELEASE, 'plus'],
            ['Issue Tracker', 'Report bugs or request rules', `${REPO}/issues`, 'plus'],
            ['MIT License', 'Free for personal & academic use', `${REPO}/blob/main/LICENSE`, 'plus'],
          ],
        },
      ],
    },
    featurePlatform: { small: 'RELEASE v3.5.1', bold: 'Desktop & CLI →', p: 'Single-click Windows installer, Python wheel, interactive TUI, and Hybrid AI Triage.' },
    featureResearch: { small: 'THESIS REPORT', bold: 'Read PDF Study →', p: '' },
    navBench: 'Benchmark',
    navDownload: 'Download',
    ctaPrimary: 'Download v3.5.1',
    ctaSecondary: 'View on GitHub',
    heroTitle1: 'MCP security across every client, ',
    heroTitle2: '100% local before your AI trusts a tool',
    heroSub1: 'Scan MCP servers, Agent Skills, and live JSON-RPC traffic with zero cloud ',
    heroSub2: 'telemetry. Catch rug-pulls (-32099), prompt injections (-32098), and secret leaks in real time.',
    learnMore: 'Learn more',
    langAria: 'Switch language to Turkish',
    langLabel: 'TR',
    quick: {
      openAria: 'Open ToolLens quick guide',
      closeAria: 'Close quick guide',
      heroSub: 'Local-first security',
      openCli: 'Open CLI commands',
      jumpsTitle: 'Quick jumps',
      jumps: [
        ['Static & AST Scanner ↗', '#scanner'],
        ['Runtime Proxy (-32099) ↗', '#proxy'],
        ['54-Repo Benchmark ↗', '#benchmark'],
      ],
      relTitle: 'Releases & Docs',
      relDownload: 'Download v3.5.1 ↗',
      relThesis: 'Final Thesis PDF ↗',
      cliTitle: 'CLI Quickstart',
      cliCards: [
        ['Interactive TUI', 'toollens tui'],
        ['Scan & SARIF export', 'toollens scan . --format sarif'],
        ['Wrap local AI clients', 'toollens proxy wrap --all'],
      ],
      placeholder: 'Paste a local path or repo URL note…',
      clear: 'Clear scratchpad',
      docsLinks: [
        ['README (English) ↗', `${REPO}/blob/main/README.md`],
        ['README (Türkçe) ↗', `${REPO}/blob/main/README.tr.md`],
        ['Architecture Guide ↗', DOCS],
      ],
      updTitle: 'v3.5.1 Released',
      updBody: 'Hybrid AI Triage: repo FPR 40.4% → 8.5% on 74 MCPs, 333 FPs filtered, 27/27 (100%) recall. Multi-hash contract pin approval and a Benchmark Hybrid AI card with an Include AI Triage toggle.',
      updLink: 'View release notes ↗',
      tabs: ['Overview', 'CLI', 'Docs', 'Updates'],
      powered: 'MIT Open Source · ',
    },
  },
  tr: {
    products: [
      {
        name: 'Tarayıcı',
        icon: 'desk',
        href: '#scanner',
        text: 'Statik AST analizi, 16 OWASP MCP01–MCP10 YAML kuralı, YARA ve OSV.dev SCA — tamamen yerel çalışır.',
        duration: 26330,
      },
      {
        name: 'Canlı Proxy',
        icon: 'fibi',
        href: '#proxy',
        text: 'Modelinize ulaşmadan rug-pull (-32099) ve prompt enjeksiyonu (-32098) saldırılarını engelleyen JSON-RPC duvarı.',
        duration: 27194,
      },
      {
        name: 'Skills',
        icon: 'flow',
        href: '#skills',
        text: 'Yerel skill, eklenti, hook ve kurallar için SHA-256 artımlı önbellek ve toplu AI yanlış pozitif incelemesi.',
        duration: 14800,
      },
      {
        name: 'CLI & IDE',
        icon: 'book',
        href: '#download',
        text: 'Dönen nokta matrisli TUI, yalıtılmış Mini-IDE ve SARIF 2.1.0, JSON, Markdown ile HTML dışa aktarım.',
        duration: 14100,
      },
    ],
    menus: {
      Platform: [
        {
          heading: 'ANA MOTOR',
          items: [
            ['MCP Tarayıcı', 'Tree-sitter AST, YAML ve YARA', '#scanner', 'desk'],
            ['Canlı Proxy', 'TOFU rug-pull (-32099) ve enjeksiyon koruması', '#proxy', 'fibi'],
            ['Skills & Hooks', 'AI destekli artımlı denetim', '#skills', 'flow'],
            ['CLI & TUI', 'Dönen nokta matrisli terminal arayüzü', '#insights', 'book'],
            ['Docker Honeypot', 'Sertleştirilmiş yalıtılmış test ortamı', '#security', 'plus'],
          ],
        },
        {
          heading: 'YETENEKLER',
          items: [
            ['AI Copilot', 'Yerel CLI, Ollama, Groq ve BYOK', '#copilot', 'sidebar'],
            ['OWASP MCP Top 10', '16 yapılandırılmış tespit kuralı', '#scanner', 'desk'],
            ['Mini-IDE', 'Salt okunur güvenli kod gezgini', '#insights', 'book'],
            ['SARIF 2.1.0', 'CI/CD güvenlik kapısı çıktıları', '#download', 'plus'],
            ['OS Bildirimleri', 'Anlık sistem tepsisi ve masaüstü uyarıları', '#proxy', 'flow'],
          ],
        },
        {
          heading: 'EKOSİSTEM',
          items: [
            ['7 AI İstemci', 'Yerel MCP ayarlarını tek tıkla sarmala', '#integrations', 'plus'],
            ['Canlı Benchmark', '54 depo · 247 etiketli vaka', '#benchmark', 'plus'],
          ],
        },
      ],
      Araştırma: [
        {
          heading: 'BİLİMSEL ÇALIŞMA',
          items: [
            ['Bitirme Raporu (PDF)', 'Sivas Cumhuriyet Üniversitesi çalışması', THESIS, 'book'],
            ['Benchmark Veri Seti', '207 gerçek MCP + 40 Skill vakası', '#benchmark', 'plus'],
            ['Mimari Dokümanlar', '4 katmanlı yerel öncelikli tasarım', DOCS, 'sidebar'],
          ],
        },
        {
          heading: 'DOĞRULAMA',
          items: [
            ['Yanlış Pozitif Ayıklama', 'Şeffaf Kesinlik / Duyarlılık metrikleri', '#benchmark', 'plus'],
            ['MIT Kaynak Kodu', 'Tüm kuralları ve analizörleri inceleyin', REPO, 'plus'],
          ],
        },
      ],
      Kaynaklar: [
        {
          heading: 'ÖĞREN',
          items: [
            ['README (TR)', 'Türkçe kurulum ve kullanım rehberi', `${REPO}/blob/main/README.tr.md`, 'book'],
            ['README (EN)', 'İngilizce hızlı başlangıç dokümanı', `${REPO}/blob/main/README.md`, 'book'],
            ['Mimari', 'Motor, proxy, web ve masaüstü katmanları', DOCS, 'plus'],
          ],
        },
        {
          heading: 'PROJE',
          items: [
            ['GitHub Sürümleri', 'v3.5.1 kurulum ve wheel paketi', RELEASE, 'plus'],
            ['Sorun Bildirimi', 'Hata bildir veya yeni kural öner', `${REPO}/issues`, 'plus'],
            ['MIT Lisansı', 'Kişisel ve akademik kullanıma açık', `${REPO}/blob/main/LICENSE`, 'plus'],
          ],
        },
      ],
    },
    featurePlatform: { small: 'SÜRÜM v3.5.1', bold: 'Masaüstü & CLI →', p: 'Tek tık Windows kurulumu, Python paketi, etkileşimli TUI ve Hibrit AI Triage.' },
    featureResearch: { small: 'BİTİRME TEZİ', bold: 'PDF Raporunu Oku →', p: '' },
    navBench: 'Benchmark',
    navDownload: 'İndir',
    ctaPrimary: 'v3.5.1 İndir',
    ctaSecondary: 'GitHub’da Gör',
    heroTitle1: 'Tüm istemcilerde MCP güvenliği, ',
    heroTitle2: 'modeliniz araca güvenmeden önce tamamen yerel',
    heroSub1: 'MCP sunucularını, Agent Skill dosyalarını ve canlı JSON-RPC trafiğini sıfır bulut telemetrisiyle tarayın. ',
    heroSub2: 'Rug-pull (-32099), enjeksiyon (-32098) ve sır sızıntılarını anında yakalayın.',
    learnMore: 'Detaylar',
    langAria: 'Dili İngilizceye çevir',
    langLabel: 'EN',
    quick: {
      openAria: 'ToolLens hızlı rehberini aç',
      closeAria: 'Hızlı rehberi kapat',
      heroSub: 'Yerel öncelikli güvenlik',
      openCli: 'CLI komutlarını aç',
      jumpsTitle: 'Hızlı bağlantılar',
      jumps: [
        ['Statik & AST Tarayıcı ↗', '#scanner'],
        ['Canlı Proxy (-32099) ↗', '#proxy'],
        ['54 Depo Benchmark ↗', '#benchmark'],
      ],
      relTitle: 'Sürümler & Dokümanlar',
      relDownload: 'v3.5.1 İndir ↗',
      relThesis: 'Bitirme Tezi PDF ↗',
      cliTitle: 'CLI Hızlı Başlangıç',
      cliCards: [
        ['Etkileşimli TUI', 'toollens tui'],
        ['Tara & SARIF çıktısı', 'toollens scan . --format sarif'],
        ['Yerel istemcileri sarmala', 'toollens proxy wrap --all'],
      ],
      placeholder: 'Yerel dosya yolu veya repo notu yapıştır…',
      clear: 'Notu temizle',
      docsLinks: [
        ['README (Türkçe) ↗', `${REPO}/blob/main/README.tr.md`],
        ['README (English) ↗', `${REPO}/blob/main/README.md`],
        ['Mimari Rehberi ↗', DOCS],
      ],
      updTitle: 'v3.5.1 Yayınlandı',
      updBody: 'Hibrit AI Triage: 74 MCP üzerinde depo FPR %40,4 → %8,5, 333 FP ayıklandı, 27/27 (%100) duyarlılık. Çoklu-hash sözleşme pin onayı ve AI Triage Dahil anahtarlı Benchmark Hibrit AI kartı.',
      updLink: 'Sürüm notlarını gör ↗',
      tabs: ['Genel', 'CLI', 'Doküman', 'Yenilik'],
      powered: 'MIT Açık Kaynak · ',
    },
  },
};

function BrandLogo({ size = 20 }) {
  return (
    <img
      src="./assets/toollens-logo.png"
      alt=""
      width={size}
      height={size}
      style={{ display: 'block', borderRadius: 5, objectFit: 'contain' }}
    />
  );
}

function Header() {
  const { lang, toggleLang } = useLang();
  const c = COPY[lang];
  const [open, setOpen] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  const close = useRef();

  useEffect(() => {
    setOpen(null);
  }, [lang]);

  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape') setOpen(null);
    }
    function scroll() {
      setScrolled(window.scrollY > 24);
      setOpen(null);
    }
    window.addEventListener('keydown', key);
    window.addEventListener('scroll', scroll, { passive: true });
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('scroll', scroll);
    };
  }, []);

  const menuKeys = Object.keys(c.menus);
  const isFirstMenu = open === menuKeys[0];
  const isLastMenu = open === menuKeys[2];

  return (
    <header
      className={'site-header ' + (scrolled ? 'scrolled' : '')}
      onMouseLeave={() => {
        close.current = setTimeout(() => setOpen(null), 140);
      }}
      onMouseEnter={() => clearTimeout(close.current)}
    >
      <div className="nav-inner">
        <a className="brand" href="#top" aria-label="ToolLens">
          <span className="logo-tile">
            <BrandLogo size={22} />
          </span>
          <b>ToolLens</b>
        </a>
        <nav aria-label={lang === 'tr' ? 'Ana menü' : 'Main'}>
          <div className="nav-links">
            {menuKeys.map((name) => (
              <button
                key={name}
                type="button"
                onMouseEnter={() => setOpen(name)}
                onFocus={() => setOpen(name)}
                onClick={() => setOpen(open === name ? null : name)}
                aria-expanded={open === name}
              >
                {name}
                <Icon name="chevron" size={13} />
              </button>
            ))}
            <a href="#benchmark" onMouseEnter={() => setOpen(null)}>
              {c.navBench}
            </a>
            <a href="#download" onMouseEnter={() => setOpen(null)}>
              {c.navDownload}
            </a>
          </div>
          {open && c.menus[open] && (
            <div className={'nav-dropdown ' + (isFirstMenu ? 'nav-product' : isLastMenu ? 'nav-resources' : 'nav-solutions')}>
              <div className="menu-cols">
                {c.menus[open].map((col) => (
                  <div className="menu-col" key={col.heading}>
                    <small>{col.heading}</small>
                    {col.items.map(([name, text, href, icon]) => (
                      <a
                        key={name}
                        href={href}
                        target={href.startsWith('http') ? '_blank' : undefined}
                        rel={href.startsWith('http') ? 'noopener noreferrer' : undefined}
                        onClick={() => setOpen(null)}
                      >
                        <Icon name={icon} />
                        <span>
                          <b>{name}</b>
                          {text && <p>{text}</p>}
                        </span>
                      </a>
                    ))}
                  </div>
                ))}
                {!isLastMenu && (
                  <a
                    className="menu-feature"
                    href={isFirstMenu ? RELEASE : THESIS}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setOpen(null)}
                  >
                    <div className="feature-art">
                      <span>✦</span>
                    </div>
                    <small>{isFirstMenu ? c.featurePlatform.small : c.featureResearch.small}</small>
                    <b>{isFirstMenu ? c.featurePlatform.bold : c.featureResearch.bold}</b>
                    {isFirstMenu && <p>{c.featurePlatform.p}</p>}
                  </a>
                )}
              </div>
            </div>
          )}
        </nav>
        <div className="nav-actions">
          <a className="pill glass" href={REPO} target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          <button
            type="button"
            className="pill glass"
            onClick={toggleLang}
            aria-label={c.langAria}
            title={c.langAria}
            data-testid="lang-toggle-header"
            style={{ minWidth: 46, padding: '0 12px', fontSize: 12.5, fontWeight: 600, letterSpacing: '0.04em' }}
          >
            {c.langLabel}
          </button>
          <a className="pill white" href={RELEASE} target="_blank" rel="noopener noreferrer">
            {c.ctaPrimary}
          </a>
        </div>
      </div>
    </header>
  );
}

function QuickLauncher() {
  const { lang } = useLang();
  const q = COPY[lang].quick;
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(0);
  const [note, setNote] = useState('');

  return (
    <>
      <button
        type="button"
        className="messenger-launch"
        aria-label={open ? q.closeAria : q.openAria}
        onClick={() => setOpen(!open)}
      >
        {open ? (
          <span>⌄</span>
        ) : (
          <svg viewBox="0 0 40 40">
            <path
              d="M20 6 31 11v8.5C31 27 26.2 32.3 20 34.5 13.8 32.3 9 27 9 19.5V11L20 6Z"
              fill="white"
            />
            <path
              d="M15.5 20.5 18.8 23.8 25 16.8"
              fill="none"
              stroke="#3b5bff"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </button>
      {open && (
        <div className="messenger">
          <div className="messenger-body">
            {tab === 0 ? (
              <>
                <div className="messenger-hero">
                  <span className="logo-tile">
                    <BrandLogo size={20} />
                  </span>
                  <h2>
                    ToolLens v3.5.1
                    <br />
                    {q.heroSub}
                  </h2>
                </div>
                <button type="button" className="messenger-item" onClick={() => setTab(1)}>
                  {q.openCli} <span>›</span>
                </button>
                <div className="messenger-card">
                  <p>{q.jumpsTitle}</p>
                  {q.jumps.map(([label, href]) => (
                    <a href={href} key={href} onClick={() => setOpen(false)}>
                      {label}
                    </a>
                  ))}
                </div>
                <div className="messenger-card">
                  <p>{q.relTitle}</p>
                  <a href={RELEASE} target="_blank" rel="noopener noreferrer">
                    {q.relDownload}
                  </a>
                  <a href={THESIS} target="_blank" rel="noopener noreferrer">
                    {q.relThesis}
                  </a>
                </div>
              </>
            ) : tab === 1 ? (
              <>
                <h2>{q.cliTitle}</h2>
                {q.cliCards.map(([title, cmd]) => (
                  <div className="messenger-card" key={title}>
                    <b>{title}</b>
                    <p>{cmd}</p>
                  </div>
                ))}
                <textarea
                  placeholder={q.placeholder}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <button type="button" className="local-send" onClick={() => setNote('')}>
                  {q.clear}
                </button>
              </>
            ) : tab === 2 ? (
              <>
                <h2>{q.tabs[2]}</h2>
                {q.docsLinks.map(([label, href]) => (
                  <a
                    className="messenger-item"
                    href={href}
                    key={href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                ))}
              </>
            ) : (
              <>
                <h2>{q.tabs[3]}</h2>
                <div className="messenger-card">
                  <h3>{q.updTitle}</h3>
                  <p>{q.updBody}</p>
                  <a href={RELEASE} target="_blank" rel="noopener noreferrer">
                    {q.updLink}
                  </a>
                </div>
              </>
            )}
          </div>
          <div className="messenger-tabs">
            {q.tabs.map((s, i) => (
              <button
                type="button"
                key={s}
                className={i === tab ? 'selected' : ''}
                onClick={() => setTab(i)}
              >
                <span>{['⌂', '›_', '▣', '✦'][i]}</span>
                {s}
              </button>
            ))}
          </div>
          <div className="powered">
            {q.powered}
            <b>ToolLens</b>
          </div>
        </div>
      )}
    </>
  );
}

export default function App() {
  const { lang } = useLang();
  const c = COPY[lang];
  const products = c.products;

  const [active, setActive] = useState(0);
  const [replay, setReplay] = useState(0);
  const [auto, setAuto] = useState(true);
  const [time, setTime] = useState(0);
  const [indicator, setIndicator] = useState({ left: 0, width: 120 });
  const start = useRef(performance.now());
  const stage = useRef(null);
  const tablist = useRef(null);
  const visible = useRef(true);
  const tabs = useRef([]);

  useEffect(() => {
    const measure = () => {
      const btn = tabs.current[active];
      if (btn) setIndicator({ left: btn.offsetLeft, width: btn.offsetWidth });
    };
    measure();
    const raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [active, lang]);

  useEffect(() => {
    const onResize = () => {
      const btn = tabs.current[active];
      if (btn) setIndicator({ left: btn.offsetLeft, width: btn.offsetWidth });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [active]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([e]) => {
        visible.current = e.isIntersecting;
      },
      { threshold: 0.3 }
    );
    if (stage.current) observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    start.current = performance.now();
    setTime(0);
    const id = setInterval(() => {
      if (!visible.current || document.hidden) return;
      const elapsed = performance.now() - start.current;
      const duration = products[active].duration;
      if (auto && elapsed >= duration) {
        setActive((a) => (a + 1) % 4);
        setReplay((r) => r + 1);
      } else {
        setTime(elapsed % (duration + 3450));
      }
    }, 60);
    return () => clearInterval(id);
  }, [active, replay, auto]);

  function choose(i, focus = false) {
    setAuto(false);
    setActive(i);
    setReplay((r) => r + 1);
    if (focus) tabs.current[i]?.focus();
  }

  function key(e) {
    const i =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? (active + 1) % 4
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
        ? (active + 3) % 4
        : e.key === 'Home'
        ? 0
        : e.key === 'End'
        ? 3
        : -1;
    if (i >= 0) {
      e.preventDefault();
      choose(i, true);
    }
  }

  const p = products[active];

  return (
    <main id="top">
      <section className="hero" aria-labelledby="hero-title">
        <Background />
        <Header />
        <div className="hero-copy">
          <h1 id="hero-title">
            {c.heroTitle1}
            <br />
            <span>{c.heroTitle2}</span>
          </h1>
          <p>
            {c.heroSub1}
            <br className="desktop-break" />
            {c.heroSub2}
          </p>
          <div className="hero-actions">
            <a className="pill white" href={RELEASE} target="_blank" rel="noopener noreferrer">
              {c.ctaPrimary}
            </a>
            <a className="pill glass" href={REPO} target="_blank" rel="noopener noreferrer">
              {c.ctaSecondary}
            </a>
          </div>
        </div>
        <div className="product-preview">
          <div
            className="product-tabs"
            ref={tablist}
            role="tablist"
            aria-label={lang === 'tr' ? 'ToolLens Modülleri' : 'ToolLens Modules'}
            onKeyDown={key}
          >
            <div
              className="tab-highlight"
              style={{ left: indicator.left, width: indicator.width }}
            />
            {products.map((item, i) => (
              <button
                type="button"
                key={i}
                ref={(e) => {
                  tabs.current[i] = e;
                }}
                role="tab"
                id={'product-tab-' + i}
                aria-selected={active === i}
                aria-controls={'product-panel-' + i}
                tabIndex={active === i ? 0 : -1}
                onClick={() => choose(i)}
              >
                <Icon name={item.icon} size={15} />
                {item.name}
              </button>
            ))}
          </div>
          <div ref={stage} className="preview-stage">
            <div
              className="scene"
              key={active + '-' + replay}
              role="tabpanel"
              id={'product-panel-' + active}
              aria-labelledby={'product-tab-' + active}
            >
              {active === 0 ? (
                <Desk time={time} />
              ) : active === 1 ? (
                <Agent time={time} />
              ) : active === 2 ? (
                <Workflows time={time} />
              ) : (
                <HelpCenter time={time} />
              )}
            </div>
            <div className="preview-caption">
              <span className="caption-icon">
                <Icon name={p.icon} size={18} />
              </span>
              <div>
                <b>{p.name}</b>
                <p>{p.text}</p>
              </div>
              <a href={p.href}>{c.learnMore}</a>
            </div>
          </div>
        </div>
      </section>
      <QuickLauncher />
    </main>
  );
}
