import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRive, type StateMachineInput } from "@rive-app/react-canvas";
import { useApp } from "../../lib/theme";
import { renderRiveFallback, type RiveInputMap } from "./RiveFallbacks";

export interface RiveSlotProps {
  name: string;
  stateMachine?: string;
  inputs?: RiveInputMap;
  fallback?: React.ReactNode;
  width?: number;
  height?: number;
  className?: string;
}

const SCENE_ALIASES: Record<string, string> = {
  "guard-shield": "guard-prism",
  "scan-radar": "scan-spectrum",
  "copilot-orb": "copilot-ink",
};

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

export function RiveSlot({
  name,
  stateMachine = "Main",
  inputs,
  fallback,
  width = 24,
  height = 24,
  className = "",
}: RiveSlotProps) {
  const { resolvedTheme, resolvedReducedMotion } = useApp();
  const [assetAvailable, setAssetAvailable] = useState(false);

  const canonicalName = SCENE_ALIASES[name] ?? name;
  const resolvedMachine = stateMachine === "State Machine 1" ? "Main" : stateMachine;
  const src = `/rive/${encodeURIComponent(canonicalName)}.riv`;

  const mergedInputs = useMemo<RiveInputMap>(
    () => ({
      isDark: resolvedTheme === "dark",
      reducedMotion: resolvedReducedMotion,
      ...inputs,
    }),
    [resolvedTheme, resolvedReducedMotion, inputs],
  );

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

  const resolvedFallback =
    fallback ?? renderRiveFallback(canonicalName, mergedInputs, Math.min(width, height));

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width, height }}
      data-rive-slot={canonicalName}
      data-rive-state-machine={resolvedMachine}
      data-rive-ready={assetAvailable ? "true" : "false"}
    >
      {assetAvailable ? (
        <LiveRiveCanvas src={src} stateMachine={resolvedMachine} inputs={mergedInputs} />
      ) : (
        resolvedFallback
      )}
    </div>
  );
}
