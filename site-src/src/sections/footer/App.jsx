import React, { useEffect, useState } from 'react';
import { useLang } from '../../i18n/LangContext.jsx';
import data from './footer-data.json';

function Icon({ html, viewBox = '0 0 24 24' }) {
  return <svg viewBox={viewBox} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}

export default function App() {
  const { lang, isTr, toggleLang } = useLang();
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

  const cols = lang === 'tr' ? data.colsTr : data.cols;
  const legal = lang === 'tr' ? data.legalTr : data.legal;
  const themeLabels = isTr ? ['Açık', 'Koyu', 'Sistem'] : ['Light', 'Dark', 'System'];
  const themeKeys = ['light', 'dark', 'system'];

  return (
    <footer className="footer">
      <div className="wrap footer-main">
        <div className="footer-brand">
          <a className="brand" href="#top" aria-label="ToolLens">
            <span className="tile" style={{ overflow: 'hidden', padding: 2 }}>
              <img
                src="./assets/toollens-logo.png"
                alt=""
                width="20"
                height="20"
                loading="lazy"
                decoding="async"
                style={{ display: 'block', borderRadius: 4, objectFit: 'contain' }}
              />
            </span>
            <span className="wordmark">ToolLens</span>
          </a>
          <p className="tagline">
            {isTr
              ? 'Yerel öncelikli MCP & Skill güvenlik çalışma alanı. Sivas Cumhuriyet Üniversitesi · Şarkışla Uygulamalı Bilimler Yüksekokulu bitirme projesi.'
              : 'Local-first MCP & Skill security workbench. Graduation thesis project at Sivas Cumhuriyet Üniversitesi · Şarkışla Uygulamalı Bilimler Yüksekokulu.'}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="themes" role="radiogroup" aria-label={isTr ? 'Tema tercihi' : 'Theme preference'}>
              {themeKeys.map((key, i) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-label={themeLabels[i]}
                  title={themeLabels[i]}
                  aria-checked={theme === key}
                  onClick={() => setTheme(key)}
                >
                  <Icon html={i === 2 ? data.system : data.icons[i + 1]} />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={toggleLang}
              aria-label={isTr ? 'Dili İngilizceye çevir' : 'Switch language to Turkish'}
              title={isTr ? 'English' : 'Türkçe'}
              data-testid="lang-toggle-footer"
              style={{
                border: '1px solid color-mix(in srgb, var(--fg) 18%, transparent)',
                background: 'transparent',
                color: 'var(--muted)',
                borderRadius: 999,
                padding: '4px 10px',
                fontSize: 12,
                fontWeight: 600,
                letterSpacing: '0.03em',
                cursor: 'pointer',
              }}
            >
              {isTr ? 'TR · EN →' : 'EN · TR →'}
            </button>
          </div>
        </div>
        <nav className="columns" aria-label={isTr ? 'Alt bilgi menüsü' : 'Footer'}>
          {cols.map((col) => (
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
        <ul className="legal" aria-label={isTr ? 'Proje detayları' : 'Project details'}>
          <li>
            <p>© 2026 ToolLens · Mert Ali Alkan</p>
          </li>
          {legal.map(([text, href]) => (
            <li key={text}>
              <a href={href} target="_blank" rel="noopener noreferrer">
                {text}
              </a>
            </li>
          ))}
        </ul>
        <ul className="social" aria-label={isTr ? 'ToolLens bağlantıları' : 'ToolLens links'}>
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
