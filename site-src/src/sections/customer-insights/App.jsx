import React, { useEffect, useRef, useState } from 'react';
import { useLang } from '../../i18n/LangContext.jsx';
import './style.css';

const DOCS = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/architecture.md';

function Field() {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const W = 228;
    const H = 200;
    const STEP = 6;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let last = 0;
    let inView = false;
    let docVisible = !document.hidden;

    const draw = (time) => {
      const t = (time / 1000) * 0.45;
      ctx.fillStyle = '#2670ed';
      ctx.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += STEP) {
        const yNorm = y / H;
        for (let x = 0; x < W; x += STEP) {
          const v =
            0.5 +
            0.28 * Math.sin(x / 50 + y / 60 - t * 0.6) +
            0.22 * Math.sin(y / 32 - x / 70 + t * 0.8);
          const stripe = Math.pow(
            0.5 + 0.5 * Math.sin(x / 56 + y / 53 + Math.sin(y / 66 + t * 0.2) * 1.8 + t * 0.55),
            4
          );
          const light = Math.min(0.94, 0.08 + stripe * 0.82 + yNorm * 0.2);
          ctx.fillStyle = `rgb(${Math.round(36 + light * 220)},${Math.round(
            104 + light * 150
          )},${Math.round(231 + light * 24)})`;
          ctx.fillRect(x, y, STEP, STEP);
          const size = Math.max(1, 0.9 + v * 1.1);
          ctx.fillStyle = light > 0.6 ? 'rgba(255,255,255,.78)' : 'rgba(20,62,187,.3)';
          ctx.fillRect(x + (STEP - size) * 0.5, y + (STEP - size) * 0.5, size, size);
        }
      }
    };

    const loop = (now) => {
      rafId = 0;
      if (!inView || !docVisible) return;
      if (now - last >= 55) {
        last = now;
        draw(now);
      }
      if (!reduced) rafId = requestAnimationFrame(loop);
    };

    const startLoop = () => {
      if (!inView || !docVisible || reduced || rafId) return;
      rafId = requestAnimationFrame(loop);
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    draw(performance.now());
    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        if (inView && docVisible) {
          draw(performance.now());
          startLoop();
        } else {
          stopLoop();
        }
      },
      { rootMargin: '100px' }
    );
    io.observe(c);
    const onVisibility = () => {
      docVisible = !document.hidden;
      if (inView && docVisible) startLoop();
      else stopLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopLoop();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  return <canvas className="field" width="228" height="200" ref={ref} />;
}

function Icon({ name }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'bulb' ? (
        <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.7.6 1 1.4 1 2.3h6c0-.9.3-1.7 1-2.3A7 7 0 0 0 12 2Z" />
      ) : name === 'check' ? (
        <path d="m5 12 5 5L20 7" />
      ) : name === 'panel' ? (
        <>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M15 4v16" />
        </>
      ) : name === 'chevron' ? (
        <path d="m6 9 6 6 6-6" />
      ) : (
        <circle cx="12" cy="12" r="7" />
      )}
    </svg>
  );
}

function Orb({ small = false, blue = false }) {
  return <i className={'orb ' + (small ? 'small ' : '') + (blue ? 'blue' : '')} />;
}

function Cursor({ x, y, show = true }) {
  return (
    <svg
      className={'cursor ' + (!show ? 'hidden' : '')}
      style={{ left: x, top: y }}
      viewBox="0 0 24 24"
    >
      <path d="M4 2 21 14 13 15 10 22Z" fill="#252936" stroke="white" strokeWidth="1.5" />
    </svg>
  );
}

