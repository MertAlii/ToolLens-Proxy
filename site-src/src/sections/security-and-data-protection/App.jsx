import { useLang } from '../../i18n/LangContext.jsx';

const DOCS = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/docs/architecture.md';
const LICENSE = 'https://github.com/MertAlii/ToolLens-Proxy/blob/main/LICENSE';

export default function App() {
  const { isTr } = useLang();
  const badges = [
    {
      label: isTr ? '0 Bulut Telemetrisi' : '0 Cloud Telemetry',
      icon: (
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3 19 6v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      ),
    },
    {
      label: isTr ? 'Sertleştirilmiş Sandbox' : 'Hardened Sandbox',
      icon: (
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="11" width="16" height="9" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      ),
    },
    {
      label: isTr ? 'MIT Açık Kaynak' : 'MIT Open Source',
      icon: (
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m8 9-4 3 4 3M16 9l4 3-4 3M13.5 6l-3 12" />
        </svg>
      ),
    },
  ];

  return (
    <main id="security">
      <section className="security" aria-labelledby="security-title">
        <div className="security-band">
          <div className="security-copy">
            <h1 id="security-title">
              {isTr ? 'Kodunuz ve trafiğiniz yerelde kalır' : 'Your code and traffic stay local'}
            </h1>
            <div className="security-actions">
              <a className="pill pill-main" href={DOCS} target="_blank" rel="noopener noreferrer">
                {isTr ? 'Güvenlik Mimarisi' : 'Security Architecture'}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14m-6-6 6 6-6 6" />
                </svg>
              </a>
              <a className="pill pill-line" href={LICENSE} target="_blank" rel="noopener noreferrer">
                {isTr ? 'MIT Lisansı' : 'MIT License'}
              </a>
            </div>
          </div>
          <ul className="badges" aria-label={isTr ? 'Güvenlik garantileri' : 'Security guarantees'}>
            {badges.map((badge) => (
              <li className="badge" key={badge.label}>
                {badge.icon}
                <span>{badge.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
