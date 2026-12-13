// First Light Ledger — a day's fishing at Heronmere.
// State machine and input live here; fish, economy and fight math are
// pure modules, scene.js paints the lake, ui.js paints the paper.
// Deterministic screenshot scenes: ?shot=cover|bite|log|shop&seed=N
import { clamp, lerp, makeRng } from './rng.js';
import { SPECIES, makeShoal, pixelLength, rollCatch, rollSpecimen, speciesById, spotById } from './fish.js';
import { buy, creelValue, lureStats, releaseValue, rodStats, sellCreel, settleGoals, valueOf } from './economy.js';
import { createFight, stepFight } from './fight.js';
import { Sfx } from './audio.js';
import {
  CAST_X, DOCK_Y, H, PX_PER_M, W, WATER_Y, depthToY, distToX,
  drawBackdrop, drawDockAndAngler, drawFish, drawLine, drawLure,
  drawParticles, drawReeds, drawWater, drawWeather, fishMouth, makeDecor,
} from './scene.js';
import {
  drawBitePrompt, drawCatchCard, drawFightHud, drawGoals, drawHUD, drawLog,
  drawPauseHelp, drawPower, drawShop, drawSpotBar, drawSummary, drawTitle,
  drawToast, fmtClock, promptBar,
} from './ui.js';

const params = new URLSearchParams(location.search);
const SEED = Number(params.get('seed')) || 20261213;
const SHOT = params.get('shot');
const canvas = document.getElementById('lake');
const ctx = canvas.getContext('2d');

const WEATHERS = {
  clear: { label: 'Clear', bite: 1 },
  breeze: { label: 'Breeze', bite: 1.18 },
  rain: { label: 'Light rain', bite: 1.35 },
};

function freshState(seed) {
  const rng = makeRng(seed);
  return {
    seed, rng, sfx: new Sfx(),
    mode: 'title', prevMode: 'aim', paused: false, help: false, muted: false,
    t: 0, clock: 6.2, day: 1, extraHours: 0, weather: 'clear', weatherIn: 2.4,
    spot: 'shallows', coins: 40, bait: 3, kit: { rod: 0, line: 0, lure: 0 },
    creel: [], caughtToday: 0, soldToday: 0, speciesToday: new Set(),
    bestRarityToday: 0, bestToday: null, goalsDone: new Set(),
    journal: {}, ledger: [], newSpecies: false,
    shoal: makeShoal(rng, 'shallows'), decor: makeDecor(seed),
    aim: { angle: -0.68, power: 0, dir: 1 }, rodAngle: -0.68,
    lure: null, approacher: null, biteIn: 0, biteWindow: 0, baited: false,
    hooked: null, fight: null, reeling: false, pendingSummary: false,
    particles: [], ripples: [], floaters: [], buttons: [],
    mouse: { x: -999, y: -999 }, toast: null, sun: null, frozen: false,
    reelClickIn: 0, splashIn: 0,
  };
}
let G = freshState(SEED);
Object.defineProperty(G, 'dayEnd', { get() { return 19 + this.extraHours; } });
Object.defineProperty(G, 'weatherLabel', { get() { return WEATHERS[this.weather].label; } });

function toast(text, sub = '', secs = 3.2) {
  G.toast = { text, sub, until: G.t + secs };
}
function floater(text, x, y, color = '#fff0c8', size = 21) {
  G.floaters.push({ text, x, y, color, size, age: 0, life: 1.7 });
}
function splash(x, big = false, n = null) {
  const count = n ?? (big ? 42 : 20);
  for (let i = 0; i < count; i++) {
    G.particles.push({
      kind: 'drop', x: x + G.rng.range(-16, 16), y: WATER_Y - 2,
      vx: G.rng.range(-70, 70) * (big ? 1.5 : 1), vy: G.rng.range(-230, -70) * (big ? 1.35 : 1),
      r: G.rng.range(1.6, 3.8), age: 0, life: G.rng.range(0.45, 0.85),
    });
  }
  G.ripples.push({ x, r: 8, age: 0, life: 1.5 });
  G.ripples.push({ x, r: 3, age: -0.22, life: 1.5 });
}
function bubbles(x, y, n = 8) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      kind: 'bubble', x: x + G.rng.range(-24, 24), y: y + G.rng.range(-8, 14),
      vx: G.rng.range(-7, 7), vy: G.rng.range(-42, -20),
      r: G.rng.range(2, 5.5), age: 0, life: G.rng.range(0.8, 1.7),
    });
  }
}
function sparkles(x, y, n = 14) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      kind: 'spark', x: x + G.rng.range(-70, 70), y: y + G.rng.range(-46, 30),
      vx: G.rng.range(-16, 16), vy: G.rng.range(-30, -6),
      r: G.rng.range(3.5, 7), age: 0, life: G.rng.range(0.6, 1.3),
    });
  }
}

