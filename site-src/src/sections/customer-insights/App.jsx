import React, { useEffect, useRef, useState } from 'react';
import './style.css';

const DOCS = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/architecture.md';

const features = [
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
    'Produce SARIF 2.1.0, JSON, CSV, Markdown, or HTML reports directly from the desktop app, sidebar Terminal, or Codex-style TUI.',
  ],
];

function Field() {
  const ref = useRef();
  useEffect(() => {
    let id;
    const c = ref.current;
    const ctx = c.getContext('2d');
    let last = 0;
    function frame(time) {
      id = requestAnimationFrame(frame);
      if (time - last < 40) return;
      last = time;
      const t = (time / 1000) * 0.45;
      ctx.fillStyle = '#2670ed';
      ctx.fillRect(0, 0, 686, 600);
      for (let y = 0; y < 600; y += 4) {
        for (let x = 0; x < 686; x += 4) {
          const v =
            0.5 + 0.28 * Math.sin(x / 150 + y / 180 - t * 0.6) + 0.22 * Math.sin(y / 95 - x / 210 + t * 0.8);
          const stripe = Math.pow(
            0.5 + 0.5 * Math.sin(x / 170 + y / 160 + Math.sin(y / 200 + t * 0.2) * 1.8 + t * 0.55),
            4
          );
          const light = Math.min(0.94, 0.08 + stripe * 0.82 + (y / 600) * 0.2);
          ctx.fillStyle = `rgb(${Math.round(36 + light * 220)},${Math.round(
            104 + light * 150
          )},${Math.round(231 + light * 24)})`;
          ctx.fillRect(x, y, 4, 4);
          const size = 0.35 + v * 1.05;
          ctx.fillStyle = light > 0.6 ? 'rgba(255,255,255,.8)' : 'rgba(20,62,187,.32)';
          ctx.beginPath();
          ctx.arc(x + 1, y + 1, size, 0, 7);
          ctx.fill();
        }
      }
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, []);
  return <canvas className="field" width="686" height="600" ref={ref} />;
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

function Capture({ t }) {
  const scan = (t >= 1100 && t < 2650) || (t >= 5100 && t < 6450);
  return (
    <div className="capture app-window">
      <div className="chat card">
        <div className="chat-head">
          <Orb />
          <b>mcp-for-blender</b>
          <span className="close">
            <Icon name="check" /> Clean
          </span>
        </div>
        <div className="messages">
          {t >= 500 && (
            <Message keyed={t > 2300}>
              Tree-sitter AST parsed <mark>server.py &amp; addon.py</mark> across 16 OWASP MCP
              rules.
            </Message>
          )}
          {t >= 4500 && (
            <Message keyed={t > 6100}>
              YARA signature check matched <mark>0 critical obfuscated payloads</mark>.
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
          <span className="send">Run</span>
        </div>
      </div>
      <div className="details card">
        <header>
          Layers <span>Mini-IDE</span>
          <i>
            <Icon name="panel" />
          </i>
        </header>
        <div className="assign">
          <span>Engine</span>
          <span>
            <Orb small blue /> Local v3.3.4
          </span>
        </div>
        <div className="info">
          <div className="info-title">
            <Icon name="insight" /> Signals{' '}
            <em>
              <Icon name="chevron" />
            </em>
          </div>
          {t >= 2650 && (
            <>
              <small>Detected</small>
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
              Running local analyzers…
              <div />
            </div>
          )}
        </div>
        <div className="info">
          <div className="info-title">
            <Icon name="user" /> Languages{' '}
            <em>
              <Icon name="chevron" />
            </em>
          </div>
          <Pair a="Python" b="112 cases" />
          <Pair a="TypeScript" b="73 cases" />
        </div>
        <div className="info">
          <div className="info-title">
            <Icon name="company" /> Coverage{' '}
            <em>
              <Icon name="chevron" />
            </em>
          </div>
          <Pair a="Go / JS" b="13 / 9 cases" />
          <Pair a="Skills" b="40 cases" />
          <Pair a="Repos" b="54 GitHub" />
          <Pair a="Telemetry" b="0 bytes" />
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

function Message({ children, keyed }) {
  return (
    <div className={'message ' + (keyed ? 'keyed' : '')}>
      <Orb small />
      <div className="bubble">
        {children}
        <small>local</small>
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
  ['hooks.json', 'Hook', 'Cached', 0],
  ['mcp_config.json', 'Plugin', 'Cached', 0],
  ['plugin.json', 'Plugin', 'Cached', 0],
  ['AGENTS.md', 'Rule', 'AI Safe', 0],
  ['install.mjs', 'Script', 'Review', 2],
  ['sync-account.mjs', 'Script', 'AI Safe', 0],
  ['fetch-docs.mjs', 'Script', 'High', 1],
  ['github_utils.py', 'Script', 'High', 2],
  ['SKILL.md', 'Skill', 'AI Safe', 0],
  ['release/SKILL.md', 'Skill', 'Med', 1],
  ['smoke/SKILL.md', 'Skill', 'Med', 2],
];

function RequestList({ t }) {
  const sorted = t >= 4300;
  const menu = t >= 1440 && t < 4050;
  const groups = [rows.slice(0, 4), rows.slice(4, 6), rows.slice(6)];
  return (
    <div className="app-window list-window">
      <div className="card request-list">
        <header>
          <span className="pill selected">All 630</span>
          <span className="pill">Review 20</span>
          <span className="pill">Safe 565</span>
          <div className="list-actions">
            <span>⌕</span>
            <span>≡</span>
            <span>☷</span>
            <b>＋ Export CSV</b>
          </div>
        </header>
        {groups.map((group, i) => (
          <div key={i}>
            <div className="group-title">
              ⌄ <i className={'status s' + i}>{i === 0 ? '↔' : '◯'}</i>{' '}
              {['Cached (SHA-256)', 'AI Batch Verified', 'Needs Review'][i]}{' '}
              <span>{group.length}</span>
            </div>
            {[...group]
              .sort((a, b) => (sorted ? b[3] - a[3] : 0))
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
                  <span className="revenue">{row[2]}</span>
                  <span className="count">{row[3]}</span>
                  <Orb small blue />
                </div>
              ))}
          </div>
        ))}
        {menu && (
          <div className="options">
            <Pair a="Grouping　 ↕" b={<span className="select">Verdict　⌄</span>} />
            <Pair
              a="Ordering　 ≡"
              b={<span className="select">{t > 3750 ? 'Severity' : 'Path'}　⌄</span>}
            />
            <hr />
            <Pair a="Cache filter" b={<span className="select">All　　 ⌄</span>} />
            <hr />
            <p>Display properties</p>
            <div className="chips">
              {[
                'Verdict',
                'Client',
                'Type',
                'SHA-256',
                'Rule',
                'AI Note',
                'Line',
                'Cache',
                'Export',
              ].map((s, i) => (
                <span key={s} className={[0, 1, 2, 3, 4, 5].includes(i) ? 'checked' : ''}>
                  {s}
                </span>
              ))}
            </div>
            {t > 2690 && t < 3750 && (
              <div className="ordering">
                {['Path', 'Severity', 'Client', 'Type', 'Updated'].map((s) => (
                  <p className={s === 'Severity' && t > 3500 ? 'selected' : ''} key={s}>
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

const formats = [
  ['SARIF 2.1.0', 'GitHub Code Scanning compatible output with exact file, line, and OWASP rule ID.'],
  ['JSON', 'Structured findings, evidence tiers, risk scores, and TOFU pin metadata for automation.'],
  ['CSV', 'Spreadsheet-ready export for Skills, Plugins, Hooks, and local rule audit inventories.'],
  ['Markdown', 'Clean review summary ready for pull requests, thesis documentation, or issue threads.'],
  ['HTML', 'Self-contained offline security report with dark mode and severity filtering.'],
];
const update = 'toollens scan . --format sarif --output results.sarif';

function Detail({ t, loop = false }) {
  const completed = loop && t >= 2550;
  const modal = loop && t >= 3000 && t < 7200;
  return (
    <div className="app-window detail-window">
      <div className="card detail-card">
        <div className="request-main">
          <h3>Multi-format export &amp; CLI TUI</h3>
          <p className="description">
            Export findings from the desktop app, sidebar Terminal, or Codex-style dot-matrix CLI
            (<code>toollens tui</code>) with zero external dependencies.
          </p>
          <div className="detail-tabs">
            <span>Formats　5</span> Offline
          </div>
          {formats.map(([fmt, desc], i) => (
            <div className="feedback" key={fmt}>
              <div>
                <span className={'company co' + i}>
                  <i>{['◈', '▣', '▤', '◧', '✦'][i]}</i>
                  {fmt}
                </span>
                <small>ready</small>
              </div>
              <p>{desc}</p>
            </div>
          ))}
        </div>
        <aside>
          <small>Export</small>
          <div className="property">
            <i className={completed ? 'green' : 'cyan'}>{completed ? '✓' : '↔'}</i>{' '}
            {completed ? 'Exported' : 'Ready'}
          </div>
          <div className="property muted">◌　Local disk</div>
          <div className="property">▣　v3.3.4</div>
          <small className="impact-label">Stats</small>
          <div className={'property ' + (!loop && t > 7950 ? 'selected' : '')}>
            ♟　54 <span>repos</span>
          </div>
          <div className="property">
            ◉　207 <span>MCP cases</span>
          </div>
          <div className="property">
            ▲　40 <span>Skill cases</span>
          </div>
          <div className="property">
            ◆　16 <span>OWASP rules</span>
          </div>
          {loop && t >= 1450 && t < 2550 && (
            <div className="status-menu">
              <div>Select format...</div>
              {['SARIF 2.1.0', 'JSON', 'HTML Report', 'Markdown'].map((s, i) => (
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
            <h4>Export report locally</h4>
            <p>Writes directly to disk via ToolLens CLI or desktop app. Zero cloud upload.</p>
            <div className="update-text">
              {update.slice(0, Math.floor((Math.max(0, t - 3450) / 2850) * update.length))}
              <i />
            </div>
            <footer>
              <span>Cancel</span>
              <b>Run export</b>
            </footer>
          </div>
        </>
      )}
      {loop && t >= 7450 && <div className="toast">▣　Saved results.sarif locally</div>}
      <Cursor
        x={loop ? (t < 1950 ? 495 : t < 3000 ? 485 : t < 6500 ? 470 : 550) : 465}
        y={loop ? (t < 1950 ? 115 : t < 3000 ? 243 : t < 6500 ? 350 : 427) : 265}
        show={loop ? t < 7600 : true}
      />
    </div>
  );
}

export default function App() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const [t, setT] = useState(0);
  const start = useRef(performance.now());
  const activeRef = useRef(active);

  useEffect(() => {
    activeRef.current = active;
    start.current = performance.now();
    setT(0);
  }, [active]);

  useEffect(() => {
    let id;
    function tick(now) {
      const time = now - start.current;
      const duration = activeRef.current === 1 ? 10500 : 10100;
      setT(Math.min(time, duration));
      if (time >= duration && auto) {
        setActive((v) => (v + 1) % 3);
        start.current = now;
      }
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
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
    <main id="skills" className="insights">
      <div id="insights" className="wrap">
        <header className="heading">
          <div>
            <div className="eyebrow">
              <Icon name="bulb" />
              Skills, AST &amp; Reporting
            </div>
            <h1>
              Every layer <span>verifies your agent stack</span>
            </h1>
          </div>
          <a className="discover" href={DOCS} target="_blank" rel="noopener noreferrer">
            Read pipeline docs <span>→</span>
          </a>
        </header>
        <div className="feature-layout">
          <ol className="tabs">
            {features.map(([title, desc], i) => (
              <li key={title} className={active === i ? 'active' : ''}>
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
                <Capture t={t} />
              ) : active === 1 && t < 6650 ? (
                <RequestList t={t} />
              ) : (
                <Detail t={t} loop={active === 2} />
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
