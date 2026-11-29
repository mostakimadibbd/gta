// Harborfall audio — pure WebAudio, no audio files. Starts after first gesture.
let ctx: AudioContext | null = null; let muted = false;
let engineOsc: OscillatorNode | null = null; let engineGain: GainNode | null = null;
let engineFilter: BiquadFilterNode | null = null; // Phase 51: the engine voice's lowpass (cutoff follows revs + load)
let windSrc: AudioBufferSourceNode | null = null; let windFilter: BiquadFilterNode | null = null; let windGain: GainNode | null = null; // Phase 51: speed wind voice
let sirenOsc: OscillatorNode | null = null; let sirenGain: GainNode | null = null; let sirenTimer = 0;
export function isMuted() { return muted; }
// Phase 32: the PLAYER's own siren (the service jobs' ambulance /
// fire tender on a live call). audioTick's siren voice is shared:
// it sounds for the patrol when wanted > 0, and for the player's
// unit while this flag is set by ServiceJobs. Set it every frame
// the condition holds; ServiceJobs also clears it on shift end, so
// a stood-down shift can never leave a phantom siren running.
let jobSiren = false;
export function setJobSiren(on: boolean) { jobSiren = on; }
export function toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; if (windGain) windGain.gain.value = 0; if (rainGain) rainGain.gain.value = 0; if (sirenGain) sirenGain.gain.value = 0; if (themeMaster) themeMaster.gain.value = muted ? 0 : 0.5; if (clubMaster) clubMaster.gain.value = muted ? 0 : 0.4; return muted; }
function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) { try { ctx = new AudioContext(); } catch { return null; } }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
export function initAudio() { ac(); }
// ---------------------------------------------------------------------------
// Phase 57: THE MASTER CHAIN + THE SFX BUS. Every voice in the game
// used to connect straight to ctx.destination, so a shotgun blast
// (0.55 peak) summed with the score, the engine and a siren could
// clip the output with nothing to catch it. Now every connect in
// this file lands on ONE DynamicsCompressor (the master), which
// tames summed peaks — the mix discipline is a mechanism, not a
// promise. One-shots additionally run through the SFX BUS: a shared
// lowpass whose cutoff is the INTERIOR MUFFLE — step inside and the
// city's sharp sounds (shots, horns, the siren outside, chatter)
// dull to a through-the-wall 950 Hz while your own quiet sounds
// stay close. Music keeps its own buses (theme / club / musicBus)
// into the same master, unmuffled — a room's music is the room's.
// ---------------------------------------------------------------------------
let masterNode: DynamicsCompressorNode | null = null;
function masterOut(a: AudioContext): AudioNode {
  if (!masterNode) {
    const comp = a.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 5;
    comp.attack.value = 0.004; comp.release.value = 0.24;
    comp.connect(a.destination);
    masterNode = comp;
  }
  return masterNode;
}
let sfxFilter: BiquadFilterNode | null = null;
let sfxMuffled = false;
function sfxOut(a: AudioContext): AudioNode {
  if (!sfxFilter) {
    const f = a.createBiquadFilter(); f.type = "lowpass";
    f.frequency.value = sfxMuffled ? 950 : 16000;
    f.connect(masterOut(a));
    sfxFilter = f;
  }
  return sfxFilter;
}
/** Phase 57: GameSystems calls this on the interior edge. Ramped,
 * never switched, so entering a room dulls the city over ~0.3 s
 * instead of clicking it off. */
export function setSfxMuffle(on: boolean) {
  if (on === sfxMuffled) return;
  sfxMuffled = on;
  const a = ac(); if (!a || !sfxFilter) return;
  sfxFilter.frequency.setTargetAtTime(on ? 950 : 16000, a.currentTime, 0.12);
}
// Phase 35: shared-context access for game/tunes.ts (the Sable Tunes
// player runs its two new loops on the same AudioContext, through a
// bus gain like the theme/club masters). The bus starts at the
// global mute state; tunes.ts re-syncs it on its scheduler tick, so
// the N-key mute lands on Tunes within ~90 ms, the same as it lands
// on the theme and club masters in toggleMute above. The game has
// no separate volume setting — mute is the one audio switch, and
// every music source honours it identically.
export function audioCtx(): AudioContext | null { return ac(); }
export function musicBus(vol: number): GainNode | null {
  const a = ac(); if (!a) return null;
  const g = a.createGain(); g.gain.value = muted ? 0 : vol; g.connect(masterOut(a)); return g;
}
export function syncMusicBus(g: GainNode | null, vol: number) {
  if (g) { try { g.gain.value = muted ? 0 : vol; } catch { /* node gone */ } }
}
function blip(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, slide = 0) {
  const a = ac(); if (!a || muted) return;
  const o = a.createOscillator(); const g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, a.currentTime + when);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), a.currentTime + when + dur);
  g.gain.setValueAtTime(vol, a.currentTime + when);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + when + dur);
  o.connect(g).connect(sfxOut(a)); o.start(a.currentTime + when); o.stop(a.currentTime + when + dur + 0.02);
}
function noiseBurst(dur: number, vol: number, cutoff: number) {
  const a = ac(); if (!a || muted) return;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cutoff;
  const g = a.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(sfxOut(a)); src.start();
}
/** Phase 55: one crowd-chatter syllable — a low sawtooth "voice"
 * run through a bandpass so it reads as a muffled human murmur at
 * distance, never as a note. Part of sfx.chatter below. */