function advanceClock(hours) {
  G.clock += hours;
  G.weatherIn -= hours;
  if (G.weatherIn <= 0) {
    G.weatherIn = G.rng.range(1.8, 3.2);
    const next = G.rng.weighted([
      { item: 'clear', weight: 5 }, { item: 'breeze', weight: 3 }, { item: 'rain', weight: 1.6 },
    ]);
    if (next !== G.weather) {
      G.weather = next;
      toast(`Weather turns: ${WEATHERS[next].label.toLowerCase()}`,
        next === 'rain' ? 'Rain rings the surface — fish feed boldly.' : next === 'breeze' ? 'A ripple on the water; bites come quicker.' : 'The lake settles glassy and calm.');
    }
  }
  if (G.clock >= G.dayEnd && (G.mode === 'aim' || G.mode === 'waiting' || G.mode === 'bite')) {
    G.clock = G.dayEnd;
    endDay();
  } else if (G.clock >= G.dayEnd) {
    G.pendingSummary = true;
  }
}

function endDay() {
  G.mode = 'summary';
  G.lure = null;
  G.approacher = null;
  G.sfx.goal();
}

function checkGoals() {
  for (const g of settleGoals(G)) {
    toast(`Goal complete: ${g.label}`, `+${g.reward} coins paid into your purse`);
    G.sfx.goal();
    sparkles(150, 120, 12);
  }
}

function scheduleBite(first = true) {
  const lure = lureStats(G.kit.lure);
  const base = G.rng.range(4.5, 10.5);
  G.biteIn = base / (lure.attraction * WEATHERS[G.weather].bite * (G.baited ? 1.45 : 1));
  if (!first) G.biteIn += 2.5;
  G.approacher = null;
}

function startCast() {
  G.mode = 'charging';
  G.aim.power = 0;
  G.aim.dir = 1;
}
function releaseCast() {
  const { maxCastM } = rodStats(G.kit.rod);
  const distM = clamp(G.aim.power * maxCastM, 3.5, maxCastM);
  const targetX = distToX(distM);
  const start = { x: 430, y: 196 };
  const flight = 0.95 + G.aim.power * 0.35;
  G.lure = {
    x: start.x, y: start.y, distM,
    vx: (targetX - start.x) / flight,
    vy: (WATER_Y + 8 - start.y) / flight - 0.5 * 880 * flight,
    depthFrac: 0.05, targetDepth: lureStats(G.kit.lure).depthFrac,
    flying: true,
  };
  G.baited = G.bait > 0;
  if (G.baited) G.bait -= 1;
  G.mode = 'casting';
  G.sfx.cast();
  advanceClock(4 / 60);
}

function lureLands() {
  G.lure.flying = false;
  G.lure.y = WATER_Y + 10;
  G.mode = 'waiting';
  splash(G.lure.x, false, 26);
  G.sfx.plip();
  floater(`${G.lure.distM.toFixed(0)} m`, G.lure.x, WATER_Y - 34, '#cfe8dc', 17);
  scheduleBite();
}

function spawnApproacher() {
  const specimen = rollCatch(G.rng, G.spot, G.lure.targetDepth, G.kit.lure, G.baited);
  const species = speciesById(specimen.speciesId);
  const fromRight = G.lure.x < 980;
  G.approacher = {
    species, specimen,
    x: G.lure.x + (fromRight ? 330 : -330),
    y: depthToY(clamp(G.lure.targetDepth + G.rng.range(-0.12, 0.12), 0.06, 0.94)),
    dir: fromRight ? -1 : 1,
    len: pixelLength(specimen),
    nibbled: 0,
  };
}

function strike() {
  if (G.mode === 'bite' && G.approacher) {
    const { species, specimen } = G.approacher;
    G.hooked = { species, specimen, x: G.approacher.x, y: G.approacher.y, len: G.approacher.len, dir: -1 };
    G.fight = createFight({ species, specimen, distanceM: G.lure.distM, kit: G.kit });
    G.approacher = null;
    G.mode = 'fight';
    splash(G.hooked.x, true);
    bubbles(G.hooked.x, G.hooked.y, 12);
    floater('HOOKED!', G.hooked.x, Math.min(G.hooked.y, WATER_Y) - 46, '#ffd98a', 26);
    G.sfx.hook();
    G.sfx.splash(true);
  } else if (G.mode === 'waiting') {
    // Struck at shadows: whatever was coming thinks better of it.
    if (G.approacher) {
      floater('Too soon — it spooks!', G.lure.x, WATER_Y - 40, '#ffb37a', 18);
      G.approacher = null;
      G.biteIn = Math.max(G.biteIn, 5);
    } else {
      floater('Nothing there yet…', G.lure.x, WATER_Y - 40, '#cfe8dc', 17);
    }
    G.sfx.nibble();
  }
}

