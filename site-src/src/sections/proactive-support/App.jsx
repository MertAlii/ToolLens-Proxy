import React, { useState, useEffect, useRef } from 'react';
import { useLang } from '../../i18n/LangContext.jsx';

const DOCS = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/architecture.md';
const RELEASE = 'https://github.com/MertAlii/ToolLens-Proxy/releases/tag/v3.5.1';

function Dashboard({ isTr }) {
  return (
    <div className="dashboard">
      <aside>
        <strong>
          ◈ ToolLens <span>⌄</span>
        </strong>
        {(isTr
          ? ['⌕ Genel bakış', '▣ Canlı koruma', '▶ Skills', '♧ Benchmark', '♙ Projeler', '♬ Terminal', '▤ Mini-IDE', '⚙ Ayarlar']
          : ['⌕ Overview', '▣ Live Guard', '▶ Skills', '♧ Benchmark', '♙ Projects', '♬ Terminal', '▤ Mini-IDE', '⚙ Settings']
        ).map((x) => (
          <div key={x}>{x}</div>
        ))}
        <footer>
          ● Enforce<small>{isTr ? 'v3.5.1 yerel' : 'v3.5.1 local'}</small>
        </footer>
      </aside>
      <article>
        <header>
          <span>
            {isTr ? 'Canlı Koruma' : 'Live Guard'}　 <b>{isTr ? 'JSON-RPC Telemetrisi' : 'JSON-RPC Telemetry'}</b>
          </span>
          <span>◉ {isTr ? 'Yerel WAL' : 'Local WAL'}　　↗ {isTr ? 'Dışa aktar' : 'Export'}</span>
        </header>
        <nav>{isTr ? 'Genel　 Engellenen　 TOFU Kilidi　 İstemciler' : 'Overview　 Blocked　 TOFU Pins　 Clients'}</nav>
        <div className="metrics">
          {(isTr
            ? [
                ['Sarmalanan istemci', '7'],
                ['OWASP kuralı', '16'],
                ['Engel kodu', '-32099'],
                ['Bulut telemetrisi', '0 B'],
              ]
            : [
                ['Wrapped clients', '7'],
                ['OWASP rules', '16'],
                ['Blocked codes', '-32099'],
                ['Cloud telemetry', '0 B'],
              ]
          ).map(([a, b]) => (
            <div key={a}>
              <small>{a}</small>
              <strong>
                {b} <em>{isTr ? 'canlı' : 'live'}</em>
              </strong>
            </div>
          ))}
        </div>
        <div className="chart-title">
          {isTr ? 'İncelenen JSON-RPC çağrıları' : 'Inspected JSON-RPC calls'}{' '}
          <small>{isTr ? '● İzin verilen　 ◦ Engellenen' : '● Allowed　 ◦ Blocked'}</small>
        </div>
        <p className="subtitle">
          {isTr
            ? 'stdio ve HTTP taşıyıcılarında yerel MITM proxy akışı'
            : 'Local MITM proxy stream across stdio and HTTP transports'}
        </p>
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
          {(isTr
            ? ['El Sıkışma', 'TOFU Kilit', 'tools/list', 'tools/call', 'Kayıt']
            : ['Handshake', 'TOFU Pin', 'tools/list', 'tools/call', 'Audit']
          ).map((x, i) => (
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
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const W = 150;
    const H = 80;
    c.width = W;
    c.height = H;
    const im = ctx.createImageData(W, H);
    const data = im.data;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let last = 0;
    let inView = false;
    let docVisible = !document.hidden;

    const draw = (now) => {
      const t = now * 0.00006;
      const sinT = Math.sin(t);
      const sinT07 = Math.sin(t * 0.7);
      for (let y = 0; y < H; y++) {
        const v = y / H;
        const vWave = 0.09 * Math.sin(v * 5 + t) + 0.045 * Math.sin(v * 11 - t * 0.7);
        const vFade = 0.7 + 0.25 * Math.sin(v * 3 + t);
        const aCenter = 0.08 + 0.025 * sinT;
        const bCenter = 0.54 + 0.12 * v + 0.07 * sinT07;
        for (let x = 0; x < W; x++) {
          const bend = x / W + vWave;
          const da = (bend - aCenter) / 0.065;
          const db = (bend - bCenter) / 0.09;
          const a = Math.exp(-da * da);
          const b = Math.exp(-db * db) * 0.8;
          const glow = Math.min(1, a + b) * vFade;
          const p = (y * W + x) * 4;
          data[p] = 25 + glow * 195;
          data[p + 1] = 88 + glow * 150;
          data[p + 2] = 222 + glow * 33;
          data[p + 3] = 255;
        }
      }
      ctx.putImageData(im, 0, 0);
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

function Tour({ time, onStep, isTr }) {
  const step = time < 2805 ? 0 : time < 5185 ? 1 : time < 7395 ? 2 : 3;
  const series = time >= 8000;
  return (
    <>
      {series ? (
        <Journey time={time - 8000} isTr={isTr} />
      ) : (
        <>
          <div className={'shade ' + (step !== 0 ? 'hidden' : '')} />
          {step === 1 || step === 2 ? (
            <>
              <div className={'spotlight spot-' + step} />
              <div className={'metric-highlight highlight-' + step}>
                {step === 1 ? (
                  <>
                    <small>{isTr ? 'TOFU özeti' : 'TOFU hash'}</small>
                    <strong>
                      f24cf111 <em>{isTr ? 'sabit' : 'pinned'}</em>
                    </strong>
                  </>
                ) : (
                  <>{isTr ? '-32099 Engellendi' : '-32099 Blocked'}</>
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
                    aria-label={isTr ? 'Turu atla' : 'Skip walkthrough'}
                    onClick={() => onStep(7400)}
                  >
                    ×
                  </button>
                )}
              </div>
              {step === 0 ? (
                <>
                  <h3>{isTr ? 'Enforce modu etkin' : 'Enforce mode active'}</h3>
                  <p>
                    {isTr
                      ? 'Her MCP araç çağrısı modele gitmeden önce yerelde inceleniyor.'
                      : 'Inspecting every MCP tool call locally before the model sees it.'}
                  </p>
                </>
              ) : (
                <p className="tip-copy">
                  <b>{step === 1 ? (isTr ? 'Sözleşme kilitlendi.' : 'Contract pinned.') : isTr ? 'Sapma durduruldu.' : 'Drift stopped.'}</b>{' '}
                  {step === 1
                    ? isTr
                      ? 'Araç adları, açıklamaları ve şemaları el sıkışmada SHA-256 ile özetlenir.'
                      : 'Tool names, descriptions, and schemas are SHA-256 hashed on handshake.'
                    : isTr
                    ? 'Sessiz değişiklikler -32099 döndürür ve yerel OS uyarısı üretir.'
                    : 'Silent mid-session changes return -32099 and trigger a native OS alert.'}
                </p>
              )}
              <div className="tour-bottom">
                <small>{step + 1} / 3</small>
                <div>
                  {step === 0 && (
                    <button type="button" onClick={() => onStep(7400)}>
                      {isTr ? 'Atla' : 'Skip'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="primary"
                    onClick={() => onStep([2805, 5185, 7395][step])}
                  >
                    {(isTr ? ['İncele', 'İleri', 'Tamam'] : ['Inspect', 'Next', 'Done'])[step]}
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

function Journey({ time, isTr }) {
  const k = time < 1300 ? 0 : time < 3100 ? 1 : time < 4900 ? 2 : 3;
  const nodes = isTr
    ? [
        ['İstemci istek gönderir', 'stdio / HTTP · JSON-RPC'],
        ['TOFU şema kontrolü', time > 2500 ? 'SHA-256 doğrulandı' : 'Sabit özeti karşılaştır'],
        ['Enjeksiyon & DLP tarama', 'Unicode stego + sır regex'],
        ['Modele ilet', time > 7100 ? 'Temiz yük onaylandı' : 'WAL kaydı güncellendi'],
        ['Engelle ve uyar', '-32099 / -32098 döndür'],
      ]
    : [
        ['Client sends request', 'stdio / HTTP · JSON-RPC'],
        ['TOFU schema check', time > 2500 ? 'SHA-256 verified' : 'Compare pinned hash'],
        ['Injection & DLP scan', 'Unicode stego + secret regex'],
        ['Forward to model', time > 7100 ? 'Clean payload allowed' : 'Audit WAL updated'],
        ['Block & alert', 'Return -32099 / -32098'],
      ];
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
      {nodes.map(([title, sub], i) => (
        <div key={title} className={'node node-' + i + (k === i ? ' lit' : '')}>
          <i>{['⚡', '▣', '⑂', '✓', '⛨'][i]}</i>
          <div>
            <b>{title}</b>
            <small>{sub}</small>
          </div>
          {((i === 1 && time > 2500) || (i === 3 && time > 7100)) && <em>✓</em>}
        </div>
      ))}
      <label className="wait-label">{isTr ? '◷ < 2ms yerel' : '◷ < 2ms local'}</label>
      <label className="yes-label">{isTr ? 'Temiz yanıt' : 'Clean response'}</label>
      <label className="else-label">{isTr ? 'Tehdit engellendi' : 'Threat blocked'}</label>
      <div className={'traveller travel-' + k}>
        <i>T</i> tools/call
      </div>
    </div>
  );
}

function Message({ outbound = false, panel = false, time = 0, isTr }) {
  return (
    <div className={'message ' + (panel ? 'chat-panel' : '')}>
      <div className="author">
        <i>T</i>
        <b>ToolLens Guard</b>
        <span> {panel ? '' : isTr ? 'Az önce' : 'Just now'}</span>
        <button type="button" className="close" aria-label={isTr ? 'Bildirimi kapat' : 'Dismiss notification'}>
          {panel ? '···' : '×'}
        </button>
      </div>
      <p>
        {outbound
          ? isTr
            ? 'blender-mcp üzerinde MCP03-UNICODE-STEGO engellendi (-32098). Gizli yönerge modele ulaşmadan silindi.'
            : 'Blocked MCP03-UNICODE-STEGO on blender-mcp (-32098). Hidden instruction stripped before model context.'
          : isTr
          ? 'tools/list üzerinde rug-pull tespit edildi: SHA-256 özeti f24cf111fea0 → 5e530b60059d olarak değişti.'
          : 'Rug-pull detected on tools/list: SHA-256 hash changed from f24cf111fea0 to 5e530b60059d.'}
      </p>
      {panel && time > 4700 && (
        <div className="user-message">
          {isTr ? 'Engellenen yükü yerel kayıtta göster' : 'Show blocked payload in local audit log'}
        </div>
      )}
      {panel && time > 6800 && (
        <div className="reply-message">
          {isTr
            ? 'Zaman damgası, istemci kimliği, kural kodu ve maskelenmiş kesit SQLite WAL içine yazıldı.'
            : 'Logged to SQLite WAL with timestamp, client ID, rule code, and redacted snippet.'}
        </div>
      )}
      <div className="message-input">
        <input
          placeholder={panel ? (isTr ? 'Olayları filtrele…' : 'Filter guard events…') : isTr ? 'Onayla…' : 'Acknowledge…'}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.target.value = '';
          }}
        />
        <button type="button" aria-label={isTr ? 'Filtrele' : 'Submit filter'}>
          ↑
        </button>
      </div>
    </div>
  );
}

function Reach({ time, isTr }) {
  return (
    <>
      <div className="shade" />
      <svg className={'reach-wire ' + (time > 1700 ? 'visible' : '')} viewBox="0 0 1200 640">
        <path d="M547 312C630 312 628 440 716 440" stroke="white" fill="none" />
      </svg>
      <div className="rule-card">
        <h3>{isTr ? 'ϟ　Araç yanıtı geldiğinde' : 'ϟ　When tool response arrives'}</h3>
        <div>
          ♧　{isTr ? 'Eşleşen kural' : 'Rule matches'} <b>MCP03-UNICODE-STEGO</b>
          <em>{time > 350 ? '✓' : ''}</em>
        </div>
        <div>
          ◷　{isTr ? 'İşlem' : 'Action'} <b>{isTr ? 'Engelle -32098' : 'Block -32098'}</b>
          <em>{time > 1450 ? '✓' : ''}</em>
        </div>
      </div>
      {time > 2120 && <Message isTr={isTr} />}
      {time > 1650 && (
        <div className="launcher">
          ◉<sup>1</sup>
        </div>
      )}
    </>
  );
}

function Announce({ time, isTr }) {
  const panel = time > 4200;
  return (
    <>
      <div className="washed" />
      {time > 800 && (
        <div className="banner">
          <b>{isTr ? 'Tehdit yerelde engellendi.' : 'Threat blocked locally.'}</b>{' '}
          {isTr ? 'Sır ve enjeksiyon makinenizden çıkmadı.' : 'Secret & injection never left your machine.'}{' '}
          <button type="button">{isTr ? 'İncele' : 'Inspect'}</button>
          <span>×</span>
        </div>
      )}
      {time > 2800 && <Message outbound panel={panel} time={time} isTr={isTr} />}
      {time > 2800 && <div className="launcher">{panel ? '⌄' : '◉'}</div>}
      <Cursor x={panel ? 951 : 885} y={panel ? 440 : 370} show={time > 1200 && time < 4500} />
    </>
  );
}

function Portal({ time, isTr }) {
  const section =
    time < 4500 ? 'Overview' : time < 8500 ? 'Clients' : time < 11500 ? 'Rules' : 'Releases';
  const navLabel = (key) =>
    !isTr ? key : { Overview: 'Genel', Clients: 'İstemciler', Rules: 'Kurallar', Releases: 'Sürümler' }[key];
  return (
    <div className="portal">
      <div className="browser-bar">
        <span>● ● ●</span>
        <label>{isTr ? '◈ toollens · yerel çalışma alanı' : '◈ toollens · local workbench'}</label>
      </div>
      <nav>
        <b className="acme-icon">◈</b> ToolLens　 <span>Guard</span>　{' '}
        <b className={section === 'Clients' ? 'selected' : ''}>{navLabel('Clients')}</b>　{' '}
        <b className={section === 'Rules' ? 'selected' : ''}>{navLabel('Rules')}</b>　{' '}
        <b className={section === 'Releases' ? 'selected' : ''}>{navLabel('Releases')}</b>　{' '}
        <b className={section === 'Overview' ? 'selected' : ''}>{navLabel('Overview')}</b>
        <em>⌕　v3.5.1　MIT</em>
      </nav>
      {section === 'Overview' ? (
        <>
          <div className="subnav">
            ▥ {isTr ? 'Yerel CLI' : 'Local CLI'}　　<b>‹/› Proxy wrap</b>
          </div>
          <div className="docs">
            <aside>
              <div>▧ CLI v3.5.1　⌄</div>
              <p>{isTr ? 'Hızlı Başlangıç' : 'Quickstart'}</p>
              <b>Proxy Guard</b>
              <p>toollens proxy wrap --all</p>
              <p>{isTr ? 'TOFU kilitleme' : 'TOFU contract pinning'}</p>
              <p>{isTr ? 'DLP maskeleme' : 'DLP redaction'}</p>
              <br />
              <b>{isTr ? 'İstemciler (7)' : 'Clients (7)'}</b>
              <p>Antigravity</p>
              <p>Claude Code &amp; Desktop</p>
              <p className="selected">Cursor &amp; Windsurf</p>
              <br />
              <b>{isTr ? 'Çıktılar' : 'Exports'}</b>
              <p>SARIF 2.1.0　 ›</p>
              <p>JSON / HTML　 ›</p>
            </aside>
            <article>
              <small>{isTr ? 'Canlı koruma' : 'Runtime guard'}</small>
              <h2>{isTr ? 'Yerel MCP istemcilerini sarmala' : 'Wrap local MCP clients'}</h2>
              <p>
                {isTr
                  ? 'Geri alınabilir yedeklerle stdio JSON-RPC trafiğini otomatik denetler.'
                  : 'Automatically intercepts stdio JSON-RPC traffic with reversible config backups.'}
              </p>
              <div className="endpoint">
                CLI　toollens proxy wrap --all <button type="button">{isTr ? 'Kopyala' : 'Copy'}</button>
              </div>
              <h4>{isTr ? 'Politika Modları' : 'Policy Modes'}</h4>
              <hr />
              <code>
                enforce　 <span>{isTr ? 'varsayılan' : 'default'}</span>
              </code>
              <p className="detail">
                {isTr
                  ? 'Rug-pull (-32099) ve kritik enjeksiyon/DLP sızıntılarını (-32098) anında engeller.'
                  : 'Blocks rug-pulls (-32099) and critical injections/DLP leaks (-32098) immediately.'}
              </p>
              <h4>{isTr ? 'İzleme Modu' : 'Audit Mode'}</h4>
              <hr />
              <code>
                audit　 <span>{isTr ? 'yalnızca izle' : 'observe only'}</span>
              </code>
            </article>
            <div className="code-panel">
              <div>
                {isTr ? 'Sarmalama komutu' : 'Wrap command'}
                <pre>
                  $ toollens proxy wrap --all
                  <br />
                  {isTr ? '✓ 7 istemci algılandı' : '✓ 7 clients detected'}
                  <br />
                  {isTr ? '✓ Yedekler kaydedildi' : '✓ Reversible backups saved'}
                </pre>
              </div>
              <div>
                {isTr ? 'JSON-RPC Engeli' : 'JSON-RPC Block'}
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
          <h2>{navLabel('Releases')}</h2>
          <p>{isTr ? 'GitHub Releases üzerinde yayınlanan son sürümler.' : 'Latest milestones shipped to GitHub Releases.'}</p>
          <hr />
          <small>v3.5.1</small>
          <h2>{isTr ? 'Hibrit AI Triage ve 74 MCP benchmark' : 'Hybrid AI Triage & 74-MCP benchmark'}</h2>
          <div className="update-art">
            <div>
              ▦ v3.5.1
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
            {isTr
              ? 'Hibrit AI Triage: 74 MCP üzerinde depo FPR %40,4 → %8,5, 333 FP ayıklandı, 27/27 (%100) duyarlılık; çoklu-hash sözleşme pin onayı ve Benchmark Hibrit AI kartı (AI Triage Dahil).'
              : 'Hybrid AI Triage: repo FPR 40.4% → 8.5% on 74 MCPs, 333 FPs filtered, 27/27 (100%) recall; multi-hash contract pin approval and a Benchmark Hybrid AI card (Include AI Triage).'}
          </p>
          <button type="button">MIT</button> <button type="button">Windows</button>{' '}
          <button type="button">CLI</button>
        </div>
      ) : (
        <div className="feedback">
          <h2>{navLabel(section)}</h2>
          <p>{isTr ? 'Her taramada yerel olarak doğrulanır.' : 'Verified locally on every scan run.'}</p>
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
                <p>
                  {isTr
                    ? i % 2
                      ? 'Oto-sarmalama hazır'
                      : 'Geri alınabilir yedek'
                    : i % 2
                    ? 'Auto-wrap ready'
                    : 'Reversible backup'}
                </p>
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
  const { isTr } = useLang();
  const [tab, setTab] = useState(0);
  const [manual, setManual] = useState(false);
  const [time, setTime] = useState(0);
  const [reset, setReset] = useState(0);
  const origin = useRef(performance.now());
  const durations = [17000, 3400, 10500, 15000];

  const cards = isTr
    ? [
        [
          '▣',
          'TOFU sözleşme kilidi (-32099)',
          'İlk el sıkışmada araç adlarını, açıklamalarını ve şemalarını özetler; sessiz rug-pull değişikliklerini engeller.',
          'CANLI KORUMA',
        ],
        [
          '⌘',
          'Enjeksiyon & stego kalkanı',
          'Unicode homoglyph karakterleri normalize eder ve gizli sıfır genişlikli yönergeleri modele ulaşmadan durdurur (-32098).',
          'OWASP MCP03',
        ],
        [
          '⚑',
          'DLP sır engelleme & OS uyarısı',
          'Sızan API anahtarlarını anlık yakalar, sesli masaüstü bildirimi gönderir ve olayı yerel kaydeder.',
          'ENFORCE MODU',
        ],
        [
          '◧',
          '7 istemciye tek tık sarmalama',
          'Antigravity, Claude, Cursor, Windsurf, Codex ve VS Code MCP ayarlarını otomatik bulup sarmalar.',
          'OTO-SARMALA',
        ],
      ]
    : [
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

  const rootRef = useRef(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    origin.current = performance.now();
    setTime(0);
    let rafId = 0;
    let lastEmit = 0;
    let inView = false;
    let docVisible = !document.hidden;

    const tick = (now) => {
      rafId = 0;
      if (!inView || !docVisible) return;
      if (now - lastEmit >= 60) {
        lastEmit = now;
        let elapsed = now - origin.current;
        if (elapsed > durations[tab] + 1500 + (manual ? 450 : 0)) {
          if (!manual) setTab((x) => (x + 1) % 4);
          origin.current = now;
          elapsed = 0;
        }
        setTime(elapsed);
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
          origin.current = performance.now();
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
    <main id="proxy" className="proactive" ref={rootRef}>
      <div className="eyebrow">
        <svg className="feature-icon" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2 20 6v6c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10V6l8-4Z" />
        </svg>{' '}
        {isTr ? 'ÇALIŞMA ZAMANI KORUMASI' : 'RUNTIME PROTECTION'}
      </div>
      <div className="heading">
        <h1>
          {isTr ? (
            <>
              Tehditleri çalışma anında
              <br />
              <span>modelinize ulaşmadan durdurun</span>
            </>
          ) : (
            <>
              Stop threats at runtime
              <br />
              <span>before they reach your model</span>
            </>
          )}
        </h1>
        <a href={DOCS} target="_blank" rel="noopener noreferrer">
          {isTr ? 'CANLI KORUMAYI İNCELE' : 'EXPLORE RUNTIME GUARD'} <span>→</span>
        </a>
      </div>
      <div className={'stage stage-' + tab}>
        <Backdrop />
        <div className="scene">
          <div className={tab === 0 && time > 8000 ? 'dash-disappear' : ''}>
            <Dashboard isTr={isTr} />
          </div>
          {tab === 0 ? (
            <Tour time={time} onStep={seek} isTr={isTr} />
          ) : tab === 1 ? (
            <Reach time={time} isTr={isTr} />
          ) : tab === 2 ? (
            <Announce time={time} isTr={isTr} />
          ) : (
            <Portal time={time} isTr={isTr} />
          )}
        </div>
      </div>
      <div className="cards" role="tablist">
        {cards.map(([icon, title, desc, label], i) => (
          <div className={'card ' + (tab === i ? 'active' : '')} key={i}>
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