function chatterSyllable(a: AudioContext, t0: number, freq: number, dur: number, vol: number) {
  const o = a.createOscillator(); const f = a.createBiquadFilter(); const g = a.createGain();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(freq, t0);
  o.frequency.exponentialRampToValueAtTime(Math.max(60, freq * (0.82 + Math.random() * 0.2)), t0 + dur);
  f.type = "bandpass"; f.frequency.value = 620 + Math.random() * 480; f.Q.value = 1.1;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(f); f.connect(g); g.connect(sfxOut(a));
  o.start(t0); o.stop(t0 + dur + 0.02);
}
export const sfx = {
  pickup() { blip(880, 0.12, "sine", 0.16); blip(1320, 0.18, "sine", 0.14, 0.07); },
  cash() { blip(1046, 0.1, "triangle", 0.15); blip(1568, 0.16, "triangle", 0.13, 0.06); },
  complete() { [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.22, "triangle", 0.15, i * 0.1)); },
  fail() { blip(220, 0.35, "sawtooth", 0.1, 0, -110); },
  crime() { blip(196, 0.18, "square", 0.07); },
  door() { blip(160, 0.09, "square", 0.08, 0, -60); },
  // Phase 13: the Sable Line's two-tone station chime (doors opening /
  // closing) — a soft railway ding-ding, sine so it never grates.
  chime(vol = 1) { blip(1318, 0.16, "sine", 0.12 * vol); blip(988, 0.22, "sine", 0.11 * vol, 0.14); }, // Phase 57: vol — Tram.tsx passes distance
  crash() { noiseBurst(0.28, 0.32, 900); blip(90, 0.25, "sawtooth", 0.12, 0, -40); },
  thud() { noiseBurst(0.12, 0.18, 500); },
  horn(vol = 1) { blip(370, 0.38, "square", 0.07 * vol); blip(466, 0.38, "square", 0.07 * vol); }, // Phase 57: vol — traffic honks pass distance
  jump() { blip(300, 0.18, "sine", 0.1, 0, 260); },
  land() { noiseBurst(0.06, 0.07, 400); },
  click() { blip(740, 0.06, "triangle", 0.1); },
  dialogue() { blip(660, 0.07, "sine", 0.09); blip(880, 0.08, "sine", 0.07, 0.05); },
  star() { blip(523, 0.12, "square", 0.08); blip(784, 0.2, "square", 0.08, 0.09); },
  busted() { [392, 330, 262].forEach((f, i) => blip(f, 0.25, "triangle", 0.12, i * 0.14)); },
  skid() { noiseBurst(0.3, 0.1, 2600); },
  scrape() { noiseBurst(0.22, 0.12, 3400); noiseBurst(0.13, 0.07, 5400); }, // Phase 51: metal-on-wall side-swipe — two bright hiss bursts
  thunder(delaySec = 0) {
    const fire = () => { noiseBurst(0.9, 0.22, 200); blip(52, 0.9, "sine", 0.18, 0.04, -18); noiseBurst(0.4, 0.1, 500); };
    if (delaySec > 0) window.setTimeout(fire, delaySec * 1000); else fire();
  },
  playStart() {
    // poster → game transition: airy whoosh + deep impact hit
    const a = ac(); if (!a || muted) return;
    const len = Math.floor(a.sampleRate * 0.55);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 1.1;
    f.frequency.setValueAtTime(320, a.currentTime);
    f.frequency.exponentialRampToValueAtTime(2600, a.currentTime + 0.4);
    f.frequency.exponentialRampToValueAtTime(300, a.currentTime + 0.55);
    const g = a.createGain(); g.gain.value = 0.24;
    src.connect(f); f.connect(g); g.connect(sfxOut(a)); src.start();
    blip(64, 0.7, "sine", 0.4, 0.1, -26); // impact body
    noiseBurst(0.18, 0.16, 300);
  },
  fuel() { blip(520, 0.09, "sine", 0.1); blip(660, 0.09, "sine", 0.1, 0.11); blip(880, 0.14, "triangle", 0.12, 0.22); },
  // ---- Phase 3 combat / water ----
  punch() { noiseBurst(0.09, 0.13, 1400); blip(180, 0.07, "sine", 0.08, 0, -70); }, // fist swish + body
  shot() { noiseBurst(0.16, 0.4, 3400); blip(150, 0.14, "sawtooth", 0.2, 0, -95); noiseBurst(0.3, 0.1, 700, ); }, // pistol crack + tail
  smg() { noiseBurst(0.09, 0.3, 3800); blip(170, 0.08, "sawtooth", 0.15, 0, -100); }, // SMG: shorter, snappier crack
  carbine() { noiseBurst(0.12, 0.34, 2600); blip(118, 0.11, "sawtooth", 0.19, 0, -82); noiseBurst(0.22, 0.09, 520); }, // Phase 33: Kestrel Carbine — deeper body than the SMG, a shorter tail than the shotgun
  blast() { noiseBurst(0.34, 0.55, 2400); blip(95, 0.3, "sawtooth", 0.3, 0, -60); noiseBurst(0.5, 0.16, 500); }, // shotgun boom + long tail
  pop() { noiseBurst(0.2, 0.5, 1800); blip(220, 0.16, "sine", 0.25, 0, -160); noiseBurst(0.4, 0.12, 300); }, // tyre blowout on spikes
  eat() { blip(300, 0.07, "sine", 0.08); blip(240, 0.08, "sine", 0.08, 0.11); blip(340, 0.07, "sine", 0.07, 0.23); }, // vendor food: three soft bites
  dryFire() { blip(1200, 0.04, "square", 0.07); blip(900, 0.05, "square", 0.06, 0.05); },
  splash() { noiseBurst(0.45, 0.2, 900); blip(320, 0.3, "sine", 0.07, 0.05, -140); noiseBurst(0.3, 0.1, 1600); },
  glass() { noiseBurst(0.22, 0.3, 5200); noiseBurst(0.34, 0.16, 3600); blip(2400, 0.1, "triangle", 0.06, 0.02, -900); blip(3100, 0.08, "triangle", 0.05, 0.09, -1200); }, // window smash: highpass noise + falling shards
  alarm() { blip(1180, 0.14, "square", 0.06); blip(880, 0.14, "square", 0.06, 0.16); }, // car alarm chirp pair
  shout() { blip(300, 0.16, "sawtooth", 0.1, 0, 160); blip(420, 0.2, "sawtooth", 0.09, 0.14, -120); }, // startled ped shout
  // Phase 55: CROWD CHATTER — 2–4 muffled voice-like syllables, the
  // murmur of a knot of peds talking near the player. Pure
  // atmosphere: formant-ish noise, NOT voice acting — nobody is
  // saying words. GameSystems gates it (≥3 peds within 13u, on
  // foot, long random cooldown, hushed after any fresh incident).
  chatter(vol = 0.03) {
    const a = ac(); if (!a || muted) return;
    const n = 2 + Math.floor(Math.random() * 3);
    const base = 95 + Math.random() * 55; // a low voice, or a higher one
    let t0 = a.currentTime + 0.03;
    for (let i = 0; i < n; i++) {
      const dur = 0.07 + Math.random() * 0.06;
      chatterSyllable(a, t0, base * (0.94 + Math.random() * 0.14), dur, vol);
      t0 += dur + 0.03 + Math.random() * 0.05;
    }
  },
  register() { blip(1318, 0.09, "square", 0.07); blip(1760, 0.14, "square", 0.06, 0.08); noiseBurst(0.1, 0.06, 2400); }, // till drawer ding
  // ---- Phase 8: bat + fishing ----
  batSwing() { noiseBurst(0.16, 0.1, 700); blip(240, 0.14, "sine", 0.05, 0, 190); }, // wooden whoosh: low swept noise
  batHit() { noiseBurst(0.14, 0.3, 420); blip(82, 0.2, "sine", 0.22, 0, -30); }, // deep wooden THOCK — heavier than the fist thud
  castLine() { noiseBurst(0.2, 0.06, 2400); blip(900, 0.12, "sine", 0.05, 0, -350); }, // line whirring out
  bite() { blip(1180, 0.07, "sine", 0.1); blip(1180, 0.07, "sine", 0.1, 0.13); }, // bobber dip — double plip
  reel() { blip(500 + Math.random() * 120, 0.05, "square", 0.045); }, // ratchet click (called repeatedly while reeling)
  catchFish() { [659, 784, 988].forEach((f, i) => blip(f, 0.14, "triangle", 0.1, i * 0.07)); }, // little landed-it jingle
  snap() { noiseBurst(0.08, 0.2, 3000); blip(1400, 0.1, "square", 0.08, 0, -700); }, // line snapping
  // ---- Phase 53: FIGHTING feedback — the hitmarker tick (a short,
  // dry, high click that reads as "connected" without competing
  // with the impact thud under it), the DOWN sound (a falling body
  // note: low thump + a descending blip, distinct from every hit
  // tick so a knockdown is audible with eyes off the marker), the
  // blocked-hit knock (a hard, flat guard smack — no body in it),
  // and the dodge whoosh (air, no contact). ----
  hitmark() { blip(2100, 0.045, "square", 0.075); noiseBurst(0.03, 0.05, 3600); },
  pedDown() { noiseBurst(0.16, 0.26, 380); blip(150, 0.28, "sine", 0.2, 0, -95); },
  blockHit() { noiseBurst(0.07, 0.2, 900); blip(320, 0.06, "square", 0.07, 0, -60); },
  dodge() { noiseBurst(0.14, 0.07, 1500); },
  // ---- Phase 57: FOOTSTEPS — one soft tap per stride, voiced by
  // the surface underfoot (world.ts surfaceKindAt at the call site
  // in GameSystems; "floor" indoors). A filtered noise tap plus a
  // faint body thump whose pitch falls as the surface softens:
  // concrete short and bright, grass/sand longer and duller, floor
  // a quiet wooden knock. Deliberately the quietest voice in the
  // mix — it sits under everything. ----
  step(surface: "asphalt" | "dirt" | "grass" | "sand" | "floor", vol = 1) {
    const P = {
      asphalt: { cut: 1150, dur: 0.055, v: 0.05, thump: 150 },
      dirt: { cut: 750, dur: 0.075, v: 0.045, thump: 120 },
      grass: { cut: 520, dur: 0.09, v: 0.04, thump: 105 },
      sand: { cut: 640, dur: 0.1, v: 0.048, thump: 95 },
      floor: { cut: 900, dur: 0.05, v: 0.034, thump: 175 },
    }[surface];
    noiseBurst(P.dur, P.v * vol, P.cut);
    blip(P.thump, 0.05, "sine", 0.018 * vol, 0, -40);
  },
  // ---- Phase 57: the photo-mode SHUTTER — a two-part mechanical
  // click (curtain snap, then the clack) replacing the plain UI
  // click the capture used to borrow. ----
  shutter() { blip(1900, 0.03, "square", 0.09); noiseBurst(0.035, 0.12, 3200); blip(1150, 0.045, "square", 0.07, 0.055); noiseBurst(0.05, 0.07, 1800); },
  // ---- Phase 57: a distant SHIP'S HORN across the harbour — two
  // low tones together through a heavy lowpass, slow attack, so it
  // reads as far away and large. GameSystems sounds it now and
  // then while the player is within earshot of open water. ----
  shipHorn() {
    const a = ac(); if (!a || muted) return;
    for (const fq of [98, 147]) {
      const o = a.createOscillator(); const g = a.createGain();
      const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 420;
      o.type = "sawtooth"; o.frequency.value = fq;
      g.gain.setValueAtTime(0.0001, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.028, a.currentTime + 0.35);
      g.gain.setValueAtTime(0.028, a.currentTime + 1.15);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 1.9);
      o.connect(f); f.connect(g); g.connect(sfxOut(a));
      o.start(); o.stop(a.currentTime + 1.95);
    }
  },
  // ---- Phase 57: an in-world GULL — the menu theme keeps its own
  // gull on the theme bus; this one lives on the sfx bus so it can
  // cry over the docks mid-game. Same descending-chirp recipe. ----
  gull() {
    const a = ac(); if (!a || muted) return;
    const t0 = a.currentTime + 0.03;
    for (const off of [0, 0.3]) {
      const o = a.createOscillator(); const g = a.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(1420, t0 + off);
      o.frequency.exponentialRampToValueAtTime(860, t0 + off + 0.17);
      g.gain.setValueAtTime(0.0001, t0 + off);
      g.gain.exponentialRampToValueAtTime(0.02, t0 + off + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.22);
      o.connect(g); g.connect(sfxOut(a)); o.start(t0 + off); o.stop(t0 + off + 0.26);
    }
  },
};
export function isMenuThemePlaying() { return themeTimer !== null; }
// ---------------------------------------------------------------------------
// Opening theme — "Port Sable Sunset": an ORIGINAL composition written for
// Harborfall, rebuilt as a full GTA-style LOADING GROOVE: funk/coastal
// rhythm section at 102 BPM (four-on-the-floor kick, snare 2&4, swung hats,
// shaker 16ths, conga/tumba), a syncopated octave-jumping bassline, rhodes
// chord stabs, a muted wah-pluck riff, warm pads and the original sax-style
// lead hook + answering phrase. 8-bar loop in 4 sections:
//   bars 1-2 INTRO (pads + groove) · 3-4 MAIN (lead hook)
//   bars 5-6 BREAKDOWN (bass/percussion/stabs/wah) · 7-8 REPRISE (answer)
// Plus menu ambience under the music: soft waves + sparse distant gulls.
// Not based on any other game's music. Pure WebAudio, no audio files.
// ---------------------------------------------------------------------------
let themeMaster: GainNode | null = null;
let themeTimer: number | null = null;
let themeStep = 0;
let themeNextTime = 0;
let ambNodes: { stop: () => void } | null = null;
const THEME_BPM = 102;
const STEP_DUR = 60 / THEME_BPM / 4; // 16th notes
const LOOP_STEPS = 128; // 8 bars × 16
const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
// Bars cycle: Fmaj7 | Dm9 | Bbmaj7 | Cmaj7 — roots + chord tones (MIDI)
const BARS = [
  { root: 29, chord: [53, 57, 60, 64] }, // F
  { root: 26, chord: [50, 53, 57, 60] }, // Dm
  { root: 34, chord: [58, 62, 65, 69] }, // Bb
  { root: 36, chord: [60, 64, 67, 71] }, // C
];
// Original lead hook (the old theme's melody, ×2 from 8ths onto 16ths) —
// played in the MAIN section (bars 3-4 = steps 32..63 of the loop)
const MELODY: Record<number, number> = {
  0: 77, 4: 76, 8: 74, 12: 72, 16: 74, 22: 76, 28: 79, 30: 76,
};
// Answering phrase (REPRISE, bars 7-8 = steps 96..127) — original variation
const ANSWER: Record<number, number> = {
  0: 81, 4: 79, 8: 77, 12: 79, 16: 76, 22: 74, 28: 76, 30: 72,
};
// Syncopated bassline per bar (16th step → semitone offset from root+24)
const BASSLINE: Record<number, number> = { 0: 0, 3: 0, 6: 12, 8: 0, 10: 0, 11: 7, 14: 12 };
function toneAt(t: number, freq: number, dur: number, type: OscillatorType, vol: number, cutoff = 2400, vibrato = 0) {
  const a = ctx; if (!a || !themeMaster) return;
  const o = a.createOscillator(); const g = a.createGain(); const f = a.createBiquadFilter();
  o.type = type; o.frequency.value = freq; f.type = "lowpass"; f.frequency.value = cutoff;
  let vib: OscillatorNode | null = null;
  if (vibrato > 0) { vib = a.createOscillator(); const vg = a.createGain(); vib.frequency.value = 5.2; vg.gain.value = vibrato; vib.connect(vg); vg.connect(o.frequency); vib.start(t); vib.stop(t + dur); }
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + Math.min(0.08, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(f); f.connect(g); g.connect(themeMaster);
  o.start(t); o.stop(t + dur + 0.05);
}
function noiseAt(t: number, dur: number, type: BiquadFilterType, freq: number, vol: number) {
  const a = ctx; if (!a || !themeMaster) return;
  const len = Math.max(1, Math.floor(a.sampleRate * dur)); const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = a.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(themeMaster); src.start(t);
}
function drumAt(t: number, kind: "kick" | "hat" | "openhat" | "snare" | "shaker" | "congaHi" | "congaLo") {
  const a = ctx; if (!a || !themeMaster) return;
  if (kind === "kick") {
    const o = a.createOscillator(); const g = a.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g); g.connect(themeMaster); o.start(t); o.stop(t + 0.2); return;
  }
  if (kind === "congaHi" || kind === "congaLo") {
    // synthesised membrane hit: pitch-dropping sine + a skin slap of noise
    const o = a.createOscillator(); const g = a.createGain();
    const f0 = kind === "congaHi" ? 210 : 150;
    o.type = "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.55, t + 0.09);
    g.gain.setValueAtTime(kind === "congaHi" ? 0.16 : 0.19, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g); g.connect(themeMaster); o.start(t); o.stop(t + 0.16);
    noiseAt(t, 0.03, "bandpass", 2400, 0.05); return;
  }
  if (kind === "snare") { noiseAt(t, 0.11, "bandpass", 1800, 0.2); return; }
  if (kind === "hat") { noiseAt(t, 0.045, "highpass", 7200, 0.1); return; }
  if (kind === "openhat") { noiseAt(t, 0.16, "highpass", 6800, 0.08); return; }
  noiseAt(t, 0.05, "highpass", 5200, 0.045); // shaker
}
function wahAt(t: number, freq: number) {
  // muted guitar-ish pluck: short saw through a sweeping bandpass ("wah")
  const a = ctx; if (!a || !themeMaster) return;
  const o = a.createOscillator(); o.type = "sawtooth"; o.frequency.value = freq;
  const f = a.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 5;
  f.frequency.setValueAtTime(650, t);
  f.frequency.exponentialRampToValueAtTime(2600, t + 0.05);
  f.frequency.exponentialRampToValueAtTime(620, t + 0.17);
  const g = a.createGain();
  g.gain.setValueAtTime(0.085, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  o.connect(f); f.connect(g); g.connect(themeMaster); o.start(t); o.stop(t + 0.2);
}
function stabAt(t: number, notes: number[]) {
  // rhodes-style stab: triangle + slightly detuned twin, short and off-beat
  for (const n of notes) {
    toneAt(t, midi(n), 0.22, "triangle", 0.05, 1900);
    toneAt(t, midi(n) * 1.004, 0.18, "sine", 0.028, 1900);
  }
}
function scheduleStep(step: number, t: number) {
  const bar = Math.floor(step / 16); // 0..7
  const s = step % 16;
  const B = BARS[bar % 4];
  const section = bar < 2 ? 0 : bar < 4 ? 1 : bar < 6 ? 2 : 3; // intro/main/breakdown/reprise
  const swing = s % 2 === 1 ? 0.012 : 0; // gentle 16th swing on odd steps
  const tt = t + swing;
  // pads: full-bar warm wash (softer in the breakdown)
  if (s === 0) for (const n of B.chord) toneAt(t, midi(n), STEP_DUR * 16 * 0.95, "triangle", section === 2 ? 0.032 : 0.05, 1150);
  // bassline — the groove's identity (all sections, drops out nowhere)
  const bass = BASSLINE[s];
  if (bass !== undefined) toneAt(tt, midi(B.root + 24 + bass), STEP_DUR * 1.7, "sine", 0.21, 520);
  // drums
  if (s % 4 === 0 && !(section === 0 && bar === 0)) drumAt(tt, "kick"); // four on the floor
  if (s === 4 || s === 12) drumAt(tt, "snare");
  if (s % 2 === 0) drumAt(tt, "hat");
  if (s === 14 && section !== 0) drumAt(tt, "openhat");
  drumAt(tt, "shaker"); // 16ths throughout
  if (s === 3 || s === 10) drumAt(tt, "congaHi");
  if (s === 6 || s === 12) drumAt(tt, "congaLo");
  // rhodes stabs on off-beats (main/breakdown/reprise)
  if ((s === 7 || s === 10) && section !== 0) stabAt(tt, [B.chord[1], B.chord[2], B.chord[3]]);
  // wah pluck riff — chord-tone rhythm figure, busiest in the breakdown
  const wahSteps = section === 2 ? [2, 5, 9, 13] : section === 0 ? [] : [5, 13];
  if (wahSteps.includes(s)) wahAt(tt, midi(B.chord[[2, 1, 3, 2][wahSteps.indexOf(s)]] + 12));
  // lead hook + answer (sax-style, vibrato)
  if (section === 1) { const lead = MELODY[step - 32]; if (lead) toneAt(t, midi(lead), STEP_DUR * 3.4, "sawtooth", 0.05, 1600, 4); }
  if (section === 3) { const lead = ANSWER[step - 96]; if (lead) toneAt(t, midi(lead), STEP_DUR * 3.4, "sawtooth", 0.05, 1600, 4); }
}
function startAmbience() {
  // menu ambience under the music: looping soft waves (LFO-swelled filtered
  // noise) + sparse gull chirps scheduled from the theme tick.
  const a = ctx; if (!a || !themeMaster || ambNodes) return;
  const master = themeMaster;
  const len = a.sampleRate * 3;
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  let v = 0;
  for (let i = 0; i < len; i++) { v = v * 0.98 + (Math.random() * 2 - 1) * 0.02; d[i] = v * 8; } // brownish wash
  const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
  const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 480;
  const g = a.createGain(); g.gain.value = 0.035;
  const lfo = a.createOscillator(); lfo.frequency.value = 0.09;
  const lfoG = a.createGain(); lfoG.gain.value = 0.02;
  lfo.connect(lfoG); lfoG.connect(g.gain);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(); lfo.start();
  ambNodes = { stop: () => { try { src.stop(); lfo.stop(); } catch { /* already stopped */ } } };
}
let gullNext = 0;
function maybeGull() {
  const a = ctx; if (!a || !themeMaster) return;
  if (a.currentTime < gullNext) return;
  gullNext = a.currentTime + 6 + Math.random() * 11;
  // distant gull: two descending chirps through the theme bus
  const t0 = a.currentTime + 0.05;
  for (const off of [0, 0.28]) {
    const o = a.createOscillator(); const g = a.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(1480, t0 + off);
    o.frequency.exponentialRampToValueAtTime(880, t0 + off + 0.16);
    g.gain.setValueAtTime(0.0001, t0 + off);
    g.gain.exponentialRampToValueAtTime(0.016, t0 + off + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.2);
    o.connect(g); g.connect(themeMaster); o.start(t0 + off); o.stop(t0 + off + 0.24);
  }
}
export function startMenuTheme() {
  const a = ac(); if (!a || themeTimer !== null) return;
  themeMaster = a.createGain(); themeMaster.gain.value = muted ? 0 : 0.5; themeMaster.connect(masterOut(a));
  themeStep = 0; themeNextTime = a.currentTime + 0.06;
  startAmbience();
  themeTimer = window.setInterval(() => {
    if (!ctx || !themeMaster) return;
    while (themeNextTime < ctx.currentTime + 0.18) { scheduleStep(themeStep, themeNextTime); themeStep = (themeStep + 1) % LOOP_STEPS; themeNextTime += STEP_DUR; }
    maybeGull();
  }, 90);
}
export function stopMenuTheme() {
  if (themeTimer !== null) { window.clearInterval(themeTimer); themeTimer = null; }
  if (ambNodes) { ambNodes.stop(); ambNodes = null; }
  if (ctx && themeMaster) { const g = themeMaster; g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4); window.setTimeout(() => g.disconnect(), 500); }
  themeMaster = null;
}

