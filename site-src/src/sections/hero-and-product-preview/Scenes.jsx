import { useEffect, useState } from 'react';
import icons from './icons.json';

export function Icon({ name = 'desk', size = 16, ...props }) {
  const id = { logo: '0', desk: '1', book: '2', flow: '7', sidebar: 'r' }[name];
  if (id) {
    return (
      <svg
        viewBox={name === 'logo' ? '0 0 22 22' : '0 0 24 24'}
        width={size}
        height={size}
        fill="currentColor"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: icons[id] }}
        {...props}
      />
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      {name === 'fibi' ? (
        <>
          <path
            d="M12 2.5 20 6v6.2c0 4.9-3.4 8.3-8 9.8-4.6-1.5-8-4.9-8-9.8V6l8-3.5Z"
            fill="currentColor"
          />
          <path
            d="M8.8 12.2 11 14.4 15.5 9.6"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : name === 'search' ? (
        <>
          <circle cx="10" cy="10" r="6" stroke="currentColor" strokeWidth="1.6" />
          <path d="m15 15 5 5" stroke="currentColor" strokeWidth="1.6" />
        </>
      ) : name === 'chevron' ? (
        <path d="m8 10 4 4 4-4" stroke="currentColor" strokeWidth="1.5" />
      ) : (
        <>
          <rect x="5" y="5" width="14" height="14" rx="4" stroke="currentColor" />
          <path d="M9 12h6m-3-3v6" stroke="currentColor" />
        </>
      )}
    </svg>
  );
}

export function useTime(replay, duration = 30000) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const start = performance.now();
    setT(0);
    const id = setInterval(() => setT((performance.now() - start) % duration), 60);
    return () => clearInterval(id);
  }, [replay, duration]);
  return t;
}

const targets = [
  'mcp-for-blender',
  'github-mcp-server',
  'filesystem-mcp',
  'postgres-readonly',
  'brave-search-mcp',
];
const ruleTags = ['MCP05', 'MCP03', 'MCP01', 'MCP04', 'MCP07'];
const previews = [
  'AST finding: subprocess shell=True in server.py',
  'Rug-Pull TOFU pin changed: f24cf1 → 5e530b',
  'Bulk process.env copy flagged for review',
  'Unpinned npx runner in SKILL.md',
  'Outbound fetch to unvalidated URL',
];

function Orb({ i = 0, small = false }) {
  return <span className={'avatar avatar-' + i + (small ? ' small' : '')} />;
}

function Bubble({ children, right = false, note = false, meta = true }) {
  return (
    <div className={'message ' + (right ? 'right ' : '') + (note ? 'note' : '')}>
      <Orb small />
      <div className="message-bubble">
        {children}
        {meta && <small>{right ? 'ToolLens · now' : 'now'}</small>}
      </div>
    </div>
  );
}

const triageReply =
  'Verified in Mini-IDE: cleanMcpEnv is passed only to a 5s local smoke test with no network sink. Safe to keep with an explicit allowlist.';

