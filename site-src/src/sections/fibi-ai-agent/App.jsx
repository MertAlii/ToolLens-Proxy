import React, { useEffect, useRef, useState } from 'react';
import BlueField from './BlueField';

const REPO = 'https://github.com/MertAlii/ToolLens-Proxy';
const DOCS = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/architecture.md';

const titles = [
  'Triages real vs false positives',
  'Connects local CLIs & BYOK APIs',
  'Sandboxed live widgets',
  'Fast & Deep analysis modes',
];
const descriptions = [
  'Copilot reads exact source lines from your Mini-IDE to separate harmless local smoke tests from true exfiltration sinks.',
  'Use Antigravity CLI, Claude CLI, Codex CLI, local Ollama models, Groq, OpenAI, Anthropic, or Gemini with zero lock-in.',
  'Generates interactive HTML/CSS summary blocks rendered inside strict sandbox="allow-scripts" frames with connect-src none.',
  'Pick speed or depth per query, tag @project or /skill directly in the composer, and keep chat history grouped per project.',
];
const providers = ['Antigravity', 'Ollama', 'Groq', 'Claude CLI', 'Codex CLI'];

const highlights = [
  [
    '“Static rules alone produce noisy alerts. Context-aware AI triage turned install.mjs’s process.env copy into a clear, actionable engineering verdict.”',
    'Finding Triage',
    'MCP01-BULK-ENV-EXFIL Case',
  ],
  [
    '“Copilot works completely over your existing local CLIs or BYOK keys — so private source code and findings never pass through a third-party SaaS.”',
    'Local-First AI',
    'ToolLens v3.3.4 Architecture',
  ],
  [
    '“Every dynamic Copilot widget renders in an isolated iframe with connect-src \'none\', preventing untrusted markup from making network requests.”',
    'Widget Sandbox',
    'Security Design Principle',
  ],
];

function Face({ large = false, tiny = false }) {
  const ref = useRef();
  useEffect(() => {
    if (!large) return;
    let id;
    let target = { x: 0, y: 0 };
    const pos = { x: 0, y: 0 };
    let last = 0;
    const move = (e) => {
      if (!ref.current) return;
      const b = ref.current.getBoundingClientRect();
      target = {
        x: Math.max(-1, Math.min(1, (e.clientX - b.x - b.width / 2) / 260)),
        y: Math.max(-1, Math.min(1, (e.clientY - b.y - b.height / 2) / 260)),
      };
      last = performance.now();
    };
    const leave = () => (last = 0);
    const loop = (t) => {
      const idle = t - last > 2200;
      pos.x += ((idle ? Math.sin(t * 0.00067) * 0.25 : target.x) - pos.x) * 0.065;
      pos.y += ((idle ? Math.sin(t * 0.00049) * 0.18 : target.y) - pos.y) * 0.065;
      if (ref.current) {
        ref.current.style.setProperty('--ex', `${pos.x * 8}px`);
        ref.current.style.setProperty('--ey', `${pos.y * 6}px`);
      }
      id = requestAnimationFrame(loop);
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerout', leave);
    id = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerout', leave);
    };
  }, [large]);
  return (
    <span ref={ref} className={`face ${large ? 'large' : ''} ${tiny ? 'tiny' : ''}`} aria-hidden="true">
      <span className="eyes">
        <i />
        <i />
      </span>
    </span>
  );
}

function ProviderIcon({ type }) {
  const colors = ['#495aff', '#14d66e', '#ff7417', '#6d5ce7', '#0d0d0d'];
  const labels = ['A', 'O', 'G', 'C', 'X'];
  return (
    <svg viewBox="0 0 24 24">
      <rect x="2" y="2" width="20" height="20" rx="6" fill={colors[type]} />
      <text
        x="12"
        y="16"
        textAnchor="middle"
        fill="white"
        fontSize="12"
        fontWeight="600"
        fontFamily="Geist, Arial, sans-serif"
      >
        {labels[type]}
      </text>
    </svg>
  );
}

