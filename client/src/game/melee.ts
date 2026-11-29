// Harborfall — Phase 53: MELEE. One table for hand-to-hand fighting,
// read by BOTH directions of a brawl: Combat.tsx resolves the
// player's strikes from it, and GameSystems.tsx resolves the
// brawler peds' strikes against the player from the same rows — so
// the damage a ped's swing deals to Rayan is the number in the same
// row the player's swing uses, not a second tuned-by-feel value.
//
// How a "person" absorbs a hit differs by side, and the table is
// honest about it: the player has health points, so `dmg` is health.
// Peds have no health bar anywhere in this game (guns down them by
// duration, cars by duration) — for melee they accumulate `dmg`
// against a TOUGHNESS threshold and go down when it is met, for the
// down durations the fist/bat have always used. The numbers are the
// same; the bookkeeping each side already had is what differs.
//
// The moves:
//   light    — the jab/hook of the 3-hit chain (chain steps 1–2)
//   finisher — chain step 3: heavier, real knockback, longer down
//   heavy    — the charged swing (press, hold ≥ 0.30 s, release)
//   npcSwing — a brawler ped's only move. It deliberately shares
//              the light row's damage: a local's jab hurts Rayan
//              exactly as much as Rayan's jab hurts the local's
//              toughness ledger. Its range/wind-up are the ped-side
//              presentation of the same reach the player's light
//              uses (2.0u strike range, resolved at contact).
import { G } from "./store";

export const MELEE = {
  light: { range: 2.0, perp: 0.9, cd: 0.30, dmg: 5, staggerS: 0.45, knock: 1.4 },
  finisher: { range: 2.05, perp: 0.95, cd: 0.38, dmg: 8, staggerS: 0.55, knock: 4.2 },
  heavy: { range: 2.15, perp: 1.0, cd: 0.55, dmg: 12, staggerS: 0.7, knock: 5.0 },
  /** The bat's damage per move (a swung bat is not a fist): one
   * bat light (11) still downs a civilian in one swing, as it
   * always has; a bat heavy (24) downs even a brawler. The bat
   * also swings slower — Combat scales its cooldowns ×1.7. */
  bat: { light: 11, finisher: 14, heavy: 24 },
  /** Accumulated melee damage a ped absorbs before going down. */
  toughness: { civilian: 10, brawler: 22 },
  /** How long accumulated damage lingers before the ped "shakes it
   * off" and the ledger resets (seconds without a landed hit). */
  ledgerWindowS: 6,
  /** Down durations (s) when the ledger fills — the values the
   * pre-Phase-53 punch/bat already used, strength bonus included. */
  downS: { fist: 4, fistStrong: 5.5, bat: 6, batStrong: 7, finisherBonus: 1, heavyBonus: 0.5 },
  /** Gym strength (≥ 50) adds flat damage per landed hit, the
   * melee echo of the longer downs it already granted. */
  strengthBonusDmg: 2,
  /** BLOCK: hold aim (or the touch BLOCK button) with fists/bat
   * out. A blocked swing deals this fraction, never staggers the
   * player, and costs the blocker a little stamina. It does
   * nothing against bullets (no NPC fires any — Phase 33 census)
   * and nothing against arrest: the bust meter ignores it. */
  blockMul: 0.25,
  blockStaminaCost: 4,
  /** DODGE: a quick 2.7u step (K / pad R3 / touch DODGE / middle
   * click). Brief melee i-frames — a brawler's swing landing
   * inside the window whiffs. Costs stamina; an empty tank means
   * no dodge, same rule as sprint. */
  dodgeCost: 16,
  dodgeDist: 2.7,
  dodgeDurS: 0.34,
  dodgeIframeS: 0.38,
  /** A brawler ped's swing at the player (damage = the light row). */
  npcSwing: { range: 2.1, resolveRange: 2.35, windupS: 0.22, recoverS: 1.05, dmg: 5 },
  /** Brawler temperament: the chance a struck brawler stands and
   * fights instead of running; a brawler who watches you drop
   * someone at arm's length joins less eagerly. Concurrent
   * brawlers are capped so a crowd never becomes a mob. */
  brawlChanceStruck: 0.65,
  brawlChanceWitness: 0.4,
  brawlMaxConcurrent: 3,
  brawlDurationS: 14,
} as const;

/** Ask Player (the movement owner) for a dodge on its next step.
 * Every dodge input — K, gamepad R3, the touch DODGE button,
 * middle-click — lands here as one timestamp; Player consumes it,
 * picks the direction from the live movement input (or facing),
 * checks the landing and charges the stamina. A request made
 * mid-air / swimming / driving simply expires unconsumed. */
export function requestDodge() {
  G.dodgeReqAt = performance.now() / 1000;
}