export function Desk({ time }) {
  const t = Math.min(time, 26330);
  const starter = t < 4290;
  const initialList = t < 3120;
  const listNames = initialList
    ? [
        'install.mjs',
        'server.py',
        'hooks.json',
        'SKILL.md',
        'index.ts',
        'proxy.go',
        'mcp_config.json',
        'audit.py',
      ]
    : targets;
  const listTags = initialList
    ? ['Plugin', 'AST', 'Hook', 'Skill', 'TS', 'Go', 'Config', 'CLI']
    : ruleTags;
  const listPreviews = initialList
    ? [
        'process.env copied for local smoke test',
        'Tree-sitter AST: 0 critical sinks',
        'PreToolUse command hook inspected',
        'SHA-256 unchanged · cached Safe',
        'Zod schema validated on 4 tools',
        'Read-only SQL query builder',
        'Wrapped via ToolLens stdio proxy',
        'SARIF 2.1.0 report exported',
      ]
    : previews;
  const note = t > 11200 && t < 14600;
  const copilot = t > 15100 && t < 20500;
  const typing =
    t > 12900 && t < 14300
      ? '@blender-mcp pin version in mcp_config.json'.slice(0, Math.floor((t - 12900) / 22))
      : t > 18500 && t < 20300
      ? triageReply
      : '';

  return (
    <div className="desk scene-art" aria-hidden="true">
      <div className="desk-list card">
        <div className="list-head">
          <span className="circle">
            <Icon name="sidebar" />
          </span>
          <span>
            {t < 1560 ? 'All scans' : t < 3120 ? 'Local skills' : 'OWASP findings'}{' '}
            <em>({t < 1560 ? 207 : t < 3120 ? 40 : 16})</em>
          </span>
          <span className="mini-pill">Local</span>
          <span className="mini-pill">AST</span>
        </div>
        {listNames.map((n, i) => (
          <div className={'contact ' + (i === 0 ? 'selected' : '')} key={n}>
            <Orb i={initialList ? [2, 0, 3, 4, 3, 4, 3, 2][i] : i} />
            <div className="contact-text">
              <div>
                {n}{' '}
                <span className={'company co-' + i}>
                  <b>{['◆', '◈', '▣', '◎', '⬡'][i % 5]}</b> {listTags[i]}
                </span>
              </div>
              <p>
                {i === 0 && t > 21400
                  ? 'Triaged: allowlist env vars recommended'
                  : listPreviews[i]}
              </p>
            </div>
            <span className="contact-time">
              {i === 0 ? (
                <>
                  <mark>AST</mark> 0.4s
                </>
              ) : (
                ['', 'High', 'Low', 'Med', 'Safe'][i % 5]
              )}
            </span>
          </div>
        ))}
        {t > 1560 && t < 4550 && (
          <div className="view-note">
            {t < 3120 ? 'SHA-256 cached · incremental scan' : 'OWASP MCP01–MCP10 · 16 rules'}
          </div>
        )}
      </div>
      <div className="desk-thread card">
        <div className="thread-head">
          <Orb i={starter ? 2 : 0} />
          <span>{starter ? 'install.mjs' : 'mcp-for-blender'}</span>
          <div className="thread-tools">
            <span className="circle">···</span>
            <span className="circle">⇄</span>
            <span className="black-pill">● Protected</span>
          </div>
        </div>
        <div className={'thread-messages ' + (t > 21400 ? 'scroll-messages' : '')}>
          {starter ? (
            <>
              <Bubble>Why did MCP01-BULK-ENV-EXFIL trigger on install.mjs:1223?</Bubble>
              <Bubble right>
                AST detected <code>{'{ ...process.env }'}</code>. Context check shows it stays inside a local
                5s smoke test with zero network calls.
              </Bubble>
              <Bubble>Mark as reviewed and export SARIF report.</Bubble>
            </>
          ) : (
            <>
              <Bubble>Scan https://github.com/ahujasid/mcp-for-blender with AST + YARA.</Bubble>
              {t > 5500 && t < 7150 && (
                <Bubble right meta={false}>
                  Analyzing Python/TS AST<span className="dots">...</span>
                </Bubble>
              )}
              {t > 7150 && (
                <Bubble right>
                  Found 16 OWASP rule checks completed across 7 files. <code>execute_blender_code</code> flagged
                  for dynamic execution review (MCP05).
                  <div className="sources">
                    Evidence
                    <p>
                      server.py · Tree-sitter AST <span>↗</span>
                    </p>
                  </div>
                </Bubble>
              )}
              {t > 8450 && <Bubble>Wrap it with the local stdio guard proxy.</Bubble>}
              {t > 9750 && (
                <p className="thread-event">now　ToolLens pinned SHA-256 TOFU contract f24cf111</p>
              )}
              {t > 14300 && (
                <Bubble right note>
                  @blender-mcp pin version in mcp_config.json
                </Bubble>
              )}
              {t > 20300 && <Bubble right>{triageReply}</Bubble>}
            </>
          )}
        </div>
        <div className={'composer ' + (note ? 'composer-note' : '')}>
          <div>☷ {note ? 'Policy Note' : 'Copilot'}⌄</div>
          <div className="draft">
            {typing || <span>Use @project or /skill for context</span>}
          </div>
          <div className="composer-tools">
            <span>AST　YARA　SCA　SARIF　···</span>
            <span className={'send ' + (typing ? 'ready' : '')}>
              {note ? 'Save rule' : 'Ask'}
            </span>
          </div>
          {t > 11900 && t < 12900 && (
            <div className="mention">
              <Orb i={2} small /> @blender-mcp <small>local project</small>
            </div>
          )}
        </div>
      </div>
      <div className="desk-details card">
        <div className="details-tabs">
          <span className={!copilot ? 'active' : ''}>Findings</span>
          <span className={copilot ? 'active' : ''}>Copilot</span>
          <Icon name="sidebar" size={14} />
        </div>
        {copilot ? (
          <div className="copilot">
            <p className="cop-question">Is this env copy a real exfiltration risk?</p>
            {t < 17300 ? (
              <p className="thinking">✦ Inspecting Mini-IDE lines 1218–1242...</p>
            ) : (
              <>
                <p>
                  No outbound socket or fetch sink reads <code>cleanMcpEnv</code>. Restricting inherited keys
                  is still good defense-in-depth.
                </p>
                <div className="cop-answer">
                  {triageReply}
                  <div className="mini-pill">
                    {t > 18500 ? '✓ Added to report' : '↙ Save note'}
                  </div>
                </div>
                <small>Evidence</small>
                <p>▣ install.mjs:1223 (AST)</p>
                <p>◷ MCP01-BULK-ENV-EXFIL</p>
              </>
            )}
          </div>
        ) : (
          <>
            <div className="detail-group">
              <div>
                <span>Engine</span>
                <span>
                  <Orb i={2} small /> Local AST
                </span>
              </div>
              {!starter && (
                <>
                  <div>
                    <span>Client</span>
                    <span>↗ Cursor / Codex</span>
                  </div>
                  <div>
                    <span>Telemetry</span>
                    <mark>0 bytes</mark>
                  </div>
                </>
              )}
            </div>
            <div className="detail-group">
              <h4>▣ Target summary <span>⌃</span></h4>
              <div>
                <span>Target</span>
                <span>{starter ? 'install.mjs' : 'mcp-for-blender'}</span>
              </div>
              <div>
                <span>Category</span>
                <span>{starter ? 'Local Plugin' : 'GitHub MCP'}</span>
              </div>
            </div>
            <div className="detail-group">
              <h4>▥ Scan layers <span>⌃</span></h4>
              <div>
                <span>AST</span>
                <span>Py / TS / JS / Go</span>
              </div>
              <div>
                <span>OWASP</span>
                <span>16 YAML rules</span>
              </div>
              <div>
                <span>SCA</span>
                <span>OSV.dev offline</span>
              </div>
              <div>
                <span>Export</span>
                <span>SARIF / JSON / HTML</span>
              </div>
            </div>
            {t > 21400 && (
              <div className="detail-group requests">
                <h4>▧ Remediation <span>⌃</span></h4>
                <small>Suggested</small>
                <p>
                  {t > 23400
                    ? 'Pin runner version & allowlist env vars'
                    : 'AI Copilot reviewing code sink...'}
                </p>
                {t > 24500 ? (
                  <div className="mini-pill">✓ Exported to SARIF 2.1.0</div>
                ) : (
                  <div className="shimmer" />
                )}
              </div>
            )}
          </>
        )}
      </div>
      {t > 11000 && t < 11800 && (
        <div className="reply-menu">
          <p>☷ Copilot</p>
          <p className="chosen">▧ Policy Note</p>
        </div>
      )}
    </div>
  );
}

