// Harborfall — Phase 8: standard-mapping gamepad support.
// A single rAF poller (started on the first `gamepadconnected`) folds the
// pad into the SAME input channels the keyboard/touch already use:
//   · padKeys — a Set of virtual keys ("w"/"a"/"s"/"d"/"shift"/" ") that
//     Player.tsx and Vehicle.tsx merge with their keyboard sets each frame
//   · padSteer / padThrottle — analog axes for Vehicle (last-input-wins:
//     a touched keyboard key overrides the stick for that frame, exactly
//     like gyro steering already yields to keys)
//   · padCam — accumulated right-stick orbit deltas, consumed by App's
//     CameraRig (mouse drag still works; whichever moved last wins)
//   · buttons are edge-detected and re-dispatched as the real keyboard
//     events the game already listens for (A→E interact, B→F exit / Esc
//     back, Y→U phone, LB→Q weapon cycle, RB→B horn) — so gamepad can
//     never drift out of sync with keyboard behaviour.
//
// Phase 52 — CONTROLS COMPLETE. Three fixes from the verb census:
//   1. BIND-AWARE CODES. Since Phase 14 the game's verb handlers read
//      KeyboardEvent.code through game/keybinds (isBind), but this
//      poller dispatched synthetic events with NO code — so every
//      code-read verb on the pad silently did nothing: A couldn't
//      enter cars or fire prompts, Y never opened the phone, LB
//      never cycled weapons, X never jumped. (Key-read verbs — B, RB,
//      Start, dialogue advance — kept working, which is why it went
//      unnoticed.) Dispatches now carry BOTH the key and the code of
//      the CURRENT binding for the six remappable actions, so the
//      pad follows the player's remaps exactly like a real keypress.
//   2. FIRE + MAP. RT on foot is the trigger (held "j" dispatch —
//      Combat's own key path, automatics included; in a car RT stays
//      the analog throttle). Select (button 8) opens the big map.
//      A is dispatched as a true HOLD (down on press, up on release)
//      so hold-E actions — break-ins, shop/service channels — work
//      from the pad too. LT on foot was already the aim latch.
//   3. RADIAL DEADZONE. Both sticks now deadzone on the vector's
//      magnitude (direction preserved, magnitude rescaled) instead
//      of per-axis, so diagonals no longer get a square gate. The
//      right stick also honours Settings → camSens / camInvertY.
import { G, toast } from "./store";
import { binds, type BindAction } from "./keybinds";
import { requestDodge } from "./melee"; // Phase 53: R3 is the pad's dodge
import { camSensFactor } from "./perf";

export const padKeys = new Set<string>();
export const padAxes = { steer: 0, throttle: 0 };
export const padCam = { yaw: 0, pitch: 0 };
/** Analog on-foot move vector (post-deadzone, expo-curved): x = strafe
 * right, y = down/back, mag 0..1. Player blends walk→run by mag and
 * latches sprint above 0.92. */
export const padMove = { x: 0, y: 0, mag: 0 };
export let padConnected = false;

const DEAD = 0.18;
/** Phase 52: RADIAL deadzone — the stick vector's magnitude is
 * deadzoned and rescaled (0 at the rim of the dead circle → 1 at
 * full tilt) with its direction untouched. Replaces the per-axis
 * dz() the sticks used before, which gated diagonals through a
 * square and made the move vector's direction wobble at low tilt. */
function radial(x: number, y: number): [number, number] {
  const mag0 = Math.hypot(x, y);
  if (mag0 < DEAD || mag0 === 0) return [0, 0];
  const mag = Math.min(1, (mag0 - DEAD) / (1 - DEAD));
  const s = mag / mag0;
  return [x * s, y * s];
}
let started = false;
let padAimHeld = false; // Phase 9: LT-on-foot aim latch (mouse RMB is the other writer)
let padAHeld = false; // Phase 52: A dispatched as a true hold (down/up pair)
let padBHeld = false; // Phase 52: RB likewise — on foot "b" is the surrender HOLD
let padFireHeld = false; // Phase 52: RT-on-foot fire ("j" down while held)
const prevButtons = new Map<number, boolean>();

function keyEvent(type: "keydown" | "keyup", key: string, code: string) {
  window.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true }));
}
function press(key: string, code: string) {
  keyEvent("keydown", key, code);
  window.setTimeout(() => keyEvent("keyup", key, code), 60);
}
/** Dispatch a remappable action's verb: the familiar key PLUS the
 * code of the player's CURRENT binding, so code-read handlers
 * (isBind) fire exactly as if the bound physical key was pressed. */
function pressBind(action: BindAction, key: string) {
  press(key, binds[action]);
}