// ---------------------------------------------------------------------------
// Phase 23: CLUB SOLACE BASS — a small ORIGINAL two-bar bass loop that
// runs only while the player is inside the club (Interiors.tsx starts
// and stops it on the room transition). Same scheduler idiom as the
// menu theme, a fraction of the size: a 116 BPM eighth-note grid, a
// syncopated A-minor bass figure, a soft four-on-the-floor kick and a
// whisper of hat. Not based on any other work; pure WebAudio.
// ---------------------------------------------------------------------------
let clubMaster: GainNode | null = null;
let clubTimer: number | null = null;
let clubStep = 0;
let clubNextTime = 0;
const CLUB_BPM = 116;
const CLUB_STEP_DUR = 60 / CLUB_BPM / 2; // eighth notes
const CLUB_BASS: Record<number, number> = { 0: 33, 3: 33, 6: 36, 7: 34, 8: 33, 11: 31, 12: 38, 14: 36 }; // MIDI, A1 figure
function clubNoteAt(t: number, freq: number, dur: number, vol: number) {
  const a = ctx; if (!a || !clubMaster) return;
  const o = a.createOscillator(); const g = a.createGain(); const f = a.createBiquadFilter();
  o.type = "sine"; o.frequency.value = freq; f.type = "lowpass"; f.frequency.value = 300;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(f); f.connect(g); g.connect(clubMaster);
  o.start(t); o.stop(t + dur + 0.05);
}
function clubKickAt(t: number) {
  const a = ctx; if (!a || !clubMaster) return;
  const o = a.createOscillator(); const g = a.createGain();
  o.type = "sine"; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.11);
  g.gain.setValueAtTime(0.32, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
  o.connect(g); g.connect(clubMaster); o.start(t); o.stop(t + 0.18);
}
function scheduleClubStep(step: number, t: number) {
  const s = step % 16;
  const bass = CLUB_BASS[s];
  if (bass !== undefined) clubNoteAt(t, midi(bass + 12), CLUB_STEP_DUR * 1.6, 0.5);
  if (s % 4 === 0) clubKickAt(t);
}
export function startClubBass() {
  const a = ac(); if (!a || clubTimer !== null) return;
  clubMaster = a.createGain(); clubMaster.gain.value = muted ? 0 : 0.4; clubMaster.connect(masterOut(a));
  clubStep = 0; clubNextTime = a.currentTime + 0.06;
  clubTimer = window.setInterval(() => {
    if (!ctx || !clubMaster) return;
    while (clubNextTime < ctx.currentTime + 0.15) { scheduleClubStep(clubStep, clubNextTime); clubStep += 1; clubNextTime += CLUB_STEP_DUR; }
  }, 80);
}
export function isClubBassPlaying() { return clubTimer !== null; }
export function stopClubBass() {
  if (clubTimer !== null) { window.clearInterval(clubTimer); clubTimer = null; }
  if (ctx && clubMaster) { const g = clubMaster; g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25); window.setTimeout(() => g.disconnect(), 350); }
  clubMaster = null;
}

