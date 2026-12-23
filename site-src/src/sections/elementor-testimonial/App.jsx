import { useLang } from '../../i18n/LangContext.jsx';

export default function App() {
  const { isTr } = useLang();
  return (
    <main>
      <section
        className="testimonial"
        aria-label={isTr ? 'Deneysel benchmark özeti' : 'Empirical benchmark summary'}
      >
        <figure className="testimonial-content">
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 16,
              fontWeight: 600,
              letterSpacing: '-0.02em',
              color: '#0d0d0d',
            }}
          >
            <img
              src="./assets/toollens-logo.png"
              alt=""
              width="24"
              height="24"
              loading="lazy"
              decoding="async"
              style={{ borderRadius: 6, objectFit: 'contain' }}
            />
            <span>ToolLens Benchmark v3.3.4</span>
          </div>
          <blockquote>
            {isTr ? (
              <>
                Python, TypeScript, JavaScript ve Go dillerinde{' '}
                <b>54 gerçek GitHub MCP deposu</b> ve <b>247 etiketli vaka</b> (207 MCP + 40 Agent
                Skill) üzerinde değerlendirildi — şişirilmiş %100 iddialar yerine gerçek Kesinlik,
                Duyarlılık, F1 ve FPR sonuçları yayınlandı.
              </>
            ) : (
              <>
                Evaluated across <b>54 real GitHub MCP repositories</b> and <b>247 labeled cases</b>{' '}
                (207 MCP + 40 Agent Skill) in Python, TypeScript, JavaScript, and Go — reporting
                honest Precision, Recall, F1, and FPR instead of inflated 100% claims.
              </>
            )}
          </blockquote>
          <figcaption>
            <div
              className="portrait"
              style={{
                display: 'grid',
                placeItems: 'center',
                background: '#0d0d0d',
                color: '#ffffff',
                fontWeight: 600,
                fontSize: 14,
                filter: 'none',
              }}
              aria-hidden="true"
            >
              54
            </div>
            <span className="author">
              <b>TP=36 · FP=77 · TN=80 · FN=14</b>
              <span>
                {isTr
                  ? 'Duyarlılık %72.0 · Kesinlik %31.9 · F1 %44.2 · 0 yetersiz'
                  : 'Recall 72.0% · Precision 31.9% · F1 44.2% · 0 insufficient'}
              </span>
            </span>
          </figcaption>
        </figure>
      </section>
    </main>
  );
}
