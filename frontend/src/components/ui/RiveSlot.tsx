import React, { useEffect, useRef, useState } from "react";
import { useRive, type StateMachineInput } from "@rive-app/react-canvas";
import { renderRiveFallback, type RiveInputMap } from "./RiveFallbacks";

export interface RiveSlotProps {
  /** Asset name resolving to `/rive/<name>.riv` when published. */
  name: string;
  /** Target Rive State Machine name (e.g. `"State Machine 1"`). */
  stateMachine?: string;
  /** Reactive state machine inputs synced to the Rive runtime. */
  inputs?: RiveInputMap;
  /** Optional custom fallback; defaults to crisp vector artwork in RiveFallbacks. */
  fallback?: React.ReactNode;
  width?: number;
  height?: number;
  className?: string;
}

function LiveRiveCanvas({
  src,
  stateMachine,
  inputs,
}: {
  src: string;
  stateMachine: string;
  inputs?: RiveInputMap;
}) {
  const { rive, RiveComponent } = useRive({
    src,
    stateMachines: stateMachine,
    autoplay: true,
  });
  const prevTriggersRef = useRef<Record<string, unknown>>({});

  useEffect(() => {
    if (!rive || !inputs) return;
    const smInputs: StateMachineInput[] | undefined = rive.stateMachineInputs(stateMachine);
    if (!smInputs) return;
    for (const [key, val] of Object.entries(inputs)) {
      const target = smInputs.find((i) => i.name === key);
      if (!target) continue;
      if (typeof val === "boolean") {
        // Trigger inputs expose fire(); boolean inputs expose .value
        if (typeof target.fire === "function" && target.value === undefined) {
          if (val && prevTriggersRef.current[key] !== val) target.fire();
          prevTriggersRef.current[key] = val;
        } else {
          target.value = val;
        }
      } else if (typeof val === "number") {
        target.value = val;
      }
    }
  }, [rive, stateMachine, inputs]);

  return <RiveComponent className="w-full h-full" />;
}

/**
 * Rive runtime mount slot powered by `@rive-app/react-canvas`.
 * Probes `/rive/<name>.riv` via GET + AbortController (zero 405 console noise).
 * Renders real Rive canvas when `.riv` is bundled, or crisp 60fps vector fallback otherwise.
 */
export function RiveSlot({
  name,
  stateMachine = "State Machine 1",
  inputs,
  fallback,
  width = 24,
  height = 24,
  className = "",
}: RiveSlotProps) {
  const [assetAvailable, setAssetAvailable] = useState(false);
  const src = `/rive/${encodeURIComponent(name)}.riv`;

  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    fetch(src, { method: "GET", signal: ctrl.signal })
      .then((res) => {
        if (!active) return;
        const ctype = (res.headers.get("content-type") || "").toLowerCase();
        setAssetAvailable(res.ok && !ctype.includes("text/html"));
      })
      .catch(() => {
        if (active) setAssetAvailable(false);
      });
    return () => {
      active = false;
      ctrl.abort();
    };
  }, [src]);

  const resolvedFallback = fallback ?? renderRiveFallback(name, inputs, Math.min(width, height));

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width, height }}
      data-rive-slot={name}
      data-rive-state-machine={stateMachine}
      data-rive-ready={assetAvailable ? "true" : "false"}
    >
      {assetAvailable ? (
        <LiveRiveCanvas src={src} stateMachine={stateMachine} inputs={inputs} />
      ) : (
        resolvedFallback
      )}
    </div>
  );
}