/** Phase 57: the nearest active patrol unit's distance, fed by
 * GameSystems (which already computes nearestCop for the bust
 * block) so the wail below can be positional. audio.ts cannot read
 * the store — store.ts imports sfx from here — so the distance
 * arrives through this setter, the setJobSiren pattern. */
let sirenDist = 999;
let sirenPrevDist = -1;
let sirenPrevT = 0;
export function setSirenProximity(d: number) { sirenDist = d; }

/** Call every ~200ms from HUD loop: siren when wanted.
 * Phase 51: the ENGINE voice moved out of here — it is RPM-based
 * now and needs per-frame throttle/gear resolution, so Vehicle.tsx
 * drives engineVoice()/windVoice() from its frame loop instead.
 * (Before Phase 51 this function ran a single sawtooth whose pitch
 * was linear in road speed — no gears, no throttle.)
 * Phase 57: the wail is POSITIONAL. Until now it played at one
 * fixed quiet volume whenever wanted > 0 — a unit two districts
 * away sounded exactly like one on your bumper. Now its gain
 * follows the nearest unit's distance (full at point-blank, gone
 * by ~85u) and its pitch carries a mild true Doppler from the
 * closing rate between ticks (a unit gaining on you bends up to
 * +6%, one falling behind bends down). The player's own service
 * siren (jobSiren with no wanted level) reads as 5u away — it is
 * mounted on your roof, after all. The gain runs through the sfx
 * bus, so hiding indoors muffles the wail outside like everything
 * else out there. */
