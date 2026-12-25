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
            <span>ToolLens Benchmark v3.5.1</span>
          </div>
          <blockquote>
            {isTr ? (
              <>
                Python, TypeScript, JavaScript ve Go dillerinde{' '}
                <b>54 gerçek GitHub MCP deposu</b> ve <b>247 etiketli vaka</b> (207 MCP + 40 Agent
                Skill) üzerinde değerlendirildi — şişirilmiş %100 iddialar yerine gerçek Kesinlik,
                Duyarlılık, F1 ve FPR sonuçları yayınlandı. Hibrit AI Triage 74 MCP üzerinde depo FPR'ını %40,4'ten %8,5'e indirdi (27/27 duyarlılık).
              </>
            ) : (
              <>
                Evaluated across <b>54 real GitHub MCP repositories</b> and <b>247 labeled cases</b>{' '}
                (207 MCP + 40 Agent Skill) in Python, TypeScript, JavaScript, and Go — reporting
                honest Precision, Recall, F1, and FPR instead of inflated 100% claims. Hybrid AI Triage cut repo FPR from 40.4% to 8.5% on 74 MCPs (27/27 recall).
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
              <b>TP=40 · FP=14 · TN=143 · FN=10</b>
              <span>
                {isTr
                  ? 'Duyarlılık %80.0 · Kesinlik %74.1 · F1 %76.9 · FPR %8.9'
                  : 'Recall 80.0% · Precision 74.1% · F1 76.9% · FPR 8.9%'}
              </span>
            </span>
          </figcaption>
        </figure>
      </section>
    </main>
  );
}
