import React, { useEffect, useRef, useState } from 'react';
import { useLang } from '../../i18n/LangContext.jsx';

const DOCS = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/architecture.md';

function Icon({ type }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {type === 0 ? (
        <path d="M5 3h14a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm0 2a1 1 0 0 0-1 1v8h4l2 3h4l2-3h4V6a1 1 0 0 0-1-1Z" />
      ) : type === 1 ? (
        <path d="M5 3h14a3 3 0 0 1 3 3v3a3 3 0 0 0 0 6v3a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-3a3 3 0 0 0 0-6V6a3 3 0 0 1 3-3Zm5 5v2h7V8Zm-3 6v2h7v-2Z" />
      ) : (
        <>
          <rect x="3" y="12" width="5" height="10" rx="2" />
          <rect x="10" y="3" width="5" height="19" rx="2" />
          <rect x="17" y="8" width="5" height="14" rx="2" />
        </>
      )}
    </svg>
  );
}

function Avatar({ teal = false, small = false }) {
  return <span className={'avatar ' + (teal ? 'teal ' : '') + (small ? 'small' : '')} />;
}

function Composer({ text = '', isTr }) {
  return (
    <div className="composer">
      <div>☏ Copilot⌄</div>
      <p className={text ? 'draft' : ''}>
        {text || (isTr ? 'Bağlam için @proje veya /skill yaz' : 'Use @project or /skill for context')}
      </p>
      <footer>
        <span>AST　YARA　SCA　SARIF　···</span>
        <span className={'send ' + (text ? 'ready' : '')}>{isTr ? 'Sor' : 'Ask'}</span>
      </footer>
    </div>
  );
}