export function audioTick(driving: boolean, speedKph: number, wanted: number) {
  const a = ac(); if (!a) return;
  void driving; void speedKph; // kept in the signature for the HUD caller; the engine no longer reads them here
  if ((wanted > 0 || jobSiren) && !muted) {
    if (!sirenOsc || !sirenGain) {
      const osc = a.createOscillator(); const gain = a.createGain();
      osc.type = "triangle"; gain.gain.value = 0.02;
      osc.connect(gain); gain.connect(sfxOut(a)); osc.start();
      sirenOsc = osc; sirenGain = gain;
    }
    const dist = jobSiren && wanted === 0 ? 5 : sirenDist;
    const prox = Math.max(0, 1 - dist / 85);
    let dop = 1;
    const now = a.currentTime;
    if (sirenPrevDist >= 0 && now > sirenPrevT + 0.05) {
      const closing = (sirenPrevDist - dist) / (now - sirenPrevT); // u/s, + = gaining on you
      dop = 1 + Math.max(-0.06, Math.min(0.06, closing * 0.004));
    }
    sirenPrevDist = dist; sirenPrevT = now;
    sirenTimer += 0.2; sirenOsc.frequency.value = (700 + Math.sin(sirenTimer * 4.2) * 220) * dop;
    if (sirenGain) sirenGain.gain.value = 0.055 * Math.pow(prox, 1.5);
  } else if (sirenGain) { sirenGain.gain.value = 0; sirenPrevDist = -1; }
}

