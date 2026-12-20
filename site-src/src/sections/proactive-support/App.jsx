import React, { useState, useEffect, useRef } from 'react';

const DOCS = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/architecture.md';
const RELEASE = 'https://github.com/MertAlii/ToolLens-Proxy/releases/tag/v3.3.4';

const cards = [
  [
    '▣',
    'TOFU contract pinning (-32099)',
    'Hashes tool names, descriptions, and input schemas on handshake and blocks silent mid-session rug-pulls.',
    'RUNTIME GUARD',
  ],
  [
    '⌘',
    'Prompt injection & stego shield',
    'Normalizes Unicode homoglyphs and strips hidden zero-width directives before they reach your LLM (-32098).',
    'OWASP MCP03',
  ],
  [
    '⚑',
    'DLP secret blocking & OS alerts',
    'Detects leaked API keys and credentials in real time, fires native tray notifications with sound, and logs locally.',
    'ENFORCE MODE',
  ],
  [
    '◧',
    '7-client one-click config wrap',
    'Automatically discovers and wraps local MCP configs for Antigravity, Claude, Cursor, Windsurf, Codex, and VS Code.',
    'AUTO-WRAP',
  ],
];

function Dashboard() {
  return (
    <div className="dashboard">
      <aside>
        <strong>
          ◈ ToolLens <span>⌄</span>
        </strong>
        {[
          '⌕ Overview',
          '▣ Live Guard',
          '▶ Skills',
          '♧ Benchmark',
          '♙ Projects',
          '♬ Terminal',
          '▤ Mini-IDE',
          '⚙ Settings',
        ].map((x) => (
          <div key={x}>{x}</div>
        ))}
        <footer>
          ● Enforce<small>v3.3.4 local</small>
        </footer>
      </aside>
      <article>
        <header>
          <span>
            Live Guard　 <b>JSON-RPC Telemetry</b>
          </span>
          <span>◉ Local WAL　　↗ Export</span>
        </header>
        <nav>Overview　 Blocked　 TOFU Pins　 Clients</nav>
        <div className="metrics">
          {[
            ['Wrapped clients', '7'],
            ['OWASP rules', '16'],
            ['Blocked codes', '-32099'],
            ['Cloud telemetry', '0 B'],
          ].map(([a, b]) => (
            <div key={a}>
              <small>{a}</small>
              <strong>
                {b} <em>live</em>
              </strong>
            </div>
          ))}
        </div>
        <div className="chart-title">
          Inspected JSON-RPC calls <small>● Allowed　 ◦ Blocked</small>
        </div>
        <p className="subtitle">Local MITM proxy stream across stdio and HTTP transports</p>
        <svg viewBox="0 0 750 300" className="chart" preserveAspectRatio="none">
          <defs>
            <linearGradient id="tl-proxy-area" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#5865fa" stopOpacity=".2" />
              <stop offset="1" stopColor="#5865fa" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[45, 120, 195, 270].map((y) => (
            <g key={y}>
              <text x="0" y={y + 4}>
                {(4 - y / 75).toFixed(0)}k
              </text>
              <path d={`M30 ${y}H740`} stroke="#f0f1f4" />
            </g>
          ))}
          <path
            d="M30 118 L52 114 75 120 100 150 125 138 150 110 175 112 200 109 225 103 250 107 275 142 300 133 325 100 350 100 375 100 400 96 425 94 450 130 475 126 500 96 525 89 550 86 575 90 600 85 625 118 650 117 675 85 700 77 740 82 V270 H30Z"
            fill="url(#tl-proxy-area)"
          />
          <path
            d="M30 118 L52 114 75 120 100 150 125 138 150 110 175 112 200 109 225 103 250 107 275 142 300 133 325 100 350 100 375 100 400 96 425 94 450 130 475 126 500 96 525 89 550 86 575 90 600 85 625 118 650 117 675 85 700 77 740 82"
            fill="none"
            stroke="#6065fa"
            strokeWidth="3"
          />
          {['Handshake', 'TOFU Pin', 'tools/list', 'tools/call', 'Audit'].map((x, i) => (
            <text key={x} x={30 + i * 165} y="297">
              {x}
            </text>
          ))}
        </svg>
      </article>
    </div>
  );
}

