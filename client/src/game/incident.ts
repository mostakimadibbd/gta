// Harborfall — Phase 55: THE INCIDENT RECORD — the last loud thing
// that happened in the city, stamped by whoever made it happen and
// consumed by GameSystems' world step, exactly on the Phase 22 HORN
// pattern (a module-level record + a change counter; the world step
// reacts once per stamp).
//
// Stamped for:
//   · "shot"  — a gun fired (Combat's fire(), beside the
//     addCrime("shoot") that already flowed through the one witness
//     choke point — addCrime → applyCrime → Phase 29 heat);
//   · "crash" — a real vehicle impact (GameSystems' collision
//     resolver, damage > 5, beside the crash sound);
//   · "brawl" — a street fight actually starting (Combat's provoke,
//     when a brawler's brawlUntil transitions from idle to live).
//
// What the reactions DO with it (all in GameSystems): traffic
// panics or brakes, a few nearby peds stop and gawk (some film it).
// What they NEVER do: add crime, wanted or heat of their own. The
// event itself already went through the choke point at its source;
// a startled driver or a filming bystander earning the player a
// star would be a second, silent crime path — the Phase 22 horn
// rule, applied to louder things. NPCs have no crime path at all:
// a panicked car that runs a red is fleeing on the same channel
// traffic has used since Phase 6, and if the PLAYER hits it, the
// existing collision resolver charges the player, as always.
import { G } from "./store";

export const INCIDENT = {
  /** change counter — GameSystems reacts when this increments */
  seq: 0,
  x: 0, z: 0,
  /** G.timeS at the stamp — reactions and the chatter hush read it */
  at: -99,
  kind: "shot" as "shot" | "crash" | "brawl",
  /** a suppressed weapon is quieter: panic radii shrink */
  quiet: false,
};

/** Stamp the record. Called from Combat (shot / brawl) and from
 * GameSystems' collision resolver (crash) — the two places the
 * event itself is already known and already criminated. */
export function stampIncident(kind: "shot" | "crash" | "brawl", x: number, z: number, quiet = false) {
  INCIDENT.kind = kind;
  INCIDENT.x = x; INCIDENT.z = z;
  INCIDENT.at = G.timeS;
  INCIDENT.quiet = quiet;
  INCIDENT.seq += 1;
}