function Log({ title, children }) {
  return (
    <div className="agent-log">
      <small>{title}</small>
      {children}
    </div>
  );
}

function LogRow({ title, children, active }) {
  return (
    <div className={active ? 'log-row active' : 'log-row'}>
      <span>● {title}</span>
      <p>{children}</p>
    </div>
  );
}

export function Agent({ time }) {
  const t = Math.min(time, 27194);
  const first = 'tools/list -> blender-mcp';
  const draft =
    t < 1900
      ? first.slice(0, Math.max(0, (t - 250) / 33))
      : t > 7650 && t < 9000
      ? 'tools/call -> read_scene'.slice(0, (t - 7650) / 60)
      : t > 14900 && t < 16900
      ? 'tools/call -> dump_env (injected)'.slice(0, (t - 14900) / 31)
      : '';

  return (
    <div className="agent scene-art" aria-hidden="true">
      <Log title="INTERCEPTED">
        {t > 2300 && (
          <LogRow title="tofu_pin_contract" active={t < 5100}>
            SHA-256: f24cf111fea0 pinned
            <br />
            blender-mcp · stdio proxy
          </LogRow>
        )}
        {t > 5100 && (
          <LogRow title="tools_list_drift" active={t < 12000}>
            Expected f24cf111fea0 · Got 5e530b60059d · Blocked (-32099)
          </LogRow>
        )}
        {t > 12000 && (
          <LogRow title="unicode_stego_guard" active={t < 18800}>
            Zero-width hidden instruction stripped (-32098)
          </LogRow>
        )}
      </Log>
      <div className="agent-phone">
        <header>
          <span>‹</span>
          <b>
            <Icon name="fibi" size={20} /> Runtime Proxy
          </b>
          <span>···</span>
        </header>
        <div
          className={'agent-messages ' + (t > 16900 ? 'agent-scrolled' : '')}
          style={{ transform: t > 16900 ? 'translateY(0)' : '' }}
        >
          {t > 1900 && <div className="customer-msg">tools/list → blender-mcp</div>}
          {t > 2250 && t < 5800 && (
            <div className="agent-thinking">
              ✦ {t < 3300 ? 'Checking TOFU hash…' : 'Pinning f24cf111fea0…'}
            </div>
          )}
          {t > 5800 && (
            <div className="agent-bubble">
              Contract hash changed mid-session. ToolLens blocked the response with JSON-RPC error
              -32099.
            </div>
          )}
          {t > 7300 && (
            <div className="agent-bubble">
              Desktop notification dispatched.<small>Enforce mode · Now</small>
            </div>
          )}
          {t > 9000 && <div className="customer-msg">tools/call → read_scene</div>}
          {t > 9300 && t < 12400 && (
            <div className="agent-thinking">✦ Scanning response payload…</div>
          )}
          {t > 12400 && (
            <div className="agent-bubble">
              Clean payload allowed. Forwarded to client in 1.8ms.<small>Proxy · Now</small>
            </div>
          )}
          {t > 16900 && <div className="customer-msg">tools/call → hidden prompt injection</div>}
          {t > 17200 && t < 19400 && (
            <div className="agent-thinking">✦ Unicode / DLP check triggered…</div>
          )}
          {t > 19400 && (
            <div className="agent-bubble">
              Blocked MCP03-UNICODE-STEGO (-32098). Secret token never reached the LLM.
              <small>Enforce mode · Now</small>
            </div>
          )}
          {t > 20700 && t < 22400 && <div className="agent-event">◷ Audit event logged locally</div>}
          {t > 22400 && (
            <div className="agent-event">
              <Orb i={2} small /> SQLite WAL guard feed updated
            </div>
          )}
        </div>
        <div className={'agent-compose ' + (draft ? 'has-draft' : '')}>
          {draft || <span>Enforce mode active…</span>}
          <b>↑</b>
        </div>
      </div>
      <Log title="ENFORCED">
        {t > 3300 && (
          <LogRow title="jsonrpc_-32099" active={t < 4600}>
            Rug-Pull contract drift blocked
          </LogRow>
        )}
        {t > 5800 && (
          <LogRow title="os_tray_alert" active={t < 9900}>
            Native toast + sound sent
          </LogRow>
        )}
        {t > 9900 && (
          <LogRow title="jsonrpc_-32098" active={t < 11200}>
            Hidden instruction blocked
          </LogRow>
        )}
        {t > 12400 && (
          <LogRow title="dlp_secret_filter" active={t < 18200}>
            API keys &amp; tokens blocked
          </LogRow>
        )}
        {t > 18200 && (
          <LogRow title="audit_log_wal" active>
            Recorded locally · 0 cloud uploads
          </LogRow>
        )}
      </Log>
    </div>
  );
}