function Backdrop() {
  const ref = useRef();
  useEffect(() => {
    const c = ref.current;
    const ctx = c.getContext('2d');
    c.width = 600;
    c.height = 320;
    let id;
    let last = 0;
    function draw(now) {
      id = requestAnimationFrame(draw);
      if (now - last < 40) return;
      last = now;
      const im = ctx.createImageData(600, 320);
      const t = now * 0.00006;
      for (let y = 0; y < 320; y++)
        for (let x = 0; x < 600; x++) {
          const u = x / 600;
          const v = y / 320;
          const bend = u + 0.09 * Math.sin(v * 5 + t) + 0.045 * Math.sin(v * 11 - t * 0.7);
          const a = Math.exp(-Math.pow((bend - 0.08 - 0.025 * Math.sin(t)) / 0.065, 2));
          const b =
            Math.exp(-Math.pow((bend - 0.54 - 0.12 * v - 0.07 * Math.sin(t * 0.7)) / 0.09, 2)) *
            0.8;
          const glow = Math.min(1, a + b) * (0.7 + 0.25 * Math.sin(v * 3 + t));
          const p = (y * 600 + x) * 4;
          im.data[p] = 25 + glow * 195;
          im.data[p + 1] = 88 + glow * 150;
          im.data[p + 2] = 222 + glow * 33;
          im.data[p + 3] = 255;
        }
      ctx.putImageData(im, 0, 0);
    }
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, []);
  return <canvas ref={ref} className="backdrop" />;
}

function Cursor({ x, y, show = true, press = false }) {
  return (
    <svg
      className={'demo-cursor ' + (show ? 'show' : '') + (press ? ' press' : '')}
      style={{ left: x, top: y }}
      width="20"
      height="23"
      viewBox="0 0 20 23"
    >
      <path d="M3 2L4 18L8 14L11 21L14 19L11 13L17 12Z" fill="#111" stroke="white" strokeWidth="1.3" />
    </svg>
  );
}

function Tour({ time, onStep }) {
  const step = time < 2805 ? 0 : time < 5185 ? 1 : time < 7395 ? 2 : 3;
  const series = time >= 8000;
  return (
    <>
      {series ? (
        <Journey time={time - 8000} />
      ) : (
        <>
          <div className={'shade ' + (step !== 0 ? 'hidden' : '')} />
          {step === 1 || step === 2 ? (
            <>
              <div className={'spotlight spot-' + step} />
              <div className={'metric-highlight highlight-' + step}>
                {step === 1 ? (
                  <>
                    <small>TOFU hash</small>
                    <strong>
                      f24cf111 <em>pinned</em>
                    </strong>
                  </>
                ) : (
                  <>-32099 Blocked</>
                )}
              </div>
            </>
          ) : null}
          {step < 3 && (
            <div key={step} className={'tour step-' + step}>
              <div className="author">
                <i>T</i> ToolLens
                {step === 0 && (
                  <button
                    type="button"
                    className="close"
                    aria-label="Skip walkthrough"
                    onClick={() => onStep(7400)}
                  >
                    ×
                  </button>
                )}
              </div>
              {step === 0 ? (
                <>
                  <h3>Enforce mode active</h3>
                  <p>Inspecting every MCP tool call locally before the model sees it.</p>
                </>
              ) : (
                <p className="tip-copy">
                  <b>{step === 1 ? 'Contract pinned.' : 'Drift stopped.'}</b>{' '}
                  {step === 1
                    ? 'Tool names, descriptions, and schemas are SHA-256 hashed on handshake.'
                    : 'Silent mid-session changes return -32099 and trigger a native OS alert.'}
                </p>
              )}
              <div className="tour-bottom">
                <small>{step + 1} of 3</small>
                <div>
                  {step === 0 && (
                    <button type="button" onClick={() => onStep(7400)}>
                      Skip
                    </button>
                  )}
                  <button
                    type="button"
                    className="primary"
                    onClick={() => onStep([2805, 5185, 7395][step])}
                  >
                    {['Inspect', 'Next', 'Done'][step]}
                  </button>
                </div>
              </div>
            </div>
          )}
          {step === 3 && <div className="celebration">✓</div>}
          <Cursor
            x={step === 0 ? 697 : step === 1 ? 496 : 1002}
            y={step === 0 ? 307 : step === 1 ? 353 : 222}
            show={time > 1615 && step < 3}
            press={(time > 2635 && time < 2805) || (time > 5015 && time < 5185)}
          />
        </>
      )}
    </>
  );
}

function Journey({ time }) {
  const k = time < 1300 ? 0 : time < 3100 ? 1 : time < 4900 ? 2 : 3;
  return (
    <div className="journey">
      <svg viewBox="0 0 954 550">
        <path
          d="M477 116V161M477 214V279M434 331V359Q434 368 424 368H329Q320 368 320 377V432M521 331V359Q521 368 531 368H625Q634 368 634 377V432"
          fill="none"
          stroke="#c5c8d3"
          strokeWidth="2"
          strokeDasharray="4 4"
        />
      </svg>
      {[
        ['Client sends request', 'stdio / HTTP · JSON-RPC'],
        ['TOFU schema check', time > 2500 ? 'SHA-256 verified' : 'Compare pinned hash'],
        ['Injection & DLP scan', 'Unicode stego + secret regex'],
        ['Forward to model', time > 7100 ? 'Clean payload allowed' : 'Audit WAL updated'],
        ['Block & alert', 'Return -32099 / -32098'],
      ].map(([title, sub], i) => (
        <div key={title} className={'node node-' + i + (k === i ? ' lit' : '')}>
          <i>{['⚡', '▣', '⑂', '✓', '⛨'][i]}</i>
          <div>
            <b>{title}</b>
            <small>{sub}</small>
          </div>
          {((i === 1 && time > 2500) || (i === 3 && time > 7100)) && <em>✓</em>}
        </div>
      ))}
      <label className="wait-label">◷ &lt; 2ms local</label>
      <label className="yes-label">Clean response</label>
      <label className="else-label">Threat blocked</label>
      <div className={'traveller travel-' + k}>
        <i>T</i> tools/call
      </div>
    </div>
  );
}

function Message({ outbound = false, panel = false, time = 0 }) {
  return (
    <div className={'message ' + (panel ? 'chat-panel' : '')}>
      <div className="author">
        <i>T</i>
        <b>ToolLens Guard</b>
        <span> {panel ? '' : 'Just now'}</span>
        <button type="button" className="close" aria-label="Dismiss notification">
          {panel ? '···' : '×'}
        </button>
      </div>
      <p>
        {outbound
          ? 'Blocked MCP03-UNICODE-STEGO on blender-mcp (-32098). Hidden instruction stripped before model context.'
          : 'Rug-pull detected on tools/list: SHA-256 hash changed from f24cf111fea0 to 5e530b60059d.'}
      </p>
      {panel && time > 4700 && (
        <div className="user-message">Show blocked payload in local audit log</div>
      )}
      {panel && time > 6800 && (
        <div className="reply-message">
          Logged to SQLite WAL with timestamp, client ID, rule code, and redacted snippet.
        </div>
      )}
      <div className="message-input">
        <input
          placeholder={panel ? 'Filter guard events…' : 'Acknowledge…'}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.target.value = '';
          }}
        />
        <button type="button" aria-label="Submit filter">
          ↑
        </button>
      </div>
    </div>
  );
}

