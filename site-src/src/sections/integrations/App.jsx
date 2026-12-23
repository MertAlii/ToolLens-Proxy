import { useEffect, useRef } from 'react';
import { useLang } from '../../i18n/LangContext.jsx';
import rows from './integrations.json';

const REPO = 'https://github.com/MertAlii/ToolLens-Proxy';

function TileBadge({ icon, name }) {
  return (
    <span
      className="integration-logo"
      style={{
        display: 'grid',
        placeItems: 'center',
        width: 24,
        height: 24,
      }}
      aria-hidden="true"
    >
      <img
        src={icon}
        alt=""
        width="22"
        height="22"
        decoding="async"
        draggable="false"
        style={{ width: 22, height: 22, objectFit: 'contain', display: 'block' }}
      />
    </span>
  );
}

function IntegrationRow({ items, reverse, duration }) {
  const rowRef = useRef(null);
  const trackRef = useRef(null);

  useEffect(() => {
    const row = rowRef.current;
    const track = trackRef.current;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let offset = 0;
    let velocity = 0;
    let speed = 1;
    let hovered = false;
    let focused = false;
    let drag = null;
    let suppressClick = false;
    let period = 0;
    let frame = 0;
    let previous = 0;
    let visible = true;

    const measure = () => {
      if (track.children[items.length]) {
        period = track.children[items.length].offsetLeft - track.children[0].offsetLeft;
      }
    };
    const resize = new ResizeObserver(measure);
    resize.observe(track);
    measure();

    const enter = (e) => {
      if (e.pointerType !== 'touch') hovered = true;
    };
    const leave = (e) => {
      if (e.pointerType !== 'touch') hovered = false;
    };
    const focus = (e) => {
      focused = e.target.matches(':focus-visible');
    };
    const blur = () => {
      focused = false;
    };
    const down = (e) => {
      if (e.button !== 0 || drag) return;
      suppressClick = false;
      velocity = 0;
      drag = {
        id: e.pointerId,
        start: e.clientX,
        last: e.clientX,
        time: e.timeStamp,
        moved: false,
        velocity: 0,
      };
    };
    const move = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      if (!drag.moved) {
        if (Math.abs(e.clientX - drag.start) < 6) return;
        drag.moved = true;
        drag.last = e.clientX;
        row.classList.add('dragging');
        row.setPointerCapture(e.pointerId);
      }
      const delta = e.clientX - drag.last;
      const seconds = Math.max(1, e.timeStamp - drag.time) / 1000;
      offset -= delta;
      drag.velocity = 0.8 * (-delta / seconds) + 0.2 * drag.velocity;
      drag.last = e.clientX;
      drag.time = e.timeStamp;
    };
    const up = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      if (drag.moved) {
        suppressClick = true;
        velocity =
          e.timeStamp - drag.time > 80 ? 0 : Math.max(-3000, Math.min(3000, drag.velocity));
        row.classList.remove('dragging');
        if (row.hasPointerCapture(e.pointerId)) row.releasePointerCapture(e.pointerId);
      }
      drag = null;
    };
    const click = (e) => {
      if (suppressClick) {
        suppressClick = false;
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const prevent = (e) => e.preventDefault();
    const tick = (time) => {
      const dt = previous ? Math.min(0.05, (time - previous) / 1000) : 0;
      previous = time;
      if (period) {
        const paused = hovered || focused || drag?.moved;
        speed += ((paused ? 0 : 1) - speed) * Math.min(1, dt * 8);
        if (!drag?.moved) {
          offset += (((reverse ? -1 : 1) * period) / duration) * speed * dt + velocity * dt;
          velocity *= Math.exp(-dt * 3);
          if (Math.abs(velocity) < 1) velocity = 0;
        }
        offset = ((offset % period) + period) % period;
        track.style.transform = `translate3d(${-offset}px,0,0)`;
      }
      if (visible) frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(frame);
      previous = 0;
      if (visible) frame = requestAnimationFrame(tick);
    });
    observer.observe(row);
    const events = {
      pointerenter: enter,
      pointerleave: leave,
      focusin: focus,
      focusout: blur,
      pointerdown: down,
      pointermove: move,
      pointerup: up,
      pointercancel: up,
      dragstart: prevent,
    };
    Object.entries(events).forEach(([type, fn]) => row.addEventListener(type, fn));
    row.addEventListener('click', click, true);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer.disconnect();
      Object.entries(events).forEach(([type, fn]) => row.removeEventListener(type, fn));
      row.removeEventListener('click', click, true);
    };
  }, [items, reverse, duration]);

  return (
    <div className="integration-row" ref={rowRef}>
      <div className="integration-track" ref={trackRef}>
        {[...items, ...items, ...items].map((item, i) => (
          <a
            className={'integration-tile' + (i >= items.length ? ' duplicate' : '')}
            key={i}
            href={item.href}
            target={item.href.startsWith('http') ? '_blank' : undefined}
            rel={item.href.startsWith('http') ? 'noopener noreferrer' : undefined}
            draggable="false"
            aria-hidden={i >= items.length ? true : undefined}
            tabIndex={i >= items.length ? -1 : undefined}
          >
            <TileBadge icon={item.icon} name={item.name} />
            <span className="integration-name">{item.name}</span>
          </a>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const { isTr } = useLang();
  return (
    <main id="integrations">
      <section className="integrations" aria-labelledby="integrations-title">
        <div className="section-wrap">
          <header className="section-head">
            <h2 id="integrations-title">
              {isTr
                ? 'Tüm MCP ekosisteminiz için geliştirildi'
                : 'Built for your entire MCP ecosystem'}
            </h2>
            <p>
              {isTr
                ? '7 yerel AI istemcisini sarmalayın, yerel CLI veya BYOK modelleri bağlayın; OWASP, Tree-sitter, YARA, Docker ve GitHub SARIF ile bütünleştirin.'
                : 'Wrap 7 local AI clients, plug in local CLIs or BYOK models, and integrate with OWASP, Tree-sitter, YARA, Docker, and GitHub SARIF.'}
            </p>
          </header>
          <div className="marquee">
            {rows.map((row, i) => (
              <IntegrationRow key={i} {...row} duration={54 + i * 8} />
            ))}
            <div className="integrations-foot">
              <a className="browse" href={REPO} target="_blank" rel="noopener noreferrer">
                {isTr ? 'GitHub’da tüm yığını incele' : 'Explore full stack on GitHub'}
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20 12H4M15 17s5-3.682 5-5-5-5-5-5" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
