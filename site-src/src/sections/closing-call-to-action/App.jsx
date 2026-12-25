import { useEffect, useRef, useState } from 'react';
import { useLang } from '../../i18n/LangContext.jsx';
import BlueField from './BlueField';

const REPO = 'https://github.com/MertAlii/ToolLens-Proxy';
const RELEASE = 'https://github.com/MertAlii/ToolLens-Proxy/releases/tag/v3.5.1';

const badges = [
  ['Antigravity', 'Claude Code', 'Cursor'],
  ['OWASP MCP10', 'Tree-sitter', 'YARA'],
  ['Docker', 'SARIF 2.1.0', 'MIT License'],
];

export default function App() {
  const { isTr } = useLang();
  const [active, setActive] = useState([0, 0, 0]);
  const ref = useRef(null);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let interval;
    let slot = 0;
    const observer = new IntersectionObserver(([e]) => {
      clearInterval(interval);
      if (e.isIntersecting) {
        interval = setInterval(() => {
          const next = slot++ % 3;
          setActive((a) => a.map((v, i) => (i === next ? (v + 1) % 3 : v)));
        }, 2400);
      }
    });
    if (ref.current) observer.observe(ref.current);
    return () => {
      observer.disconnect();
      clearInterval(interval);
    };
  }, []);

  return (
    <main>
      <section className="closing" aria-labelledby="closing-title">
        <div className="cta-card">
          <BlueField />
          <div className="veil" />
          <div className="cta-copy">
            <ul className="customer-logos" aria-label={isTr ? 'Desteklenen yığın' : 'Supported stack'} ref={ref}>
              {badges.map((group, i) => (
                <li key={i}>
                  {group.map((label, j) => (
                    <span
                      key={label}
                      className={active[i] === j ? 'logo visible' : 'logo'}
                      style={{
                        color: '#ffffff',
                        fontSize: 13.5,
                        fontWeight: 500,
                        letterSpacing: '-0.02em',
                        whiteSpace: 'nowrap',
                        display: 'grid',
                        placeItems: 'center',
                        width: 'auto',
                      }}
                    >
                      {label}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
            <h1 id="closing-title">
              {isTr ? (
                <>
                  Her MCP aracını denetleyin. <span>Modeliniz ona güvenmeden önce.</span>
                </>
              ) : (
                <>
                  Audit every MCP tool. <span>Before your model trusts it.</span>
                </>
              )}
            </h1>
            <p>
              {isTr
                ? 'Masaüstü, CLI ve CI hatları için ücretsiz, açık kaynak ve %100 yerel güvenlik çalışma alanı.'
                : 'Free, open-source, and 100% local-first security workbench for desktop, CLI, and CI pipelines.'}
            </p>
            <div className="actions">
              <a className="pill primary" href={RELEASE} target="_blank" rel="noopener noreferrer">
                {isTr ? 'v3.5.1 İndir' : 'Download v3.5.1'}
              </a>
              <a className="pill secondary" href={REPO} target="_blank" rel="noopener noreferrer">
                {isTr ? 'GitHub’da Gör' : 'View on GitHub'}
              </a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