function Reach({ time }) {
  return (
    <>
      <div className="shade" />
      <svg className={'reach-wire ' + (time > 1700 ? 'visible' : '')} viewBox="0 0 1200 640">
        <path d="M547 312C630 312 628 440 716 440" stroke="white" fill="none" />
      </svg>
      <div className="rule-card">
        <h3>ϟ　When tool response arrives</h3>
        <div>
          ♧　Rule matches <b>MCP03-UNICODE-STEGO</b>
          <em>{time > 350 ? '✓' : ''}</em>
        </div>
        <div>
          ◷　Action <b>Block -32098</b>
          <em>{time > 1450 ? '✓' : ''}</em>
        </div>
      </div>
      {time > 2120 && <Message />}
      {time > 1650 && (
        <div className="launcher">
          ◉<sup>1</sup>
        </div>
      )}
    </>
  );
}

function Announce({ time }) {
  const panel = time > 4200;
  return (
    <>
      <div className="washed" />
      {time > 800 && (
        <div className="banner">
          <b>Threat blocked locally.</b> Secret &amp; injection never left your machine.{' '}
          <button type="button">Inspect</button>
          <span>×</span>
        </div>
      )}
      {time > 2800 && <Message outbound panel={panel} time={time} />}
      {time > 2800 && <div className="launcher">{panel ? '⌄' : '◉'}</div>}
      <Cursor x={panel ? 951 : 885} y={panel ? 440 : 370} show={time > 1200 && time < 4500} />
    </>
  );
}