function Capture({ t, isTr }) {
  const scan = (t >= 1100 && t < 2650) || (t >= 5100 && t < 6450);
  return (
    <div className="capture app-window">
      <div className="chat card">
        <div className="chat-head">
          <Orb />
          <b>mcp-for-blender</b>
          <span className="close">
            <Icon name="check" /> {isTr ? 'Temiz' : 'Clean'}
          </span>
        </div>
        <div className="messages">
          {t >= 500 && (
            <Message keyed={t > 2300} isTr={isTr}>
              {isTr ? (
                <>Tree-sitter AST, <mark>server.py ve addon.py</mark> dosyalarını 16 OWASP kuralıyla taradı.</>
              ) : (
                <>Tree-sitter AST parsed <mark>server.py &amp; addon.py</mark> across 16 OWASP MCP rules.</>
              )}
            </Message>
          )}
          {t >= 4500 && (
            <Message keyed={t > 6100} isTr={isTr}>
              {isTr ? (
                <>YARA imza kontrolünde <mark>0 kritik gizlenmiş yük</mark> eşleşti.</>
              ) : (
                <>YARA signature check matched <mark>0 critical obfuscated payloads</mark>.</>
              )}
            </Message>
          )}
        </div>
        <div className="composer">
          <div className="reply">
            <Icon name="reply" /> Terminal <Icon name="chevron" />
          </div>
          <p>toollens scan . --format sarif</p>
          <div className="tools">
            <span>
              <Icon name="zap" />
            </span>
            <Icon name="macro" />
            <Icon name="smile" />
            <Icon name="image" />
            <Icon name="more" />
          </div>
          <span className="send">{isTr ? 'Çalıştır' : 'Run'}</span>
        </div>
      </div>
      <div className="details card">
        <header>
          {isTr ? 'Katmanlar' : 'Layers'} <span>Mini-IDE</span>
          <i>
            <Icon name="panel" />
          </i>
        </header>
        <div className="assign">
          <span>{isTr ? 'Motor' : 'Engine'}</span>
          <span>
            <Orb small blue /> {isTr ? 'Yerel v3.5.1' : 'Local v3.5.1'}
          </span>
        </div>
        <div className="info">
          <div className="info-title">
            <Icon name="insight" /> {isTr ? 'Sinyaller' : 'Signals'}{' '}
            <em>
              <Icon name="chevron" />
            </em>
          </div>
          {t >= 2650 && (
            <>
              <small>{isTr ? 'Bulunan' : 'Detected'}</small>
              <div className={'linked ' + (t < 3650 ? 'waiting' : '')}>
                <i>↔</i>MCP05-UNSAFE-EXEC <span>AST</span>
              </div>
            </>
          )}
          {t >= 6450 && (
            <div className={'linked ' + (t < 7450 ? 'waiting' : '')}>
              <i>↔</i>OWASP MCP01–MCP10 <span>16</span>
            </div>
          )}
          {scan && (
            <div className="scan">
              {isTr ? 'Yerel analizörler çalışıyor…' : 'Running local analyzers…'}
              <div />
            </div>
          )}
        </div>
        <div className="info">
          <div className="info-title">
            <Icon name="user" /> {isTr ? 'Diller' : 'Languages'}{' '}
            <em>
              <Icon name="chevron" />
            </em>
          </div>
          <Pair a="Python" b={isTr ? '112 vaka' : '112 cases'} />
          <Pair a="TypeScript" b={isTr ? '73 vaka' : '73 cases'} />
        </div>
        <div className="info">
          <div className="info-title">
            <Icon name="company" /> {isTr ? 'Kapsam' : 'Coverage'}{' '}
            <em>
              <Icon name="chevron" />
            </em>
          </div>
          <Pair a="Go / JS" b={isTr ? '13 / 9 vaka' : '13 / 9 cases'} />
          <Pair a="Skills" b={isTr ? '40 vaka' : '40 cases'} />
          <Pair a={isTr ? 'Depolar' : 'Repos'} b="54 GitHub" />
          <Pair a={isTr ? 'Telemetri' : 'Telemetry'} b={isTr ? '0 bayt' : '0 bytes'} />
        </div>
      </div>
      {((t >= 2650 && t < 3650) || (t >= 6450 && t < 7450)) && (
        <div className="flying-chip" key={t < 4500 ? 0 : 1} style={{ top: t < 4500 ? 150 : 280 }}>
          ↔ {t < 4500 ? 'MCP05-UNSAFE-EXEC (AST)' : 'OWASP MCP01–MCP10'}
        </div>
      )}
    </div>
  );
}

