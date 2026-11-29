import { useEffect, useRef, useState } from "react";
import { honkHorn } from "../game/horn";
import { toggleGyro, gyroEnabled, gyroPreferred } from "../game/gyro";
import { touchMove, setTouchSteer, touchButtons } from "../game/touch";
import { binds } from "../game/keybinds";
import { requestDodge } from "../game/melee";

// Touch controls: buttons dispatch real KeyboardEvents on window (the
// pipeline Player/Vehicle already listen to). The JOYSTICK (Phase 8
// rework, Asphalt-grade) is different: a FLOATING analog stick that
// writes game/touch.ts state — Player blends walk→run by magnitude on
// foot; Vehicle consumes the analog x as steering (gyro yields while
// the stick is deflected). Shown only on coarse-pointer devices.
//
// Phase 53 audit fix: fire() used to dispatch events with NO `code`,
// so every code-read handler (the Phase 14 binding system) silently
// ignored the touch buttons — the E button could neither tap a
// prompt (App's isBind gate) nor arm ANY of the six hold trackers
// (hold-to-buy, service channels, diner/showroom counters), EXIT
// couldn't leave a car, JUMP was dropped by Player's token
// translation and DRIFT never reached Vehicle's handbrake (the
// Phase 40 touch wheelie with it). Key-read buttons (GAS/BRAKE)
// masked the whole class, exactly as driving masked the gamepad's
// identical bug until Phase 52. Dispatches now carry codes the
// same way game/gamepad.ts does: the CURRENT binding code for the
// remappable verbs (interact, jump — read live at dispatch, so a
// remap moves the touch buttons too), fixed codes for the rest.
function fire(key: string, down: boolean, code?: string) {
  window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { key, code, bubbles: true }));
}
/** The code a touch button's key should carry: binding codes for
 * the remappable verbs, the physical code for fixed keys. */
function codeFor(key: string): string | undefined {
  if (key === "e") return binds.interact;
  if (key === " ") return binds.jump;
  if (key === "w") return "KeyW";
  if (key === "s") return "KeyS";
  if (key === "x") return "KeyX";
  return undefined;
}
function HoldButton({ label, k, className, onTap }: { label: string; k?: string; className?: string; onTap?: () => void }) {
  return (
    <button type="button" className={`touch-btn ${className ?? ""}`} aria-label={label}
      onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); if (k) fire(k, true, codeFor(k)); onTap?.(); }}
      onPointerUp={(e) => { e.stopPropagation(); if (k) fire(k, false, codeFor(k)); }}
      onPointerLeave={() => { if (k) fire(k, false, codeFor(k)); }}
      onPointerCancel={() => { if (k) fire(k, false, codeFor(k)); }}
      onContextMenu={(e) => e.preventDefault()}>
      {label}
    </button>
  );
}

const STICK_R = 52;      // knob clamp radius, px
const DEAD = 0.08;       // analog deadzone
const SMOOTH = 0.35;     // 1-euro-style lerp per animation frame

