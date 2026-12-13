// Headless tests for the pure modules: rng, fish, economy, fight.
// Run with: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng, hashSeed, clamp } from '../game/src/rng.js';
import { SPECIES, SPOTS, biteWeights, makeShoal, rollCatch, rollSpecimen, speciesById } from '../game/src/fish.js';
import { buy, creelValue, dayGrade, dayWorth, releaseValue, sellCreel, settleGoals, shopShelf, valueOf } from '../game/src/economy.js';
import { createFight, stepFight, tensionZone } from '../game/src/fight.js';

test('rng is deterministic per seed and stays in range', () => {
  const a = makeRng(42), b = makeRng(42), c = makeRng(43);
  const seqA = Array.from({ length: 50 }, () => a.next());
  const seqB = Array.from({ length: 50 }, () => b.next());
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, Array.from({ length: 50 }, () => c.next()));
  for (const v of seqA) assert.ok(v >= 0 && v < 1);
  assert.equal(hashSeed('heronmere'), hashSeed('heronmere'));
  const r = makeRng('dawn');
  for (let i = 0; i < 200; i++) {
    const v = r.range(2, 5);
    assert.ok(v >= 2 && v <= 5);
    const n = r.int(1, 6);
    assert.ok(Number.isInteger(n) && n >= 1 && n <= 6);
  }
});

test('weighted choice respects weights and zero weights never win', () => {
  const r = makeRng(7);
  let heavy = 0;
  for (let i = 0; i < 4000; i++) {
    const pick = r.weighted([
      { item: 'heavy', weight: 9 }, { item: 'light', weight: 1 }, { item: 'never', weight: 0 },
    ]);
    assert.notEqual(pick, 'never');
    if (pick === 'heavy') heavy++;
  }
  assert.ok(heavy / 4000 > 0.84 && heavy / 4000 < 0.96, `heavy share ${heavy / 4000}`);
});

test('species table is complete and sane', () => {
  assert.equal(SPECIES.length, 8);
  assert.equal(SPOTS.length, 3);
  const ids = new Set();
  for (const s of SPECIES) {
    assert.ok(!ids.has(s.id), `duplicate ${s.id}`);
    ids.add(s.id);
    assert.ok(s.depth[0] < s.depth[1] && s.depth[0] >= 0 && s.depth[1] <= 1);
    assert.ok(s.weight[0] < s.weight[1]);
    assert.ok(s.price > 0 && s.strength > 0 && s.strength <= 1);
    assert.ok(s.rarity >= 1 && s.rarity <= 5);
    for (const spot of SPOTS) assert.ok(s.spots[spot.id] > 0);
  }
});

test('bite weights favour depth fit, spot abundance and rare fish on good lures', () => {
  const shallow = Object.fromEntries(biteWeights('shallows', 0.2).map((e) => [e.item.id, e.weight]));
  const deep = Object.fromEntries(biteWeights('pier', 0.85).map((e) => [e.item.id, e.weight]));
  assert.ok(shallow.sunperch > shallow.lanterncat, 'sunperch should dominate the shallows surface');
  assert.ok(deep.lanterncat > deep.sunperch, 'catfish should dominate the deep pier');
  const plain = Object.fromEntries(biteWeights('cove', 0.4, 0).map((e) => [e.item.id, e.weight]));
  const fancy = Object.fromEntries(biteWeights('cove', 0.4, 3).map((e) => [e.item.id, e.weight]));
  assert.ok(fancy.emberkoi / plain.emberkoi > fancy.sunperch / plain.sunperch,
    'a top lure should flatter rare fish more than common ones');
});

test('specimens stay inside their species ranges; trophies are uncommon', () => {
  const r = makeRng(99);
  let trophies = 0, total = 0;
  for (const s of SPECIES) {
    for (let i = 0; i < 400; i++) {
      const f = rollSpecimen(r, s);
      assert.ok(f.weightKg >= s.weight[0] - 0.01 && f.weightKg <= s.weight[1] + 0.01);
      assert.ok(f.lengthCm > 5);
      assert.ok(f.qualityMult >= 0.8 && f.qualityMult <= 1.5);
      if (f.trophy) trophies++;
      total++;
    }
  }
  assert.ok(trophies / total < 0.12, `trophy share ${trophies / total}`);
});

