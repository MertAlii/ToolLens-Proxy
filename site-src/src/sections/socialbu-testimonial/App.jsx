import { useState } from 'react';
import { useLang } from '../../i18n/LangContext.jsx';

const HIGHLIGHTS = {
  en: [
    {
      quote:
        'Every analyzer — Tree-sitter AST, 16 OWASP MCP01–MCP10 YAML rules, YARA signatures, and the MITM proxy — executes 100% locally with zero telemetry bytes uploaded.',
      name: 'Local-First Engine',
      source: 'ToolLens v3.5.1 Architecture',
    },
    {
      quote:
        'TOFU SHA-256 pinning locks each MCP server’s tool schemas on first handshake. Any silent mid-session mutation immediately triggers JSON-RPC -32099 and a native OS alert.',
      name: 'Rug-Pull Defense',
      source: 'Runtime Guard Specification',
    },
    {
      quote:
        'Designed and evaluated as a graduation thesis project at Sivas Cumhuriyet Üniversitesi, publishing honest Precision, Recall, F1, and FPR results across 207 real MCP cases.',
      name: 'Academic Transparency',
      source: 'Şarkışla Uygulamalı Bilimler Yüksekokulu',
    },
  ],
  tr: [
    {
      quote:
        'Tree-sitter AST, 16 OWASP MCP01–MCP10 YAML kuralı, YARA imzaları ve MITM proxy dahil tüm analizörler sıfır telemetri yüklemesiyle tamamen yerel çalışır.',
      name: 'Yerel Öncelikli Motor',
      source: 'ToolLens v3.5.1 Mimarisi',
    },
    {
      quote:
        'TOFU SHA-256 kilidi her MCP sunucusunun araç şemasını ilk el sıkışmada sabitler. Oturum ortasındaki sessiz değişiklikler anında JSON-RPC -32099 ve yerel OS uyarısı üretir.',
      name: 'Rug-Pull Savunması',
      source: 'Canlı Koruma Şartnamesi',
    },
    {
      quote:
        'Sivas Cumhuriyet Üniversitesi bitirme tezi kapsamında tasarlandı; 207 gerçek MCP vakası üzerinde dürüst Kesinlik, Duyarlılık, F1 ve FPR sonuçlarını yayınlar.',
      name: 'Akademik Şeffaflık',
      source: 'Şarkışla Uygulamalı Bilimler Yüksekokulu',
    },
  ],
};

export default function App() {
  const { lang, isTr } = useLang();
  const [selected, setSelected] = useState(0);
  const highlights = HIGHLIGHTS[lang];

  return (
    <main
      className="testimonial-section"
      aria-label={isTr ? 'Mimari öne çıkanlar' : 'Architecture highlights'}
    >
      <div className="qst">
        <div className="qst-strip">
          <div className="qst-qs">
            {highlights.map((item, index) => (
              <p
                key={index}
                className={`qst-q${selected === index ? ' is-on' : ''}`}
                aria-hidden={selected !== index}
              >
                “{item.quote}”
                <span className="qst-by">
                  <i className="qst-av" aria-hidden="true">
                    <img
                      src="./assets/toollens-logo.png"
                      width="64"
                      height="64"
                      alt=""
                      loading="lazy"
                      decoding="async"
                      style={{ borderRadius: 6, objectFit: 'contain' }}
                    />
                  </i>
                  <b>{item.name}</b>
                  <i className="qst-sep">, </i>
                  <i>{item.source}</i>
                </span>
              </p>
            ))}
          </div>
          <div
            className="qst-dots"
            role="group"
            aria-label={isTr ? 'Mimari öne çıkanlar' : 'Architecture highlights'}
          >
            {highlights.map((item, index) => (
              <button
                key={index}
                type="button"
                className={`qst-d${selected === index ? ' is-on' : ''}`}
                aria-label={item.name}
                aria-pressed={selected === index}
                onClick={() => setSelected(index)}
              />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