function Inbox({ t, isTr }) {
  const cop = t >= 1.4;
  const reply = isTr
    ? 'Mini-IDE’de doğrulandı: cleanMcpEnv yalnızca ağ çıkışı olmayan 5 sn’lik yerel bir smoke test çalıştırıyor. İzin listesiyle sertleştirilebilir.'
    : 'Verified in Mini-IDE: cleanMcpEnv only launches a 5s local smoke test with no network sink. Allowlist required keys to harden.';
  return (
    <div className="inbox scene">
      <div className="conversation">
        <div className="panel-head">
          <Avatar teal />
          <strong>install.mjs · MCP01</strong>
          <span className="head-actions">
            ···　◔　
            <span className="black">
              ✓ {t >= 12.4 ? (isTr ? 'İncelendi' : 'Reviewed') : isTr ? 'İncele' : 'Triage'}
            </span>
          </span>
        </div>
        <div className="messages">
          <div className="message incoming">
            <Avatar teal small />
            <div>
              {isTr ? (
                <>
                  AST 1223. satırda <code>const cleanMcpEnv = {'{ ...process.env }'}</code> işaretledi. Gerçek sızıntı mı?
                </>
              ) : (
                <>
                  AST flagged <code>const cleanMcpEnv = {'{ ...process.env }'}</code> at line 1223. Real leak?
                </>
              )}
              <small>AST</small>
            </div>
          </div>
          {t >= 11 && (
            <div className="message outgoing">
              <div>
                {reply}
                <small>Copilot • {isTr ? 'şimdi' : 'now'}</small>
              </div>
              <Avatar small />
            </div>
          )}
          {t >= 12.4 && (
            <p className="event">
              {isTr ? 'şimdi　Bulgu yerelde değerlendirildi · SARIF güncellendi' : 'now　Finding triaged locally · SARIF updated'}
            </p>
          )}
        </div>
        <Composer text={t >= 9.5 && t < 11 ? reply : ''} isTr={isTr} />
      </div>
      <div className="copilot">
        <div className="panel-head tabs-head">
          <span className={!cop ? 'underline' : ''}>{isTr ? 'Bağlam' : 'Context'}</span>
          <span className={cop ? 'underline' : ''}>Copilot</span>
          <span className="side-toggle">◧</span>
        </div>
        {!cop ? (
          <div className="details">
            <p>
              {isTr ? 'Analizör' : 'Analyzer'}{' '}
              <b>
                <Avatar small /> Tree-sitter
              </b>
            </p>
            <h4>{isTr ? 'Bulgu detayları' : 'Finding details'}</h4>
            <p>
              {isTr ? 'Kural' : 'Rule'} <b>MCP01-BULK-ENV</b>
            </p>
            <p>
              {isTr ? 'Seviye' : 'Severity'} <b>{isTr ? 'Yüksek (AST)' : 'High (AST)'}</b>
            </p>
            <h4>{isTr ? 'Hedef bağlamı' : 'Target context'}</h4>
            <p>
              {isTr ? 'Dosya' : 'File'} <b>install.mjs</b>
            </p>
            <p>
              {isTr ? 'Satır' : 'Line'} <b>1223</b>
            </p>
            <p>
              {isTr ? 'Ağ çıkışı' : 'Network sink'} <b>{isTr ? 'Bulunmadı' : 'None found'}</b>
            </p>
            <p>
              {isTr ? 'Önbellek' : 'Cache'} <b>SHA-256</b>
            </p>
          </div>
        ) : t < 2.3 ? (
          <div className="cop-intro">
            <span>✧</span>
            <h3>AI Copilot</h3>
            <p>
              {isTr
                ? 'Yerel CLI veya BYOK API ile bağlama duyarlı güvenlik incelemesi'
                : 'Context-aware security triage powered by local CLIs or BYOK APIs'}
            </p>
            {(isTr
              ? ['Bulguyu açıkla', 'Yanlış pozitif kontrolü', 'Sertleştirme öner']
              : ['Explain finding', 'Check false positive', 'Draft hardening fix']
            ).map((x) => (
              <div key={x}>
                {x}
                <small>
                  {isTr ? 'Mini-IDE satırlarını yerelde okur' : 'Inspects Mini-IDE lines locally'}
                </small>
              </div>
            ))}
          </div>
        ) : (
          <div className="cop-chat">
            <div className="prompt">
              {isTr ? 'cleanMcpEnv makineden çıkıyor mu?' : 'Check if cleanMcpEnv leaves the machine'}
            </div>
            {t < 4.3 ? (
              <p className="thinking">
                {isTr ? 'Aranıyor: spawn, fetch, socket' : 'Searching: spawn, fetch, socket'}
                <span className="dots">...</span>
              </p>
            ) : (
              <div className="answer">
                {isTr
                  ? 'cleanMcpEnv hiçbir ağ çıkışına iletilmiyor. Yalnızca 5 sn’lik yerel stdio smoke testinde kullanılıyor.'
                  : 'No network sink consumes cleanMcpEnv. It is only passed to a 5-second local stdio smoke test.'}
                <small>☏　install.mjs:1223–1242</small>
                <small>▥　MCP01-BULK-ENV-EXFIL</small>
              </div>
            )}
            {t >= 6.2 && (
              <div className="prompt">
                {isTr ? 'Daha güvenli env kalıbı öner' : 'Suggest a safer env pattern'}
              </div>
            )}
            {t >= 6.7 && t < 7.9 && (
              <p className="thinking">{isTr ? 'Çözüm hazırlanıyor...' : 'Drafting remediation...'}</p>
            )}
            {t >= 7.9 && (
              <div className="suggestion">
                <small>{isTr ? 'Önerilen not' : 'Recommended note'}</small>
                <p>{reply}</p>
                <span className="add-reply">
                  {t >= 9.5
                    ? isTr
                      ? '✓ Rapora eklendi'
                      : '✓ Added to report'
                    : isTr
                    ? '↙ Rapora ekle'
                    : '↙ Add to report'}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Tickets({ t, isTr }) {
  const status =
    t < 5
      ? isTr
        ? 'TOFU sabitleniyor'
        : 'Pinning TOFU'
      : t < 9
      ? isTr
        ? 'Sapma tespit edildi'
        : 'Drift detected'
      : isTr
      ? 'Engellendi -32099'
      : 'Blocked -32099';
  return (
    <div className="tickets scene">
      <div className="ticket-team">
        <div className="panel-head">
          <strong>{isTr ? 'Rug-pull koruması · blender-mcp' : 'Rug-pull guard · blender-mcp'}</strong>
          <span className={'status ' + (t >= 9 ? 'resolved' : '')}>✓ {status}</span>
        </div>
        <div className="ticket-meta">
          ▰ stdio proxy　<Avatar small /> {isTr ? 'Enforce modu' : 'Enforce mode'}　<span>◈ Cursor</span>
        </div>
        <div className="ticket-thread">
          <div className="message outgoing">
            <div>
              {isTr ? (
                <>
                  İlk tools/list el sıkışmasında <code>f24cf111fea0</code> özeti TOFU ile sabitlendi.
                </>
              ) : (
                <>
                  TOFU pinned contract hash <code>f24cf111fea0</code> on initial tools/list handshake.
                </>
              )}
              <small>Proxy • 3m</small>
            </div>
            <span className="fibi">••</span>
          </div>
          <p className="event">
            {isTr ? '3d　ToolLens canlı JSON-RPC trafiğini izliyor' : '3m　ToolLens monitoring live JSON-RPC traffic'}
          </p>
          {t > 7 && (
            <div className="message outgoing">
              <div>
                {isTr ? (
                  <>
                    Şema sapması yakalandı (<code>5e530b60059d</code>). JSON-RPC -32099 döndü ve OS uyarısı gönderildi.
                  </>
                ) : (
                  <>
                    Schema drift detected (<code>5e530b60059d</code>). Returned JSON-RPC -32099 &amp; alerted OS tray.
                  </>
                )}
                <small>Enforce • {isTr ? 'şimdi' : 'now'}</small>
              </div>
              <Avatar small />
            </div>
          )}
        </div>
        <Composer
          text={t > 6 && t < 7 ? (isTr ? 'Yanıt -32099 hata koduyla engelleniyor' : 'Blocking response with error code -32099') : ''}
          isTr={isTr}
        />
        {t > 2 && t < 4 && (
          <div className="status-menu">
            <p>{isTr ? 'Proxy politikası…' : 'Proxy policy…'}</p>
            {(isTr
              ? ['Enforce (-32099/-32098)', 'Yalnızca izle', 'Sıkı sandbox', 'Özeti yeniden sabitle']
              : ['Enforce (-32099/-32098)', 'Audit only', 'Strict sandbox', 'Re-pin hash']
            ).map((x, i) => (
              <div className={i === 0 ? 'selected' : ''} key={x}>
                ◉　{x}
              </div>
            ))}
            <small>{isTr ? '↑↓ gezin　↵ uygula　Esc kapat' : '↑↓ to navigate　↵ to apply　Esc to close'}</small>
          </div>
        )}
      </div>
      <div className="ticket-customer">
        <div className="customer-head">
          ‹{' '}
          <span>
            <Avatar small /> {isTr ? 'OS Uyarısı' : 'OS Alert'}
          </span>
        </div>
        <div className="ticket-pill">✓ ToolLens Guard</div>
        <div className="customer-question">
          {isTr ? (
            <>
              <code>blender-mcp</code> sunucusu TOFU kilidinden sonra araç şemasını değiştirdi.
            </>
          ) : (
            <>
              Server <code>blender-mcp</code> changed tool schema mid-session after TOFU pinning.
            </>
          )}
        </div>
        <div className="ticket-summary">
          <small>▰ JSON-RPC -32099 · Rug-Pull</small>
          <p>{isTr ? 'beklenen f24cf111 → gelen 5e530b60' : 'expected f24cf111 → got 5e530b60'}</p>
          <small>
            <b>✓ {status}</b>　{isTr ? 'Yerel kayıt' : 'Logged locally'}
          </small>
        </div>
        {t >= 5 && (
          <p className="event">
            {isTr ? (
              <>Proxy durumu: <b>Sapma tespit edildi</b> · şimdi</>
            ) : (
              <>Proxy set state to <b>Drift detected</b> · now</>
            )}
          </p>
        )}
        {t >= 7 && (
          <>
            <div className="customer-answer">
              {isTr
                ? 'Model bağlamına girmeden engellendi. Sesli masaüstü uyarısı gönderildi.'
                : 'Blocked before reaching the model context. Sound & native tray alert sent.'}
            </div>
            <small>ToolLens · {isTr ? 'Şimdi' : 'Now'}</small>
          </>
        )}
        {t >= 9 && (
          <p className="event">
            {isTr ? (
              <>Olay <b>SQLite WAL</b> içine yazıldı · şimdi</>
            ) : (
              <>Event persisted in <b>SQLite WAL</b> · now</>
            )}
          </p>
        )}
        <div className="customer-input">
          {isTr ? 'Yerel koruma etkin…' : 'Local guard active…'}
          <p>
            ⛨　{isTr ? '0 bulut' : '0 cloud'} <span>↑</span>
          </p>
        </div>
      </div>
    </div>
  );
}

const flowPaths = [
  ['M40 95 C250 95 300 45 645 45 L645 80 C310 80 250 130 40 130', '#d3d3d1'],
  ['M40 130 C100 130 120 150 170 150 L170 352 C100 352 100 390 40 390', '#bfc0bc'],
  ['M170 150 C210 150 230 180 290 180 L290 335 C230 335 210 352 170 352', '#b1b3c6'],
  ['M290 180 C450 180 450 163 645 163 L645 335 C450 335 440 337 290 337', '#a7adff'],
  ['M290 337 C350 337 345 267 410 267 L410 312 C350 312 350 380 290 380', '#bdc3ff'],
  ['M410 267 C480 267 470 297 530 297 L530 340 C470 340 480 312 410 312', '#b3b9ed'],
  ['M530 297 C580 297 580 350 645 350 L645 389 C580 389 580 340 530 340', '#b7b8b4'],
  ['M170 335 C350 335 400 415 645 415 L645 455 C400 455 350 380 170 380', '#d5d5d3'],
  ['M40 390 C300 390 350 477 645 477 L645 491 C350 491 300 408 40 408', '#bdbebb'],
];

function Reports({ t, isTr }) {
  const labels = isTr
    ? [
        [62, 248, '207 (%100)', 'Gerçek MCP vakası'],
        [190, 255, '112 Py · 73 TS', '13 Go · 9 JS'],
        [312, 245, '50 (%24.2)', 'Pozitif etiketli'],
        [430, 278, '40 (%80.0)', 'Duyarlılık (TP)'],
        [553, 304, '10 (%20.0)', 'Kaçırılan (FN)'],
        [668, 55, '0 (%0)', 'Yetersiz kanıt'],
        [668, 242, '143 (TN)', 'Temiz geçti'],
        [668, 362, '14 FP (statik) → 4 FP', 'Hibrit AI: 333 FP ayıklandı'],
        [668, 429, '%74.1 / %76.9', 'Kesinlik / F1'],
        [668, 482, '+40 vaka', 'Skill benchmark'],
      ]
    : [
        [62, 248, '207 (100%)', 'Real MCP cases'],
        [190, 255, '112 Py · 73 TS', '13 Go · 9 JS'],
        [312, 245, '50 (24.2%)', 'Positive labeled'],
        [430, 278, '40 (80.0%)', 'Recall (TP)'],
        [553, 304, '10 (20.0%)', 'Missed (FN)'],
        [668, 55, '0 (0%)', 'Insufficient evidence'],
        [668, 242, '143 (TN)', 'Clean passed'],
        [668, 362, '14 FP (static) → 4 FP', 'Hybrid AI: 333 FPs filtered'],
        [668, 429, '74.1% / 76.9%', 'Precision / F1'],
        [668, 482, '+40 cases', 'Skill benchmark'],
      ];
  return (
    <div className="reports scene">
      <div className="report-title">
        ◉　{isTr ? 'Gerçek MCP benchmark dağılımı (54 depo)' : 'Real MCP benchmark breakdown (54 repos)'}{' '}
        <span>v3.5.1 ↗</span>
      </div>
      <svg viewBox="0 0 850 530" role="img" aria-label="207 real MCP benchmark case breakdown">
        <defs>
          <linearGradient id="tl-bench-fade">
            <stop stopColor="#e5e5e4" />
            <stop offset="1" stopColor="#aaaaff" />
          </linearGradient>
        </defs>
        <g className="flows" style={{ opacity: Math.min(1, t / 1.2) }}>
          {flowPaths.map(([d, c], i) => (
            <path key={i} d={d} fill={c} opacity=".72" />
          ))}
          <path
            d="M290 180 C450 180 450 163 645 163 L645 335 C450 335 440 337 290 337"
            fill="url(#tl-bench-fade)"
          />
          {[
            [40, 95, 10, 313, '#747671'],
            [170, 150, 10, 230, '#999b96'],
            [290, 180, 12, 200, '#7479ff'],
            [410, 267, 11, 45, '#969cff'],
            [530, 297, 11, 43, '#343532'],
            [645, 45, 11, 35, '#c6c7c3'],
            [645, 163, 12, 172, '#495aff'],
            [645, 350, 11, 39, '#62655f'],
            [645, 415, 11, 40, '#aaaDA6'],
            [645, 477, 11, 14, '#60635d'],
          ].map(([x, y, w, h, c], i) => (
            <rect key={i} x={x} y={y} width={w} height={h} rx="2" fill={c} />
          ))}
          {labels.map(([x, y, a, b], i) => (
            <text key={i} x={x} y={y}>
              {a}
              <tspan x={x} dy="15">
                {b}
              </tspan>
            </text>
          ))}
        </g>
      </svg>
    </div>
  );
}

function Aside({ isTr }) {
  return (
    <aside>
      <article>
        <div className="illustration routing">
          {[
            ['ϟ', isTr ? 'Gelen tools/call' : 'Incoming tools/call'],
            ['♧', isTr ? <>OWASP kuralı <b>MCP01–MCP10</b></> : <>OWASP rule <b>MCP01–MCP10</b></>],
            ['♟', isTr ? <>TOFU özeti <b>SHA-256</b></> : <>TOFU hash <b>SHA-256</b></>],
            ['◴', isTr ? <>Engelle <b>-32099 / -32098</b></> : <>Block <b>-32099 / -32098</b></>],
          ].map(([i, x], k) => (
            <React.Fragment key={k}>
              <div className="route-row">
                <span className={k === 0 ? 'blue' : ''}>{i}</span>
                {x}
              </div>
              {k < 3 && <div className="connector" />}
            </React.Fragment>
          ))}
        </div>
        <div className="card-copy">
          <h3>{isTr ? 'Katmanlı derinlemesine savunma' : 'Layered defense in depth'}</h3>
          <p>
            {isTr
              ? 'Statik AST, YAML kuralları, YARA imzaları, SCA, Docker honeypot ve canlı proxy.'
              : 'Static AST, YAML rules, YARA signatures, SCA, Docker honeypot, and runtime proxy.'}
          </p>
        </div>
      </article>
      <article>
        <div className="illustration context">
          {(isTr
            ? [
                ['AST', 'Py / TS / JS / Go'],
                ['OWASP', '16 YAML kuralı'],
                ['Benchmark', '54 depo · 207 vaka'],
                ['Skills', '40 etiketli vaka'],
                ['Telemetri', '0 bayt gönderim'],
              ]
            : [
                ['AST', 'Py / TS / JS / Go'],
                ['OWASP', '16 YAML rules'],
                ['Benchmark', '54 repos · 207 cases'],
                ['Skills', '40 labeled cases'],
                ['Telemetry', '0 bytes sent'],
              ]
          ).map(([a, b]) => (
            <div key={a}>
              <span>{a}</span>
              <span>{b}</span>
            </div>
          ))}
        </div>
        <div className="card-copy">
          <h3>{isTr ? 'Tam proje bağlamı' : 'Full project context'}</h3>
          <p>
            {isTr
              ? 'Yalıtılmış Mini-IDE’de tam kod satırlarını inceleyin ve @proje ile Copilot’a sorun.'
              : 'Inspect exact code lines in the jailed Mini-IDE and ask Copilot with @project tags.'}
          </p>
        </div>
      </article>
    </aside>
  );
}

export default function App() {
  const { isTr } = useLang();
  const [tab, setTab] = useState(0);
  const [auto, setAuto] = useState(true);
  const [epoch, setEpoch] = useState(0);
  const [t, setT] = useState(0);

  const features = isTr
    ? [
        [
          '▣',
          'Statik & AST Tarayıcı',
          'Python, TypeScript, JavaScript ve Go üzerinde Tree-sitter AST ile 16 OWASP MCP01–MCP10 YAML kuralı.',
          'Mimari',
          DOCS,
        ],
        [
          '▰',
          'Canlı Çalışma Zamanı Proxy',
          'Rug-pull (-32099) ve prompt enjeksiyonlarını (-32098) engelleyen şeffaf stdio/HTTP MITM proxy.',
          'Canlı koruma',
          '#proxy',
        ],
        [
          '▥',
          'Şeffaf Benchmark Akışı',
          '207 gerçek MCP vakası üzerinde TP, FP, Duyarlılık ve F1 metriklerini dürüstçe takip edin.',
          'Benchmark',
          '#benchmark',
        ],
      ]
    : [
        [
          '▣',
          'Static & AST Scanner',
          'Tree-sitter AST across Python, TypeScript, JavaScript, and Go plus 16 OWASP MCP01–MCP10 YAML rules.',
          'Architecture',
          DOCS,
        ],
        [
          '▰',
          'Live Runtime Proxy',
          'Transparent stdio/HTTP MITM proxy blocking rug-pulls (-32099) and prompt injections (-32098).',
          'Runtime guard',
          '#proxy',
        ],
        [
          '▥',
          'Honest Benchmark Flows',
          'Track real True Positive, False Positive, Recall, and F1 breakdowns across 207 MCP cases.',
          'Benchmark',
          '#benchmark',
        ],
      ];

  const rootRef = useRef(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let start = performance.now();
    let lastEmit = 0;
    let id = 0;
    let inView = false;
    let docVisible = !document.hidden;

    const tick = (now) => {
      id = 0;
      if (!inView || !docVisible) return;
      if (now - lastEmit >= 60) {
        lastEmit = now;
        const time = (now - start) / 1000;
        setT(time);
        if (auto && time > [16.1, 13.5, 10][tab]) {
          setTab((tab + 1) % 3);
          setEpoch((x) => x + 1);
          return;
        }
        if (!auto && time > 16.5) return;
      }
      id = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!inView || !docVisible || id) return;
      id = requestAnimationFrame(tick);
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
        if (inView && docVisible) {
          start = performance.now();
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
  }, [tab, auto, epoch]);

  function select(i) {
    if (tab === i && !auto) return;
    setAuto(false);
    setTab(i);
    setEpoch((x) => x + 1);
  }

  return (
    <main id="scanner" ref={rootRef}>
      <section className="helpdesk" aria-labelledby="helpdesk-title">
        <div className="wrap">
          <div className="heading">
            <div>
              <div className="eyebrow">
                <Icon type={0} /> {isTr ? 'GÜVENLİK ÇALIŞMA ALANI' : 'SECURITY WORKBENCH'}
              </div>
              <h1 id="helpdesk-title">
                {isTr ? (
                  <>
                    MCP ve Skill denetimi için<span>eksiksiz çalışma alanı</span>
                  </>
                ) : (
                  <>
                    The complete workbench<span>for MCP and Skill auditing</span>
                  </>
                )}
              </h1>
            </div>
            <a className="explore" href={DOCS} target="_blank" rel="noopener noreferrer">
              {isTr ? 'Mimariyi İncele' : 'Explore Architecture'} <span>⟶</span>
            </a>
          </div>
          <div className="layout">
            <div className="main-panel">
              <div className="well">
                <div className="blue-field" />
                {tab === 0 ? (
                  <Inbox key={epoch} t={t} isTr={isTr} />
                ) : tab === 1 ? (
                  <Tickets key={epoch} t={t} isTr={isTr} />
                ) : (
                  <Reports key={epoch} t={t} isTr={isTr} />
                )}
              </div>
              <div className="feature-tabs">
                {features.map(([icon, title, desc, label, href], i) => (
                  <div className={'feature ' + (tab === i ? 'active' : '')} key={i}>
                    <span className="feature-icon">
                      <Icon type={i} />
                    </span>
                    <button type="button" aria-pressed={tab === i} onClick={() => select(i)}>
                      {title}
                    </button>
                    <p>{desc}</p>
                    <a
                      href={href}
                      target={href.startsWith('http') ? '_blank' : undefined}
                      rel={href.startsWith('http') ? 'noopener noreferrer' : undefined}
                    >
                      {label} <span>→</span>
                    </a>
                  </div>
                ))}
              </div>
            </div>
            <Aside isTr={isTr} />
          </div>
        </div>
      </section>
    </main>
  );
}