// ---------------------------------------------------------------------------
// Phase 51: ENGINE VOICE — an RPM model, not a speed loop. The caller
// (Vehicle.tsx, per frame) passes the driven vehicle's speed as a
// fraction of its own top speed plus a throttle load. Five gear
// bands span the range: revs sweep each band and DROP at the shift,
// so the note follows the engine, not the road — it blips up under
// throttle at a standstill, falls as you lift off, and steps down a
// gear's worth at every shift point. One sawtooth through a lowpass
// whose cutoff opens with revs + load; pitchMul voices the kinds
// (motorcycle higher, boats lower). Pure synthesis, no samples.
// ---------------------------------------------------------------------------
const rpmState = { rpm: 0.22 };
export function engineVoice(dt: number, on: boolean, speedFrac: number, load: number, pitchMul = 1) {
  const a = ac(); if (!a) return;
  if (!on || muted) { if (engineGain) engineGain.gain.value = 0; rpmState.rpm = 0.22; return; }
  if (!engineOsc || !engineGain || !engineFilter) {
    const osc = a.createOscillator(); const gain = a.createGain();
    const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 420;
    osc.type = "sawtooth"; gain.gain.value = 0;
    osc.connect(f); f.connect(gain); gain.connect(masterOut(a)); osc.start();
    engineOsc = osc; engineGain = gain; engineFilter = f;
  }
  const sf = Math.min(1, Math.max(0, speedFrac));
  const band = Math.min(4.999, sf * 5);
  const inBand = band - Math.floor(band); // 0 at the shift point → 1 at the next
  const target = 0.24 + inBand * 0.71 + load * 0.05;
  // revs climb fast under load and fall slower off it (engine braking)
  const rate = target > rpmState.rpm ? 6.5 : 3.0;
  rpmState.rpm += (target - rpmState.rpm) * Math.min(1, rate * Math.max(dt, 0.001));
  const rpm = rpmState.rpm;
  engineOsc.frequency.value = (46 + rpm * 168) * pitchMul;
  engineFilter.frequency.value = 280 + rpm * 950 + load * 420;
  engineGain.gain.value = 0.026 + rpm * 0.02 + load * 0.013;
}