test('a season of rolled catches covers every species somewhere', () => {
  const r = makeRng(20261213);
  const seen = new Set();
  for (const spot of SPOTS) {
    for (const depth of [0.2, 0.5, 0.85]) {
      for (let i = 0; i < 600; i++) seen.add(rollCatch(r, spot.id, depth, 2, true).speciesId);
    }
  }
  assert.equal(seen.size, SPECIES.length);
});

test('shoal fish cruise inside their depth bands', () => {
  const r = makeRng(5);
  for (const spot of SPOTS) {
    for (const f of makeShoal(r, spot.id, 40)) {
      const s = speciesById(f.speciesId);
      assert.ok(f.depth >= s.depth[0] && f.depth <= s.depth[1]);
      assert.ok(f.x >= 0 && f.x <= 1);
    }
  }
});

const specimen = (id, kg, mult = 1, trophy = false) =>
  ({ speciesId: id, weightKg: kg, lengthCm: 40, quality: 'Sound', qualityMult: mult, trophy });

test('fish value scales with price, weight, quality and trophy premium', () => {
  assert.equal(valueOf(specimen('sunperch', 1)), 26);
  assert.equal(valueOf(specimen('sunperch', 1, 1.5)), 39);
  assert.ok(valueOf(specimen('emberkoi', 2)) > valueOf(specimen('sunperch', 2)) * 4);
  assert.ok(valueOf(specimen('copperbream', 2, 1, true)) > valueOf(specimen('copperbream', 2)));
  assert.ok(releaseValue(specimen('heronpike', 5)) > releaseValue(specimen('reedling', 0.3)));
});

function shopState(coins = 1000) {
  return {
    coins, bait: 0, extraHours: 0, kit: { rod: 0, line: 0, lure: 0 },
    creel: [], soldToday: 0, caughtToday: 0, speciesToday: new Set(),
    bestRarityToday: 0, goalsDone: new Set(),
  };
}

test('shop: buying climbs ladders, respects the purse, sells the creel', () => {
  const s = shopState(200);
  assert.equal(buy(s, 'rod').ok, true);
  assert.equal(s.kit.rod, 1);
  assert.equal(s.coins, 80);
  assert.equal(buy(s, 'rod').ok, false, 'next rod costs 320');
  assert.equal(s.kit.rod, 1, 'failed buy must not mutate');
  assert.equal(buy(s, 'bait').ok, true);
  assert.equal(s.bait, 6);
  assert.equal(buy(s, 'coffee').ok, true);
  assert.equal(s.extraHours, 1);
  const shelf = shopShelf(s);
  assert.equal(shelf.length, 5);
  assert.ok(shelf.every((row) => row.price == null || row.affordable === (s.coins >= row.price)));

  s.creel = [specimen('sunperch', 1), specimen('emberkoi', 1)];
  const worth = creelValue(s.creel);
  const { total, count } = sellCreel(s);
  assert.equal(count, 2);
  assert.equal(total, worth);
  assert.equal(s.creel.length, 0);
  assert.equal(dayWorth(s), worth, 'sold coins are the day worth once the creel is empty');
});

test('goals pay once and only when met', () => {
  const s = shopState(0);
  assert.deepEqual(settleGoals(s), []);
  s.caughtToday = 5;
  s.speciesToday = new Set(['a', 'b', 'c']);
  const done = settleGoals(s);
  assert.deepEqual(done.map((g) => g.id).sort(), ['five', 'trio']);
  assert.equal(s.coins, 140);
  assert.deepEqual(settleGoals(s), [], 'goals must not pay twice');
  assert.equal(dayGrade(700, 4), 'S');
  assert.equal(dayGrade(100, 0), 'D');
});