function landFish() {
  const { species, specimen } = G.hooked;
  G.mode = 'caught';
  G.caughtToday += 1;
  G.speciesToday.add(species.id);
  G.bestRarityToday = Math.max(G.bestRarityToday, species.rarity);
  if (!G.bestToday || valueOf(specimen) > valueOf(G.bestToday)) G.bestToday = specimen;
  const rec = G.journal[species.id];
  G.newSpecies = !rec || rec.count === 0;
  G.journal[species.id] = {
    count: (rec?.count || 0) + 1,
    best: Math.max(rec?.best || 0, specimen.weightKg),
  };
  G.ledger.push({ label: `${species.name} ${specimen.weightKg.toFixed(2)} kg`, value: valueOf(specimen), speciesId: species.id });
  advanceClock(10 / 60);
  splash(430, true);
  sparkles(W / 2, 300, 18);
  G.sfx.caught();
  checkGoals();
}

function loseFish(kind) {
  const name = G.hooked.species.name;
  if (kind === 'snapped') {
    toast('The line snaps!', `The ${name} is gone with your lure's dignity. Finer line forgives more.`);
    G.sfx.snap();
    floater('SNAP!', G.hooked.x, WATER_Y - 52, '#ff9a86', 30);
  } else {
    toast('It shakes the hook…', `The ${name} melts back into the deep.`);
    G.sfx.splash();
  }
  splash(G.hooked.x, true);
  G.hooked = null;
  G.fight = null;
  G.lure = null;
  G.mode = G.pendingSummary ? 'summary' : 'aim';
  if (G.pendingSummary) { G.pendingSummary = false; G.clock = G.dayEnd; }
  if (G.mode !== 'summary') advanceClock(6 / 60);
}

function resolveCatch(keep) {
  const { species, specimen } = G.hooked;
  if (keep) {
    G.creel.push(specimen);
    toast(`${species.name} into the creel`, `${G.creel.length} fish · ${creelValue(G.creel)} coins unsold`);
    G.sfx.coin();
  } else {
    const goodwill = releaseValue(specimen);
    G.coins += goodwill;
    const entry = G.ledger[G.ledger.length - 1];
    if (entry && entry.speciesId === species.id) entry.value = null;
    toast(`${species.name} released`, `+${goodwill} coins goodwill from the lake warden`);
    splash(470, false);
    G.sfx.plip();
  }
  G.hooked = null;
  G.fight = null;
  G.lure = null;
  checkGoals();
  if (G.pendingSummary || G.clock >= G.dayEnd) {
    G.pendingSummary = false;
    G.clock = Math.min(G.clock, G.dayEnd);
    endDay();
  } else {
    G.mode = 'aim';
  }
}

function setSpot(id) {
  if (G.mode !== 'aim' || G.spot === id) return;
  G.spot = id;
  G.shoal = makeShoal(G.rng, id);
  advanceClock(0.25);
  toast(spotById(id).name, spotById(id).note);
  G.sfx.ui();
}

function openPanel(mode) {
  if (G.mode === 'fight' || G.mode === 'caught' || G.mode === 'title' || G.mode === 'summary') {
    toast('Hands full!', 'Finish this first, then the paper can wait.');
    return;
  }
  if (G.mode === 'waiting' || G.mode === 'bite' || G.mode === 'casting' || G.mode === 'charging') {
    toast('Reel in first (R)', 'The lure is still out on the water.');
    return;
  }
  G.prevMode = 'aim';
  G.mode = mode;
  G.sfx.ui();
}

function nextDay(sellFirst) {
  if (sellFirst && G.creel.length) sellCreel(G);
  G.day += 1;
  G.pendingSummary = false;
  G.clock = 6.2;
  G.extraHours = 0;
  G.caughtToday = 0;
  G.soldToday = 0;
  G.speciesToday = new Set();
  G.bestRarityToday = 0;
  G.bestToday = null;
  G.goalsDone = new Set();
  G.ledger = [];
  G.weather = G.rng.weighted([{ item: 'clear', weight: 5 }, { item: 'breeze', weight: 3 }, { item: 'rain', weight: 1.6 }]);
  G.weatherIn = G.rng.range(1.8, 3.2);
  G.shoal = makeShoal(G.rng, G.spot);
  G.mode = 'aim';
  toast(`Day ${G.day} — first light`, 'The lake is flat, the kettle is on, the ledger is blank.');
  G.sfx.goal();
}

