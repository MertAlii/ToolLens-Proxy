import React, { useEffect, useState } from "react";

export interface RiveSlotProps {
  /** Asset name resolving to `/rive/<name>.riv` when bundled. */
  name: string;
  /** Target Rive State Machine name (for upcoming .riv integration). */
  stateMachine?: string;
  /** Reactive state machine inputs passed to the future Rive runtime. */
  inputs?: Record<string, boolean | number | string>;
  /** Crisp native/SVG fallback rendered smoothly until `.riv` exists. */
  fallback: React.ReactNode;
  width?: number;
  height?: number;
  className?: string;
}

/**
 * Rive-ready mount slot.
 * Probes `/rive/<name>.riv` once (non-blocking) and exposes stable data attributes
 * so `.riv` animations can be dropped into `frontend/public/rive/` without layout churn.
 */
export function RiveSlot({
  name,
  stateMachine,
  inputs,
  fallback,
  width,
  height,
  className = "",
}: RiveSlotProps) {
  const [assetAvailable, setAssetAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    const url = `/rive/${encodeURIComponent(name)}.riv`;
    fetch(url, { method: "GET", signal: ctrl.signal })
      .then((res) => {
        if (!active) return;
        const ctype = (res.headers.get("content-type") || "").toLowerCase();
        // SPA fallback returns 200 text/html (zero 405 console errors); real .riv is binary
        setAssetAvailable(res.ok && !ctype.includes("text/html"));
      })
      .catch(() => {
        if (active) setAssetAvailable(false);
      });
    return () => {
      active = false;
      ctrl.abort();
    };
  }, [name]);

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width, height }}
      data-rive-slot={name}
      data-rive-state-machine={stateMachine || ""}
      data-rive-ready={assetAvailable ? "true" : "false"}
      data-rive-inputs={inputs ? JSON.stringify(inputs) : undefined}
    >
      {fallback}
    </div>
  );
}
