import { useLang } from '../../i18n/LangContext.jsx';

const clients = [
  { name: 'Antigravity', icon: './assets/providers/antigravity.svg', en: 'CLI & IDE', tr: 'CLI ve IDE' },
  { name: 'Claude Code', icon: './assets/providers/claude.svg', en: 'Auto-wrap', tr: 'Oto-Sarmala' },
  { name: 'Claude Desktop', icon: './assets/providers/claude-color.svg', en: 'Auto-wrap', tr: 'Oto-Sarmala' },
  { name: 'Cursor', icon: './assets/providers/cursor.svg', en: 'Auto-wrap', tr: 'Oto-Sarmala' },
  { name: 'Windsurf', icon: './assets/providers/windsurf.svg', en: 'Auto-wrap', tr: 'Oto-Sarmala' },
  { name: 'OpenAI Codex', icon: './assets/providers/codex.svg', en: 'Auto-wrap', tr: 'Oto-Sarmala' },
  { name: 'VS Code MCP', icon: './assets/providers/vscode.svg', en: 'Auto-wrap', tr: 'Oto-Sarmala' },
  { name: 'OWASP MCP10', icon: './assets/providers/owasp.svg', en: '16 Rules', tr: '16 Kural' },
  { name: 'Tree-sitter', icon: './assets/providers/treesitter.svg', en: '4 Languages', tr: '4 Dil' },
  { name: 'YARA', icon: './assets/providers/yara.svg', en: 'Signatures', tr: 'İmzalar' },
  { name: 'Docker', icon: './assets/providers/docker.svg', en: 'Honeypot', tr: 'Honeypot' },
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
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 9,
                  padding: '0 10px',
                  color: '#6b6b68',
                  transition: 'background-color .2s, color .2s',
                }}
              >
                <img
                  src={item.icon}
                  alt=""
                  width="20"
                  height="20"
                  loading="lazy"
                  decoding="async"
                  style={{ width: 20, height: 20, objectFit: 'contain', flexShrink: 0 }}
                  aria-hidden="true"
                />
                <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
                  <span
                    style={{
                      fontSize: 13.5,
                      fontWeight: 500,
                      letterSpacing: '-0.02em',
                      color: '#222220',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      lineHeight: 1.2,
                    }}
                  >
                    {item.name}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      letterSpacing: '0.01em',
                      color: '#888884',
                      lineHeight: 1.2,
                    }}
                  >
                    {isTr ? item.tr : item.en}
                  </span>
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