function Composer() {
  return (
    <div className="composer">
      <span>Ask with @project or /skill...</span>
      <div>
        <svg viewBox="0 0 24 24">
          <path d="m8 13 7-7a3 3 0 0 1 4 4L9 20a5 5 0 0 1-7-7L12 3a4 4 0 0 1 6 6L8 19a2 2 0 0 1-3-3L15 6" />
        </svg>
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <path d="M8 14q4 5 8 0M8 8h.1M16 8h.1" />
        </svg>
        <span className="send">
          <svg viewBox="0 0 24 24">
            <path d="M12 20V4m-7 7 7-7 7 7" />
          </svg>
        </span>
      </div>
    </div>
  );
}

function Chat({ children, rules = false }) {
  return (
    <div className={`chat ${rules ? 'rules-chat' : ''}`}>
      <header>
        <span className="back">‹</span>
        <Face />
        <span>ToolLens Copilot</span>
      </header>
      <div className="chat-view">{children}</div>
      <Composer />
    </div>
  );
}

function Caption() {
  return (
    <div className="caption">
      ToolLens Copilot <span>· Local</span>
    </div>
  );
}

function Answer({ age }) {
  return (
    <Chat>
      <div className="thread">
        <div className="bubble visitor arrive">
          Explain MCP01-BULK-ENV-EXFIL in /agy-fast/scripts/install.mjs in plain language.
        </div>
        {age >= 900 && age < 3780 && (
          <div className="bubble thinking arrive">
            {age < 2000 ? 'Reading Mini-IDE lines...' : 'Checking sinks for: “cleanMcpEnv”'}
          </div>
        )}
        {age >= 3780 && (
          <div className="answer arrive">
            <div className="bubble bot">
              <p>Likely a low-risk false positive — no data leaves your machine:</p>
              <ol>
                <li>
                  Line 1223 clones <code>process.env</code> into <code>cleanMcpEnv</code>. <sup>1</sup>
                </li>
                <li>
                  It only runs a 5-second local stdio smoke test (<code>initialize</code>). <sup>2</sup>
                </li>
                <li>
                  Optional hardening: pass an explicit allowlist of keys.{' '}
                  <span className="citation">
                    <sup className={age > 5480 ? 'dark' : ''}>3</sup>
                    {age > 5480 && (
                      <span className="source-card">
                        <b>install.mjs:1223–1242</b>
                        <span>▤ &nbsp;Mini-IDE evidence</span>
                      </span>
                    )}
                    {age > 4680 && (
                      <svg className="demo-cursor" viewBox="0 0 20 20">
                        <path d="m3 1 1 16 4-4 4 6 3-2-4-6h6Z" fill="#111" stroke="white" />
                      </svg>
                    )}
                  </span>
                </li>
              </ol>
            </div>
            <Caption />
          </div>
        )}
      </div>
    </Chat>
  );
}

const question = 'Audit @blender-mcp and list the highest-priority finding to review first.';
const response =
  'Start with MCP05-UNSAFE-EXEC in server.py. Verify whether tool arguments reach dynamic code execution.';

