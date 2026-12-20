import { useState } from 'react';

const highlights = [
  {
    quote:
      'Every analyzer — Tree-sitter AST, 16 OWASP MCP01–MCP10 YAML rules, YARA signatures, and the MITM proxy — executes 100% locally with zero telemetry bytes uploaded.',
    name: 'Local-First Engine',
    source: 'ToolLens v3.3.4 Architecture',
  },
  {
    quote:
      'TOFU SHA-256 pinning locks each MCP server’s tool schemas on first handshake. Any silent mid-session mutation immediately triggers JSON-RPC -32099 and a native OS alert.',
    name: 'Rug-Pull Defense',
    source: 'Runtime Guard Specification',
  },
  {
    quote:
      'Designed and evaluated as a graduation thesis project at Sivas Cumhuriyet Üniversitesi, publishing honest Precision, Recall, F1, and FPR results across 207 real MCP cases.',
    name: 'Academic Transparency',
    source: 'Şarkışla Uygulamalı Bilimler Yüksekokulu',
  },
];

export default function App() {
  const [selected, setSelected] = useState(0);
  return (
    <main className="testimonial-section" aria-label="Architecture highlights">
      <div className="qst">
        <div className="qst-strip">
          <div className="qst-qs">
            {highlights.map((item, index) => (
              <p
                key={item.name}
                className={`qst-q${selected === index ? ' is-on' : ''}`}
                aria-hidden={selected !== index}
              >
                “{item.quote}”
                <span className="qst-by">
                  <i className="qst-av" aria-hidden="true">
                    <img
                      src="./assets/toollens-logo.png"
                      width="64"
                      height="64"
                      alt=""
                      style={{ borderRadius: 6, objectFit: 'contain' }}
                    />
                  </i>
                  <b>{item.name}</b>
                  <i className="qst-sep">, </i>
                  <i>{item.source}</i>
                </span>
              </p>
            ))}
          </div>
          <div className="qst-dots" role="group" aria-label="Architecture highlights">
            {highlights.map((item, index) => (
              <button
                key={item.name}
                type="button"
                className={`qst-d${selected === index ? ' is-on' : ''}`}
                aria-label={item.name}
                aria-pressed={selected === index}
                onClick={() => setSelected(index)}
              />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
