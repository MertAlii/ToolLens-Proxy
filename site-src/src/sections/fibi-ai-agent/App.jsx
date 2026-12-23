import React, { useEffect, useRef, useState } from 'react';
import { useLang } from '../../i18n/LangContext.jsx';
import BlueField from './BlueField';

const REPO = 'https://github.com/MertAlii/ToolLens-Proxy';
const DOCS = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/architecture.md';
const providers = ['Antigravity', 'Ollama', 'Groq', 'Claude CLI', 'Codex CLI'];

function Face({ large = false, tiny = false }) {
  const ref = useRef();
  useEffect(() => {
    if (!large || !ref.current) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    let id = 0;
    let target = { x: 0, y: 0 };
    const pos = { x: 0, y: 0 };
    let last = 0;
    let lastStep = 0;
    let inView = false;
    let docVisible = !document.hidden;
    const move = (e) => {
      if (!inView || !ref.current) return;
      const b = ref.current.getBoundingClientRect();
      target = {
        x: Math.max(-1, Math.min(1, (e.clientX - b.x - b.width / 2) / 260)),
        y: Math.max(-1, Math.min(1, (e.clientY - b.y - b.height / 2) / 260)),
      };
      last = performance.now();
    };
    const leave = () => (last = 0);
    const loop = (t) => {
      id = 0;
      if (!inView || !docVisible) return;
      if (t - lastStep >= 45) {
        lastStep = t;
        const idle = t - last > 2200;
        pos.x += ((idle ? Math.sin(t * 0.00067) * 0.25 : target.x) - pos.x) * 0.12;
        pos.y += ((idle ? Math.sin(t * 0.00049) * 0.18 : target.y) - pos.y) * 0.12;
        if (ref.current) {
          ref.current.style.setProperty('--ex', `${pos.x * 8}px`);
          ref.current.style.setProperty('--ey', `${pos.y * 6}px`);
        }
      }
      id = requestAnimationFrame(loop);
    };
    const startLoop = () => {
      if (!inView || !docVisible || id) return;
      id = requestAnimationFrame(loop);
    };
    const stopLoop = () => {
      if (id) {
        cancelAnimationFrame(id);
        id = 0;
      }
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        if (inView && docVisible) startLoop();
        else stopLoop();
      },
      { rootMargin: '100px' }
    );
    io.observe(ref.current);
    const onVisibility = () => {
      docVisible = !document.hidden;
      if (inView && docVisible) startLoop();
      else stopLoop();
    };
    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerout', leave);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopLoop();
      io.disconnect();
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerout', leave);
      document.removeEventListener('visibilitychange', onVisibility);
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
  const srcs = [
    './assets/providers/antigravity.svg',
    './assets/providers/ollama.svg',
    './assets/providers/groq.svg',
    './assets/providers/claude-color.svg',
    './assets/providers/codex.svg',
  ];
  return (
    <img
      src={srcs[type]}
      alt=""
      width="20"
      height="20"
      style={{ width: 20, height: 20, objectFit: 'contain', display: 'block' }}
      aria-hidden="true"
    />
  );
}

function Composer({ isTr }) {
  return (
    <div className="composer">
      <span>{isTr ? '@proje veya /skill ile sor...' : 'Ask with @project or /skill...'}</span>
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

function Chat({ children, rules = false, isTr }) {
  return (
    <div className={`chat ${rules ? 'rules-chat' : ''}`}>
      <header>
        <span className="back">‹</span>
        <Face />
        <span>ToolLens Copilot</span>
      </header>
      <div className="chat-view">{children}</div>
      <Composer isTr={isTr} />
    </div>
  );
}

function Caption({ isTr }) {
  return (
    <div className="caption">
      ToolLens Copilot <span>· {isTr ? 'Yerel' : 'Local'}</span>
    </div>
  );
}

function Answer({ age, isTr }) {
  return (
    <Chat isTr={isTr}>
      <div className="thread">
        <div className="bubble visitor arrive">
          {isTr
            ? '/agy-fast/scripts/install.mjs içindeki MCP01-BULK-ENV-EXFIL uyarısını sade dille açıkla.'
            : 'Explain MCP01-BULK-ENV-EXFIL in /agy-fast/scripts/install.mjs in plain language.'}
        </div>
        {age >= 900 && age < 3780 && (
          <div className="bubble thinking arrive">
            {age < 2000
              ? isTr
                ? 'Mini-IDE satırları okunuyor...'
                : 'Reading Mini-IDE lines...'
              : isTr
              ? 'Akış kontrolü: “cleanMcpEnv”'
              : 'Checking sinks for: “cleanMcpEnv”'}
          </div>
        )}
        {age >= 3780 && (
          <div className="answer arrive">
            <div className="bubble bot">
              <p>
                {isTr
                  ? 'Büyük olasılıkla düşük riskli yanlış pozitif — veri dışarı çıkmıyor:'
                  : 'Likely a low-risk false positive — no data leaves your machine:'}
              </p>
              <ol>
                <li>
                  {isTr ? (
                    <>1223. satır <code>process.env</code> nesnesini <code>cleanMcpEnv</code> içine kopyalar. <sup>1</sup></>
                  ) : (
                    <>Line 1223 clones <code>process.env</code> into <code>cleanMcpEnv</code>. <sup>1</sup></>
                  )}
                </li>
                <li>
                  {isTr ? (
                    <>Yalnızca 5 sn’lik yerel stdio smoke testini (<code>initialize</code>) çalıştırır. <sup>2</sup></>
                  ) : (
                    <>It only runs a 5-second local stdio smoke test (<code>initialize</code>). <sup>2</sup></>
                  )}
                </li>
                <li>
                  {isTr
                    ? 'Ek sertleştirme: açık bir izin listesi ile anahtarları sınırlayın.'
                    : 'Optional hardening: pass an explicit allowlist of keys.'}{' '}
                  <span className="citation">
                    <sup className={age > 5480 ? 'dark' : ''}>3</sup>
                    {age > 5480 && (
                      <span className="source-card">
                        <b>install.mjs:1223–1242</b>
                        <span>▤ &nbsp;{isTr ? 'Mini-IDE kanıtı' : 'Mini-IDE evidence'}</span>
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
            <Caption isTr={isTr} />
          </div>
        )}
      </div>
    </Chat>
  );
}

function Channels({ channel, setChannel, isTr }) {
  const question = isTr
    ? '@blender-mcp hedefini denetle ve ilk incelenecek en kritik bulguyu söyle.'
    : 'Audit @blender-mcp and list the highest-priority finding to review first.';
  const response = isTr
    ? 'Önce server.py içindeki MCP05-UNSAFE-EXEC bulgusuyla başlayın. Araç argümanlarının dinamik çalıştırmaya ulaşıp ulaşmadığını doğrulayın.'
    : 'Start with MCP05-UNSAFE-EXEC in server.py. Verify whether tool arguments reach dynamic code execution.';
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
          <Chat isTr={isTr}>
            <div className="thread">
              <div className="bubble visitor">{question}</div>
              <div className="bubble bot channel-answer">
                {response} <sup>1</sup>
              </div>
              <Caption isTr={isTr} />
            </div>
          </Chat>
        ) : channel === 4 ? (
          <div className="service whatsapp">
            <header>
              <Face />
              <div>
                <b>{isTr ? 'Codex CLI Köprüsü' : 'Codex CLI Bridge'}</b>
                <small>{isTr ? 'Yerel alt süreç · canlı' : 'Local subprocess · live'}</small>
              </div>
            </header>
            <div className="wa-body">
              <small className="today">{isTr ? 'Oturum' : 'Session'}</small>
              <div className="wa-q">
                {question}
                <time>{isTr ? 'yerel' : 'local'}</time>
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
                    ? isTr
                      ? 'Ollama · yerel çıkarım'
                      : 'Ollama · local inference'
                    : channel === 2
                    ? isTr
                      ? 'Groq · hızlı API'
                      : 'Groq · fast API'
                    : isTr
                    ? 'Claude CLI · yerel'
                    : 'Claude CLI · local'}
                </b>
                {channel === 1 && (
                  <small>
                    {isTr
                      ? 'http://localhost:11434 · sıfır dış çağrı'
                      : 'http://localhost:11434 · zero external calls'}
                  </small>
                )}
              </div>
              {channel === 2 ? (
                <small className="right">BYOK</small>
              ) : channel === 3 ? (
                <span className="billing">› &nbsp;{isTr ? 'Doğrulandı' : 'Verified'}</span>
              ) : null}
            </header>
            <div className="service-body">
              <div className="service-msg">
                <span className="avatar">U</span>
                <div>
                  <b>{isTr ? 'Geliştirici' : 'Developer'}</b>
                  <time>{isTr ? 'şimdi' : 'now'}</time>
                  <p>{question}</p>
                  {channel === 2 && <small className="reply">{isTr ? 'Hızlı mod' : 'Fast mode'}</small>}
                </div>
              </div>
              <div className="service-msg channel-answer reply-body">
                <Face />
                <div>
                  <b>Copilot</b>
                  <em>{providers[channel]}</em>
                  <time>{isTr ? 'şimdi' : 'now'}</time>
                  <p>{response}</p>
                  <small className="help-link">
                    ▥ &nbsp;@blender-mcp · {isTr ? 'Mini-IDE bağlamı' : 'Mini-IDE context'}
                  </small>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Actions({ age, isTr }) {
  return (
    <Chat rules isTr={isTr}>
      <div
        className={`thread action-thread ${age > 7000 ? 'scrolled' : age > 5000 ? 'middle' : ''}`}
      >
        <div className="bubble visitor arrive">
          {isTr
            ? '@yerel-skills için özet bir güvenlik widget’ı oluştur.'
            : 'Render a quick security posture widget for @local-skills.'}
        </div>
        {age > 900 && (
          <div className="procedure arrive">
            <b>✧ &nbsp;{isTr ? 'Yalıtılmış widget' : 'Sandboxed widget'}</b>
            <small>{isTr ? 'CSP İlkesi' : 'CSP Policy'}</small>
            {(isTr
              ? ['Dış URL’leri temizle', 'connect-src none uygula', 'Sandbox iframe başlat']
              : ['Strip external URLs', 'Apply connect-src none', 'Mount sandboxed iframe']
            ).map((s, i) => (
              <div key={s} className={age > 2000 + i * 900 ? 'checked' : ''}>
                <span>{age > 2000 + i * 900 ? '●' : '◌'}</span>
                {s}
                <span className="right">
                  {age > 2000 + i * 900
                    ? i === 0
                      ? isTr
                        ? 'Temiz'
                        : 'Clean'
                      : i === 1
                      ? isTr
                        ? 'Kilitli'
                        : 'Locked'
                      : ''
                    : ''}
                </span>
                {i === 2 && age > 3800 && <code>sandbox=&quot;allow-scripts&quot;</code>}
              </div>
            ))}
          </div>
        )}
        {age > 4400 && (
          <div className="arrive">
            <div className="bubble bot">
              {isTr
                ? 'Widget çevrimdışı çizildi: 565 güvenli · 20 inceleme · 45 kritik.'
                : 'Widget rendered offline: 565 safe · 20 review · 45 critical.'}
            </div>
            <Caption isTr={isTr} />
          </div>
        )}
        {age > 5400 && (
          <div className="bubble visitor arrive">
            {isTr
              ? 'cursor-mcp sunucusunu da ToolLens proxy ile sarmala.'
              : 'Wrap cursor-mcp with ToolLens proxy too.'}
          </div>
        )}
        {age > 6000 && age < 7100 && (
          <div className="bubble thinking arrive">
            {isTr ? 'Onay bekleniyor...' : 'Awaiting approval...'}
          </div>
        )}
        {age > 7100 && (
          <div className="arrive">
            <div className="bubble bot">
              {isTr
                ? 'Dengeli güvenlik modunda yapılandırma değişiklikleri her zaman onay ister.'
                : 'Config changes always request confirmation in balanced safety mode.'}
            </div>
            <Caption isTr={isTr} />
            <div className="waiting">
              <i>D</i>
              <i>M</i> &nbsp;{' '}
              {isTr ? 'Dengeli mod · kullanıcı onayı gerekli' : 'Balanced mode · approval required'}
            </div>
          </div>
        )}
      </div>
    </Chat>
  );
}

function Recommendations({ isTr }) {
  return (
    <div className="dashboard arrive">
      <div className="kpis">
        {(isTr
          ? [
              ['Gerçek MCP vakası', '207', '54 GitHub deposu'],
              ['Skill vakası', '40', 'Etiketli benchmark'],
              ['Duyarlılık', '%72.0', '36 TP · 14 FN'],
            ]
          : [
              ['Real MCP cases', '207', '54 GitHub repos'],
              ['Skill cases', '40', 'Labeled benchmark'],
              ['Recall', '72.0%', '36 TP · 14 FN'],
            ]
        ).map((v) => (
          <div className="kpi" key={v[0]}>
            <h3>{v[0]}</h3>
            <b>{v[1]}</b>
            <small>{v[2]}</small>
          </div>
        ))}
      </div>
      <div className="recommendations">
        <h3>{isTr ? 'Copilot modları' : 'Copilot modes'}</h3>
        <div className="color-bar">
          <i />
          <i />
          <i />
        </div>
        <div className="legend">
          <span>
            {isTr ? 'Hızlı' : 'Fast'} <b>CLI/Groq</b>
          </span>
          <span>
            {isTr ? 'Dengeli' : 'Balanced'} <b>{isTr ? 'Varsayılan' : 'Default'}</b>
          </span>
          <span>
            {isTr ? 'Derin' : 'Deep'} <b>AST+AI</b>
          </span>
        </div>
        <div className="gap-card">
          <small>{isTr ? 'BAĞLAM REFERANSI' : 'CONTEXT REFERENCE'}</small>
          <b>
            {isTr
              ? 'Her soruda @proje veya /skill etiketleyin'
              : 'Tag @project or /skill in any prompt'}
          </b>
          <p>
            {isTr
              ? 'Gerçek dosyaları, bulguları ve tarama geçmişini yerelde okur'
              : 'Reads real files, findings, and scan history locally'}
          </p>
          <span className="pill ink">✦ &nbsp;{isTr ? 'Copilot’u Aç' : 'Open Copilot'}</span>
        </div>
        <div className="gap-row action-gap">
          <i />
          <div>
            <small>{isTr ? 'Güvenlik · Ayar değişiklikleri' : 'Safety · Config mutations'}</small>
            <b>
              {isTr
                ? 'İstemci sarmalamadan önce açık onay'
                : 'Explicit approval before wrapping clients'}
            </b>
          </div>
          <span className="pill">{isTr ? 'Korumalı' : 'Protected'}</span>
        </div>
        <div className="gap-row knowledge-gap">
          <i />
          <div>
            <small>{isTr ? 'Widget’lar · CSP yalıtımlı' : 'Widgets · CSP isolated'}</small>
            <b>connect-src &apos;none&apos; {isTr ? 'yalıtılmış çerçeve' : 'sandboxed frames'}</b>
          </div>
          <span className="pill">{isTr ? 'Çevrimdışı' : 'Offline'}</span>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const { isTr } = useLang();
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

  const titles = isTr
    ? [
        'Gerçek ve yanlış pozitifleri ayırır',
        'Yerel CLI ve BYOK API bağlar',
        'Yalıtılmış canlı widget üretir',
        'Hızlı ve Derin analiz modları',
      ]
    : [
        'Triages real vs false positives',
        'Connects local CLIs & BYOK APIs',
        'Sandboxed live widgets',
        'Fast & Deep analysis modes',
      ];
  const descriptions = isTr
    ? [
        'Copilot, masum yerel smoke testlerini gerçek veri sızıntılarından ayırmak için Mini-IDE satırlarını doğrudan okur.',
        'Kilitlenme olmadan Antigravity CLI, Claude CLI, Codex CLI, Ollama, Groq, OpenAI, Anthropic veya Gemini kullanın.',
        'Etkileşimli HTML/CSS özet blokları sandbox="allow-scripts" ve connect-src none korumasıyla çizilir.',
        'Sorgu başına hız veya derinlik seçin, @proje veya /skill etiketleyin ve proje bazlı sohbet geçmişini saklayın.',
      ]
    : [
        'Copilot reads exact source lines from your Mini-IDE to separate harmless local smoke tests from true exfiltration sinks.',
        'Use Antigravity CLI, Claude CLI, Codex CLI, local Ollama models, Groq, OpenAI, Anthropic, or Gemini with zero lock-in.',
        'Generates interactive HTML/CSS summary blocks rendered inside strict sandbox="allow-scripts" frames with connect-src none.',
        'Pick speed or depth per query, tag @project or /skill directly in the composer, and keep chat history grouped per project.',
      ];
  const highlights = isTr
    ? [
        [
          '“Statik kurallar tek başına gürültülü uyarı üretebilir. Bağlama duyarlı AI incelemesi, install.mjs’deki process.env kopyasını net bir mühendislik kararına çevirdi.”',
          'Bulgu Ayıklama',
          'MCP01-BULK-ENV-EXFIL Vakası',
        ],
        [
          '“Copilot tamamen mevcut yerel CLI araçlarınız veya BYOK anahtarlarınızla çalışır — özel kodlarınız hiçbir üçüncü taraf SaaS’tan geçmez.”',
          'Yerel Öncelikli AI',
          'ToolLens v3.4.0 Mimarisi',
        ],
        [
          '“Her dinamik Copilot widget’ı connect-src none kuralıyla yalıtılmış bir iframe içinde çalışır ve dış ağ isteği yapamaz.”',
          'Widget Yalıtımı',
          'Güvenlik Tasarım İlkesi',
        ],
      ]
    : [
        [
          '“Static rules alone produce noisy alerts. Context-aware AI triage turned install.mjs’s process.env copy into a clear, actionable engineering verdict.”',
          'Finding Triage',
          'MCP01-BULK-ENV-EXFIL Case',
        ],
        [
          '“Copilot works completely over your existing local CLIs or BYOK keys — so private source code and findings never pass through a third-party SaaS.”',
          'Local-First AI',
          'ToolLens v3.4.0 Architecture',
        ],
        [
          '“Every dynamic Copilot widget renders in an isolated iframe with connect-src none, preventing untrusted markup from making network requests.”',
          'Widget Sandbox',
          'Security Design Principle',
        ],
      ];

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
    let lastEmit = 0;
    let id = 0;
    const startLoop = () => {
      if (!logic.current.visible || document.hidden || id) return;
      last = performance.now();
      id = requestAnimationFrame(tick);
    };
    const stopLoop = () => {
      if (id) {
        cancelAnimationFrame(id);
        id = 0;
      }
    };
    const io = new IntersectionObserver(
      ([e]) => {
        logic.current.visible = e.isIntersecting;
        if (e.isIntersecting && !document.hidden) startLoop();
        else stopLoop();
      },
      { threshold: 0.15 }
    );
    if (demo.current) io.observe(demo.current);
    const tick = (t) => {
      id = 0;
      const l = logic.current;
      if (!l.visible || document.hidden) return;
      if (t - lastEmit >= 60) {
        lastEmit = t;
        const dt = Math.min(t - last, 120);
        last = t;
        l.age += dt;
        if (!l.hover) {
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
      }
      id = requestAnimationFrame(tick);
    };
    const onVisibility = () => {
      if (logic.current.visible && !document.hidden) startLoop();
      else stopLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopLoop();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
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
              <h1>
                {isTr
                  ? 'Her bulguyu yerel CLI ve BYOK AI ile anlayın'
                  : 'Understand every finding with local CLIs & BYOK AI'}
              </h1>
              <div className="ctas">
                <a href={REPO} target="_blank" rel="noopener noreferrer">
                  {isTr ? 'Kaynağı gör' : 'View source'}
                </a>
                <a href={DOCS} target="_blank" rel="noopener noreferrer">
                  {isTr ? 'Mimariyi oku' : 'Read architecture'}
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
                  <Answer age={age} isTr={isTr} />
                ) : active === 1 ? (
                  <Channels channel={channel} setChannel={setChannel} isTr={isTr} />
                ) : active === 2 ? (
                  <Actions age={age} isTr={isTr} />
                ) : (
                  <Recommendations isTr={isTr} />
                )}
              </div>
            </div>
            <div className="points">
              {titles.map((title, i) => (
                <div
                  key={i}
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
                <div className={`quote ${quote === i ? 'visible' : ''}`} key={i}>
                  <p>{q[0]}</p>
                  <div className="quote-by">
                    <img
                      src="./assets/toollens-logo.png"
                      alt=""
                      loading="lazy"
                      decoding="async"
                      style={{ borderRadius: 6, objectFit: 'contain' }}
                    />
                    <span>
                      {q[1]}, <span>{q[2]}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div
              className="quote-dots"
              role="group"
              aria-label={isTr ? 'Copilot öne çıkanları' : 'Copilot highlights'}
            >
              {highlights.map((q, i) => (
                <button
                  type="button"
                  aria-label={q[1]}
                  aria-pressed={quote === i}
                  className={quote === i ? 'on' : ''}
                  onClick={() => setQuote(i)}
                  key={i}
                />
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