function WorkflowNode({ className = '', label, children, style }) {
  return (
    <div className={'workflow-node ' + className} style={style}>
      <div className="node-label">{label}</div>
      <div className="node-body">{children}</div>
    </div>
  );
}

export function Workflows({ time }) {
  const t = Math.min(time, 14800);
  const zoom = t > 9500;
  const menu =
    t > 3000 && t < 3850
      ? 'action'
      : t > 4550 && t < 5050
      ? 'sla'
      : t > 5150 && t < 6000
      ? 'assign'
      : t > 6500 && t < 7050
      ? 'type'
      : t > 7550 && t < 8100
      ? 'team'
      : t > 8600 && t < 9150
      ? 'fibi'
      : null;

  return (
    <div className="workflow scene-art" aria-hidden="true">
      <header>
        <span>
          Skills &amp; Hooks　›　<b>Incremental Audit</b>
        </span>
        <div>
          <i />
          <i />
          <i className="on" />
        </div>
      </header>
      <div className={'workflow-map ' + (zoom ? 'map-finished' : '')}>
        <svg className="connectors" viewBox="0 0 1920 1150">
          <path d="M324 145 C360 145 350 50 390 50" />
          {t > 3850 && <path d="M650 180 C690 180 685 50 716 50" />}
          {t > 9150 && <path d="M650 216 C690 216 680 320 716 320" />}
          {zoom && (
            <>
              <path d="M650 250 C690 250 675 600 716 600" />
              <path d="M978 420 C1010 420 1010 300 1050 300" />
              <path d="M978 665 C1010 665 1010 610 1050 610" />
              <path d="M978 705 C1020 705 1000 770 1050 770" />
              <path d="M1312 410 C1340 410 1340 270 1375 270" />
            </>
          )}
        </svg>
        <WorkflowNode label="ϟ Discovery" className="trigger">
          <b>Scan local agent folders</b>
          <p>Detects skills, plugins, hooks.json, and rule files across 7 clients</p>
          <small>Sources</small>
          <div className="node-pill">▣ Antigravity　⌘ Claude　✦ Codex</div>
          <small>Cache</small>
          <div className="node-pill">SHA-256 unchanged → skip</div>
        </WorkflowNode>
        <WorkflowNode label="Change detection" className="branches">
          <div className="add-step">＋ Add rule</div>
          <p>File status</p>
          <div>⚐ Compare SHA-256 hash</div>
          <div className="branch-lines">
            <div className="node-pill">⑆　Unchanged　 ▸</div>
            <div className="node-pill">⑆　Modified　　 ▸</div>
            {zoom ? (
              <div className="node-pill">⑆　New file　　 ▸</div>
            ) : (
              <div className="node-pill">＋ Check cache</div>
            )}
            <span>else</span>
          </div>
          <i className="add-point">+</i>
        </WorkflowNode>
        {t > 900 && t < 2400 && (
          <div className="branch-popover">
            <small>
              ☰　<b>ALL</b> rules checked locally
            </small>
            <p>
              <span>Target ·</span> Type <span>is</span> SKILL.md / hooks.json
            </p>
            <p>
              <span>Cache ·</span> SHA-256 <span>changed</span> since last run
            </p>
          </div>
        )}
        {t > 3850 && (
          <WorkflowNode label="Static + AST" className="action sla-node">
            <div>◷ OWASP Rules</div>
            <p>Rule pack</p>
            <div className="node-pill">
              {t > 5050 ? 'MCP01–MCP10　⌄' : 'Loading pack…　⌄'}
            </div>
            {t > 5050 && <small>16 YAML rules + YARA</small>}
            {t > 6000 && (
              <div className="assign-step">
                <div>♟ Verify</div>
                <p>AI Batch Triage</p>
                <div className="node-pill">{t > 7050 ? 'Batch of 5' : 'Queue'}　⌄</div>
                <div className="node-pill">
                  {t > 8100 ? 'False-positive check' : 'Select check…'}　⌄
                </div>
              </div>
            )}
            <div className="add-step">＋ Export</div>
          </WorkflowNode>
        )}
        {t > 9150 && (
          <WorkflowNode label="AI Review" className="action free-node">
            <div className="add-step">＋ Save</div>
            <small>Batch triage</small>
            <div className="fibi-takes">
              <Icon name="fibi" size={28} />
              <b>AI checks real context</b>
              <p>Distinguishes local smoke tests from real exfiltration sinks.</p>
            </div>
            <div className="node-pill">Plain-language verdict　↗</div>
          </WorkflowNode>
        )}
        {zoom && (
          <>
            <WorkflowNode label="Export Report" className="action pro-node">
              <div className="add-step">＋ Download</div>
              <p>Supported formats</p>
              <div className="reply-buttons">
                <div>SARIF 2.1.0　 ›</div>
                <div>JSON / CSV　 ›</div>
                <div>HTML / MD　 ›</div>
                <span>＋ Copy path</span>
              </div>
            </WorkflowNode>
            {[
              ['Cache', 'Unchanged: 630 skipped', 1050, 270],
              ['Verdict', 'Safe · 565 items', 1050, 588],
              ['Verdict', 'Attention · 20 items', 1050, 748],
              ['Verdict', 'Critical · inspect code', 1050, 908],
              ['Mini-IDE', 'Open exact line in app', 1375, 244],
              ['Copilot', 'Ask with @project /skill', 1375, 540],
            ].map(([label, txt, left, top]) => (
              <WorkflowNode
                key={txt}
                label={label}
                className="action final-node"
                style={{ left, top }}
              >
                <div>{txt}</div>
                <p>Persisted locally</p>
              </WorkflowNode>
            ))}
          </>
        )}
        {menu && (
          <div className={'workflow-picker picker-' + menu}>
            <div className="picker-search">
              ⌕　{menu === 'assign' ? 'batch' : menu === 'team' ? 'Filter checks…' : 'Search…'}
            </div>
            {(menu === 'sla'
              ? ['OWASP MCP01–MCP10', 'YARA Signatures', 'OSV.dev SCA']
              : menu === 'type'
              ? ['Batch of 5', 'Single-item retry']
              : menu === 'team'
              ? ['False-positive check', 'Env exfil check', 'Prompt injection']
              : menu === 'fibi'
              ? ['AI batch review', 'Skip cached', 'Export SARIF']
              : menu === 'assign'
              ? ['AST Analysis', 'AI Batch Triage', 'Save verdict']
              : ['Skip cached', 'OWASP Rules', 'AI Batch Triage', 'Export JSON', 'Notify user']
            ).map((v, i) => (
              <div
                className={
                  (menu === 'action' && i === 1) ||
                  (menu === 'assign' && i === 1) ||
                  (i === 0 && menu !== 'action' && menu !== 'assign')
                    ? 'picker-selected'
                    : ''
                }
                key={v}
              >
                ◈　{v}
              </div>
            ))}
          </div>
        )}
        {t > 150 && t < 9800 && (
          <span
            className="demo-cursor"
            style={{
              left:
                t < 2500 ? 480 : t < 3850 ? 730 : t < 6000 ? 840 : t < 8100 ? 890 : 640,
              top:
                t < 2500 ? 177 : t < 3850 ? 210 : t < 6000 ? 245 : t < 8100 ? 300 : 210,
            }}
          >
            <Cursor />
          </span>
        )}
      </div>
    </div>
  );
}

