// Canvas painting for Heronmere: a dawn lake in side view, sky and dock
// above the waterline, the whole water column visible below it so the
// lure, the shoal and the hooked fish are always on stage. Everything is
// drawn with paths and gradients; there are no image assets.
import { clamp, lerp, makeRng } from './rng.js';
import { speciesById } from './fish.js';

export const W = 1280;
export const H = 720;
export const WATER_Y = 402;
export const DOCK_Y = 380;
export const ANGLER_X = 268;
export const PX_PER_M = 21;
export const CAST_X = 318;

export const depthToY = (frac) => WATER_Y + 26 + frac * (H - WATER_Y - 86);
export const distToX = (m) => CAST_X + m * PX_PER_M;

// ---- colour helpers -------------------------------------------------------
function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`;
}
function alpha(hex, a) {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// Sky and water palettes keyed by hour; the day walks dawn -> dusk.
const PALETTES = [
  { h: 6, skyTop: '#2e4470', skyMid: '#c96f4a', skyLow: '#f7c873', sun: '#ffd98a', far: '#4a5a7d', near: '#2c3e57', waterTop: '#2e6f7e', waterDeep: '#123c4a', glow: 0.9 },
  { h: 9, skyTop: '#5d94c4', skyMid: '#a8cbe0', skyLow: '#f2e3bc', sun: '#fff0bc', far: '#6d8aa8', near: '#3d5a6e', waterTop: '#3d8b96', waterDeep: '#17495a', glow: 0.45 },
  { h: 13, skyTop: '#4a90cc', skyMid: '#9fd0e8', skyLow: '#e8f2dc', sun: '#fff8d8', far: '#7ba3b8', near: '#46697a', waterTop: '#45a0a4', waterDeep: '#1a5468', glow: 0.3 },
  { h: 16.5, skyTop: '#5d84b8', skyMid: '#d9a86a', skyLow: '#f7cf8e', sun: '#ffdf9a', far: '#66789a', near: '#36495f', waterTop: '#357d8c', waterDeep: '#143f52', glow: 0.6 },
  { h: 19.5, skyTop: '#2a2f5e', skyMid: '#a84e5e', skyLow: '#f09a5a', sun: '#ffb37a', far: '#454a72', near: '#232c48', waterTop: '#26586e', waterDeep: '#0e2c3e', glow: 1 },
];
export function paletteAt(hour) {
  const hs = clamp(hour, 6, 19.5);
  let i = 0;
  while (i < PALETTES.length - 2 && PALETTES[i + 1].h < hs) i++;
  const a = PALETTES[i], b = PALETTES[i + 1];
  const t = clamp((hs - a.h) / (b.h - a.h), 0, 1);
  const out = { glow: lerp(a.glow, b.glow, t) };
  for (const k of ['skyTop', 'skyMid', 'skyLow', 'sun', 'far', 'near', 'waterTop', 'waterDeep']) out[k] = mix(a[k], b[k], t);
  return out;
}

// Seeded set dressing, fixed for a given day so the lake feels like a place.
export function makeDecor(seed) {
  const rng = makeRng(seed ^ 0x9e3779b9);
  const decor = { clouds: [], birds: [], pines: [], plants: [], rocks: [], shimmer: [], stars: [] };
  for (let i = 0; i < 9; i++) decor.clouds.push({ x: rng.range(0, W), y: rng.range(28, 190), s: rng.range(0.6, 1.7), v: rng.range(2, 7) });
  for (let i = 0; i < 7; i++) decor.birds.push({ x: rng.range(120, 1180), y: rng.range(60, 210), s: rng.range(0.7, 1.3), p: rng.range(0, 6) });
  for (let x = -20; x < W + 20; x += rng.range(16, 34)) decor.pines.push({ x, h: rng.range(38, 96), w: rng.range(13, 24) });
  for (let i = 0; i < 46; i++) decor.plants.push({ x: rng.range(20, 1260), h: rng.range(28, 96), p: rng.range(0, 6), lean: rng.range(-8, 8) });
  for (let i = 0; i < 22; i++) decor.rocks.push({ x: rng.range(10, 1270), r: rng.range(9, 42), s: rng.range(0.5, 1) });
  for (let i = 0; i < 130; i++) decor.shimmer.push({ x: rng.range(0, W), y: rng.range(4, 60), w: rng.range(8, 42), p: rng.range(0, 6) });
  for (let i = 0; i < 70; i++) decor.stars.push({ x: rng.range(0, W), y: rng.range(6, 220), r: rng.range(0.6, 1.8), p: rng.range(0, 6) });
  return decor;
}

function ridge(ctx, baseY, amp, seed, color) {
  const rng = makeRng(seed);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y);
  let y = baseY;
  for (let x = 0; x <= W; x += 64) {
    y = clamp(y + rng.range(-amp, amp), baseY - amp * 1.6, baseY + amp * 0.7);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, WATER_Y);
  ctx.closePath();
  ctx.fill();
}

export function drawBackdrop(ctx, G) {
  const pal = paletteAt(G.clock);
  const dayT = clamp((G.clock - 6) / 13.5, 0, 1);
  const sunX = lerp(210, 1080, dayT);
  const sunY = WATER_Y - 46 - Math.sin(dayT * Math.PI) * 235;
  G.sun = { x: sunX, y: sunY, pal };

  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(0.62, pal.skyMid);
  sky.addColorStop(1, pal.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, WATER_Y);

  // Early and late stars.
  const starA = clamp(pal.glow - 0.55, 0, 0.45);
  if (starA > 0.02) {
    for (const s of G.decor.stars) {
      ctx.fillStyle = `rgba(255,250,230,${starA * (0.55 + 0.45 * Math.sin(G.t * 1.7 + s.p))})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
    }
  }

  // Sun with a wide dawn halo.
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 300);
  halo.addColorStop(0, alpha('#ffd98a', 0.75 * pal.glow + 0.15));
  halo.addColorStop(1, 'rgba(255,217,138,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 310, sunY - 310, 620, 620);
  ctx.fillStyle = pal.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,244,0.9)';
  ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, 7); ctx.fill();

  // Clouds, lit from the sun side.
  for (const c of G.decor.clouds) {
    const x = ((c.x + G.t * c.v) % (W + 260)) - 130;
    ctx.fillStyle = 'rgba(255,244,226,0.55)';
    for (const [dx, dy, r] of [[0, 0, 34], [36, 6, 26], [-38, 8, 24], [12, -13, 24]]) {
      ctx.beginPath(); ctx.ellipse(x + dx * c.s, c.y + dy * c.s, r * c.s, r * 0.42 * c.s, 0, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(120,110,140,0.20)';
    ctx.beginPath(); ctx.ellipse(x, c.y + 13 * c.s, 52 * c.s, 11 * c.s, 0, 0, 7); ctx.fill();
  }

  // Birds on the morning thermals.
  ctx.strokeStyle = 'rgba(38,44,66,0.75)';
  ctx.lineWidth = 2;
  for (const b of G.decor.birds) {
    const x = b.x + Math.sin(G.t * 0.11 + b.p) * 46;
    const y = b.y + Math.sin(G.t * 0.5 + b.p) * 7;
    const flap = Math.sin(G.t * 6 + b.p) * 5 * b.s;
    ctx.beginPath();
    ctx.moveTo(x - 11 * b.s, y + flap);
    ctx.quadraticCurveTo(x - 4 * b.s, y - 4 * b.s, x, y);
    ctx.quadraticCurveTo(x + 4 * b.s, y - 4 * b.s, x + 11 * b.s, y + flap);
    ctx.stroke();
  }

  ridge(ctx, 300, 42, 1234, pal.far);
  ridge(ctx, 348, 26, 987, pal.near);

  // Pine treeline along the far shore.
  ctx.fillStyle = mix(pal.near, '#16283a', 0.45);
  for (const p of G.decor.pines) {
    const base = WATER_Y - 4;
    ctx.beginPath();
    ctx.moveTo(p.x - p.w / 2, base);
    ctx.lineTo(p.x, base - p.h);
    ctx.lineTo(p.x + p.w / 2, base);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(p.x - 1.6, base - 7, 3.2, 8);
  }

  // Mist lying on the water early and late.
  const mistA = clamp(pal.glow - 0.35, 0, 0.5);
  if (mistA > 0.02) {
    for (let i = 0; i < 4; i++) {
      const y = WATER_Y - 34 + i * 11;
      const grad = ctx.createLinearGradient(0, y - 9, 0, y + 9);
      grad.addColorStop(0, 'rgba(255,240,220,0)');
      grad.addColorStop(0.5, `rgba(255,240,220,${mistA * (0.5 - i * 0.09)})`);
      grad.addColorStop(1, 'rgba(255,240,220,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, y - 9, W, 18);
    }
  }
  return pal;
}

export function drawWater(ctx, G, pal) {
  const grad = ctx.createLinearGradient(0, WATER_Y, 0, H);
  grad.addColorStop(0, pal.waterTop);
  grad.addColorStop(0.35, mix(pal.waterTop, pal.waterDeep, 0.55));
  grad.addColorStop(1, pal.waterDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, WATER_Y, W, H - WATER_Y);

  // God rays slanting from the sun.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const slant = (G.sun.x - W / 2) * 0.0016;
  for (let i = 0; i < 7; i++) {
    const x = 120 + i * 165 + Math.sin(G.t * 0.23 + i * 1.7) * 16;
    const wTop = 26 + (i % 3) * 16;
    const ray = ctx.createLinearGradient(0, WATER_Y, 0, H);
    ray.addColorStop(0, `rgba(255,232,170,${0.10 * pal.glow + 0.03})`);
    ray.addColorStop(1, 'rgba(255,232,170,0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(x, WATER_Y);
    ctx.lineTo(x + wTop, WATER_Y);
    ctx.lineTo(x + wTop + 130 * slant + 60, H);
    ctx.lineTo(x + 130 * slant - 30, H);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Lake bed: sand shelf, rocks, swaying weed.
  ctx.fillStyle = mix(pal.waterDeep, '#0a2432', 0.35);
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, H - 34);
  ctx.quadraticCurveTo(420, H - 62, 820, H - 40);
  ctx.quadraticCurveTo(1100, H - 26, W, H - 44);
  ctx.lineTo(W, H);
  ctx.closePath(); ctx.fill();
  for (const r of G.decor.rocks) {
    ctx.fillStyle = 'rgba(16,42,52,0.85)';
    ctx.beginPath();
    ctx.ellipse(r.x, H - 26 - r.r * 0.22, r.r, r.r * 0.52 * r.s, 0, Math.PI, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(190,220,200,0.10)';
    ctx.beginPath();
    ctx.ellipse(r.x - r.r * 0.25, H - 30 - r.r * 0.4, r.r * 0.45, r.r * 0.2, -0.3, 0, 7);
    ctx.fill();
  }
  ctx.lineCap = 'round';
  for (const p of G.decor.plants) {
    const sway = Math.sin(G.t * 0.9 + p.p) * 7;
    ctx.strokeStyle = 'rgba(46,120,86,0.75)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(p.x, H - 24);
    ctx.quadraticCurveTo(p.x + p.lean, H - 24 - p.h * 0.6, p.x + p.lean + sway, H - 24 - p.h);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(84,160,104,0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(p.x + 7, H - 24);
    ctx.quadraticCurveTo(p.x + 12, H - 24 - p.h * 0.45, p.x + 14 + sway * 0.7, H - 24 - p.h * 0.72);
    ctx.stroke();
  }
  if (G.spot === 'pier') {
    // The sunken log the big ones live under.
    ctx.fillStyle = 'rgba(38,34,30,0.9)';
    ctx.save();
    ctx.translate(940, H - 52);
    ctx.rotate(-0.05);
    ctx.fillRect(-150, -13, 300, 26);
    ctx.fillStyle = 'rgba(120,96,64,0.55)';
    ctx.beginPath(); ctx.ellipse(150, 0, 13, 13, 0, 0, 7); ctx.fill();
    ctx.restore();
  }

  // Surface skin: bright line, shimmer, sun glitter path.
  ctx.fillStyle = 'rgba(255,246,220,0.85)';
  ctx.fillRect(0, WATER_Y - 1.5, W, 2.6);
  for (const s of G.decor.shimmer) {
    const a = 0.10 + 0.16 * (0.5 + 0.5 * Math.sin(G.t * 2.1 + s.p));
    const nearSun = Math.max(0, 1 - Math.abs(s.x - G.sun.x) / 340);
    ctx.fillStyle = `rgba(255,236,190,${a + nearSun * 0.4 * pal.glow})`;
    ctx.fillRect(s.x + Math.sin(G.t * 0.7 + s.p) * 5, WATER_Y + 3 + s.y * 0.55, s.w * (0.7 + nearSun), 2);
  }
  // Lily pads in the cove and shallows.
  if (G.spot !== 'pier') {
    const rng = makeRng(555);
    for (let i = 0; i < 9; i++) {
      const x = 430 + rng.range(0, 800), y = WATER_Y + rng.range(2, 15), r = rng.range(13, 27);
      ctx.fillStyle = 'rgba(52,118,74,0.92)';
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.3, 0, 0.35, Math.PI * 2 - 0.35); ctx.fill();
      if (i % 4 === 0) {
        ctx.fillStyle = '#f4c6d4';
        ctx.beginPath(); ctx.arc(x + r * 0.3, y - 4, 5, 0, 7); ctx.fill();
        ctx.fillStyle = '#f7dc7a';
        ctx.beginPath(); ctx.arc(x + r * 0.3, y - 4, 2.2, 0, 7); ctx.fill();
      }
    }
  }
}

// One fish, drawn facing +x when dir=1. len is nose-to-tail pixels.
export function drawFish(ctx, x, y, len, dir, species, t, opts = {}) {
  const c = species.colors;
  const hgt = len * (species.eel ? 0.17 : species.pike ? 0.27 : 0.37);
  const wag = Math.sin(t * (opts.hooked ? 13 : 6) + (opts.phase || 0)) * (opts.hooked ? 0.34 : 0.16);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  if (opts.tilt) ctx.rotate(opts.tilt * dir);
  ctx.globalAlpha = opts.alpha ?? 1;

  // Tail fin, wagging.
  ctx.fillStyle = alpha(c.fin, 0.92);
  ctx.beginPath();
  ctx.moveTo(-len * 0.4, 0);
  ctx.quadraticCurveTo(-len * 0.62, -hgt * 0.72 + wag * len * 0.16, -len * 0.66, -hgt * 0.66 + wag * len * 0.2);
  ctx.quadraticCurveTo(-len * 0.55, wag * len * 0.14, -len * 0.66, hgt * 0.66 + wag * len * 0.2);
  ctx.quadraticCurveTo(-len * 0.6, hgt * 0.7 + wag * len * 0.16, -len * 0.4, 0);
  ctx.fill();

  // Body.
  const body = ctx.createLinearGradient(0, -hgt / 2, 0, hgt / 2);
  body.addColorStop(0, c.body);
  body.addColorStop(0.55, mix(c.body, c.belly, 0.45));
  body.addColorStop(1, c.belly);
  const snout = species.pike ? len * 0.56 : len * 0.5;
  ctx.beginPath();
  ctx.moveTo(snout, 0);
  ctx.quadraticCurveTo(len * 0.28, -hgt * 0.58, -len * 0.08, -hgt * 0.5);
  ctx.quadraticCurveTo(-len * 0.34, -hgt * 0.42, -len * 0.46, 0);
  ctx.quadraticCurveTo(-len * 0.34, hgt * 0.42, -len * 0.08, hgt * 0.5);
  ctx.quadraticCurveTo(len * 0.28, hgt * 0.56, snout, 0);
  ctx.fillStyle = body;
  ctx.fill();

  // Pattern, clipped to the body.
  ctx.save();
  ctx.clip();
  ctx.fillStyle = alpha(c.mark, species.pattern === 'patches' ? 0.95 : 0.55);
  const rng = makeRng(species.id.length * 131 + 7);
  if (species.pattern === 'stripes' || species.pattern === 'bands') {
    for (let i = 0; i < 6; i++) {
      const bx = len * (0.3 - i * 0.13);
      ctx.save();
      ctx.translate(bx, 0);
      ctx.rotate(0.24);
      ctx.fillRect(-len * 0.028, -hgt * 0.62, len * 0.056, hgt * 1.24);
      ctx.restore();
    }
  } else if (species.pattern === 'spots') {
    for (let i = 0; i < 26; i++) {
      ctx.beginPath();
      ctx.arc(rng.range(-0.42, 0.42) * len, rng.range(-0.42, 0.3) * hgt, rng.range(0.016, 0.04) * len, 0, 7);
      ctx.fill();
    }
    if (species.id === 'misttrout') {
      ctx.fillStyle = 'rgba(217,122,106,0.75)';
      ctx.fillRect(-len * 0.46, -hgt * 0.07, len * 0.94, hgt * 0.16);
    }
  } else if (species.pattern === 'patches') {
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.ellipse(rng.range(-0.4, 0.4) * len, rng.range(-0.36, 0.36) * hgt, rng.range(0.06, 0.15) * len, rng.range(0.1, 0.24) * hgt, rng.range(0, 3), 0, 7);
      ctx.fill();
    }
  }
  // Scale sheen along the flank.
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.beginPath();
  ctx.ellipse(len * 0.05, -hgt * 0.2, len * 0.34, hgt * 0.16, -0.06, 0, 7);
  ctx.fill();
  ctx.restore();

  // Dorsal and pectoral fins.
  ctx.fillStyle = alpha(c.fin, 0.9);
  ctx.beginPath();
  ctx.moveTo(len * 0.12, -hgt * 0.44);
  ctx.quadraticCurveTo(-len * 0.08, -hgt * 0.86, -len * 0.3, -hgt * 0.4);
  ctx.quadraticCurveTo(-len * 0.08, -hgt * 0.34, len * 0.12, -hgt * 0.44);
  ctx.fill();
  const finFlap = Math.sin(t * 8 + (opts.phase || 0)) * 0.25;
  ctx.save();
  ctx.translate(len * 0.18, hgt * 0.24);
  ctx.rotate(0.7 + finFlap);
  ctx.beginPath();
  ctx.ellipse(0, len * 0.07, len * 0.045, len * 0.1, 0, 0, 7);
  ctx.fill();
  ctx.restore();

  // Gill curve, eye, mouth. Catfish get their whiskers.
  ctx.strokeStyle = 'rgba(30,40,40,0.4)';
  ctx.lineWidth = Math.max(1.4, len * 0.012);
  ctx.beginPath();
  ctx.arc(len * 0.3, 0, hgt * 0.34, -1.15, 1.15);
  ctx.stroke();
  if (species.id === 'lanterncat') {
    ctx.strokeStyle = alpha(c.mark, 0.9);
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(len * 0.46, s * hgt * 0.08);
      ctx.quadraticCurveTo(len * 0.66, s * hgt * 0.3, len * 0.78, s * hgt * (0.42 + wag * 0.2));
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#fffdf4';
  ctx.beginPath(); ctx.arc(len * 0.36, -hgt * 0.14, len * 0.045, 0, 7); ctx.fill();
  ctx.fillStyle = '#18242c';
  ctx.beginPath(); ctx.arc(len * 0.375, -hgt * 0.14, len * 0.026, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,40,0.65)';
  ctx.lineWidth = Math.max(1.6, len * 0.014);
  ctx.beginPath();
  if (opts.hooked) ctx.arc(snout - len * 0.03, 0, len * 0.035, 0, 7);
  else { ctx.moveTo(snout - len * 0.07, hgt * 0.06); ctx.quadraticCurveTo(snout - len * 0.02, 0, snout, -hgt * 0.02); }
  ctx.stroke();
  ctx.restore();
}

export function fishMouth(x, y, len, dir, species) {
  return { x: x + dir * len * (species.pike ? 0.56 : 0.5), y };
}

// The dock, its clutter, and the angler. Returns the rod tip and the
// curve control point so the line can be drawn to the lure or fish.
export function drawDockAndAngler(ctx, G) {
  const pal = G.sun.pal;
  // Posts and deck.
  ctx.fillStyle = '#4a3626';
  for (const px of [36, 150, 262, 352]) ctx.fillRect(px, DOCK_Y, 15, 118);
  ctx.fillStyle = 'rgba(20,40,48,0.35)';
  for (const px of [36, 150, 262, 352]) ctx.fillRect(px, WATER_Y, 15, 96);
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i % 2 ? '#7a5a38' : '#86643e';
    ctx.fillRect(0, DOCK_Y - 14 + i * 2, 384, 2);
  }
  ctx.fillStyle = '#8a6a42';
  ctx.fillRect(0, DOCK_Y - 16, 388, 15);
  ctx.strokeStyle = 'rgba(60,40,20,0.55)';
  ctx.lineWidth = 1.6;
  for (let x = 26; x < 388; x += 44) { ctx.beginPath(); ctx.moveTo(x, DOCK_Y - 16); ctx.lineTo(x, DOCK_Y - 1); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,226,170,0.35)';
  ctx.fillRect(0, DOCK_Y - 16, 388, 3);

  // Lantern post with the lake's name board.
  ctx.fillStyle = '#3d2c1e';
  ctx.fillRect(52, DOCK_Y - 168, 9, 152);
  ctx.fillRect(52, DOCK_Y - 168, 44, 8);
  const lampGlow = clamp(pal.glow - 0.25, 0, 0.8);
  if (lampGlow > 0.03) {
    const g = ctx.createRadialGradient(88, DOCK_Y - 138, 4, 88, DOCK_Y - 138, 86);
    g.addColorStop(0, `rgba(255,196,96,${lampGlow})`);
    g.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, DOCK_Y - 226, 180, 180);
  }
  ctx.fillStyle = '#2c2118';
  ctx.fillRect(78, DOCK_Y - 158, 20, 30);
  ctx.fillStyle = '#ffca6a';
  ctx.fillRect(82, DOCK_Y - 152, 12, 17);
  ctx.fillStyle = '#5d4630';
  ctx.fillRect(8, DOCK_Y - 118, 108, 30);
  ctx.strokeStyle = '#3d2c1e';
  ctx.strokeRect(8, DOCK_Y - 118, 108, 30);
  ctx.fillStyle = '#f4e3bc';
  ctx.font = '700 13.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('HERONMERE', 62, DOCK_Y - 98);

  // Creel bucket (fish tails when the day is going well), tackle box, flask.
  ctx.fillStyle = '#31566b';
  ctx.beginPath();
  ctx.moveTo(120, DOCK_Y - 16);
  ctx.lineTo(128, DOCK_Y - 52);
  ctx.lineTo(168, DOCK_Y - 52);
  ctx.lineTo(176, DOCK_Y - 16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3f6d86';
  ctx.fillRect(126, DOCK_Y - 56, 44, 7);
  if (G.creel.length > 0) {
    for (let i = 0; i < Math.min(3, G.creel.length); i++) {
      const s = speciesById(G.creel[i].speciesId);
      ctx.save();
      ctx.translate(136 + i * 13, DOCK_Y - 54);
      ctx.rotate(-0.5 + i * 0.42 + Math.sin(G.t * 7 + i) * 0.12);
      ctx.fillStyle = s.colors.fin;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(-11, -17); ctx.lineTo(3, -13); ctx.lineTo(12, -19);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  ctx.fillStyle = '#8c3f2a';
  ctx.fillRect(188, DOCK_Y - 40, 48, 25);
  ctx.fillStyle = '#a34c33';
  ctx.fillRect(188, DOCK_Y - 46, 48, 8);
  ctx.fillStyle = '#d8b878';
  ctx.fillRect(206, DOCK_Y - 36, 12, 6);

  // The angler: mustard coat, red scarf, leaning into the fight.
  const lean = G.mode === 'fight' ? clamp(G.fight.tension, 0, 1) * 9 : Math.sin(G.t * 0.8) * 1.6;
  const ax = ANGLER_X + lean;
  const feetY = DOCK_Y - 16;
  ctx.strokeStyle = '#33404f';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax - 4, feetY - 58); ctx.lineTo(ax - 13, feetY - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax + 6, feetY - 58); ctx.lineTo(ax + 17, feetY - 4); ctx.stroke();
  ctx.fillStyle = '#26313d';
  ctx.fillRect(ax - 24, feetY - 8, 24, 8);
  ctx.fillRect(ax + 8, feetY - 8, 24, 8);
  // Coat.
  ctx.fillStyle = '#d99a2b';
  ctx.beginPath();
  ctx.moveTo(ax - 19, feetY - 52);
  ctx.quadraticCurveTo(ax - 22, feetY - 104, ax - 8, feetY - 118);
  ctx.lineTo(ax + 15, feetY - 118);
  ctx.quadraticCurveTo(ax + 24, feetY - 92, ax + 20, feetY - 52);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(120,70,10,0.35)';
  ctx.fillRect(ax - 19, feetY - 62, 40, 7);
  // Head, hat, scarf.
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath(); ctx.arc(ax + 4, feetY - 132, 14.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#5d4630';
  ctx.beginPath(); ctx.ellipse(ax + 4, feetY - 143, 25, 6.5, -0.06, 0, 7); ctx.fill();
  ctx.fillRect(ax - 9, feetY - 160, 27, 18);
  ctx.fillStyle = '#b23a2e';
  ctx.fillRect(ax - 9, feetY - 146, 27, 5);
  ctx.beginPath();
  ctx.moveTo(ax - 6, feetY - 120);
  ctx.lineTo(ax + 16, feetY - 120);
  ctx.lineTo(ax + 13, feetY - 108);
  ctx.lineTo(ax - 3, feetY - 108);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(ax - 4, feetY - 112);
  ctx.quadraticCurveTo(ax - 20 - Math.sin(G.t * 2.2) * 4, feetY - 96, ax - 15, feetY - 78);
  ctx.lineTo(ax - 2, feetY - 86);
  ctx.closePath(); ctx.fill();

  // Rod: handle in both hands, blank bending with tension or charge.
  const hand = { x: ax + 26, y: feetY - 96 };
  const bend = G.mode === 'fight' ? clamp(G.fight.tension, 0, 1.1)
    : G.mode === 'charging' ? 0.25 + G.aim.power * 0.55
    : G.mode === 'waiting' || G.mode === 'bite' ? 0.16 : 0.06;
  const rodLen = 196;
  const ang = G.rodAngle;
  const tipStraight = { x: hand.x + Math.cos(ang) * rodLen, y: hand.y + Math.sin(ang) * rodLen };
  const perp = { x: -Math.sin(ang), y: Math.cos(ang) };
  const tip = {
    x: tipStraight.x + perp.x * bend * 34 + bend * 14,
    y: tipStraight.y + perp.y * bend * 34 + bend * 22,
  };
  const ctrl = {
    x: hand.x + Math.cos(ang) * rodLen * 0.55 + perp.x * bend * 12,
    y: hand.y + Math.sin(ang) * rodLen * 0.55 + perp.y * bend * 12,
  };
  ctx.strokeStyle = '#e8b48c';
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(ax + 12, feetY - 106); ctx.lineTo(hand.x, hand.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax + 10, feetY - 98); ctx.lineTo(hand.x + 14, hand.y + 9); ctx.stroke();
  ctx.strokeStyle = '#4a3421';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(hand.x - Math.cos(ang) * 26, hand.y - Math.sin(ang) * 26);
  ctx.lineTo(hand.x + Math.cos(ang) * 18, hand.y + Math.sin(ang) * 18);
  ctx.stroke();
  // Reel.
  ctx.fillStyle = '#c8ccd2';
  ctx.beginPath(); ctx.arc(hand.x + 8, hand.y + 13, 8.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#7d8590';
  ctx.beginPath(); ctx.arc(hand.x + 8, hand.y + 13, 4.5, 0, 7); ctx.fill();
  if (G.reeling) {
    const a = G.t * 22;
    ctx.strokeStyle = '#e8ecf0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hand.x + 8, hand.y + 13);
    ctx.lineTo(hand.x + 8 + Math.cos(a) * 13, hand.y + 13 + Math.sin(a) * 13);
    ctx.stroke();
  }
  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(hand.x, hand.y);
  ctx.quadraticCurveTo(ctrl.x, ctrl.y, tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(240,220,180,0.8)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(hand.x, hand.y - 1.5);
  ctx.quadraticCurveTo(ctrl.x, ctrl.y - 1.5, tip.x, tip.y);
  ctx.stroke();
  // Line guides.
  ctx.fillStyle = '#d8dde2';
  for (const tt of [0.35, 0.62, 0.85]) {
    const gx = (1 - tt) * (1 - tt) * hand.x + 2 * (1 - tt) * tt * ctrl.x + tt * tt * tip.x;
    const gy = (1 - tt) * (1 - tt) * hand.y + 2 * (1 - tt) * tt * ctrl.y + tt * tt * tip.y;
    ctx.beginPath(); ctx.arc(gx, gy + 3, 3, 0, 7); ctx.fill();
  }
  return { tip, hand };
}

// Fishing line from rod tip to a point, sagging when slack, singing
// straight (and trembling) under tension.
export function drawLine(ctx, tip, target, tension, t) {
  const sag = clamp(1 - tension, 0, 1) * 46;
  const midX = (tip.x + target.x) / 2;
  const midY = (tip.y + target.y) / 2 + sag;
  const tremble = tension > 0.8 ? Math.sin(t * 60) * 1.6 : 0;
  ctx.strokeStyle = tension > 0.92 ? 'rgba(255,120,90,0.95)' : 'rgba(250,248,235,0.92)';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo(midX + tremble, midY, target.x, target.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(40,60,70,0.35)';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y + 1.6);
  ctx.quadraticCurveTo(midX + tremble, midY + 1.6, target.x, target.y + 1.6);
  ctx.stroke();
}

export function drawLure(ctx, x, y, tier, t) {
  const bob = Math.sin(t * 3.1) * 2;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(Math.sin(t * 2.3) * 0.3);
  const bodies = ['#b8bcc2', '#c97e35', '#bfe0dc', '#e4571e'];
  ctx.fillStyle = bodies[tier] || bodies[0];
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 5.5, 0.5, 0, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath(); ctx.ellipse(-3, -2, 6, 2, 0.5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#39424a';
  ctx.lineWidth = 1.8;
  for (const dx of [-7, 6]) {
    ctx.beginPath();
    ctx.moveTo(dx, 4);
    ctx.quadraticCurveTo(dx - 2, 11, dx + 3, 12);
    ctx.stroke();
  }
  ctx.restore();
  // A soft halo so the eye can always find the lure underwater.
  const g = ctx.createRadialGradient(x, y + bob, 2, x, y + bob, 30);
  g.addColorStop(0, 'rgba(255,240,190,0.35)');
  g.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - 32, y + bob - 32, 64, 64);
}

// Splashes, ripples, bubbles, sparkles and floating words.
export function drawParticles(ctx, G) {
  for (const r of G.ripples) {
    const a = clamp(1 - r.age / r.life, 0, 1);
    ctx.strokeStyle = `rgba(255,248,226,${a * 0.75})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x, WATER_Y + 2, r.r, r.r * 0.22, 0, 0, 7);
    ctx.stroke();
  }
  for (const p of G.particles) {
    const a = clamp(1 - p.age / p.life, 0, 1);
    if (p.kind === 'drop') {
      ctx.fillStyle = `rgba(230,246,250,${a})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
    } else if (p.kind === 'bubble') {
      ctx.strokeStyle = `rgba(220,245,245,${a * 0.8})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${a * 0.7})`;
      ctx.beginPath(); ctx.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.28, 0, 7); ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255,214,110,${a})`;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.age * 4);
      ctx.fillRect(-p.r, -1.2, p.r * 2, 2.4);
      ctx.fillRect(-1.2, -p.r, 2.4, p.r * 2);
      ctx.restore();
    }
  }
  ctx.textAlign = 'center';
  for (const f of G.floaters) {
    const a = clamp(1 - f.age / f.life, 0, 1);
    ctx.font = `800 ${f.size || 21}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = `rgba(20,36,44,${a * 0.55})`;
    ctx.fillText(f.text, f.x + 2, f.y + 2);
    ctx.fillStyle = f.color || `rgba(255,240,200,${a})`;
    ctx.globalAlpha = a;
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  }
}

export function drawWeather(ctx, G) {
  if (G.weather === 'rain') {
    ctx.strokeStyle = 'rgba(210,230,245,0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const rng = makeRng(42);
    for (let i = 0; i < 130; i++) {
      const x = (rng.range(0, W) + G.t * 190) % W;
      const y = (rng.range(0, WATER_Y) + G.t * 620) % WATER_Y;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 17);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(60,80,110,0.20)';
    ctx.fillRect(0, 0, W, WATER_Y);
  } else if (G.weather === 'breeze') {
    ctx.strokeStyle = 'rgba(255,250,235,0.4)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const x = ((i * 173 + G.t * 130) % (W + 160)) - 80;
      const y = WATER_Y + 6 + (i % 4) * 9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 22, y - 4, x + 46, y);
      ctx.stroke();
    }
  }
}

// Reeds framing the near shore, left and right.
export function drawReeds(ctx, G) {
  const rng = makeRng(777);
  ctx.lineCap = 'round';
  for (const side of [0, 1]) {
    for (let i = 0; i < 16; i++) {
      const bx = side ? W - rng.range(2, 74) : rng.range(2, 66);
      const h = rng.range(90, 190);
      const sway = Math.sin(G.t * 1.1 + i * 1.3 + side * 3) * (G.weather === 'breeze' ? 13 : 6);
      ctx.strokeStyle = i % 3 ? 'rgba(44,96,62,0.92)' : 'rgba(74,132,78,0.92)';
      ctx.lineWidth = rng.range(3, 5.5);
      ctx.beginPath();
      ctx.moveTo(bx, WATER_Y + 42);
      ctx.quadraticCurveTo(bx + sway * 0.4, WATER_Y + 42 - h * 0.6, bx + sway, WATER_Y + 42 - h);
      ctx.stroke();
      if (i % 4 === 0) {
        ctx.fillStyle = '#6b4a2a';
        ctx.save();
        ctx.translate(bx + sway, WATER_Y + 42 - h);
        ctx.rotate(sway * 0.012);
        ctx.fillRect(-3.4, -6, 6.8, 30);
        ctx.restore();
      }
    }
  }
}
