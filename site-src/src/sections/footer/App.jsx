import React, { useEffect, useState } from 'react';
import data from './footer-data.json';

function Icon({ html, viewBox = '0 0 24 24' }) {
  return <svg viewBox={viewBox} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}

export default function App() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('toollens-site-theme');
      return ['light', 'dark', 'system'].includes(saved) ? saved : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('toollens-site-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  return (
    <footer className="footer">
      <div className="wrap footer-main">
        <div className="footer-brand">
          <a className="brand" href="#top" aria-label="ToolLens home">
            <span className="tile" style={{ overflow: 'hidden', padding: 2 }}>
              <img
                src="./assets/toollens-logo.png"
                alt=""
                width="20"
                height="20"
                style={{ display: 'block', borderRadius: 4, objectFit: 'contain' }}
              />
            </span>
            <span className="wordmark">ToolLens</span>
          </a>
          <p className="tagline">
            Local-first MCP &amp; Skill security workbench. Graduation thesis project at Sivas
            Cumhuriyet Üniversitesi · Şarkışla Uygulamalı Bilimler Yüksekokulu.
          </p>
          <div className="themes" role="radiogroup" aria-label="Theme preference">
            {['Light', 'Dark', 'System'].map((label, i) => (
              <button
                key={label}
                type="button"
                role="radio"
                aria-label={label}
                title={label}
                aria-checked={theme === label.toLowerCase()}
                onClick={() => setTheme(label.toLowerCase())}
              >
                <Icon html={i === 2 ? data.system : data.icons[i + 1]} />
              </button>
            ))}
          </div>
        </div>
        <nav className="columns" aria-label="Footer">
          {data.cols.map((col) => (
            <div key={col.title}>
              <p className="column-title">{col.title}</p>
              <ul>
                {col.links.map(([text, href]) => (
                  <li key={text}>
                    <a
                      href={href}
                      target={href.startsWith('http') ? '_blank' : undefined}
                      rel={href.startsWith('http') ? 'noopener noreferrer' : undefined}
                    >
                      {text}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="wrap footer-bottom">
        <ul className="legal" aria-label="Project details">
          <li>
            <p>© 2026 ToolLens · Mert Ali Alkan</p>
          </li>
          {data.legal.map(([text, href]) => (
            <li key={text}>
              <a href={href} target="_blank" rel="noopener noreferrer">
                {text}
              </a>
            </li>
          ))}
        </ul>
        <ul className="social" aria-label="ToolLens links">
          {data.social.map((item) => (
            <li key={item.label}>
              <a
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={item.label}
                title={item.label}
                dangerouslySetInnerHTML={{ __html: item.svg }}
              />
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
