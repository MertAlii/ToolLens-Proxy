import { useLang } from '../../i18n/LangContext.jsx';

const clients = [
  { name: 'Antigravity', en: 'CLI & IDE', tr: 'CLI ve IDE' },
  { name: 'Claude Code', en: 'Auto-wrap', tr: 'Oto-Sarmala' },
  { name: 'Claude Desktop', en: 'Auto-wrap', tr: 'Oto-Sarmala' },
  { name: 'Cursor', en: 'Auto-wrap', tr: 'Oto-Sarmala' },
  { name: 'Windsurf', en: 'Auto-wrap', tr: 'Oto-Sarmala' },
  { name: 'OpenAI Codex', en: 'Auto-wrap', tr: 'Oto-Sarmala' },
  { name: 'VS Code MCP', en: 'Auto-wrap', tr: 'Oto-Sarmala' },
  { name: 'OWASP MCP10', en: '16 Rules', tr: '16 Kural' },
  { name: 'Tree-sitter', en: '4 Languages', tr: '4 Dil' },
  { name: 'YARA', en: 'Signatures', tr: 'İmzalar' },
  { name: 'Docker', en: 'Honeypot', tr: 'Honeypot' },
];

export default function App() {
  const { isTr } = useLang();
  return (
    <main>
      <section
        className="customer-logos"
        aria-label={isTr ? 'Desteklenen AI istemcileri ve güvenlik motorları' : 'Supported AI clients and security engines'}
      >
        <div className="logo-container">
          <ul className="logo-grid">
            {clients.map((item) => (
              <li
                className="logo-tile"
                key={item.name}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 2,
                  color: '#6b6b68',
                  transition: 'background-color .2s, color .2s',
                }}
              >
                <span
                  style={{
                    fontSize: 15,
                    fontWeight: 500,
                    letterSpacing: '-0.02em',
                    color: '#222220',
                  }}
                >
                  {item.name}
                </span>
                <span
                  style={{
                    fontSize: 11.5,
                    letterSpacing: '0.01em',
                    color: '#888884',
                  }}
                >
                  {isTr ? item.tr : item.en}
                </span>
              </li>
            ))}
            <li className="logo-tile customer-link">
              <a href="#integrations">
                {isTr ? 'Tüm entegrasyonlar' : 'All integrations'} <span aria-hidden="true">→</span>
              </a>
            </li>
          </ul>
        </div>
      </section>
    </main>
  );
}