function Channels({ channel, setChannel }) {
  return (
    <>
      <div className="channel-tabs">
        {providers.map((c, i) => (
          <button
            type="button"
            key={c}
            onClick={() => setChannel(i)}
            aria-pressed={channel === i}
            className={channel === i ? 'selected' : ''}
          >
            <span className="channel-icon">
              <ProviderIcon type={i} />
            </span>
            <span>{c}</span>
          </button>
        ))}
      </div>
      <div className="channel-deck" key={channel}>
        {channel === 0 ? (
          <Chat>
            <div className="thread">
              <div className="bubble visitor">{question}</div>
              <div className="bubble bot channel-answer">
                {response} <sup>1</sup>
              </div>
              <Caption />
            </div>
          </Chat>
        ) : channel === 4 ? (
          <div className="service whatsapp">
            <header>
              <Face />
              <div>
                <b>Codex CLI Bridge</b>
                <small>Local subprocess · live</small>
              </div>
            </header>
            <div className="wa-body">
              <small className="today">Session</small>
              <div className="wa-q">
                {question}
                <time>local</time>
              </div>
              <div className="wa-a channel-answer">
                {response}
                <time>1.4s</time>
              </div>
            </div>
          </div>
        ) : (
          <div className={`service channel-${channel}`}>
            <header>
              {channel !== 1 && <ProviderIcon type={channel} />}
              <div>
                <b>
                  {channel === 1
                    ? 'Ollama · local inference'
                    : channel === 2
                    ? 'Groq · fast API'
                    : 'Claude CLI · local'}
                </b>
                {channel === 1 && <small>http://localhost:11434 · zero external calls</small>}
              </div>
              {channel === 2 ? (
                <small className="right">BYOK</small>
              ) : channel === 3 ? (
                <span className="billing">› &nbsp;Verified</span>
              ) : null}
            </header>
            <div className="service-body">
              <div className="service-msg">
                <span className="avatar">U</span>
                <div>
                  <b>Developer</b>
                  <time>now</time>
                  <p>{question}</p>
                  {channel === 2 && <small className="reply">Fast mode</small>}
                </div>
              </div>
              <div className="service-msg channel-answer reply-body">
                <Face />
                <div>
                  <b>Copilot</b>
                  <em>{providers[channel]}</em>
                  <time>now</time>
                  <p>{response}</p>
                  <small className="help-link">▥ &nbsp;@blender-mcp · Mini-IDE context</small>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Actions({ age }) {
  return (
    <Chat rules>
      <div
        className={`thread action-thread ${age > 7000 ? 'scrolled' : age > 5000 ? 'middle' : ''}`}
      >
        <div className="bubble visitor arrive">
          Render a quick security posture widget for @local-skills.
        </div>
        {age > 900 && (
          <div className="procedure arrive">
            <b>✧ &nbsp;Sandboxed widget</b>
            <small>CSP Policy</small>
            {['Strip external URLs', 'Apply connect-src none', 'Mount sandboxed iframe'].map(
              (s, i) => (
                <div key={s} className={age > 2000 + i * 900 ? 'checked' : ''}>
                  <span>{age > 2000 + i * 900 ? '●' : '◌'}</span>
                  {s}
                  <span className="right">
                    {age > 2000 + i * 900 ? (i === 0 ? 'Clean' : i === 1 ? 'Locked' : '') : ''}
                  </span>
                  {i === 2 && age > 3800 && <code>sandbox=&quot;allow-scripts&quot;</code>}
                </div>
              )
            )}
          </div>
        )}
        {age > 4400 && (
          <div className="arrive">
            <div className="bubble bot">Widget rendered offline: 565 safe · 20 review · 45 critical.</div>
            <Caption />
          </div>
        )}
        {age > 5400 && (
          <div className="bubble visitor arrive">Wrap cursor-mcp with ToolLens proxy too.</div>
        )}
        {age > 6000 && age < 7100 && <div className="bubble thinking arrive">Awaiting approval...</div>}
        {age > 7100 && (
          <div className="arrive">
            <div className="bubble bot">
              Config changes always request confirmation in balanced safety mode.
            </div>
            <Caption />
            <div className="waiting">
              <i>B</i>
              <i>M</i> &nbsp; Balanced mode · approval required
            </div>
          </div>
        )}
      </div>
    </Chat>
  );
}

function Recommendations() {
  return (
    <div className="dashboard arrive">
      <div className="kpis">
        {[
          ['Real MCP cases', '207', '54 GitHub repos'],
          ['Skill cases', '40', 'Labeled benchmark'],
          ['Recall', '72.0%', '36 TP · 14 FN'],
        ].map((v) => (
          <div className="kpi" key={v[0]}>
            <h3>{v[0]}</h3>
            <b>{v[1]}</b>
            <small>{v[2]}</small>
          </div>
        ))}
      </div>
      <div className="recommendations">
        <h3>Copilot modes</h3>
        <div className="color-bar">
          <i />
          <i />
          <i />
        </div>
        <div className="legend">
          <span>
            Fast <b>CLI/Groq</b>
          </span>
          <span>
            Balanced <b>Default</b>
          </span>
          <span>
            Deep <b>AST+AI</b>
          </span>
        </div>
        <div className="gap-card">
          <small>CONTEXT REFERENCE</small>
          <b>Tag @project or /skill in any prompt</b>
          <p>Reads real files, findings, and scan history locally</p>
          <span className="pill ink">✦ &nbsp;Open Copilot</span>
        </div>
        <div className="gap-row action-gap">
          <i />
          <div>
            <small>Safety · Config mutations</small>
            <b>Explicit approval before wrapping clients</b>
          </div>
          <span className="pill">Protected</span>
        </div>
        <div className="gap-row knowledge-gap">
          <i />
          <div>
            <small>Widgets · CSP isolated</small>
            <b>connect-src &apos;none&apos; sandboxed frames</b>
          </div>
          <span className="pill">Offline</span>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [active, setActive] = useState(0);
  const [age, setAge] = useState(0);
  const [channel, setChannelState] = useState(0);
  const [quote, setQuote] = useState(0);
  const demo = useRef();
  const logic = useRef({
    active: 0,
    age: 0,
    elapsed: 0,
    channelClock: 0,
    channel: 0,
    hover: false,
    visible: true,
  });

  const select = (i) => {
    const l = logic.current;
    l.active = i;
    l.age = 0;
    l.elapsed = 0;
    l.channelClock = 0;
    l.channel = 0;
    setActive(i);
    setAge(0);
    setChannelState(0);
  };
  const setChannel = (i) => {
    logic.current.channel = i;
    logic.current.channelClock = 0;
    setChannelState(i);
  };

  useEffect(() => {
    let last = performance.now();
    let id;
    const io = new IntersectionObserver(
      ([e]) => {
        logic.current.visible = e.isIntersecting;
      },
      { threshold: 0.35 }
    );
    if (demo.current) io.observe(demo.current);
    const tick = (t) => {
      const l = logic.current;
      const dt = Math.min(t - last, 100);
      last = t;
      l.age += dt;
      if (l.visible && !l.hover && !document.hidden) {
        l.elapsed += dt;
        l.channelClock += dt;
        const durations = [8500, 10000, 11000, 7500];
        if (l.elapsed >= durations[l.active]) select((l.active + 1) % 4);
        else if (l.active === 1 && l.channelClock >= 2000) {
          l.channelClock = 0;
          l.channel = (l.channel + 1) % 5;
          setChannelState(l.channel);
        }
      }
      setAge(l.age);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(id);
      io.disconnect();
    };
  }, []);

  return (
    <main id="copilot">
      <section className="fibi-section">
        <div className="section-wrap">
          <header className="section-header">
            <div>
              <div className="eyebrow">
                <Face tiny /> TOOLLENS AI COPILOT
              </div>
              <h1>Understand every finding with local CLIs &amp; BYOK AI</h1>
              <div className="ctas">
                <a href={REPO} target="_blank" rel="noopener noreferrer">
                  View source
                </a>
                <a href={DOCS} target="_blank" rel="noopener noreferrer">
                  Read architecture
                </a>
              </div>
            </div>
            <div className="face-art">
              <Face large />
            </div>
          </header>
          <div
            ref={demo}
            className="demo"
            onPointerEnter={() => (logic.current.hover = true)}
            onPointerLeave={() => (logic.current.hover = false)}
          >
            <div className="well">
              <BlueField />
              <div className={`view view-${active}`} key={active}>
                {active === 0 ? (
                  <Answer age={age} />
                ) : active === 1 ? (
                  <Channels channel={channel} setChannel={setChannel} />
                ) : active === 2 ? (
                  <Actions age={age} />
                ) : (
                  <Recommendations />
                )}
              </div>
            </div>
            <div className="points">
              {titles.map((title, i) => (
                <div
                  key={title}
                  className={`point ${active === i ? 'on' : ''}`}
                  onClick={() => select(i)}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      select(i);
                    }}
                    aria-pressed={active === i}
                  >
                    <i />
                    {title}
                  </button>
                  <p>{descriptions[i]}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="quote-strip">
            <div className="quotes">
              {highlights.map((q, i) => (
                <div className={`quote ${quote === i ? 'visible' : ''}`} key={q[1]}>
                  <p>{q[0]}</p>
                  <div className="quote-by">
                    <img
                      src="./assets/toollens-logo.png"
                      alt=""
                      style={{ borderRadius: 6, objectFit: 'contain' }}
                    />
                    <span>
                      {q[1]}, <span>{q[2]}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="quote-dots" role="group" aria-label="Copilot highlights">
              {highlights.map((q, i) => (
                <button
                  type="button"
                  aria-label={q[1]}
                  aria-pressed={quote === i}
                  className={quote === i ? 'on' : ''}
                  onClick={() => setQuote(i)}
                  key={q[1]}
                />
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