const hcGroups = [
  ['›_', 'Interactive CLI TUI', 'Rotating dot-matrix terminal workbench with slash commands.', 'toollens tui'],
  ['◈', 'Static & AST Scan', 'Scan GitHub repos, local folders, or remote HTTP/SSE endpoints.', 'toollens scan .'],
  ['▣', 'Runtime Proxy', 'Wrap 7 local AI clients with TOFU contract pinning and DLP.', 'toollens proxy wrap'],
  ['✦', 'Export & CI Gate', 'Emit SARIF 2.1.0, JSON, Markdown, or HTML reports anywhere.', '--format sarif'],
];
const answer =
  'Run toollens scan . --format sarif for CI gates, or toollens tui for the rotating dot-matrix terminal UI.';

export function HelpCenter({ time }) {
  const t = Math.min(time, 14100);
  const search = t > 1340 && t < 9390;
  const ai = t > 4640;
  const query = 'toollens scan . --format sarif'.slice(0, Math.max(0, (t - 1700) / 43));

  return (
    <div className="helpcenter scene-art" aria-hidden="true">
      <div className={search ? 'hc-page blurred' : 'hc-page'}>
        <header>
          <span className="acme-logo">◈</span>
          <b>ToolLens</b>
          <span className="hc-divider" />
          <span>Overview</span>
          <span>Live Guard</span>
          <span>Skills</span>
          <b className="hc-nav-active">Terminal</b>
          <span className="hc-nav-right">
            <Icon name="search" size={14} />　v3.3.4　　MIT <b>CLI</b>
          </span>
        </header>
        <div className="hc-subnav">
          <b>◧ Commands</b>
          <span>⌘ Mini-IDE</span>
        </div>
        <aside>
          {hcGroups.map((g, i) => (
            <div key={g[1]}>
              <h4>
                {g[0]}　{g[1]}
              </h4>
              {[
                ['toollens tui', 'toollens doctor', 'toollens ai'],
                ['toollens scan .', 'toollens scan <url>', 'AST + YARA'],
                ['proxy wrap --all', 'proxy status　 ›', 'Audit log'],
                ['SARIF 2.1.0', 'JSON / CSV', 'HTML / MD'],
              ][i].map((s) => (
                <p key={s}>{s}</p>
              ))}
            </div>
          ))}
        </aside>
        <div className="hc-content">
          <h2>Built for terminal &amp; desktop</h2>
          <p>Run every analyzer from the sidebar Terminal, Codex-style TUI, or CI pipeline.</p>
          <div className="hc-search">
            <Icon name="search" /> toollens doctor... <span>✦ Run</span>
          </div>
          <div className="hc-grid">
            {hcGroups.map((g) => (
              <div key={g[1]}>
                <b>
                  {g[0]}　{g[1]}
                </b>
                <p>{g[2]}</p>
                <small>{g[3]}</small>
              </div>
            ))}
          </div>
        </div>
      </div>
      {search && (
        <div className="hc-search-shade">
          <div className="hc-search-dialog">
            <div className="hc-dialog-input">
              <Icon name="search" size={14} />
              {ai ? <span>Command palette…</span> : query || <span>Command palette…</span>}
              <i />
            </div>
            {ai ? (
              <div className="hc-ai">
                <h3>
                  <span className={t < 7800 ? 'spin' : ''}>✦</span> toollens scan . --format sarif
                </h3>
                <small>{t < 7800 ? 'Scanning AST + 16 OWASP rules…' : 'Report generated locally'}</small>
                <p>{answer.slice(0, Math.max(0, (t - 5900) / 13))}</p>
                {t > 6800 && (
                  <p>
                    Inspect exact lines in the jailed <b>Mini-IDE</b> or pass <code>@project</code>{' '}
                    into the <u>AI Copilot</u> drawer.
                  </p>
                )}
                {t > 7800 && (
                  <div className="hc-ai-sources">
                    <small>Outputs</small>
                    <div>
                      ▣ results.sarif <span>SARIF 2.1.0</span>
                    </div>
                    <div>
                      <mark>OK</mark> 0 cloud uploads
                    </div>
                  </div>
                )}
                <footer>‹ Back to commands</footer>
              </div>
            ) : (
              <div className="hc-results">
                <div className="hc-result ask">
                  ✦　Launch interactive TUI <span>toollens tui</span>
                </div>
                <small>Commands　{query.length > 10 ? '2' : ''}</small>
                <div className="hc-result">
                  ▣　
                  <span className="result-blue">
                    toollens scan .<small>AST + OWASP MCP01–MCP10</small>
                  </span>
                </div>
                <div className="hc-result">
                  ▣　
                  <span className="result-blue">
                    toollens doctor<small>Check Docker, AI CLIs &amp; clients</small>
                  </span>
                </div>
                <small>Proxy　1</small>
                <div className="hc-result">
                  <mark>CLI</mark>　
                  <span>
                    toollens proxy wrap<small>7 local clients supported</small>
                  </span>
                </div>
                <small>Export　1</small>
                <div className="hc-result">▧　Export SARIF 2.1.0 / JSON / HTML</div>
                <footer>
                  ↵ run　　tab autocomplete <span>esc</span>
                </footer>
              </div>
            )}
          </div>
        </div>
      )}
      {!search && t > 9390 && (
        <div className="hc-article">
          <small>Terminal　›　CLI TUI</small>
          <h2>toollens scan . --format sarif</h2>
          <p>Runs locally with bundled PyInstaller sidecar — no Python setup required.</p>
          <h3>Outputs</h3>
          <p>Writes SARIF 2.1.0, JSON, Markdown, or HTML reports for review and CI.</p>
          <div className="article-code">toollens tui · rotating dot-matrix CLI</div>
        </div>
      )}
      {t > 250 && (
        <span
          className="hc-demo-cursor"
          style={{
            left:
              t < 1000 ? 505 : t < 3900 ? 690 : t < 4900 ? 365 : t < 8200 ? 880 : t < 9390 ? 390 : 975,
            top:
              t < 1000 ? 300 : t < 3900 ? 250 : t < 4900 ? 110 : t < 8200 ? 470 : t < 9390 ? 310 : 420,
          }}
        >
          <Cursor />
        </span>
      )}
    </div>
  );
}

function Cursor() {
  return (
    <svg viewBox="0 0 24 28" width="18" height="21">
      <path
        d="M3 2v21l5.5-6 4.6 9 4-2-4.7-9H21Z"
        fill="#111"
        stroke="white"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}
