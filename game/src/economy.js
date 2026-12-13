// The dockside economy: what a fish is worth, what the shop sells, and
// the day's ledger arithmetic. Pure functions over plain state so the
// tests can run the shop without a canvas.
import { speciesById } from './fish.js';

// Coins a specimen fetches: species price per kilo, quality multiplier,
// and a trophy premium for the top end of the size range.
export function valueOf(specimen) {
  const s = speciesById(specimen.speciesId);
  const base = s.price * specimen.weightKg * (specimen.qualityMult ?? 1);
  return Math.max(2, Math.round(base * (specimen.trophy ? 1.6 : 1)));
}

export function creelValue(creel) {
  return creel.reduce((sum, f) => sum + valueOf(f), 0);
}

// Upgrade ladders. Index = tier owned; each entry after the first is the
// next thing on the shelf, with the price to step up to it.
export const LADDERS = {
  rod: [
    { name: 'Hazel Switch', note: 'Cut from the hedge. Honest, whippy.', price: 0 },
    { name: 'Split-Cane Rod', note: 'Longer casts, quicker winding.', price: 120 },
    { name: 'Carbon Ledger Rod', note: 'Feather-light, stubborn backbone.', price: 320 },
    { name: 'Heronmere Master Rod', note: 'The shopkeeper\u2019s own. He sighs selling it.', price: 750 },
  ],
  line: [
    { name: 'Garden Twine', note: 'It has held beans. It may hold fish.', price: 0 },
    { name: 'Braided Silk Line', note: 'Forgives a surge or two.', price: 90 },
    { name: 'Woven Pike Wire', note: 'For fish with opinions and teeth.', price: 240 },
    { name: 'Moonspun Line', note: 'Nearly invisible. Nearly unbreakable.', price: 560 },
  ],
  lure: [
    { name: 'Bent Spoon', note: 'Wobbles bravely. Sinks shallow.', price: 0 },
    { name: 'Copper Spinner', note: 'Flash at mid-depth; rare fish notice.', price: 80 },
    { name: 'Glass Minnow', note: 'Deep-diving, lifelike, lucky.', price: 210 },
    { name: 'Ember Fly', note: 'Tied at dusk. The koi cannot leave it alone.', price: 480 },
  ],
};

export const CONSUMABLES = [
  { id: 'bait', name: 'Tin of Sweetcorn Bait', note: '+6 baited casts. Bites come quicker.', price: 25, amount: 6 },
  { id: 'coffee', name: 'Flask of Dock Coffee', note: 'Stay out one extra hour today.', price: 30, amount: 1 },
];

// What each tier does, in one place the fight and casting code share.
export const rodStats = (tier) => ({ maxCastM: 27 + tier * 5, reelRate: 2.6 + tier * 0.55 });
export const lineStats = (tier) => ({ snapAt: 0.9 + tier * 0.035, integrity: 1 + tier * 0.45 });
export const lureStats = (tier) => ({ depthFrac: [0.3, 0.48, 0.68, 0.55][tier], attraction: 1 + tier * 0.22 });

// The shop shelf for a given purse and kit: next rung of each ladder plus
// the consumables, each marked affordable or not.
export function shopShelf(state) {
  const rows = [];
  for (const kind of ['rod', 'line', 'lure']) {
    const tier = state.kit[kind];
    const next = LADDERS[kind][tier + 1];
    rows.push({
      id: kind, kind, owned: LADDERS[kind][tier].name, tier,
      name: next ? next.name : 'Top of the shelf',
      note: next ? next.note : 'Nothing finer is sold here.',
      price: next ? next.price : null,
      affordable: next ? state.coins >= next.price : false,
    });
  }
  for (const c of CONSUMABLES) {
    rows.push({ ...c, kind: 'consumable', affordable: state.coins >= c.price });
  }
  return rows;
}

// Buy one shelf row. Returns {ok, reason}; mutates state only on success.
export function buy(state, id) {
  const row = shopShelf(state).find((r) => r.id === id);
  if (!row) return { ok: false, reason: 'Not on the shelf.' };
  if (row.price == null) return { ok: false, reason: 'Already the finest here.' };
  if (state.coins < row.price) return { ok: false, reason: `Short ${row.price - state.coins} coins.` };
  state.coins -= row.price;
  if (row.kind === 'consumable') {
    if (id === 'bait') state.bait += row.amount;
    if (id === 'coffee') state.extraHours += row.amount;
  } else {
    state.kit[row.kind] += 1;
  }
  return { ok: true, reason: `Bought ${row.name}.` };
}

// Sell everything in the creel at full listed value.
export function sellCreel(state) {
  const total = creelValue(state.creel);
  const count = state.creel.length;
  state.coins += total;
  state.soldToday += total;
  state.creel = [];
  return { total, count };
}

// Releasing a fish pays in goodwill: a few coins from the lake warden's
// tin, scaled by rarity, and it still counts in the journal.
export function releaseValue(specimen) {
  return 4 + speciesById(specimen.speciesId).rarity * 3;
}

// The day's worth, the number the ledger and the summary agree on:
// coins banked from sales today plus the creel still unsold.
export function dayWorth(state) {
  return state.soldToday + creelValue(state.creel);
}

export const GOALS = [
  { id: 'five', label: 'Land 5 fish', reward: 60, test: (s) => s.caughtToday >= 5 },
  { id: 'trio', label: 'Catch 3 different species', reward: 80, test: (s) => s.speciesToday.size >= 3 },
  { id: 'rare', label: 'Land a rare fish (4 stars +)', reward: 120, test: (s) => s.bestRarityToday >= 4 },
  { id: 'worth', label: 'Day worth 300 coins', reward: 100, test: (s) => dayWorth(s) >= 300 },
];

// Newly completed goals since the last check; pays rewards into the purse.
export function settleGoals(state) {
  const done = [];
  for (const g of GOALS) {
    if (!state.goalsDone.has(g.id) && g.test(state)) {
      state.goalsDone.add(g.id);
      state.coins += g.reward;
      done.push(g);
    }
  }
  return done;
}

export function dayGrade(worth, goalsDone) {
  if (worth >= 650 && goalsDone >= 3) return 'S';
  if (worth >= 420) return 'A';
  if (worth >= 260) return 'B';
  if (worth >= 130) return 'C';
  return 'D';
}
