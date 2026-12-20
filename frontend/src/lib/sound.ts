/**
 * Subtle synthesized macOS-style desktop notification chimes using Web Audio API.
 * Zero binary asset bloat; fails silently in headless browsers or restricted autoplay contexts.
 */

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
  }
  return sharedCtx;
}

export function playNotificationSound(severity: string = "info"): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const isAlert = severity === "critical" || severity === "high";
    const tones = isAlert
      ? [
          { freq: 659.25, start: 0, dur: 0.11, gain: 0.13, type: "triangle" as OscillatorType },
          { freq: 523.25, start: 0.12, dur: 0.16, gain: 0.14, type: "sine" as OscillatorType },
        ]
      : [
          { freq: 587.33, start: 0, dur: 0.09, gain: 0.08, type: "sine" as OscillatorType },
          { freq: 880.0, start: 0.09, dur: 0.15, gain: 0.09, type: "sine" as OscillatorType },
        ];

    for (const tone of tones) {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = tone.type;
      osc.frequency.setValueAtTime(tone.freq, now + tone.start);
      amp.gain.setValueAtTime(0.0001, now + tone.start);
      amp.gain.exponentialRampToValueAtTime(tone.gain, now + tone.start + 0.015);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + tone.start + tone.dur);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(now + tone.start);
      osc.stop(now + tone.start + tone.dur + 0.02);
    }
  } catch {
    // Ignore autoplay or headless audio exceptions
  }
}
