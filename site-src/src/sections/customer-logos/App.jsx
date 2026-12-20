const clients = [
  { name: 'Antigravity', tag: 'CLI & IDE' },
  { name: 'Claude Code', tag: 'Auto-wrap' },
  { name: 'Claude Desktop', tag: 'Auto-wrap' },
  { name: 'Cursor', tag: 'Auto-wrap' },
  { name: 'Windsurf', tag: 'Auto-wrap' },
  { name: 'OpenAI Codex', tag: 'Auto-wrap' },
  { name: 'VS Code MCP', tag: 'Auto-wrap' },
  { name: 'OWASP MCP10', tag: '16 Rules' },
  { name: 'Tree-sitter', tag: '4 Languages' },
  { name: 'YARA', tag: 'Signatures' },
  { name: 'Docker', tag: 'Honeypot' },
];

export default function App() {
  return (
    <main>
      <section className="customer-logos" aria-label="Supported AI clients and security engines">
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
                  {item.tag}
                </span>
              </li>
            ))}
            <li className="logo-tile customer-link">
              <a href="#integrations">
                All integrations <span aria-hidden="true">→</span>
              </a>
            </li>
          </ul>
        </div>
      </section>
    </main>
  );
}
