import { useEffect, useRef, useState } from 'react';
import { useLang } from '../../i18n/LangContext.jsx';

const clientTiles = [
  { name: 'Antigravity', src: './assets/providers/antigravity.svg' },
  { name: 'Claude Code', src: './assets/providers/claude-color.svg' },
  { name: 'Cursor', src: './assets/providers/cursor.svg' },
  { name: 'Windsurf', src: './assets/providers/windsurf.svg' },
  { name: 'OpenAI Codex', src: './assets/providers/codex.svg' },
  { name: 'VS Code MCP', src: './assets/providers/vscode.svg' },
];
const names = clientTiles.map((c) => c.name);
const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};

function Icon({ index }) {
  if (index === 6) {
    return (
      <img
        src="./assets/toollens-logo.png"
        alt="ToolLens"
        loading="lazy"
        decoding="async"
        style={{
          width: '72%',
          height: '72%',
          objectFit: 'contain',
          borderRadius: 6,
          display: 'block',
        }}
      />
    );
  }
  const c = clientTiles[index];
  return (
    <span
      className="art"
      style={{
        display: 'grid',
        placeItems: 'center',
        width: '100%',
        height: '100%',
        borderRadius: 'inherit',
        background: '#ffffff',
        boxShadow: 'inset 0 0 0 1px rgba(13,13,13,0.08)',
      }}
    >
      <img
        src={c.src}
        alt={c.name}
        loading="lazy"
        decoding="async"
        style={{
          width: '62%',
          height: '62%',
          objectFit: 'contain',
          display: 'block',
        }}
      />
    </span>
  );
}

export default function App() {
  const { isTr } = useLang();
  const section = useRef(null);
  const heading = useRef(null);
  const dock = useRef(null);
  const centers = useRef([]);
  const amount = useRef(0);
  const goal = useRef(0);
  const frame = useRef(0);
  const virtualScroll = useRef(0);
  const [tx, setTx] = useState(0);
  const [sizes, setSizes] = useState(null);

  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      amount.current = 1;
      goal.current = 1;
      setTx(1);
    }
    let previous = 0;
    const tick = (time) => {
      const dt = previous ? Math.min(0.05, (time - previous) / 1000) : 0.016;
      previous = time;
      amount.current +=
        Math.sign(goal.current - amount.current) *
        Math.min(Math.abs(goal.current - amount.current), dt / 0.7);
      setTx(smooth(amount.current));
      if (amount.current !== goal.current) frame.current = requestAnimationFrame(tick);
      else {
        frame.current = 0;
        previous = 0;
      }
    };
    const update = () => {
      if (!heading.current) return;
      const r = heading.current.getBoundingClientRect();
      const progress = clamp(
        (innerHeight * 0.8 - (r.top + r.height / 2 + 343 - virtualScroll.current)) /
          (innerHeight * 0.45)
      );
      if (progress >= 0.75) goal.current = 1;
      else if (progress <= 0.6) goal.current = 0;
      if (reduced) {
        amount.current = goal.current;
        setTx(goal.current);
      } else if (!frame.current) frame.current = requestAnimationFrame(tick);
    };
    const wheel = (e) => {
      virtualScroll.current = Math.max(0, Math.min(500, virtualScroll.current + e.deltaY));
      update();
    };
    const scroll = () => {
      virtualScroll.current = window.scrollY;
      update();
    };
    window.addEventListener('wheel', wheel, { passive: true });
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame.current);
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('resize', update);
    };
  }, []);

  function enter(e) {
    if (
      tx > 0.5 ||
      e.pointerType === 'touch' ||
      innerWidth < 900 ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    centers.current = [...dock.current.querySelectorAll('.tile')].map((el) => {
      const r = el.getBoundingClientRect();
      return r.left + r.width / 2;
    });
  }

  function move(e) {
    if (!centers.current.length) return;
    if (tx > 0.5) {
      leave();
      return;
    }
    const width = dock.current.querySelector('.tile').offsetWidth;
    const scales = centers.current.map(
      (c) => 1 + 0.55 * smooth(1 - Math.abs(e.clientX - c) / (width * 2.1))
    );
    const overlap = (centers.current[1] - centers.current[0]) / width;
    const growth = scales.map((s) => (s - 1) * width * Math.min(1, overlap));
    const total = growth.reduce((a, b) => a + b, 0);
    let used = 0;
    setSizes({
      pad: total / 2,
      items: scales.map((scale, i) => {
        const x = used + growth[i] / 2 - total / 2;
        used += growth[i];
        return { scale, x };
      }),
    });
  }

  function leave() {
    centers.current = [];
    setSizes(null);
  }

  return (
    <main>
      <section
        ref={section}
        className="channels"
        aria-label={isTr ? 'Birleşik MCP denetimi' : 'Unified MCP auditing'}
        style={{ '--tx': tx }}
      >
        <h2 ref={heading}>
          <span className="line first">
            {isTr ? 'Araçlar' : 'Tools run across'}
            <span
              ref={dock}
              className={'marks' + (sizes ? ' hovering' : '')}
              role="img"
              aria-label={names.join(', ')}
              onPointerEnter={enter}
              onPointerMove={move}
              onPointerLeave={leave}
              style={{ '--pad': `${sizes?.pad || 0}px` }}
            >
              {names.map((name, i) => (
                <span
                  className="tile"
                  key={name}
                  title={name}
                  style={{
                    zIndex: sizes ? 10 + Math.round((sizes.items[i].scale - 1) * 20) : i,
                    '--sc': sizes?.items[i].scale || 1,
                    '--dx': `${sizes?.items[i].x || 0}px`,
                  }}
                >
                  <Icon index={i} />
                </span>
              ))}
              <span className="badge" style={{ '--o': 1 - smooth((amount.current - 0.35) / 0.3) }}>
                7
              </span>
            </span>{' '}
            {isTr ? 'her istemcide çalışır.' : 'every AI client.'}
          </span>
          <span className="line second">
            {isTr ? 'ToolLens hepsini' : 'ToolLens audits them in'}
            <span className="pair">
              <span className="tile inbox">
                <Icon index={6} />
              </span>
              <span className="badge" style={{ '--o': smooth((amount.current - 0.55) / 0.3) }}>
                1
              </span>
            </span>{' '}
            {isTr ? 'yerel alanda denetler.' : 'local workbench.'}
          </span>
        </h2>
      </section>
    </main>
  );
}