function poll() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let pad: Gamepad | null = null;
  for (const p of pads) if (p && p.connected) { pad = p; break; }
  if (pad) {
    const b = (i: number) => !!pad!.buttons[i]?.pressed;
    const bv = (i: number) => pad!.buttons[i]?.value ?? 0;
    // ---- left stick → movement keys + analog steer/throttle ----
    const [lx, ly] = radial(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    { // analog move vector with a gentle expo curve (mag^1.35)
      const rawMag = Math.min(1, Math.hypot(lx, ly));
      const curved = Math.pow(rawMag, 1.35);
      padMove.mag = curved;
      padMove.x = rawMag > 0 ? (lx / rawMag) * curved : 0;
      padMove.y = rawMag > 0 ? (ly / rawMag) * curved : 0;
    }
    padKeys.clear();
    if (ly < -0.25 || b(12)) padKeys.add("w");
    if (ly > 0.25 || b(13)) padKeys.add("s");
    if (lx < -0.25 || b(14)) padKeys.add("a");
    if (lx > 0.25 || b(15)) padKeys.add("d");
    if (b(10)) padKeys.add("shift"); // L3 sprint
    if (b(2)) padKeys.add(" "); // X held — handbrake in a car (jump is its edge, below)
    padAxes.steer = -lx;
    // triggers: RT (7) accelerates, LT (6) brakes/reverses — ANALOG
    // values (bv reads the trigger's 0..1 travel, not just pressed).
    // Phase 52: the triggers fold into the key set only while
    // DRIVING; on foot LT is the aim latch (below) and RT is the
    // fire trigger — folding them into "w"/"s" on foot made an
    // aiming player walk backwards and a firing player lurch
    // forwards.
    padAxes.throttle = bv(7) - bv(6);
    if (G.driving) {
      if (padAxes.throttle > 0.15) padKeys.add("w");
      if (padAxes.throttle < -0.15) padKeys.add("s");
    }
    // Phase 9: LT held ON FOOT is the free-aim trigger (in a car LT
    // stays the brake, above). The latch only clears what it set, so
    // the mouse's right-button aim is never fought over.
    if (b(6) && !G.driving) { G.aiming = true; padAimHeld = true; }
    else if (padAimHeld) { G.aiming = false; padAimHeld = false; }
    // Phase 52: RT held ON FOOT is FIRE — a true "j" hold dispatched
    // through Combat's own key path, so single shots, the SMG and
    // the carbine's held automatics all work. Entering a car (or
    // releasing the trigger) sends the keyup first: you cannot
    // shoot from a car and the held flag can never stick.
    const rtDown = bv(7) > 0.3;
    if (!G.driving && rtDown && !padFireHeld) { keyEvent("keydown", "j", "KeyJ"); padFireHeld = true; }
    if ((G.driving || !rtDown) && padFireHeld) { keyEvent("keyup", "j", "KeyJ"); padFireHeld = false; }
    // ---- right stick → camera orbit deltas (Phase 52: radial
    // deadzone + the Settings camera sensitivity / invert-Y) ----
    const [rx, ry] = radial(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
    const sens = camSensFactor();
    if (rx) padCam.yaw -= rx * 0.055 * sens;
    if (ry) padCam.pitch += ry * 0.03 * sens * (G.settings.camInvertY ? -1 : 1);
    // ---- A as a true HOLD (Phase 52): keydown on the press edge,
    // keyup on release, carrying the interact binding's code — so
    // hold-E actions (break-ins, shop and service channels, the
    // diner/showroom counters) work from the pad exactly as from
    // the keyboard. Suppressed while driving (exit stays B/F),
    // but a release is always delivered so the hold can't stick
    // if the player entered a car mid-press. ----
    const aNow = b(0);
    if (aNow && !padAHeld && !G.driving) { keyEvent("keydown", "e", binds.interact); padAHeld = true; }
    if (!aNow && padAHeld) { keyEvent("keyup", "e", binds.interact); padAHeld = false; }
    prevButtons.set(0, aNow);
    // ---- RB as a true HOLD too (Phase 52): in a car "b" is the
    // horn (a keydown edge — one honk per press, as the keyboard);
    // on foot holding "b" is the SURRENDER, which needs the full
    // hold duration a 60 ms tap could never reach. ----
    const rbNow = b(5);
    if (rbNow && !padBHeld) { keyEvent("keydown", "b", "KeyB"); padBHeld = true; }
    if (!rbNow && padBHeld) { keyEvent("keyup", "b", "KeyB"); padBHeld = false; }
    prevButtons.set(5, rbNow);
    // ---- edge-detected buttons → the game's own key events ----
    const edges: Record<number, () => void> = {
      1: () => press(G.driving ? "f" : "Escape", G.driving ? "KeyF" : "Escape"), // B — exit car / back
      2: () => { if (!G.driving) pressBind("jump", " "); },   // X — jump / vault / dive on foot
      3: () => pressBind("phone", "u"),                   // Y — phone
      4: () => pressBind("weapon", "q"),                  // LB — weapon cycle
      8: () => pressBind("map", "m"),                     // Select — big map (Phase 52)
      9: () => press("Escape", "Escape"),                 // Start — pause
      11: () => requestDodge(),                          // R3 — dodge step (Phase 53)
    };
    for (const [idxS, fn] of Object.entries(edges)) {
      const idx = Number(idxS);
      const now = b(idx);
      if (now && !prevButtons.get(idx)) fn();
      prevButtons.set(idx, now);
    }
  } else {
    padKeys.clear();
    padAxes.steer = 0; padAxes.throttle = 0;
    padMove.x = 0; padMove.y = 0; padMove.mag = 0;
    if (padAimHeld) { G.aiming = false; padAimHeld = false; }
    // Phase 52: a disconnect mid-hold still delivers the keyups —
    // a stuck fire or interact key is the worst pad failure mode.
    if (padAHeld) { keyEvent("keyup", "e", binds.interact); padAHeld = false; }
    if (padBHeld) { keyEvent("keyup", "b", "KeyB"); padBHeld = false; }
    if (padFireHeld) { keyEvent("keyup", "j", "KeyJ"); padFireHeld = false; }
  }
  requestAnimationFrame(poll);
}

export function initGamepad() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("gamepadconnected", (e) => {
    padConnected = true;
    toast(`🎮 Gamepad connected (${e.gamepad.id.slice(0, 28)}) — layout in Help (H). Left stick moves, right stick orbits the camera.`);
  });
  window.addEventListener("gamepaddisconnected", () => { padConnected = false; toast("🎮 Gamepad disconnected — keyboard/touch still live."); });
  requestAnimationFrame(poll);
}
initGamepad();