function doAction(action) {
  G.sfx.wake();
  if (action === 'start') { G.mode = 'aim'; toast('Reed Shallows, first light', 'Aim with the mouse, hold SPACE to charge your cast.'); G.sfx.goal(); }
  else if (action === 'open-log') openPanel('log');
  else if (action === 'open-shop') openPanel('shop');
  else if (action === 'close-panel') { G.mode = 'aim'; G.sfx.ui(); }
  else if (action === 'pause') { G.paused = !G.paused; G.help = false; }
  else if (action === 'resume') { G.paused = false; G.help = false; }
  else if (action === 'mute') { G.muted = !G.muted; G.sfx.muted = G.muted; }
  else if (action === 'keep') resolveCatch(true);
  else if (action === 'release') resolveCatch(false);
  else if (action === 'sell-all') {
    const { total, count } = sellCreel(G);
    toast(`Sold ${count} fish for ${total} coins`, 'Old Mara nods, once, which is high praise.');
    G.sfx.coin();
    checkGoals();
  } else if (action.startsWith('buy:')) {
    const result = buy(G, action.slice(4));
    toast(result.ok ? result.reason : 'Cannot buy that', result.ok ? '' : result.reason);
    if (result.ok) G.sfx.coin(); else G.sfx.deny();
  } else if (action.startsWith('spot:')) setSpot(action.slice(5));
  else if (action === 'next-day') nextDay(false);
  else if (action === 'next-day-sell') nextDay(true);
}

// ---- simulation -----------------------------------------------------------
function updateShoal(dt) {
  for (const f of G.shoal) {
    f.x += f.dir * f.speed * dt * 0.014;
    if (f.x > 0.98) { f.x = 0.98; f.dir = -1; }
    if (f.x < 0.03) { f.x = 0.03; f.dir = 1; }
  }
}

