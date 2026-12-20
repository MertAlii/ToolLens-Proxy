import React from 'react';
import { useLang } from '../../i18n/LangContext.jsx';

const REPO = 'https://github.com/MertAlii/ToolLens-Proxy';
const RELEASE = 'https://github.com/MertAlii/ToolLens-Proxy/releases/tag/v3.3.4';
const THESIS =
  'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf';

export default function App() {
  const { isTr } = useLang();
  const facts = isTr
    ? [
        {
          value: '₺0',
          prefix: 'MIT',
          label: 'Windows Masaüstü Uygulaması (v3.3.4)',
          detail: 'ToolLens-Setup-3.3.4-x64.exe · gömülü yan süreç, Python gerekmez.',
          href: RELEASE,
        },
        {
          value: 'CLI',
          prefix: 'uv / pip',
          label: 'toollens tui & SARIF tarayıcı',
          detail: 'Dönen nokta matrisli terminal, CI/CD kapıları ve 7 istemci sarmalama.',
          href: REPO,
        },
        {
          value: 'PDF',
          prefix: 'Tez',
          label: 'Final Bitirme Raporu',
          detail: 'Sivas Cumhuriyet Üniversitesi · tam yöntem ve 247 vakalı benchmark.',
          href: THESIS,
        },
      ]
    : [
        {
          value: '$0',
          prefix: 'MIT',
          label: 'Windows Desktop App (v3.3.4)',
          detail: 'ToolLens-Setup-3.3.4-x64.exe · bundled sidecar, no Python required.',
          href: RELEASE,
        },
        {
          value: 'CLI',
          prefix: 'uv / pip',
          label: 'toollens tui & SARIF scanner',
          detail: 'Rotating dot-matrix terminal UI, CI/CD gates, and 7-client proxy wrap.',
          href: REPO,
        },
        {
          value: 'PDF',
          prefix: 'Thesis',
          label: 'Final Research Report',
          detail: 'Sivas Cumhuriyet Üniversitesi · full methodology & 247-case benchmark.',
          href: THESIS,
        },
      ];

  return (
    <main id="download">
      <section className="pricing" aria-labelledby="pricing-title">
        <div className="pricing-wrap">
          <div className="pricing-head">
            <h2 id="pricing-title">
              {isTr ? (
                <>
                  Tamamen ücretsiz ve açık kaynak.{' '}
                  <span>Hesap yok. Telemetri yok. Yerelde başlayın.</span>
                </>
              ) : (
                <>
                  100% free and open source. <span>No accounts. No telemetry. Start locally.</span>
                </>
              )}
            </h2>
            <a className="pricing-link" href={RELEASE} target="_blank" rel="noopener noreferrer">
              {isTr ? 'v3.3.4 İndir' : 'Download v3.3.4'}
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 12H4" />
                <path d="M15 17s5-3.682 5-5-5-5-5-5" />
              </svg>
            </a>
          </div>
          <dl className="pricing-facts">
            {facts.map((fact) => (
              <a
                className="pricing-fact"
                key={fact.label}
                href={fact.href}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'inherit', textDecoration: 'none' }}
              >
                <dt>
                  <b>{fact.label}</b>
                  <span>{fact.detail}</span>
                </dt>
                <dd>
                  {fact.prefix && <small>{fact.prefix}</small>}
                  {fact.value}
                </dd>
              </a>
            ))}
          </dl>
        </div>
      </section>
    </main>
  );
}