function Portal({ time }) {
  const section =
    time < 4500 ? 'Overview' : time < 8500 ? 'Clients' : time < 11500 ? 'Rules' : 'Releases';
  return (
    <div className="portal">
      <div className="browser-bar">
        <span>● ● ●</span>
        <label>◈ toollens · local workbench</label>
      </div>
      <nav>
        <b className="acme-icon">◈</b> ToolLens　 <span>Guard</span>　{' '}
        <b className={section === 'Clients' ? 'selected' : ''}>Clients</b>　{' '}
        <b className={section === 'Rules' ? 'selected' : ''}>Rules</b>　{' '}
        <b className={section === 'Releases' ? 'selected' : ''}>Releases</b>　{' '}
        <b className={section === 'Overview' ? 'selected' : ''}>Overview</b>
        <em>⌕　v3.3.4　MIT</em>
      </nav>
      {section === 'Overview' ? (
        <>
          <div className="subnav">
            ▥ Local CLI　　<b>‹/› Proxy wrap</b>
          </div>
          <div className="docs">
            <aside>
              <div>▧ CLI v3.3.4　⌄</div>
              <p>Quickstart</p>
              <b>Proxy Guard</b>
              <p>toollens proxy wrap --all</p>
              <p>TOFU contract pinning</p>
              <p>DLP redaction</p>
              <br />
              <b>Clients (7)</b>
              <p>Antigravity</p>
              <p>Claude Code &amp; Desktop</p>
              <p className="selected">Cursor &amp; Windsurf</p>
              <br />
              <b>Exports</b>
              <p>SARIF 2.1.0　 ›</p>
              <p>JSON / HTML　 ›</p>
            </aside>
            <article>
              <small>Runtime guard</small>
              <h2>Wrap local MCP clients</h2>
              <p>Automatically intercepts stdio JSON-RPC traffic with reversible config backups.</p>
              <div className="endpoint">
                CLI　toollens proxy wrap --all <button type="button">Copy</button>
              </div>
              <h4>Policy Modes</h4>
              <hr />
              <code>
                enforce　 <span>default</span>
              </code>
              <p className="detail">
                Blocks rug-pulls (-32099) and critical injections/DLP leaks (-32098) immediately.
              </p>
              <h4>Audit Mode</h4>
              <hr />
              <code>
                audit　 <span>observe only</span>
              </code>
            </article>
            <div className="code-panel">
              <div>
                Wrap command
                <pre>
                  $ toollens proxy wrap --all
                  <br />
                  ✓ 7 clients detected
                  <br />
                  ✓ Reversible backups saved
                </pre>
              </div>
              <div>
                JSON-RPC Block
                <pre>
                  {'{'}
                  <br />
                  &nbsp;&quot;code&quot;: -32099,
                  <br />
                  &nbsp;&quot;reason&quot;: &quot;TOFU drift&quot;,
                  <br />
                  &nbsp;&quot;telemetry&quot;: 0
                  <br />
                  {'}'}
                </pre>
              </div>
            </div>
          </div>
        </>
      ) : section === 'Releases' ? (
        <div className="update">
          <h2>Releases</h2>
          <p>Latest milestones shipped to GitHub Releases.</p>
          <hr />
          <small>v3.3.4</small>
          <h2>Codex-style CLI TUI &amp; 207-case benchmark</h2>
          <div className="update-art">
            <div>
              ▦ v3.3.4
              <br />
              <svg viewBox="0 0 300 100">
                <path
                  d="M0 90Q50 50 80 65T150 40T220 25T300 0"
                  fill="none"
                  stroke="#465bff"
                  strokeWidth="4"
                />
              </svg>
            </div>
          </div>
          <p>
            Adds rotating dot-matrix CLI, jailed Mini-IDE explorer, Skills export bar, and expanded
            54-repo evaluation.
          </p>
          <button type="button">MIT</button> <button type="button">Windows</button>{' '}
          <button type="button">CLI</button>
        </div>
      ) : (
        <div className="feedback">
          <h2>{section}</h2>
          <p>Verified locally on every scan run.</p>
          {[
            'Antigravity CLI & Desktop config',
            'Claude Code & Claude Desktop',
            'Cursor & Windsurf mcp.json',
            'OpenAI Codex local servers',
            'VS Code MCP workspace config',
          ].map((x, i) => (
            <div key={x}>
              <button type="button">✓</button>
              <span>
                <b>{x}</b>
                <p>{i % 2 ? 'Auto-wrap ready' : 'Reversible backup'}</p>
              </span>
            </div>
          ))}
        </div>
      )}
      <Cursor x={time < 2200 ? 270 : time < 4500 ? 480 : time < 8500 ? 400 : 630} y={time < 4500 ? 105 : 63} />
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState(0);
  const [manual, setManual] = useState(false);
  const [time, setTime] = useState(0);
  const [reset, setReset] = useState(0);
  const origin = useRef(performance.now());
  const durations = [17000, 3400, 10500, 15000];

  useEffect(() => {
    origin.current = performance.now();
    setTime(0);
    let id;
    function tick(now) {
      let elapsed = now - origin.current;
      if (elapsed > durations[tab] + 1500 + (manual ? 450 : 0)) {
        if (!manual) setTab((x) => (x + 1) % 4);
        origin.current = now;
        elapsed = 0;
      }
      setTime(elapsed);
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [tab, manual, reset]);

  function select(i) {
    setManual(true);
    setTab(i);
    setReset((x) => x + 1);
  }

  function seek(t) {
    origin.current = performance.now() - t;
    setTime(t);
  }

  return (
    <main id="proxy" className="proactive">
      <div className="eyebrow">
        <svg className="feature-icon" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2 20 6v6c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10V6l8-4Z" />
        </svg>{' '}
        RUNTIME PROTECTION
      </div>
      <div className="heading">
        <h1>
          Stop threats at runtime
          <br />
          <span>before they reach your model</span>
        </h1>
        <a href={DOCS} target="_blank" rel="noopener noreferrer">
          EXPLORE RUNTIME GUARD <span>→</span>
        </a>
      </div>
      <div className={'stage stage-' + tab}>
        <Backdrop />
        <div className="scene">
          <div className={tab === 0 && time > 8000 ? 'dash-disappear' : ''}>
            <Dashboard />
          </div>
          {tab === 0 ? (
            <Tour time={time} onStep={seek} />
          ) : tab === 1 ? (
            <Reach time={time} />
          ) : tab === 2 ? (
            <Announce time={time} />
          ) : (
            <Portal time={time} />
          )}
        </div>
      </div>
      <div className="cards" role="tablist">
        {cards.map(([icon, title, desc, label], i) => (
          <div className={'card ' + (tab === i ? 'active' : '')} key={title}>
            <Icon type={i} />
            <button type="button" role="tab" aria-selected={tab === i} onClick={() => select(i)}>
              {title}
            </button>
            <p>{desc}</p>
            <a href={i === 3 ? RELEASE : DOCS} target="_blank" rel="noopener noreferrer">
              {label} <span>→</span>
            </a>
          </div>
        ))}
      </div>
    </main>
  );
}

function Icon({ type }) {
  return (
    <svg className="feature-icon" viewBox="0 0 24 24" fill="currentColor">
      {type === 0 ? (
        <>
          <rect x="2" y="3" width="18" height="15" rx="4" />
          <rect x="4" y="8" width="14" height="8" fill="white" />
          <path d="M15 13l6 3-2 2 3 4-3 1-3-4-2 2z" stroke="white" strokeWidth="1" />
        </>
      ) : type === 1 ? (
        <>
          <circle cx="18" cy="5" r="3" />
          <circle cx="5" cy="19" r="3" />
          <path d="M17 5H9a4 4 0 000 8h6a3 3 0 010 6H6" fill="none" stroke="currentColor" strokeWidth="2" />
        </>
      ) : type === 2 ? (
        <>
          <path d="M3 8h5l11-5v18L8 16H3z" />
          <path d="M6 16l2 6h4l-2-5z" />
        </>
      ) : (
        <>
          <path d="M2 4q5-2 9 1v16q-4-3-9-1zm20 0q-5-2-9 1v16q4-3 9-1z" />
        </>
      )}
    </svg>
  );
}