function playFight({ speciesId, kg, kit = { rod: 0, line: 0, lure: 0 }, policy, seed = 1, maxSeconds = 180 }) {
  const species = speciesById(speciesId);
  const f = createFight({ species, specimen: specimen(speciesId, kg), distanceM: 24, kit });
  const r = makeRng(seed);
  let t = 0;
  while (!f.outcome && t < maxSeconds) {
    stepFight(f, policy(f, t), 1 / 30, r.next());
    t += 1 / 30;
  }
  return { f, t };
}

test('fight: easing off bleeds tension; holding winds it up', () => {
  const species = speciesById('copperbream');
  const f = createFight({ species, specimen: specimen('copperbream', 1.5), distanceM: 24, kit: { rod: 0, line: 0, lure: 0 } });
  f.tension = 0.8;
  for (let i = 0; i < 30; i++) stepFight(f, false, 1 / 30, 0.5);
  assert.ok(f.tension < 0.45, `tension after easing ${f.tension}`);
  const before = f.tension;
  for (let i = 0; i < 30; i++) stepFight(f, true, 1 / 30, 0.5);
  assert.ok(f.tension > before, 'reeling should raise tension');
});

test('fight: a patient angler lands a small fish; a stubborn one snaps on a pike', () => {
  const patient = (f) => f.tension < 0.72 && f.surging <= 0;
  const small = playFight({ speciesId: 'sunperch', kg: 0.6, policy: patient });
  assert.equal(small.f.outcome, 'caught', `small fish outcome ${small.f.outcome} after ${small.t}s`);

  const stubborn = () => true;
  const pike = playFight({ speciesId: 'heronpike', kg: 7, policy: stubborn });
  assert.equal(pike.f.outcome, 'snapped', `pike outcome ${pike.f.outcome}`);
});

test('fight: better line survives tension that snaps twine; stamina drains in the green', () => {
  const species = speciesById('misttrout');
  const mk = (line) => createFight({ species, specimen: specimen('misttrout', 2), distanceM: 20, kit: { rod: 1, line, lure: 0 } });
  const twine = mk(0), moon = mk(3);
  for (const f of [twine, moon]) { f.tension = 0.98; f.surgeIn = 999; }
  for (let i = 0; i < 90; i++) { stepFight(twine, false, 1 / 30, 0.5); stepFight(moon, false, 1 / 30, 0.5); }
  // Tension bleeds off when easing, so instead pin it in the red directly.
  const twine2 = mk(0), moon2 = mk(3);
  for (let i = 0; i < 240 && !twine2.outcome; i++) {
    twine2.tension = 0.98; stepFight(twine2, true, 1 / 30, 0.5);
  }
  for (let i = 0; i < 240 && !moon2.outcome; i++) {
    moon2.tension = 0.98; stepFight(moon2, true, 1 / 30, 0.5);
  }
  assert.equal(twine2.outcome, 'snapped');
  assert.notEqual(moon2.outcome, 'snapped', 'moonspun line should live at tension 0.98');

  const f = mk(1);
  const staminaBefore = f.stamina;
  for (let i = 0; i < 300; i++) { f.tension = clamp(f.tension, 0.4, 0.7); stepFight(f, i % 2 === 0, 1 / 30, 0.5); }
  assert.ok(f.stamina < staminaBefore - 0.25, `stamina ${staminaBefore} -> ${f.stamina}`);
});

test('fight: never reeling lets a fresh fish escape; zones are ordered', () => {
  const { f } = playFight({ speciesId: 'emberkoi', kg: 3, policy: () => false, maxSeconds: 120 });
  assert.equal(f.outcome, 'escaped');
  assert.equal(tensionZone(0.1), 0);
  assert.equal(tensionZone(0.5), 1);
  assert.equal(tensionZone(0.85), 2);
  assert.equal(tensionZone(1.0), 3);
});
