import { useState } from 'react';

const notes = [
  {
    text: '“SHA-256 incremental caching skips unchanged plugins, skills, and hooks automatically — only new or edited files enter the AI batch review queue.”',
    name: 'Incremental Skills Audit',
    role: 'Antigravity · Claude · Codex · Cursor',
  },
  {
    text: '“Every finding links directly to its exact file and line inside the jailed read-only Mini-IDE so developers can verify context before acting.”',
    name: 'Jailed Mini-IDE',
    role: 'Path-traversal safe local viewer',
  },
  {
    text: '“The Codex-style dot-matrix CLI (toollens tui) ships alongside the desktop app with a bundled PyInstaller sidecar — no Python setup required.”',
    name: 'Dual-Surface Architecture',
    role: 'Desktop + Terminal parity',
  },
];

export default function App() {
  const [active, setActive] = useState(0);
  return (
    <main>
      <section className="testimonial" aria-label="Engineering highlights">
        <div className="quote-strip">
          <div className="quotes" aria-live="polite">
            {notes.map((quote, index) => (
              <p
                key={quote.name}
                className={`quote${active === index ? ' is-active' : ''}`}
                aria-hidden={active !== index}
              >
                {quote.text}
                <span className="attribution">
                  <span className="logo" aria-hidden="true">
                    <img
                      src="./assets/toollens-logo.png"
                      width="22"
                      height="22"
                      alt=""
                      style={{ borderRadius: 5, objectFit: 'contain' }}
                    />
                  </span>
                  <b>{quote.name}</b>
                  {quote.role && (
                    <>
                      <span className="separator">, </span>
                      <span>{quote.role}</span>
                    </>
                  )}
                </span>
              </p>
            ))}
          </div>
          <div className="dots" role="group" aria-label="Engineering highlights">
            {notes.map((quote, index) => (
              <button
                key={quote.name}
                type="button"
                className={`dot${active === index ? ' is-active' : ''}`}
                aria-label={quote.name}
                aria-pressed={active === index}
                onClick={() => setActive(index)}
              />
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