function update(dt) {
  if (G.paused) return;
  G.t += dt;
  updateShoal(dt);

  // Particles and words.
  for (const p of G.particles) {
    p.age += dt;
    p.x += (p.vx || 0) * dt;
    p.y += (p.vy || 0) * dt;
    if (p.kind === 'drop') p.vy += 760 * dt;
    if (p.kind === 'bubble') p.x += Math.sin(G.t * 6 + p.y * 0.05) * 12 * dt;
  }
  G.particles = G.particles.filter((p) => p.age < p.life && p.y < H + 10);
  for (const r of G.ripples) { r.age += dt; r.r += 62 * dt; }
  G.ripples = G.ripples.filter((r) => r.age < r.life);
  for (const f of G.floaters) { f.age += dt; f.y -= 30 * dt; }
  G.floaters = G.floaters.filter((f) => f.age < f.life);
  if (G.weather === 'rain' && G.rng.chance(dt * 7)) {
    G.ripples.push({ x: G.rng.range(380, 1250), r: 3, age: 0, life: 0.9 });
  }

  const playing = ['aim', 'charging', 'casting', 'waiting', 'bite', 'fight'].includes(G.mode);
  if (playing) advanceClock(dt * (13 / 520));

  if (G.mode === 'charging') {
    G.aim.power += G.aim.dir * dt / 1.15;
    if (G.aim.power >= 1) { G.aim.power = 1; G.aim.dir = -1; }
    if (G.aim.power <= 0.04) { G.aim.power = 0.04; G.aim.dir = 1; }
    G.rodAngle = G.aim.angle;
  } else if (G.mode === 'aim') {
    G.rodAngle = lerp(G.rodAngle, G.aim.angle, clamp(dt * 10, 0, 1));
  } else if (G.mode === 'casting') {
    const l = G.lure;
    l.vy += 880 * dt;
    l.x += l.vx * dt;
    l.y += l.vy * dt;
    G.rodAngle = lerp(G.rodAngle, -0.34, clamp(dt * 6, 0, 1));
    if (l.y >= WATER_Y + 8 && l.vy > 0) lureLands();
  } else if (G.mode === 'waiting' || G.mode === 'bite') {
    const l = G.lure;
    if (keys.has('arrowup') || keys.has('w')) l.targetDepth = clamp(l.targetDepth - dt * 0.42, 0.08, 0.95);
    if (keys.has('arrowdown') || keys.has('s')) l.targetDepth = clamp(l.targetDepth + dt * 0.42, 0.08, 0.95);
    l.depthFrac = lerp(l.depthFrac, l.targetDepth, clamp(dt * 1.7, 0, 1));
    l.y = depthToY(l.depthFrac);
    G.rodAngle = lerp(G.rodAngle, -0.46, clamp(dt * 5, 0, 1));
    if (G.rng.chance(dt * 0.8)) G.ripples.push({ x: l.x + G.rng.range(-6, 6), r: 4, age: 0, life: 1.3 });

    if (G.mode === 'waiting') {
      G.biteIn -= dt;
      if (G.biteIn < 2.6 && !G.approacher) spawnApproacher();
      if (G.approacher) {
        const a = G.approacher;
        const mouthX = a.x + a.dir * a.len * 0.5;
        const dx = l.x - mouthX;
        a.x += clamp(dx, -1, 1) * Math.min(Math.abs(dx), dt * (Math.abs(dx) > 90 ? 150 : 62));
        a.y = lerp(a.y, l.y, clamp(dt * 2.2, 0, 1));
        if (Math.abs(dx) < 46 && a.nibbled < 2 && G.biteIn > 0.55 && G.rng.chance(dt * 1.6)) {
          a.nibbled += 1;
          splash(l.x, false, 7);
          floater('nibble…', l.x, WATER_Y - 36, '#cfe8dc', 16);
          G.sfx.nibble();
        }
      }
      if (G.biteIn <= 0) {
        if (!G.approacher) spawnApproacher();
        G.approacher.x = l.x - G.approacher.dir * G.approacher.len * 0.52;
        G.approacher.y = l.y;
        G.mode = 'bite';
        G.biteWindow = 0.95;
        splash(l.x, false, 24);
        G.sfx.bite();
      }
    } else {
      G.biteWindow -= dt;
      if (G.biteWindow <= 0) {
        floater('Gone. Too slow!', G.lure.x, WATER_Y - 44, '#ffb37a', 19);
        toast('It felt the hook and left', 'Strike the instant the BITE flashes.');
        G.mode = 'waiting';
        scheduleBite(false);
      }
    }
  } else if (G.mode === 'fight') {
    const f = G.fight;
    const wasWarn = f.surgeWarn > 0;
    stepFight(f, G.reeling, dt, G.rng.next());
    if (!wasWarn && f.surgeWarn > 0) floater('It gathers itself…', G.hooked.x, WATER_Y - 54, '#ffd98a', 17);
    const h = G.hooked;
    h.x = distToX(f.distance);
    const midDepth = (h.species.depth[0] + h.species.depth[1]) / 2;
    let targetY = depthToY(clamp(midDepth * (0.35 + 0.65 * f.stamina), 0.04, 0.92));
    if (f.surging > 0 && f.stamina < 0.45) targetY = WATER_Y + 16; // breaches
    if (f.distance < 5) targetY = WATER_Y + 30;
    h.y = lerp(h.y, targetY, clamp(dt * 2.4, 0, 1));
    G.rodAngle = lerp(G.rodAngle, clamp(Math.atan2(h.y - 268, h.x - 300) - 0.55, -1.05, -0.12), clamp(dt * 7, 0, 1));
    if (G.reeling) {
      G.reelClickIn -= dt;
      if (G.reelClickIn <= 0) { G.reelClickIn = 0.09; G.sfx.reelClick(); }
    }
    G.splashIn -= dt;
    if (h.y < WATER_Y + 58 && G.splashIn <= 0) {
      G.splashIn = G.rng.range(0.24, 0.55);
      splash(h.x, f.surging > 0, f.surging > 0 ? 34 : 16);
      if (f.surging > 0) G.sfx.splash(false);
    }
    if (G.rng.chance(dt * 5)) bubbles(h.x - 30, h.y, 2);
    if (f.outcome === 'caught') landFish();
    else if (f.outcome) loseFish(f.outcome);
  }
}

