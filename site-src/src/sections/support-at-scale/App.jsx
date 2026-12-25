import { useEffect, useRef, useState } from 'react';
import { useLang } from '../../i18n/LangContext.jsx';

const curve = Array.from({ length: 73 }, (_, i) => {
  const x = (i * 1200) / 72;
  return `${i ? 'L' : 'M'}${x.toFixed(1)},${(534 - 414 * Math.pow(x / 1200, 2.2)).toFixed(1)}`;
}).join(' ');
const format = (metric, value, isTr) => {
  const num = value.toLocaleString('en-US', {
    minimumFractionDigits: metric.decimals || 0,
    maximumFractionDigits: metric.decimals || 0,
  });
  if (isTr && metric.suffix === '%') return `%${num}`;
  return `${metric.prefix || ''}${num}${metric.suffix}`;
};

export default function App() {
  const { isTr } = useLang();
  const chart = useRef(null);
  const [started, setStarted] = useState(true);
  const [progress, setProgress] = useState(1);

  const metrics = isTr
    ? [
        { label: 'Gerçek MCP vakası', to: 207, suffix: '' },
        { label: 'GitHub deposu', to: 54, suffix: '' },
        { label: 'OWASP YAML kuralı', to: 16, suffix: '' },
        { label: 'Duyarlılık (TP=40)', to: 80.0, decimals: 1, suffix: '%' },
        { label: 'Hibrit AI FPR (74 MCP, 40.4% → 8.5%)', to: 8.5, decimals: 1, suffix: '%' },
        { label: 'AI ile ayıklanan FP', to: 333, suffix: '' },
      ]
    : [
        { label: 'Real MCP cases', to: 207, suffix: '' },
        { label: 'GitHub repos', to: 54, suffix: '' },
        { label: 'OWASP YAML rules', to: 16, suffix: '' },
        { label: 'Recall (TP=40)', to: 80.0, decimals: 1, suffix: '%' },
        { label: 'Hybrid AI FPR (74 MCPs, 40.4% → 8.5%)', to: 8.5, decimals: 1, suffix: '%' },
        { label: 'FPs filtered by AI', to: 333, suffix: '' },
      ];

  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setStarted(true);
      setProgress(1);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.05 }
    );
    if (chart.current) {
      const rect = chart.current.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) {
        setStarted(true);
        setProgress(1);
      } else {
        setStarted(false);
        setProgress(0.65);
        observer.observe(chart.current);
      }
    }
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!started || progress >= 1) return;
    let frame;
    const from = progress;
    const start = performance.now();
    const animate = (now) => {
      const t = Math.min(1, (now - start) / 650);
      setProgress(from + (1 - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [started]);

  return (
    <main id="benchmark">
      <section className="support-section" aria-labelledby="support-title">
        <div ref={chart} className={`growth-chart ${started ? 'is-on' : ''}`}>
          <svg
            className="growth-curve"
            viewBox="0 0 1200 600"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="tl-growth-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#667bdd" stopOpacity=".1" />
                <stop offset="1" stopColor="#667bdd" stopOpacity=".015" />
              </linearGradient>
            </defs>
            <path className="growth-area" d={`${curve} L1200,600 L0,600 Z`} fill="url(#tl-growth-area)" />
            <path className="growth-line" d={curve} />
          </svg>
          <div className="chart-copy">
            <h2 id="support-title">
              {isTr ? (
                <>
                  Gerçek depolara dayalı.{' '}
                  <span>247 etiketli MCP ve Skill vakasında dürüst metrikler.</span>
                </>
              ) : (
                <>
                  Grounded in real repositories.{' '}
                  <span>Honest metrics across 247 labeled MCP &amp; Skill cases.</span>
                </>
              )}
            </h2>
          </div>
          <dl className="metrics">
            {metrics.map((m) => (
              <div className="metric" key={m.label}>
                <dt>{m.label}</dt>
                <dd aria-label={format(m, m.to, isTr)}>{format(m, m.to * progress, isTr)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </main>
  );
}
