// The reel-in fight as pure math: distance, line tension, line integrity
// and fish stamina, stepped by dt. The renderer only draws the result;
// the tests can play whole fights headlessly.
//
// The bargain: holding reel brings the fish in but winds tension up;
// easing off lets tension fall while a fresh fish takes line back.
// Fish surge in bursts, telegraphed a breath ahead, and a line held in
// the red frays until it snaps.
import { clamp } from './rng.js';
import { lineStats, rodStats } from './economy.js';

export function createFight({ species, specimen, distanceM, kit }) {
  const sizeFactor = clamp(0.55 + Math.sqrt(specimen.weightKg) * 0.32, 0.6, 1.5);
  return {
    speciesId: species.id,
    strength: species.strength * sizeFactor,
    startDistance: distanceM,
    distance: distanceM,
    tension: 0.32,
    integrity: lineStats(kit.line).integrity,
    snapAt: lineStats(kit.line).snapAt,
    reelRate: rodStats(kit.rod).reelRate,
    stamina: 1,
    surgeIn: 2.2,      // seconds until the next surge warning
    surgeWarn: 0,      // >0 while the fish is about to run
    surging: 0,        // >0 while it runs
    elapsed: 0,
    outcome: null,     // 'caught' | 'snapped' | 'escaped'
  };
}

// Advance the fight. rngFloat is one 0..1 draw, used only to schedule
// surges, so tests can script a fish that always (or never) runs.
export function stepFight(f, reeling, dt, rngFloat = 0.5) {
  if (f.outcome) return f;
  f.elapsed += dt;

  // Surge scheduling: warn, then run, then rest.
  if (f.surging > 0) f.surging -= dt;
  else if (f.surgeWarn > 0) {
    f.surgeWarn -= dt;
    if (f.surgeWarn <= 0) f.surging = 0.9 + f.strength * 0.7;
  } else {
    f.surgeIn -= dt * (0.4 + f.stamina);
    if (f.surgeIn <= 0) {
      f.surgeWarn = 0.65;
      f.surgeIn = 2.4 + rngFloat * 3.2;
    }
  }
  const surgeMult = f.surging > 0 ? 1.85 : 1;
  const pull = f.strength * (0.35 + 0.75 * f.stamina) * surgeMult;

  if (reeling) {
    // Winding against a strong, fresh fish mostly winds up the line.
    const gain = f.reelRate * clamp(1.15 - pull, 0.12, 1);
    f.distance -= gain * dt;
    f.tension += (0.16 + pull * 0.42) * dt;
  } else {
    // Easing off: tension bleeds away, a fresh fish takes line back.
    f.tension -= 0.55 * dt;
    f.distance += Math.max(0, pull - 0.32) * 3.4 * dt;
  }
  f.tension = clamp(f.tension, 0.04, 1.15);

  // Stamina drains fastest while the line is worked in the green zone.
  const inGreen = f.tension >= 0.3 && f.tension <= 0.85;
  f.stamina = clamp(f.stamina - dt * (inGreen ? 0.055 + f.tension * 0.05 : 0.012), 0, 1);
  if (f.stamina <= 0.05 && reeling) f.distance -= f.reelRate * 0.7 * dt; // spent fish slides in

  // A line held past its rating frays; at full stretch it parts at once
  // unless the line is fine enough to live above 1.0 briefly.
  if (f.tension > f.snapAt) f.integrity -= dt * (0.35 + (f.tension - f.snapAt) * 2.2);
  if (f.tension >= 1.12 || f.integrity <= 0) f.outcome = 'snapped';
  else if (f.distance <= 1.1) f.outcome = 'caught';
  else if (f.distance > f.startDistance + 20 || f.distance > 62) f.outcome = 'escaped';
  f.distance = Math.max(0, f.distance);
  return f;
}

// Tension zones for the meter and the rod bend: 0 slack, 1 green,
// 2 amber, 3 red.
export function tensionZone(tension, snapAt = 0.9) {
  if (tension < 0.28) return 0;
  if (tension <= 0.78) return 1;
  if (tension <= snapAt) return 2;
  return 3;
}