// ---- rendering ------------------------------------------------------------
function render() {
  G.buttons = [];
  const pal = drawBackdrop(ctx, G);
  drawWater(ctx, G, pal);

  // Ambient shoal.
  for (const f of G.shoal) {
    const species = speciesById(f.speciesId);
    const x = 50 + f.x * 1200;
    const y = depthToY(f.depth) + Math.sin(G.t * 0.9 + f.phase) * 7;
    drawFish(ctx, x, y, 92 * f.size, f.dir, species, G.t, { phase: f.phase, alpha: 0.92 });
  }
  // The interested fish, nosing toward the lure.
  if (G.approacher && (G.mode === 'waiting' || G.mode === 'bite')) {
    const a = G.approacher;
    drawFish(ctx, a.x, a.y, a.len, a.dir, a.species, G.t, { phase: 2.2 });
  }
  // The hooked fish.
  if (G.hooked && (G.mode === 'fight')) {
    const h = G.hooked;
    drawFish(ctx, h.x, h.y, h.len, h.dir, h.species, G.t, {
      hooked: true, phase: 0.7,
      tilt: clamp((WATER_Y + 40 - h.y) * 0.0006, -0.12, 0.22),
    });
  }

  const { tip } = drawDockAndAngler(ctx, G);

  // Aim trajectory preview.
  if (G.mode === 'aim' || G.mode === 'charging') {
    const power = G.mode === 'charging' ? G.aim.power : 0.62;
    const distM = clamp(power * rodStats(G.kit.rod).maxCastM, 3.5, 60);
    const targetX = distToX(distM);
    ctx.fillStyle = 'rgba(255,240,200,0.75)';
    for (let i = 1; i <= 14; i++) {
      const tt = i / 15;
      const x = lerp(430, targetX, tt);
      const y = lerp(196, WATER_Y + 8, tt) - Math.sin(tt * Math.PI) * (120 + power * 130);
      ctx.beginPath(); ctx.arc(x, y, 3.2 - tt * 1.2, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,240,200,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(targetX, WATER_Y + 3, 22, 5.5, 0, 0, 7); ctx.stroke();
    text2(`${distM.toFixed(0)} m`, targetX, WATER_Y - 22, 15, '#fff0c8');
  }

  // Line and lure.
  if (G.lure && ['casting', 'waiting', 'bite'].includes(G.mode)) {
    drawLine(ctx, tip, { x: G.lure.x, y: G.lure.y }, G.mode === 'bite' ? 0.55 : 0.22, G.t);
    drawLure(ctx, G.lure.x, G.lure.y, G.kit.lure, G.t);
    if (G.mode === 'waiting') {
      const depthM = (G.lure.depthFrac * spotById(G.spot).depthM).toFixed(1);
      text2(`lure ${depthM} m deep`, G.lure.x, Math.min(H - 86, G.lure.y + 44), 13.5, 'rgba(220,240,230,0.9)');
    }
  }
  if (G.hooked && G.mode === 'fight') {
    const mouth = fishMouth(G.hooked.x, G.hooked.y, G.hooked.len, G.hooked.dir, G.hooked.species);
    drawLine(ctx, tip, mouth, clamp(G.fight.tension, 0, 1.1), G.t);
  }

  drawReeds(ctx, G);
  drawParticles(ctx, G);
  drawWeather(ctx, G);

  if (G.mode === 'title') {
    drawTitle(ctx, G);
  } else {
    drawHUD(ctx, G);
    if (['aim', 'charging', 'waiting', 'bite', 'fight'].includes(G.mode)) drawGoals(ctx, G);
    if (G.mode === 'aim') {
      drawSpotBar(ctx, G);
      promptBar(ctx, 'Hold SPACE or mouse to charge the cast',
        `aim ${Math.round(-G.aim.angle * 57.3)}° · ${spotById(G.spot).note}`);
    } else if (G.mode === 'charging') {
      drawPower(ctx, G);
    } else if (G.mode === 'waiting') {
      promptBar(ctx, G.approacher ? 'Something is coming to look…' : 'Waiting for a bite…',
        '↑ ↓ work the lure depth · SPACE strikes (too early spooks it) · R reels in');
    } else if (G.mode === 'bite') {
      drawBitePrompt(ctx, G);
    } else if (G.mode === 'fight') {
      drawFightHud(ctx, G);
    } else if (G.mode === 'caught') {
      drawCatchCard(ctx, G);
    } else if (G.mode === 'log') {
      drawLog(ctx, G);
    } else if (G.mode === 'shop') {
      drawShop(ctx, G);
    } else if (G.mode === 'summary') {
      drawSummary(ctx, G);
    }
    drawToast(ctx, G);
  }
  if (G.paused || G.help) drawPauseHelp(ctx, G);
}
function text2(str, x, y, size, color) {
  ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(16,36,44,0.6)';
  ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// ---- input ----------------------------------------------------------------
const keys = new Set();
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
}
canvas.addEventListener('mousemove', (e) => {
  G.mouse = canvasPos(e);
  if (G.mode === 'aim' || G.mode === 'charging') {
    const ang = Math.atan2(G.mouse.y - 268, G.mouse.x - 300);
    G.aim.angle = clamp(ang, -1.22, -0.2);
  }
});
canvas.addEventListener('mousedown', (e) => {
  G.sfx.wake();
  G.mouse = canvasPos(e);
  const hit = [...G.buttons].reverse().find((b) =>
    G.mouse.x >= b.x && G.mouse.x <= b.x + b.w && G.mouse.y >= b.y && G.mouse.y <= b.y + b.h);
  if (hit) { doAction(hit.action); return; }
  if (G.paused) return;
  if (G.mode === 'aim') startCast();
  else if (G.mode === 'waiting' || G.mode === 'bite') strike();
  else if (G.mode === 'fight') G.reeling = true;
});
window.addEventListener('mouseup', () => {
  if (G.mode === 'charging') releaseCast();
  G.reeling = false;
});
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  G.sfx.wake();
  if (k === 'm') doAction('mute');
  else if (k === 'p' || k === 'escape') {
    if (G.mode === 'log' || G.mode === 'shop') doAction('close-panel');
    else { G.paused = !G.paused; G.help = false; }
  } else if (k === 'h') { G.help = !G.help; G.paused = G.help; }
  else if (G.paused) return;
  else if (k === 'l') { if (G.mode === 'log') doAction('close-panel'); else openPanel('log'); }
  else if (k === 'b') { if (G.mode === 'shop') doAction('close-panel'); else openPanel('shop'); }
  else if (k === '1') setSpot('shallows');
  else if (k === '2') setSpot('pier');
  else if (k === '3') setSpot('cove');
  else if (k === 'r' && (G.mode === 'waiting' || G.mode === 'bite')) {
    G.lure = null; G.approacher = null; G.mode = 'aim';
    advanceClock(5 / 60);
    toast('Reeled in', 'Try another depth, another mark, another lure.');
  } else if (k === 'enter') {
    if (G.mode === 'title') doAction('start');
    else if (G.mode === 'caught') resolveCatch(true);
  } else if (k === ' ') {
    if (G.mode === 'title') doAction('start');
    else if (G.mode === 'aim') startCast();
    else if (G.mode === 'waiting' || G.mode === 'bite') strike();
    else if (G.mode === 'fight') G.reeling = true;
  }
  if ((k === 'arrowleft' || k === 'a') && G.mode === 'aim') G.aim.angle = clamp(G.aim.angle - 0.045, -1.22, -0.2);
  if ((k === 'arrowright' || k === 'd') && G.mode === 'aim') G.aim.angle = clamp(G.aim.angle + 0.045, -1.22, -0.2);
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if (k === ' ') {
    if (G.mode === 'charging') releaseCast();
    G.reeling = false;
  }
});

