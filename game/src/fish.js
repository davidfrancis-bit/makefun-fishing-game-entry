// The fish of Heronmere: eight invented species with depth bands, fight
// strength, market price and canvas colours. Pure data + pure rolls, so
// the node tests can weigh a whole season of catches without a browser.
import { clamp } from './rng.js';

// depth: fraction of the water column the species cruises in (0 surface,
// 1 lake bed). spots: relative abundance at each of the three marks.
// strength: 0..1 fight pull. price: coins per kilogram at the dock shop.
export const SPECIES = [
  { id: 'sunperch', name: 'Sunperch', epithet: 'the dockside regular', rarity: 1,
    depth: [0.12, 0.42], weight: [0.2, 0.9], price: 26, strength: 0.22, speed: 0.7,
    spots: { shallows: 10, pier: 7, cove: 6 }, pattern: 'stripes',
    colors: { body: '#e8a33d', belly: '#f7dc9a', fin: '#c46a1e', mark: '#8a4a12' },
    blurb: 'Gold as a dropped coin. Bites anything, forgives everything.' },
  { id: 'reedling', name: 'Reedling Dace', epithet: 'small, silver, everywhere', rarity: 1,
    depth: [0.08, 0.35], weight: [0.1, 0.5], price: 18, strength: 0.15, speed: 0.95,
    spots: { shallows: 11, pier: 5, cove: 8 }, pattern: 'plain',
    colors: { body: '#a8c8b8', belly: '#eef4e4', fin: '#6f9a84', mark: '#4c7260' },
    blurb: 'A flicker in the reeds. The lake\u2019s small change.' },
  { id: 'copperbream', name: 'Copper Bream', epithet: 'broad and unbothered', rarity: 2,
    depth: [0.35, 0.68], weight: [0.6, 2.4], price: 34, strength: 0.42, speed: 0.5,
    spots: { shallows: 6, pier: 9, cove: 7 }, pattern: 'bands',
    colors: { body: '#b5722f', belly: '#e8c184', fin: '#8a4f1c', mark: '#6e3c12' },
    blurb: 'Turns sideways to the current and simply declines to move.' },
  { id: 'misttrout', name: 'Mist Trout', epithet: 'dawn-coloured, quick to spook', rarity: 3,
    depth: [0.28, 0.6], weight: [0.8, 3.2], price: 58, strength: 0.58, speed: 0.9,
    spots: { shallows: 3, pier: 6, cove: 9 }, pattern: 'spots',
    colors: { body: '#9db8c4', belly: '#f2e3da', fin: '#7d9aa8', mark: '#d98a7a' },
    blurb: 'Wears the sunrise down its flank. Runs hard, then sulks.' },
  { id: 'lanterncat', name: 'Lantern Catfish', epithet: 'whiskers first, questions later', rarity: 3,
    depth: [0.62, 0.95], weight: [1.2, 5.5], price: 46, strength: 0.66, speed: 0.45,
    spots: { shallows: 2, pier: 8, cove: 5 }, pattern: 'plain',
    colors: { body: '#3d5a5e', belly: '#b9c4a8', fin: '#2c4448', mark: '#e8d98a' },
    blurb: 'Feels its way along the dark bed, tasting the whole lake.' },
  { id: 'glasseel', name: 'Glass Eel', epithet: 'nearly not there', rarity: 4,
    depth: [0.55, 0.92], weight: [0.4, 1.6], price: 120, strength: 0.5, speed: 0.8,
    spots: { shallows: 1, pier: 4, cove: 6 }, pattern: 'bands', eel: true,
    colors: { body: '#cfe4dc', belly: '#f4faf2', fin: '#9fc4b4', mark: '#7aa894' },
    blurb: 'You see the water bend around it before you see the fish.' },
  { id: 'emberkoi', name: 'Ember Koi', epithet: 'a coal that learned to swim', rarity: 4,
    depth: [0.18, 0.55], weight: [1.0, 4.2], price: 140, strength: 0.72, speed: 0.75,
    spots: { shallows: 4, pier: 3, cove: 5 }, pattern: 'patches',
    colors: { body: '#e4571e', belly: '#fdf3e0', fin: '#c23c10', mark: '#fdf3e0' },
    blurb: 'Orange as banked fire. The whole dock pretends not to stare.' },
  { id: 'heronpike', name: 'Old Heron Pike', epithet: 'the lake\u2019s memory', rarity: 5,
    depth: [0.4, 0.85], weight: [3.0, 9.5], price: 95, strength: 0.95, speed: 0.85,
    spots: { shallows: 1, pier: 3, cove: 2 }, pattern: 'spots', pike: true,
    colors: { body: '#5a7a3a', belly: '#e4e0b8', fin: '#425c28', mark: '#d8c95e' },
    blurb: 'Older than the pier, they say. It has opinions about hooks.' },
];