function Message({ children, keyed, isTr }) {
  return (
    <div className={'message ' + (keyed ? 'keyed' : '')}>
      <Orb small />
      <div className="bubble">
        {children}
        <small>{isTr ? 'yerel' : 'local'}</small>
      </div>
    </div>
  );
}

function Pair({ a, b }) {
  return (
    <div className="pair">
      <span>{a}</span>
      <span>{b}</span>
    </div>
  );
}

const rows = [
  ['hooks.json', 'Hook', 'Cached', 'Önbellek', 0],
  ['mcp_config.json', 'Plugin', 'Cached', 'Önbellek', 0],
  ['plugin.json', 'Plugin', 'Cached', 'Önbellek', 0],
  ['AGENTS.md', 'Rule', 'AI Safe', 'AI Güvenli', 0],
  ['install.mjs', 'Script', 'Review', 'İncele', 2],
  ['sync-account.mjs', 'Script', 'AI Safe', 'AI Güvenli', 0],
  ['fetch-docs.mjs', 'Script', 'High', 'Yüksek', 1],
  ['github_utils.py', 'Script', 'High', 'Yüksek', 2],
  ['SKILL.md', 'Skill', 'AI Safe', 'AI Güvenli', 0],
  ['release/SKILL.md', 'Skill', 'Med', 'Orta', 1],
  ['smoke/SKILL.md', 'Skill', 'Med', 'Orta', 2],
];

