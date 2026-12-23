import { useState } from 'react';
import { useLang } from '../../i18n/LangContext.jsx';

const NOTES = {
  en: [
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
      text: '“The rotating dot-matrix CLI (toollens tui) ships alongside the desktop app with a bundled PyInstaller sidecar — no Python setup required.”',
      name: 'Dual-Surface Architecture',
      role: 'Desktop + Terminal parity',
    },
  ],
  tr: [
    {
      text: '“SHA-256 artımlı önbellek değişmeyen eklenti, skill ve hook dosyalarını otomatik atlar — yalnızca yeni veya değişen dosyalar AI incelemesine girer.”',
      name: 'Artımlı Skills Denetimi',
      role: 'Antigravity · Claude · Codex · Cursor',
    },
    {
      text: '“Her bulgu, yalıtılmış salt okunur Mini-IDE içindeki tam dosya ve satıra bağlanır; böylece geliştiriciler karar vermeden önce bağlamı doğrudan doğrular.”',
      name: 'Yalıtılmış Mini-IDE',
      role: 'Yol geçişine karşı güvenli görüntüleyici',
    },
    {
      text: '“Dönen nokta matrisli CLI (toollens tui), gömülü PyInstaller yan süreciyle masaüstü uygulamayla birlikte gelir — Python kurulumu gerekmez.”',
      name: 'Çift Yüzey Mimarisi',
      role: 'Masaüstü + Terminal eşitliği',
    },
  ],
};

export default function App() {
  const { lang, isTr } = useLang();
  const [active, setActive] = useState(0);
  const notes = NOTES[lang];

  return (
    <main>
      <section
        className="testimonial"
        aria-label={isTr ? 'Mühendislik öne çıkanları' : 'Engineering highlights'}
      >
        <div className="quote-strip">
          <div className="quotes" aria-live="polite">
            {notes.map((quote, index) => (
              <p
                key={index}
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
                      loading="lazy"
                      decoding="async"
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
          <div
            className="dots"
            role="group"
            aria-label={isTr ? 'Mühendislik öne çıkanları' : 'Engineering highlights'}
          >
            {notes.map((quote, index) => (
              <button
                key={index}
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