export default function TouchControls({ driving, onPause }: { driving: boolean; onPause: () => void }) {
  const [touch, setTouch] = useState(false);
  const [gyroOn, setGyroOn] = useState(gyroEnabled());
  const [gyroWanted] = useState(gyroPreferred());
  const zoneRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const drivingRef = useRef(driving); drivingRef.current = driving;
  // stick state: pointerId + origin + target/smoothed unit vectors
  const stick = useRef({ id: -1, ox: 0, oy: 0, tx: 0, ty: 0, sx: 0, sy: 0, raf: 0 });

  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse)");
    const update = () => setTouch(mq.matches || "ontouchstart" in window);
    update(); mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  // mode flip (foot ↔ car) always releases the stick cleanly
  useEffect(() => { releaseStick(); }, [driving]);
  useEffect(() => () => { cancelAnimationFrame(stick.current.raf); zeroOutputs(); }, []);

  function zeroOutputs() {
    touchMove.x = 0; touchMove.y = 0; touchMove.mag = 0;
    setTouchSteer(0);
  }
  /** Deadzone + expo curve (mag^1.35) on a unit vector. */
  function curve(x: number, y: number) {
    const mag = Math.min(1, Math.hypot(x, y));
    if (mag <= DEAD) return { x: 0, y: 0, mag: 0 };
    const curved = Math.pow((mag - DEAD) / (1 - DEAD), 1.35);
    return { x: (x / mag) * curved, y: (y / mag) * curved, mag: curved };
  }
  function applyFrame() {
    const s = stick.current;
    if (s.id < 0) return;
    // weighted, not twitchy: the knob chases the thumb at 0.35/frame
    s.sx += (s.tx - s.sx) * SMOOTH;
    s.sy += (s.ty - s.sy) * SMOOTH;
    const out = curve(s.sx, s.sy);
    if (drivingRef.current) { setTouchSteer(out.x); touchMove.mag = 0; }
    else { touchMove.x = out.x; touchMove.y = out.y; touchMove.mag = out.mag; setTouchSteer(0); }
    // render: transform only (translate3d), no layout work per move
    if (knobRef.current) {
      const stretch = out.mag > 0.97 ? 1.09 : 1; // 4px-ish stretch at full lock
      knobRef.current.style.transform = `translate3d(${s.sx * STICK_R}px, ${s.sy * STICK_R}px, 0) scale(${stretch})`;
    }
    s.raf = requestAnimationFrame(applyFrame);
  }
  function onDown(e: React.PointerEvent) {
    const s = stick.current;
    if (s.id >= 0) return; // one stick thumb at a time; buttons/camera keep theirs
    e.preventDefault();
    zoneRef.current?.setPointerCapture(e.pointerId);
    s.id = e.pointerId; s.ox = e.clientX; s.oy = e.clientY;
    s.tx = 0; s.ty = 0; s.sx = 0; s.sy = 0;
    const base = baseRef.current;
    if (base) {
      base.style.transition = "opacity 120ms ease, scale 120ms ease";
      base.style.transform = `translate3d(${e.clientX - 64}px, ${e.clientY - 64}px, 0)`;
      base.style.opacity = "1"; base.style.scale = "1";
    }
    if (knobRef.current) { knobRef.current.style.transition = "none"; knobRef.current.style.transform = "translate3d(0,0,0)"; }
    cancelAnimationFrame(s.raf);
    s.raf = requestAnimationFrame(applyFrame);
  }
  function onMove(e: React.PointerEvent) {
    const s = stick.current;
    if (e.pointerId !== s.id) return;
    const dx = (e.clientX - s.ox) / STICK_R;
    const dy = (e.clientY - s.oy) / STICK_R;
    const len = Math.hypot(dx, dy);
    const cl = len > 1 ? 1 / len : 1;
    s.tx = dx * cl; s.ty = dy * cl;
  }
  function releaseStick() {
    const s = stick.current;
    if (s.id < 0) return;
    s.id = -1;
    cancelAnimationFrame(s.raf);
    zeroOutputs();
    // knob springs home (90ms) while the base fades out
    if (knobRef.current) {
      knobRef.current.style.transition = "transform 90ms ease-out";
      knobRef.current.style.transform = "translate3d(0,0,0)";
    }
    if (baseRef.current) {
      baseRef.current.style.transition = "opacity 160ms ease, scale 160ms ease";
      baseRef.current.style.opacity = "0"; baseRef.current.style.scale = "0.92";
    }
  }
  // Gyro toggle: the tap itself is the user gesture iOS needs for the
  // DeviceOrientation permission prompt. Recalibrates every time it arms.
  const onGyroTap = async (e: React.SyntheticEvent) => {
    e.stopPropagation();
    setGyroOn(await toggleGyro());
  };
  if (!touch) return null;
  return (
    <div className="touch-layer">
      <button type="button" className="touch-pause" aria-label="Pause" onClick={(e) => { e.stopPropagation(); onPause(); }}>II</button>
      <button type="button" className={`touch-gyro${gyroOn ? " on" : ""}`} aria-label="Gyro steering"
        onClick={onGyroTap}>
        {gyroOn ? "GYRO ON" : gyroWanted ? "GYRO · TAP" : "GYRO"}
      </button>
      {/* floating joystick: the LEFT control zone. The base appears
          exactly where the thumb lands; a faint fixed ghost marks the
          home spot when the stick is idle (the fixed fallback). */}
      <div ref={zoneRef} className="touch-zone" role="application" aria-label="Analog joystick"
        onPointerDown={onDown} onPointerMove={onMove}
        onPointerUp={releaseStick} onPointerCancel={releaseStick}
        onContextMenu={(e) => e.preventDefault()}>
        <div className="touch-joy ghost" aria-hidden="true"><div className="touch-joy-knob" /></div>
        <div ref={baseRef} className="touch-joy-base" aria-hidden="true">
          <div ref={knobRef} className="touch-joy-knob2" />
        </div>
      </div>
      {!driving ? (
        <div className="touch-actions">
          <HoldButton label="E" k="e" className="big" />
          {/* Phase 53: BLOCK (hold — Combat reads touchButtons.block;
              there is no block key: on mouse/pad block is the aim
              button held with a melee weapon out) + DODGE (tap — the
              same requestDodge() the K key, pad R3 and middle-click
              feed; Player owns the motion). */}
          <button type="button" className="touch-btn" aria-label="Block (hold)"
            onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); touchButtons.block = true; }}
            onPointerUp={(e) => { e.stopPropagation(); touchButtons.block = false; }}
            onPointerLeave={() => { touchButtons.block = false; }}
            onPointerCancel={() => { touchButtons.block = false; }}
            onContextMenu={(e) => e.preventDefault()}>
            BLOCK
          </button>
          <HoldButton label="DODGE" onTap={() => requestDodge()} />
          <HoldButton label="CROUCH" onTap={() => { fire("x", true, "KeyX"); setTimeout(() => fire("x", false, "KeyX"), 60); }} />
          <HoldButton label="JUMP" k=" " />
        </div>
      ) : (
        <div className="touch-actions">
          <HoldButton label="EXIT" k="e" />
          <HoldButton label="HORN" onTap={() => honkHorn()} />
          <HoldButton label="DRIFT" k=" " />
          <HoldButton label="BRAKE" k="s" className="pedal" />
          <HoldButton label="GAS" k="w" className="pedal gas" />
        </div>
      )}
    </div>
  );
}