function RequestList({ t, isTr }) {
  const sorted = t >= 4300;
  const menu = t >= 1440 && t < 4050;
  const groups = [rows.slice(0, 4), rows.slice(4, 6), rows.slice(6)];
  const gNames = isTr
    ? ['Önbellekli (SHA-256)', 'Toplu AI Doğrulandı', 'İnceleme Gereken']
    : ['Cached (SHA-256)', 'AI Batch Verified', 'Needs Review'];
  return (
    <div className="app-window list-window">
      <div className="card request-list">
        <header>
          <span className="pill selected">{isTr ? 'Tümü 630' : 'All 630'}</span>
          <span className="pill">{isTr ? 'İncele 20' : 'Review 20'}</span>
          <span className="pill">{isTr ? 'Güvenli 565' : 'Safe 565'}</span>
          <div className="list-actions">
            <span>⌕</span>
            <span>≡</span>
            <span>☷</span>
            <b>{isTr ? '＋ CSV Aktar' : '＋ Export CSV'}</b>
          </div>
        </header>
        {groups.map((group, i) => (
          <div key={i}>
            <div className="group-title">
              ⌄ <i className={'status s' + i}>{i === 0 ? '↔' : '◯'}</i> {gNames[i]}{' '}
              <span>{group.length}</span>
            </div>
            {[...group]
              .sort((a, b) => (sorted ? b[4] - a[4] : 0))
              .map((row) => (
                <div
                  className={
                    'request-row ' + (t > 5800 && row[0].startsWith('install') ? 'row-hover' : '')
                  }
                  key={row[0]}
                >
                  <i className={'status s' + i}>{i === 0 ? '↔' : '◯'}</i>
                  <b>{row[0]}</b>
                  <span className="category">{row[1]}</span>
                  <span className="revenue">{isTr ? row[3] : row[2]}</span>
                  <span className="count">{row[4]}</span>
                  <Orb small blue />
                </div>
              ))}
          </div>
        ))}
        {menu && (
          <div className="options">
            <Pair
              a={isTr ? 'Gruplama　 ↕' : 'Grouping　 ↕'}
              b={<span className="select">{isTr ? 'Karar　⌄' : 'Verdict　⌄'}</span>}
            />
            <Pair
              a={isTr ? 'Sıralama　 ≡' : 'Ordering　 ≡'}
              b={
                <span className="select">
                  {t > 3750 ? (isTr ? 'Seviye' : 'Severity') : isTr ? 'Yol' : 'Path'}　⌄
                </span>
              }
            />
            <hr />
            <Pair
              a={isTr ? 'Önbellek' : 'Cache filter'}
              b={<span className="select">{isTr ? 'Tümü　　 ⌄' : 'All　　 ⌄'}</span>}
            />
            <hr />
            <p>{isTr ? 'Görünüm alanları' : 'Display properties'}</p>
            <div className="chips">
              {(isTr
                ? ['Karar', 'İstemci', 'Tür', 'SHA-256', 'Kural', 'AI Not', 'Satır', 'Önbellek', 'Çıktı']
                : ['Verdict', 'Client', 'Type', 'SHA-256', 'Rule', 'AI Note', 'Line', 'Cache', 'Export']
              ).map((s, i) => (
                <span key={s} className={[0, 1, 2, 3, 4, 5].includes(i) ? 'checked' : ''}>
                  {s}
                </span>
              ))}
            </div>
            {t > 2690 && t < 3750 && (
              <div className="ordering">
                {(isTr
                  ? ['Yol', 'Seviye', 'İstemci', 'Tür', 'Tarih']
                  : ['Path', 'Severity', 'Client', 'Type', 'Updated']
                ).map((s, idx) => (
                  <p className={idx === 1 && t > 3500 ? 'selected' : ''} key={s}>
                    {s}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
        <Cursor
          x={t < 1440 ? 550 : t < 3060 ? 560 : t < 4050 ? 490 : 200}
          y={t < 1440 ? 38 : t < 3060 ? 145 : t < 4050 ? 204 : 180}
          show={t > 250}
        />
      </div>
    </div>
  );
}

const update = 'toollens scan . --format sarif --output results.sarif';

function Detail({ t, loop = false, isTr }) {
  const completed = loop && t >= 2550;
  const modal = loop && t >= 3000 && t < 7200;
  const formats = isTr
    ? [
        ['SARIF 2.1.0', 'Dosya, satır ve OWASP kural kimliğiyle GitHub Code Scanning uyumlu çıktı.'],
        ['JSON', 'Otomasyon için yapılandırılmış bulgular, kanıt düzeyleri ve TOFU özetleri.'],
        ['CSV', 'Skill, eklenti, hook ve yerel kural envanteri için tablo çıktısı.'],
        ['Markdown', 'Pull request, tez dokümanı veya issue için okunabilir özet rapor.'],
        ['HTML', 'Koyu tema ve önem filtresine sahip bağımsız çevrimdışı güvenlik raporu.'],
      ]
    : [
        ['SARIF 2.1.0', 'GitHub Code Scanning compatible output with exact file, line, and OWASP rule ID.'],
        ['JSON', 'Structured findings, evidence tiers, risk scores, and TOFU pin metadata for automation.'],
        ['CSV', 'Spreadsheet-ready export for Skills, Plugins, Hooks, and local rule audit inventories.'],
        ['Markdown', 'Clean review summary ready for pull requests, thesis documentation, or issue threads.'],
        ['HTML', 'Self-contained offline security report with dark mode and severity filtering.'],
      ];
  return (
    <div className="app-window detail-window">
      <div className="card detail-card">
        <div className="request-main">
          <h3>{isTr ? 'Çoklu dışa aktarım ve CLI TUI' : 'Multi-format export & CLI TUI'}</h3>
          <p className="description">
            {isTr ? (
              <>Masaüstü uygulamasından, kenar çubuğu Terminalinden veya nokta matrisli CLI’dan (<code>toollens tui</code>) dışa aktarın.</>
            ) : (
              <>Export findings from the desktop app, sidebar Terminal, or rotating dot-matrix CLI (<code>toollens tui</code>) with zero external dependencies.</>
            )}
          </p>
          <div className="detail-tabs">
            <span>{isTr ? 'Biçim　5' : 'Formats　5'}</span> {isTr ? 'Çevrimdışı' : 'Offline'}
          </div>
          {formats.map(([fmt, desc], i) => (
            <div className="feedback" key={fmt}>
              <div>
                <span className={'company co' + i}>
                  <i>{['◈', '▣', '▤', '◧', '✦'][i]}</i>
                  {fmt}
                </span>
                <small>{isTr ? 'hazır' : 'ready'}</small>
              </div>
              <p>{desc}</p>
            </div>
          ))}
        </div>
        <aside>
          <small>{isTr ? 'Çıktı' : 'Export'}</small>
          <div className="property">
            <i className={completed ? 'green' : 'cyan'}>{completed ? '✓' : '↔'}</i>{' '}
            {completed ? (isTr ? 'Kaydedildi' : 'Exported') : isTr ? 'Hazır' : 'Ready'}
          </div>
          <div className="property muted">◌　{isTr ? 'Yerel disk' : 'Local disk'}</div>
          <div className="property">▣　v3.5.1</div>
          <small className="impact-label">{isTr ? 'Özet' : 'Stats'}</small>
          <div className={'property ' + (!loop && t > 7950 ? 'selected' : '')}>
            ♟　54 <span>{isTr ? 'depo' : 'repos'}</span>
          </div>
          <div className="property">
            ◉　207 <span>{isTr ? 'MCP vakası' : 'MCP cases'}</span>
          </div>
          <div className="property">
            ▲　40 <span>{isTr ? 'Skill vakası' : 'Skill cases'}</span>
          </div>
          <div className="property">
            ◆　16 <span>{isTr ? 'OWASP kuralı' : 'OWASP rules'}</span>
          </div>
          {loop && t >= 1450 && t < 2550 && (
            <div className="status-menu">
              <div>{isTr ? 'Biçim seç...' : 'Select format...'}</div>
              {['SARIF 2.1.0', 'JSON', isTr ? 'HTML Rapor' : 'HTML Report', 'Markdown'].map((s, i) => (
                <p key={s} className={i === 0 ? 'selected' : ''}>
                  <i className={i === 0 ? 'green' : 'cyan'}>{i === 0 ? '✓' : '◯'}</i> {s}
                </p>
              ))}
            </div>
          )}
        </aside>
      </div>
      {modal && (
        <>
          <div className="modal-shade" />
          <div className="update-modal">
            <h4>{isTr ? 'Raporu yerele kaydet' : 'Export report locally'}</h4>
            <p>
              {isTr
                ? 'ToolLens CLI veya masaüstü uygulamasıyla doğrudan diske yazar. Bulut yüklemesi yok.'
                : 'Writes directly to disk via ToolLens CLI or desktop app. Zero cloud upload.'}
            </p>
            <div className="update-text">
              {update.slice(0, Math.floor((Math.max(0, t - 3450) / 2850) * update.length))}
              <i />
            </div>
            <footer>
              <span>{isTr ? 'İptal' : 'Cancel'}</span>
              <b>{isTr ? 'Aktar' : 'Run export'}</b>
            </footer>
          </div>
        </>
      )}
      {loop && t >= 7450 && (
        <div className="toast">
          ▣　{isTr ? 'results.sarif yerele kaydedildi' : 'Saved results.sarif locally'}
        </div>
      )}
      <Cursor
        x={loop ? (t < 1950 ? 495 : t < 3000 ? 485 : t < 6500 ? 470 : 550) : 465}
        y={loop ? (t < 1950 ? 115 : t < 3000 ? 243 : t < 6500 ? 350 : 427) : 265}
        show={loop ? t < 7600 : true}
      />
    </div>
  );
}

export default function App() {
  const { isTr } = useLang();
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const [t, setT] = useState(0);
  const start = useRef(performance.now());
  const activeRef = useRef(active);

  const features = isTr
    ? [
        [
          'Çok katmanlı statik & dinamik tarama',
          'Tree-sitter AST (Py/TS/JS/Go), 16 OWASP MCP01–MCP10 YAML kuralı, YARA imzaları, OSV.dev SCA ve Docker honeypot bir arada.',
        ],
        [
          'Artımlı Skills & Hooks denetimi',
          'SHA-256 önbelleği değişmeyen dosyaları atlar; yalnızca yeni veya değişen öğeler toplu AI incelemesine girer.',
        ],
        [
          'Her yerde dışa aktar — CLI, TUI & CI',
          'Masaüstü uygulaması, kenar çubuğu Terminali veya dönen nokta matrisli CLI’dan SARIF 2.1.0, JSON, CSV, MD ve HTML raporu alın.',
        ],
      ]
    : [
        [
          'Multi-layer static & dynamic scanning',
          'Combine Tree-sitter AST (Py/TS/JS/Go), 16 OWASP MCP01–MCP10 YAML rules, YARA signatures, OSV.dev SCA, and Docker honeypots.',
        ],
        [
          'Incremental Skills & Hooks audit',
          'SHA-256 caching skips unchanged files so only newly added or modified skills, plugins, hooks, and rules trigger AI batch review.',
        ],
        [
          'Export anywhere — CLI, TUI & CI',
          'Produce SARIF 2.1.0, JSON, CSV, Markdown, or HTML reports directly from the desktop app, sidebar Terminal, or interactive TUI.',
        ],
      ];

  useEffect(() => {
    activeRef.current = active;
    start.current = performance.now();
    setT(0);
  }, [active]);

  const rootRef = useRef(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let rafId = 0;
    let lastEmit = 0;
    let inView = false;
    let docVisible = !document.hidden;

    const tick = (now) => {
      rafId = 0;
      if (!inView || !docVisible) return;
      if (now - lastEmit >= 60) {
        lastEmit = now;
        const time = now - start.current;
        const duration = activeRef.current === 1 ? 10500 : 10100;
        setT(Math.min(time, duration));
        if (time >= duration && auto) {
          setActive((v) => (v + 1) % 3);
          start.current = now;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!inView || !docVisible || rafId) return;
      rafId = requestAnimationFrame(tick);
    };
    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        if (inView && docVisible) {
          start.current = performance.now();
          startLoop();
        } else {
          stopLoop();
        }
      },
      { rootMargin: '100px' }
    );
    io.observe(el);
    const onVisibility = () => {
      docVisible = !document.hidden;
      if (inView && docVisible) startLoop();
      else stopLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopLoop();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [auto]);

  function pick(i) {
    if (i !== active || auto) {
      setAuto(false);
      setActive(i);
      start.current = performance.now();
      setT(0);
    }
  }

  return (
    <main id="skills" className="insights" ref={rootRef}>
      <div id="insights" className="wrap">
        <header className="heading">
          <div>
            <div className="eyebrow">
              <Icon name="bulb" />
              {isTr ? 'Skills, AST ve Raporlama' : 'Skills, AST & Reporting'}
            </div>
            <h1>
              {isTr ? (
                <>
                  Her katman <span>ajan yığınınızı doğrular</span>
                </>
              ) : (
                <>
                  Every layer <span>verifies your agent stack</span>
                </>
              )}
            </h1>
          </div>
          <a className="discover" href={DOCS} target="_blank" rel="noopener noreferrer">
            {isTr ? 'Hat dokümanlarını oku' : 'Read pipeline docs'} <span>→</span>
          </a>
        </header>
        <div className="feature-layout">
          <ol className="tabs">
            {features.map(([title, desc], i) => (
              <li key={i} className={active === i ? 'active' : ''}>
                <button type="button" aria-pressed={active === i} onClick={() => pick(i)}>
                  <i />
                  {title}
                </button>
                <p>{desc}</p>
              </li>
            ))}
          </ol>
          <div className="well">
            <Field />
            <div className="scene" key={active}>
              {active === 0 ? (
                <Capture t={t} isTr={isTr} />
              ) : active === 1 && t < 6650 ? (
                <RequestList t={t} isTr={isTr} />
              ) : (
                <Detail t={t} loop={active === 2} isTr={isTr} />
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
