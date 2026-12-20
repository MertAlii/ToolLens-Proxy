import React from 'react';
import Silk from './Silk.jsx';
import './style.css';

const THESIS =
  'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf';
const DOCS = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/architecture.md';

function Arrow() {
  return (
    <svg
      className="arrow"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 12H4M15 17s5-3.682 5-5-5-5-5-5" />
    </svg>
  );
}

function CaseBadge({ code, title }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <span
        style={{
          display: 'inline-grid',
          placeItems: 'center',
          padding: '3px 9px',
          borderRadius: 999,
          background: '#111111',
          color: '#ffffff',
          fontFamily: 'GeistMono, monospace',
          fontSize: 11,
          letterSpacing: '0.04em',
        }}
      >
        {code}
      </span>
      <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.02em', color: '#222220' }}>
        {title}
      </span>
    </div>
  );
}

function Byline({ code, title, sub, href, linkLabel }) {
  return (
    <figcaption className="byline">
      <span
        style={{
          width: 40,
          height: 40,
          borderRadius: '50%',
          background: '#f2f2ef',
          display: 'grid',
          placeItems: 'center',
          fontFamily: 'GeistMono, monospace',
          fontSize: 12,
          fontWeight: 600,
          color: '#111111',
          flex: 'none',
        }}
        aria-hidden="true"
      >
        {code}
      </span>
      <span className="who">
        <b>{title}</b>
        <span>{sub}</span>
      </span>
      {href && (
        <a className="story" href={href} target="_blank" rel="noopener noreferrer">
          {linkLabel}
          <Arrow />
        </a>
      )}
    </figcaption>
  );
}

function MiniCardLabel({ title, sub, light = false }) {
  return (
    <div style={{ textAlign: 'center', color: light ? '#ffffff' : '#222220' }}>
      <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.02em' }}>{title}</div>
      <div
        style={{
          fontSize: 12,
          marginTop: 4,
          fontFamily: 'GeistMono, monospace',
          opacity: light ? 0.85 : 0.6,
        }}
      >
        {sub}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <main>
      <section className="customer-stories" aria-labelledby="stories-title">
        <div className="wrap">
          <div className="section-head">
            <h2 id="stories-title">Real security scenarios, audited locally.</h2>
            <a className="discover" href={THESIS} target="_blank" rel="noopener noreferrer">
              Read Thesis PDF
              <Arrow />
            </a>
          </div>
          <div className="story-grid">
            <figure className="quote-card amplemarket">
              <CaseBadge code="AST + AI" title="False-Positive Triage" />
              <blockquote>
                When <code style={{ fontFamily: 'GeistMono, monospace', fontSize: '0.88em', background: 'rgba(13,13,13,0.06)', padding: '1px 5px', borderRadius: 5 }}>MCP01-BULK-ENV-EXFIL</code> fired on <code style={{ fontFamily: 'GeistMono, monospace', fontSize: '0.88em', background: 'rgba(13,13,13,0.06)', padding: '1px 5px', borderRadius: 5 }}>install.mjs:1223</code>, Copilot inspected the
                local Mini-IDE source and verified <b>zero network sinks existed</b> — turning a
                noisy static alert into an allowlist recommendation.
              </blockquote>
              <Byline
                code="01"
                title="install.mjs · Local Plugin"
                sub="Tree-sitter AST + Copilot context check"
                href={DOCS}
                linkLabel="Read architecture"
              />
            </figure>
            <div className="logo-card profound">
              <MiniCardLabel title="207 MCP Cases" sub="54 GitHub Repos" />
            </div>
            <div className="logo-card raycast">
              <MiniCardLabel title="40 Skill Cases" sub="SHA-256 Incremental" />
            </div>
            <div className="logo-card hedra">
              <MiniCardLabel title="SARIF 2.1.0" sub="JSON · CSV · MD · HTML" />
            </div>
            <div className="logo-card wispr">
              <Silk />
              <MiniCardLabel title="toollens tui" sub="Codex-Style CLI" light />
            </div>
            <figure className="quote-card creem">
              <CaseBadge code="-32099" title="Live Rug-Pull Intercept" />
              <blockquote>
                After TOFU SHA-256 pinning locked a server’s initial tool schema, any mid-session
                drift or Unicode stego directive was <b>blocked before entering the LLM</b> with an
                instant native OS alert.
              </blockquote>
              <Byline
                code="02"
                title="Runtime MITM Proxy"
                sub="Enforce mode · SQLite WAL audit log"
              />
            </figure>
          </div>
        </div>
      </section>
    </main>
  );
}
