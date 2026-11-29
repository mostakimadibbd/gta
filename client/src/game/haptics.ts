// Harborfall — Phase 52: HAPTICS. A single buzz() gate for the
// vibration motor: impact grades from Vehicle's wall-impact branch
// and the bust/wasted hits from App. Two hard rules:
//   · it only ever fires where a vibration motor can exist — a
//     coarse-pointer device with navigator.vibrate. On desktop
//     (and everywhere the API is missing) it is a silent no-op,
//     which is why the Settings toggle can default ON safely.
//   · it is gated by G.settings.haptics (Phone → Settings →
//     Controls & camera) — Off means the motor never fires.
// Patterns are plain navigator.vibrate durations (ms), kept small:
// a tap for a brush, a thud for a hit, a double-pulse for a bust.
import { G } from "./store";

export function buzz(pattern: number | number[]) {
  if (!G.settings.haptics) return;
  try {
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    if (typeof window !== "undefined" && typeof window.matchMedia === "function"
      && !window.matchMedia("(pointer: coarse)").matches) return;
    navigator.vibrate(pattern);
  } catch { /* unsupported — silence is the correct behaviour */ }
}