// ---- deterministic screenshot scenes --------------------------------------
function specimen(id, weightKg, quality = 'Bright', mult = 1.2, trophy = false) {
  const s = speciesById(id);
  return {
    speciesId: id, weightKg, quality, qualityMult: mult, trophy,
    lengthCm: Math.round((s.eel ? 62 : s.pike ? 44 : 38) * Math.cbrt(weightKg)),
  };
}
function shotScene(name) {
  G.frozen = true;
  G.t = 14.2;
  G.mouse = { x: -999, y: -999 };
  const journal = (entries) => {
    for (const [id, count, best] of entries) G.journal[id] = { count, best };
  };
  if (name === 'cover') {
    G.mode = 'fight';
    G.spot = 'pier';
    G.shoal = makeShoal(makeRng(SEED + 5), 'pier');
    G.clock = 7.15; G.coins = 246; G.bait = 4;
    G.kit = { rod: 1, line: 1, lure: 1 };
    G.caughtToday = 7;
    G.creel = [specimen('sunperch', 0.62), specimen('copperbream', 1.84), specimen('misttrout', 1.42),
      specimen('reedling', 0.34, 'Sound', 1), specimen('copperbream', 2.1, 'Pristine', 1.5)];
    G.speciesToday = new Set(['sunperch', 'copperbream', 'misttrout', 'reedling', 'emberkoi']);
    G.goalsDone = new Set(['five']);
    const species = speciesById('emberkoi');
    const fish = specimen('emberkoi', 2.86, 'Bright', 1.2, true);
    G.hooked = { species, specimen: fish, x: distToX(13.5), y: WATER_Y + 54, len: 196, dir: -1 };
    G.fight = createFight({ species, specimen: fish, distanceM: 13.5, kit: G.kit });
    G.fight.tension = 0.74;
    G.fight.stamina = 0.42;
    G.fight.surgeIn = 9;
    G.reeling = true;
    G.rodAngle = -0.72;
    for (let i = 0; i < 30; i++) {
      G.particles.push({
        kind: 'drop', x: G.hooked.x + G.rng.range(-86, 30), y: WATER_Y - G.rng.range(2, 66),
        vx: 0, vy: 0, r: G.rng.range(1.8, 4), age: 0.1, life: 2,
      });
    }
    for (let i = 0; i < 12; i++) {
      G.particles.push({
        kind: 'bubble', x: G.hooked.x + G.rng.range(-90, 40), y: G.hooked.y + G.rng.range(-16, 42),
        vx: 0, vy: 0, r: G.rng.range(2.4, 6), age: 0.1, life: 2,
      });
    }
    G.ripples.push({ x: G.hooked.x - 30, r: 52, age: 0.4, life: 2 });
    G.ripples.push({ x: G.hooked.x - 30, r: 96, age: 0.8, life: 2 });
    toast('Goal complete: Land 5 fish', '+60 coins paid into your purse', 99);
  } else if (name === 'bite') {
    G.mode = 'bite';
    G.spot = 'shallows';
    G.shoal = makeShoal(makeRng(SEED + 9), 'shallows');
    G.clock = 8.4; G.coins = 118; G.bait = 5; G.weather = 'breeze';
    G.caughtToday = 3;
    G.creel = [specimen('sunperch', 0.55), specimen('reedling', 0.3, 'Sound', 1), specimen('sunperch', 0.71)];
    G.speciesToday = new Set(['sunperch', 'reedling']);
    const species = speciesById('copperbream');
    const fish = specimen('copperbream', 1.96);
    G.lure = { x: 872, y: depthToY(0.5), distM: 26.4, depthFrac: 0.5, targetDepth: 0.5, flying: false };
    G.approacher = { species, specimen: fish, x: 872 - 78, y: depthToY(0.5), dir: 1, len: 156, nibbled: 2 };
    G.rodAngle = -0.46;
    for (let i = 0; i < 16; i++) {
      G.particles.push({
        kind: 'drop', x: 872 + G.rng.range(-30, 30), y: WATER_Y - G.rng.range(2, 40),
        vx: 0, vy: 0, r: G.rng.range(1.6, 3.4), age: 0.1, life: 2,
      });
    }
    G.ripples.push({ x: 872, r: 34, age: 0.3, life: 2 });
    G.ripples.push({ x: 872, r: 70, age: 0.7, life: 2 });
    G.floaters.push({ text: 'nibble… nibble…', x: 872, y: WATER_Y - 48, color: '#fff0c8', size: 19, age: 0.1, life: 9 });
  } else if (name === 'log') {
    G.mode = 'log';
    G.spot = 'cove';
    G.shoal = makeShoal(makeRng(SEED + 3), 'cove');
    G.clock = 15.6; G.coins = 318; G.bait = 2;
    G.kit = { rod: 1, line: 1, lure: 2 };
    G.caughtToday = 8; G.soldToday = 132;
    G.creel = [specimen('misttrout', 2.24, 'Pristine', 1.5), specimen('emberkoi', 1.68), specimen('copperbream', 1.35, 'Sound', 1)];
    G.speciesToday = new Set(['sunperch', 'reedling', 'copperbream', 'misttrout', 'emberkoi']);
    G.goalsDone = new Set(['five', 'trio', 'rare', 'worth']);
    journal([['sunperch', 14, 0.82], ['reedling', 9, 0.44], ['copperbream', 7, 2.31],
      ['misttrout', 4, 2.86], ['lanterncat', 2, 3.94], ['emberkoi', 1, 1.68]]);
    G.ledger = [
      { label: 'Sunperch 0.62 kg', value: 19, speciesId: 'sunperch' },
      { label: 'Reedling Dace 0.34 kg', value: 7, speciesId: 'reedling' },
      { label: 'Copper Bream 1.84 kg', value: 75, speciesId: 'copperbream' },
      { label: 'Mist Trout 1.42 kg', value: null, speciesId: 'misttrout' },
      { label: 'Mist Trout 2.24 kg', value: 195, speciesId: 'misttrout' },
      { label: 'Ember Koi 1.68 kg', value: 282, speciesId: 'emberkoi' },
      { label: 'Copper Bream 1.35 kg', value: 46, speciesId: 'copperbream' },
    ];
  } else if (name === 'shop') {
    G.mode = 'shop';
    G.spot = 'pier';
    G.shoal = makeShoal(makeRng(SEED + 7), 'pier');
    G.clock = 12.3; G.coins = 274; G.bait = 2;
    G.kit = { rod: 1, line: 1, lure: 0 };
    G.caughtToday = 6; G.soldToday = 88;
    G.creel = [specimen('misttrout', 1.92), specimen('copperbream', 2.05, 'Pristine', 1.5),
      specimen('lanterncat', 3.4, 'Sound', 1), specimen('sunperch', 0.66), specimen('emberkoi', 1.24)];
    G.speciesToday = new Set(['misttrout', 'copperbream', 'lanterncat', 'sunperch', 'emberkoi']);
    G.goalsDone = new Set(['five']);
  }
}
if (SHOT) shotScene(SHOT);

// ---- main loop ------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!G.frozen) update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
