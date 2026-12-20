import { useState, useEffect, useRef } from 'react';
import Background from './Background';
import { Icon, Desk, Agent, Workflows, HelpCenter } from './Scenes';

const REPO = 'https://github.com/MertAlii/ToolLens-Proxy';
const RELEASE = 'https://github.com/MertAlii/ToolLens-Proxy/releases/tag/v3.3.4';
const DOCS = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/architecture.md';
const THESIS = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf';

const products = [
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
    name: 'Skills & Hooks',
    icon: 'flow',
    href: '#skills',
    text: 'SHA-256 incremental scanning for local skills, plugins, hooks, and rules with batch AI false-positive triage.',
    duration: 14800,
  },
  {
    name: 'CLI & IDE',
    icon: 'book',
    href: '#download',
    text: 'Codex-style dot-matrix TUI, jailed read-only Mini-IDE, and exportable SARIF 2.1.0, JSON, Markdown, and HTML reports.',
    duration: 14100,
  },
];

const menus = {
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
        ['GitHub Releases', 'Download v3.3.4 installer & wheel', RELEASE, 'plus'],
        ['Issue Tracker', 'Report bugs or request rules', `${REPO}/issues`, 'plus'],
        ['MIT License', 'Free for personal & academic use', `${REPO}/blob/main/LICENSE`, 'plus'],
      ],
    },
  ],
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
  const [open, setOpen] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  const close = useRef();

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

  return (
    <header
      className={'site-header ' + (scrolled ? 'scrolled' : '')}
      onMouseLeave={() => {
        close.current = setTimeout(() => setOpen(null), 140);
      }}
      onMouseEnter={() => clearTimeout(close.current)}
    >
      <div className="nav-inner">
        <a className="brand" href="#top" aria-label="ToolLens home">
          <span className="logo-tile">
            <BrandLogo size={22} />
          </span>
          <b>ToolLens</b>
        </a>
        <nav aria-label="Main">
          <div className="nav-links">
            {Object.keys(menus).map((name) => (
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
              Benchmark
            </a>
            <a href="#download" onMouseEnter={() => setOpen(null)}>
              Download
            </a>
          </div>
          {open && (
            <div className={'nav-dropdown nav-' + open.toLowerCase()}>
              <div className="menu-cols">
                {menus[open].map((col) => (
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
                {open !== 'Resources' && (
                  <a
                    className="menu-feature"
                    href={open === 'Platform' ? RELEASE : THESIS}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setOpen(null)}
                  >
                    <div className="feature-art">
                      <span>✦</span>
                    </div>
                    <small>{open === 'Platform' ? 'RELEASE v3.3.4' : 'THESIS REPORT'}</small>
                    <b>{open === 'Platform' ? 'Desktop & CLI →' : 'Read PDF Study →'}</b>
                    {open === 'Platform' && (
                      <p>Single-click Windows installer, Python wheel, and Codex-style TUI.</p>
                    )}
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
          <a className="pill white" href={RELEASE} target="_blank" rel="noopener noreferrer">
            Download v3.3.4
          </a>
        </div>
      </div>
    </header>
  );
}

function QuickLauncher() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('Overview');
  const [note, setNote] = useState('');

  return (
    <>
      <button
        type="button"
        className="messenger-launch"
        aria-label={open ? 'Close quick guide' : 'Open ToolLens quick guide'}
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
            {tab === 'Overview' ? (
              <>
                <div className="messenger-hero">
                  <span className="logo-tile">
                    <BrandLogo size={20} />
                  </span>
                  <h2>
                    ToolLens v3.3.4
                    <br />
                    Local-first security
                  </h2>
                </div>
                <button
                  type="button"
                  className="messenger-item"
                  onClick={() => setTab('CLI')}
                >
                  Open CLI commands <span>›</span>
                </button>
                <div className="messenger-card">
                  <p>Quick jumps</p>
                  <a href="#scanner">Static &amp; AST Scanner ↗</a>
                  <a href="#proxy">Runtime Proxy (-32099) ↗</a>
                  <a href="#benchmark">54-Repo Benchmark ↗</a>
                </div>
                <div className="messenger-card">
                  <p>Releases &amp; Docs</p>
                  <a href={RELEASE} target="_blank" rel="noopener noreferrer">
                    Download v3.3.4 ↗
                  </a>
                  <a href={THESIS} target="_blank" rel="noopener noreferrer">
                    Final Thesis PDF ↗
                  </a>
                </div>
              </>
            ) : tab === 'CLI' ? (
              <>
                <h2>CLI Quickstart</h2>
                <div className="messenger-card">
                  <b>Interactive TUI</b>
                  <p>toollens tui</p>
                </div>
                <div className="messenger-card">
                  <b>Scan &amp; SARIF export</b>
                  <p>toollens scan . --format sarif</p>
                </div>
                <div className="messenger-card">
                  <b>Wrap local AI clients</b>
                  <p>toollens proxy wrap --all</p>
                </div>
                <textarea
                  placeholder="Paste a local path or repo URL note…"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <button
                  type="button"
                  className="local-send"
                  onClick={() => setNote('')}
                >
                  Clear scratchpad
                </button>
              </>
            ) : (
              <>
                <h2>{tab}</h2>
                {tab === 'Docs' ? (
                  <>
                    <a className="messenger-item" href={`${REPO}/blob/main/README.md`} target="_blank" rel="noopener noreferrer">
                      README (English) ↗
                    </a>
                    <a className="messenger-item" href={`${REPO}/blob/main/README.tr.md`} target="_blank" rel="noopener noreferrer">
                      README (Türkçe) ↗
                    </a>
                    <a className="messenger-item" href={DOCS} target="_blank" rel="noopener noreferrer">
                      Architecture Guide ↗
                    </a>
                  </>
                ) : (
                  <div className="messenger-card">
                    <h3>v3.3.4 Released</h3>
                    <p>
                      Codex-style dot-matrix CLI TUI, Mini-IDE explorer, 207 real MCP benchmark
                      cases, and bottom-rising splash aura.
                    </p>
                    <a href={RELEASE} target="_blank" rel="noopener noreferrer">
                      View release notes ↗
                    </a>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="messenger-tabs">
            {['Overview', 'CLI', 'Docs', 'Updates'].map((s, i) => (
              <button
                type="button"
                key={s}
                className={s === tab ? 'selected' : ''}
                onClick={() => setTab(s)}
              >
                <span>{['⌂', '›_', '▣', '✦'][i]}</span>
                {s}
              </button>
            ))}
          </div>
          <div className="powered">
            MIT Open Source · <b>ToolLens</b>
          </div>
        </div>
      )}
    </>
  );
}

export default function App() {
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
    const btn = tabs.current[active];
    const bar = tablist.current;
    if (btn && bar) {
      setIndicator({ left: btn.offsetLeft, width: btn.offsetWidth });
    }
  }, [active]);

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
      if (!visible.current) return;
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
            MCP security across every client,{' '}
            <br />
            <span>100% local before your AI trusts a tool</span>
          </h1>
          <p>
            Scan MCP servers, Agent Skills, and live JSON-RPC traffic with zero cloud
            <br className="desktop-break" /> telemetry. Catch rug-pulls (-32099), prompt
            injections (-32098), and secret leaks in real time.
          </p>
          <div className="hero-actions">
            <a className="pill white" href={RELEASE} target="_blank" rel="noopener noreferrer">
              Download v3.3.4
            </a>
            <a className="pill glass" href={REPO} target="_blank" rel="noopener noreferrer">
              View on GitHub
            </a>
          </div>
        </div>
        <div className="product-preview">
          <div
            className="product-tabs"
            ref={tablist}
            role="tablist"
            aria-label="ToolLens Modules"
            onKeyDown={key}
          >
            <div
              className="tab-highlight"
              style={{ left: indicator.left, width: indicator.width }}
            />
            {products.map((item, i) => (
              <button
                type="button"
                key={item.name}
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
              <a href={p.href}>Learn more</a>
            </div>
          </div>
        </div>
      </section>
      <QuickLauncher />
    </main>
  );
}