export const speciesById = (id) => SPECIES.find((s) => s.id === id);

export const SPOTS = [
  { id: 'shallows', name: 'Reed Shallows', note: 'Sunlit weed beds. Small fish, quick bites.', depthM: 4 },
  { id: 'pier', name: 'Old Pier Deep', note: 'Posts drop into cold, dark water. Big shadows.', depthM: 9 },
  { id: 'cove', name: 'Heron Cove', note: 'Still water under the alders. Trout country.', depthM: 6 },
];
export const spotById = (id) => SPOTS.find((s) => s.id === id);

// How likely a species is to be the one that takes the lure, given where
// you are standing, how deep the lure hangs and what you tied on.
export function biteWeights(spotId, lureDepthFrac, lureTier = 0, baited = false) {
  return SPECIES.map((s) => {
    const mid = (s.depth[0] + s.depth[1]) / 2;
    const depthFit = Math.max(0.04, 1 - Math.abs(mid - lureDepthFrac) * 1.9);
    // Better lures flatter rare fish; bait mostly hurries the common ones.
    const lureBonus = 1 + lureTier * 0.35 * (s.rarity - 1);
    const baitBonus = baited ? 1 + Math.max(0, 3 - s.rarity) * 0.25 : 1;
    return { item: s, weight: (s.spots[spotId] ?? 1) * depthFit * lureBonus * baitBonus };
  });
}

const QUALITIES = [
  { name: 'Scuffed', mult: 0.8, weight: 2 },
  { name: 'Sound', mult: 1.0, weight: 6 },
  { name: 'Bright', mult: 1.2, weight: 3 },
  { name: 'Pristine', mult: 1.5, weight: 1 },
];

// Roll one specimen of a known species (the fish you can see take the lure).
export function rollSpecimen(rng, species) {
  const t = rng.skew();
  const weightKg = species.weight[0] + t * (species.weight[1] - species.weight[0]);
  const quality = rng.weighted(QUALITIES.map((q) => ({ item: q, weight: q.weight })));
  // Length from weight with a species-ish build factor; purely for the card.
  const build = species.eel ? 62 : species.pike ? 44 : 38;
  const lengthCm = Math.round(build * Math.cbrt(weightKg) * rng.range(0.94, 1.06));
  return {
    speciesId: species.id,
    weightKg: Math.round(weightKg * 100) / 100,
    lengthCm,
    quality: quality.name,
    qualityMult: quality.mult,
    trophy: t > 0.86,
  };
}

// Roll whatever takes the lure at this spot and depth.
export function rollCatch(rng, spotId, lureDepthFrac, lureTier = 0, baited = false) {
  const species = rng.weighted(biteWeights(spotId, lureDepthFrac, lureTier, baited));
  return rollSpecimen(rng, species);
}

// Visual length in pixels for a specimen (sqrt scale so a pike is grand
// without leaving the lake).
export function pixelLength(specimen) {
  return clamp(46 + Math.sqrt(specimen.weightKg) * 52, 52, 215);
}

// A shoal of ambient fish for a spot: what swims past whether or not you
// are fishing. Positions are fractions; the renderer maps them to pixels.
export function makeShoal(rng, spotId, count = 9) {
  const fish = [];
  for (let i = 0; i < count; i++) {
    const species = rng.weighted(SPECIES.map((s) => ({ item: s, weight: s.spots[spotId] ?? 1 })));
    fish.push({
      speciesId: species.id,
      x: rng.range(0.06, 0.97),
      depth: rng.range(species.depth[0], species.depth[1]),
      dir: rng.chance(0.5) ? 1 : -1,
      speed: species.speed * rng.range(0.5, 1.1),
      phase: rng.range(0, Math.PI * 2),
      size: rng.range(0.55, 1.05),
      state: 'swim',
    });
  }
  return fish;
}