// ---------------------------------------------------------------------------
// Phase 51: WIND VOICE — a looped noise buffer through a bandpass,
// gain and brightness rising with speed. The caller passes amt
// 0..1 (already kind-scaled: boats get 0 — they have the water —
// and the bicycle a whisper). One persistent source node, started
// once; silence is a gain of 0, never a stop/start churn.
// ---------------------------------------------------------------------------
export function windVoice(on: boolean, amt: number) {
  const a = ac(); if (!a) return;
  if (!on || muted || amt <= 0.01) { if (windGain) windGain.gain.value = 0; return; }
  if (!windSrc || !windFilter || !windGain) {
    const len = a.sampleRate * 2;
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = a.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 0.7; f.frequency.value = 600;
    const g = a.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(masterOut(a)); src.start();
    windSrc = src; windFilter = f; windGain = g;
  }
  windFilter.frequency.value = 480 + amt * 1500;
  windGain.gain.value = Math.pow(amt, 1.6) * 0.15;
}

// ---------------------------------------------------------------------------
// Phase 57: RAIN VOICE — until now the rain was silent: Weather.tsx
// drew the particle field and shaped the fog, and the only weather
// sound in the game was thunder. This is the wind voice's sibling:
// one looped noise buffer through a lowpass, started once, whose
// gain follows G.rainAmt — the exact value that drives the
// particles — so the sound builds and dies with the rain you see.
// Indoors it ducks to a muffled patter (×0.3): you hear the rain on
// the roof, not in the room. Weather.tsx calls it every frame.
// ---------------------------------------------------------------------------
let rainSrc: AudioBufferSourceNode | null = null; let rainFilter: BiquadFilterNode | null = null; let rainGain: GainNode | null = null;
export function rainVoice(amt: number, indoors: boolean) {
  const a = ac(); if (!a) return;
  const target = !muted && amt > 0.02 ? Math.pow(Math.min(1, amt), 1.25) * 0.13 * (indoors ? 0.3 : 1) : 0;
  if (target <= 0) { if (rainGain) rainGain.gain.value = 0; return; }
  if (!rainSrc || !rainFilter || !rainGain) {
    const len = a.sampleRate * 2;
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    let v = 0;
    for (let i = 0; i < len; i++) { v = v * 0.55 + (Math.random() * 2 - 1) * 0.45; d[i] = v; } // softened wash, less hiss than white noise
    const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 1500;
    const g = a.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(masterOut(a)); src.start();
    rainSrc = src; rainFilter = f; rainGain = g;
  }
  rainGain.gain.value = target;
}
