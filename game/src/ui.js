// All of the game's paper: HUD, title, catch card, journal, shop and the
// day-end ledger. Panels are drawn on the same canvas as the lake and
// register their buttons into G.buttons for the input handler in main.js.
import { clamp } from './rng.js';
import { SPECIES, SPOTS, spotById } from './fish.js';
import { GOALS, LADDERS, creelValue, dayGrade, dayWorth, releaseValue, shopShelf, valueOf } from './economy.js';
import { tensionZone } from './fight.js';
import { W, H, drawFish } from './scene.js';

export const INK = '#f6ecd4';
export const DIM = '#b9c9bd';
export const GOLD = '#f2c14e';
const PANEL = 'rgba(16,38,46,0.92)';
const PANEL_EDGE = 'rgba(242,193,78,0.55)';

export function fmtClock(hour) {
  const h = Math.floor(hour);
  const m = Math.floor((hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
export const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

export function panel(ctx, x, y, w, h, r = 16) {
  ctx.save();
  ctx.shadowColor = 'rgba(6,20,28,0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(246,236,212,0.14)';
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 5, w - 10, h - 10, r - 4);
  ctx.stroke();
}

export function text(ctx, str, x, y, size = 17, color = INK, align = 'left', weight = 600, font = '"Segoe UI", system-ui, sans-serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function button(ctx, G, x, y, w, h, label, action, opts = {}) {
  const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  const disabled = !!opts.disabled;
  ctx.fillStyle = disabled ? 'rgba(90,104,104,0.55)'
    : opts.primary ? (hover ? '#f7cd66' : GOLD)
    : hover ? 'rgba(246,236,212,0.24)' : 'rgba(246,236,212,0.12)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = opts.primary ? 'rgba(120,80,10,0.6)' : 'rgba(246,236,212,0.4)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 16,
    disabled ? '#93a39a' : opts.primary ? '#3a2a08' : INK, 'center', 750);
  if (!disabled) G.buttons.push({ x, y, w, h, action });
  return hover;
}

function coinIcon(ctx, x, y, r = 9) {
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#a8761a';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(x, y, r - 2.6, 0, 7); ctx.stroke();
  text(ctx, 'c', x, y + 0.5, r * 1.15, '#7a5410', 'center', 800, 'Georgia, serif');
}

function fishIcon(ctx, x, y, s = 1, color = '#9fd8c9') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.quadraticCurveTo(2, -8, -9, 0);
  ctx.quadraticCurveTo(2, 8, 13, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-8, 0); ctx.lineTo(-16, -7); ctx.lineTo(-16, 7);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#14303c';
  ctx.beginPath(); ctx.arc(7, -1.5, 1.8, 0, 7); ctx.fill();
  ctx.restore();
}

export function drawHUD(ctx, G) {
  ctx.fillStyle = 'rgba(12,32,42,0.82)';
  ctx.fillRect(0, 0, W, 56);
  ctx.fillStyle = 'rgba(242,193,78,0.5)';
  ctx.fillRect(0, 56, W, 1.6);

  text(ctx, `Day ${G.day}`, 22, 20, 19, INK, 'left', 800, 'Georgia, serif');
  text(ctx, `${fmtClock(G.clock)}  ·  ${G.weatherLabel}`, 22, 42, 13.5, DIM);
  // Sun-path arc with a moving dot: how much day is left.
  const dayT = clamp((G.clock - 6) / (G.dayEnd - 6), 0, 1);
  ctx.strokeStyle = 'rgba(246,236,212,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(196, 44, 26, Math.PI, 0);
  ctx.stroke();
  const sx = 196 + Math.cos(Math.PI - dayT * Math.PI) * 26;
  const sy = 44 - Math.sin(dayT * Math.PI) * 26;
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(sx, sy, 4.6, 0, 7); ctx.fill();

  text(ctx, spotById(G.spot).name, 246, 20, 17, INK, 'left', 750, 'Georgia, serif');
  text(ctx, `water ${spotById(G.spot).depthM} m deep`, 246, 42, 13, DIM);

  // The counted catch, big and unambiguous.
  fishIcon(ctx, 520, 28, 1.25);
  text(ctx, `CAUGHT ${G.caughtToday}`, 542, 21, 21, '#ffffff', 'left', 850);
  text(ctx, `creel ${G.creel.length} fish · ${creelValue(G.creel)} coins`, 542, 43, 13.5, DIM);

  coinIcon(ctx, 806, 21, 10);
  text(ctx, `${G.coins}`, 822, 21, 20, GOLD, 'left', 850);
  text(ctx, `bait × ${G.bait}`, 822, 43, 13.5, DIM);

  button(ctx, G, 918, 10, 104, 37, 'Journal  L', 'open-log');
  button(ctx, G, 1030, 10, 92, 37, 'Shop  B', 'open-shop');
  button(ctx, G, 1130, 10, 62, 37, G.paused ? '▶' : '❚❚', 'pause', { size: 15 });
  button(ctx, G, 1200, 10, 62, 37, G.muted ? 'Muted' : 'Sound', 'mute', { size: 13.5 });
}

export function drawGoals(ctx, G) {
  const x = 16, y = 68, w = 286;
  ctx.fillStyle = 'rgba(12,32,42,0.62)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 26 + GOALS.length * 21, 10); ctx.fill();
  text(ctx, 'TODAY\u2019S GOALS', x + 13, y + 15, 12, GOLD, 'left', 800);
  GOALS.forEach((g, i) => {
    const done = G.goalsDone.has(g.id);
    text(ctx, done ? '✓' : '○', x + 14, y + 38 + i * 21, 14, done ? '#8fe0a8' : DIM);
    text(ctx, g.label, x + 34, y + 38 + i * 21, 13, done ? '#8fe0a8' : INK, 'left', done ? 700 : 550);
    text(ctx, `+${g.reward}c`, x + w - 12, y + 38 + i * 21, 12.5, DIM, 'right');
  });
}

export function drawSpotBar(ctx, G) {
  const y = H - 52;
  SPOTS.forEach((s, i) => {
    const x = 16 + i * 196;
    const active = G.spot === s.id;
    ctx.fillStyle = active ? 'rgba(242,193,78,0.92)' : 'rgba(12,32,42,0.72)';
    ctx.beginPath(); ctx.roundRect(x, y, 186, 38, 10); ctx.fill();
    ctx.strokeStyle = active ? '#a8761a' : 'rgba(246,236,212,0.35)';
    ctx.stroke();
    text(ctx, `${i + 1}  ${s.name}`, x + 93, y + 19, 14.5, active ? '#3a2a08' : INK, 'center', 750);
    if (!active) G.buttons.push({ x, y, w: 186, h: 38, action: `spot:${s.id}` });
  });
}

export function promptBar(ctx, str, sub = '') {
  const w = Math.max(430, str.length * 10.4 + 60);
  const x = (W - w) / 2, y = H - 58;
  ctx.fillStyle = 'rgba(12,32,42,0.8)';
  ctx.beginPath(); ctx.roundRect(x, y, w, sub ? 50 : 40, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(246,236,212,0.3)';
  ctx.stroke();
  text(ctx, str, W / 2, y + (sub ? 17 : 20), 17.5, '#ffffff', 'center', 750);
  if (sub) text(ctx, sub, W / 2, y + 38, 13.5, DIM, 'center', 550);
}

export function drawPower(ctx, G) {
  const x = W / 2 - 230, y = H - 128, w = 460, h = 26;
  panel(ctx, x - 18, y - 40, w + 36, 92, 14);
  text(ctx, 'CAST POWER', x, y - 20, 13, GOLD, 'left', 800);
  text(ctx, `${Math.round(G.aim.power * (27 + G.kit.rod * 5))} m`, x + w, y - 20, 15, INK, 'right', 800);
  ctx.fillStyle = 'rgba(246,236,212,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
  // Sweet band: far enough for the deep fish, short of the far reeds.
  ctx.fillStyle = 'rgba(120,220,150,0.4)';
  ctx.fillRect(x + w * 0.55, y, w * 0.3, h);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#7fc8a9');
  grad.addColorStop(0.7, GOLD);
  grad.addColorStop(1, '#e4571e');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(10, w * G.aim.power), h, 8); ctx.fill();
  text(ctx, 'release to cast — the green band reaches the deep water', W / 2, y + h + 17, 13, DIM, 'center', 550);
}

export function drawFightHud(ctx, G) {
  const f = G.fight;
  const x = W / 2 - 300, y = H - 118, w = 600;
  panel(ctx, x - 20, y - 16, w + 40, 118, 16);
  const sp = G.hooked.species;
  text(ctx, `${sp.name} on the line`, x, y + 2, 18, '#ffffff', 'left', 800, 'Georgia, serif');
  text(ctx, `${f.distance.toFixed(1)} m out`, x + w, y + 2, 17, GOLD, 'right', 800);

  // Tension meter with its zones painted in.
  const ty = y + 26, th = 22;
  const zones = [[0, 0.28, '#5d7d8c', 'SLACK'], [0.28, 0.78, '#58b368', 'WORK IT'], [0.78, f.snapAt, '#e8a33d', 'AMBER'], [f.snapAt, 1.12, '#d64533', 'SNAP']];
  for (const [a, b, color, label] of zones) {
    ctx.fillStyle = color;
    const zx = x + (a / 1.12) * w, zw = ((b - a) / 1.12) * w;
    ctx.beginPath(); ctx.roundRect(zx + 1, ty, zw - 2, th, 5); ctx.fill();
    text(ctx, label, zx + zw / 2, ty + th / 2 + 0.5, 11, 'rgba(16,30,36,0.85)', 'center', 850);
  }
  const nx = x + clamp(f.tension / 1.12, 0, 1) * w;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(nx, ty - 8); ctx.lineTo(nx - 8, ty - 18); ctx.lineTo(nx + 8, ty - 18);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(nx - 2, ty - 4, 4, th + 8);
  if (f.integrity < 0.999) {
    text(ctx, `line fraying ${Math.round(clamp(f.integrity, 0, 1) * 100)}%`, x + w, ty + th + 15, 13, '#ff9a86', 'right', 750);
  }

  // Fish stamina.
  text(ctx, 'fish stamina', x, ty + th + 15, 13, DIM);
  ctx.fillStyle = 'rgba(246,236,212,0.16)';
  ctx.beginPath(); ctx.roundRect(x + 96, ty + th + 8, 240, 13, 6); ctx.fill();
  ctx.fillStyle = f.stamina > 0.35 ? '#7fc8a9' : '#f2c14e';
  ctx.beginPath(); ctx.roundRect(x + 96, ty + th + 8, Math.max(8, 240 * f.stamina), 13, 6); ctx.fill();

  const zone = tensionZone(f.tension, f.snapAt);
  const hint = f.surgeWarn > 0 ? 'IT IS ABOUT TO RUN — ease off!'
    : f.surging > 0 ? 'IT RUNS! Let it take line, keep out of the red!'
    : zone === 3 ? 'RED! Release before the line parts!'
    : zone === 0 ? 'Too slack — hold to wind it in'
    : G.reeling ? 'Winding… watch the needle climb' : 'Hold SPACE / mouse to reel';
  const flash = (f.surgeWarn > 0 || zone === 3) && Math.floor(G.t * 5) % 2 === 0;
  text(ctx, hint, W / 2, y + 88, 16.5, flash ? '#ffb37a' : INK, 'center', 800);
}

export function drawBitePrompt(ctx, G) {
  const pulse = 1 + Math.sin(G.t * 14) * 0.06;
  ctx.save();
  ctx.translate(W / 2, 168);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(212,69,51,0.95)';
  ctx.beginPath(); ctx.roundRect(-215, -34, 430, 68, 16); ctx.fill();
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  text(ctx, 'BITE!  Press SPACE to strike!', 0, 1, 26, '#ffffff', 'center', 850);
  ctx.restore();
}

export function drawToast(ctx, G) {
  if (!G.toast || G.t > G.toast.until) return;
  const a = clamp((G.toast.until - G.t) / 0.5, 0, 1);
  ctx.globalAlpha = a;
  const w = Math.max(360, G.toast.text.length * 10 + 70);
  panel(ctx, (W - w) / 2, 70, w, G.toast.sub ? 66 : 48, 14);
  text(ctx, G.toast.text, W / 2, 70 + (G.toast.sub ? 22 : 24), 18, GOLD, 'center', 800);
  if (G.toast.sub) text(ctx, G.toast.sub, W / 2, 70 + 47, 14, INK, 'center', 600);
  ctx.globalAlpha = 1;
}

export function drawTitle(ctx, G) {
  const grad = ctx.createLinearGradient(0, 0, W * 0.72, 0);
  grad.addColorStop(0, 'rgba(10,28,38,0.88)');
  grad.addColorStop(0.75, 'rgba(10,28,38,0.72)');
  grad.addColorStop(1, 'rgba(10,28,38,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  text(ctx, 'FIRST LIGHT', 74, 118, 74, '#ffffff', 'left', 800, 'Georgia, serif');
  text(ctx, 'LEDGER', 74, 188, 74, GOLD, 'left', 800, 'Georgia, serif');
  text(ctx, 'A day\u2019s fishing at Heronmere — cast at dawn, sell by dusk,', 78, 240, 18, INK);
  text(ctx, 'and write every fish in the book.', 78, 266, 18, INK);

  const rows = [
    ['Aim & cast', 'Mouse aims · hold SPACE / mouse for power · release to cast'],
    ['Work the lure', '↑ ↓ set its depth · fish drift over to inspect it'],
    ['Strike', 'When the BITE flashes, press SPACE — not before'],
    ['The fight', 'Hold to reel, ease off in the red, survive the surges'],
    ['The ledger', 'Journal (L) counts the day · Shop (B) sells and upgrades'],
  ];
  rows.forEach(([k, v], i) => {
    const y = 316 + i * 40;
    text(ctx, k, 78, y, 16.5, GOLD, 'left', 800);
    text(ctx, v, 218, y, 16, INK, 'left', 550);
  });

  button(ctx, G, 78, 532, 268, 58, 'Start fishing  →', 'start', { primary: true, size: 20 });
  text(ctx, `seed ${G.seed} · three marks · eight species · one long day`, 78, 624, 13.5, DIM);
  text(ctx, 'Keys: 1/2/3 spots · R reel in · P pause · M mute · H help', 78, 648, 13.5, DIM);
}

export function drawCatchCard(ctx, G) {
  ctx.fillStyle = 'rgba(8,24,32,0.45)';
  ctx.fillRect(0, 0, W, H);
  const { species, specimen } = G.hooked;
  const x = W / 2 - 290, y = 104, w = 580, h = 478;
  panel(ctx, x, y, w, h, 20);
  text(ctx, specimen.trophy ? 'A TROPHY!' : 'LANDED!', W / 2, y + 42, 30, GOLD, 'center', 850, 'Georgia, serif');
  if (G.newSpecies) {
    ctx.fillStyle = '#d64533';
    ctx.beginPath(); ctx.roundRect(W / 2 + 118, y + 22, 148, 34, 17); ctx.fill();
    text(ctx, 'NEW SPECIES!', W / 2 + 192, y + 39, 14.5, '#ffffff', 'center', 850);
  }
  text(ctx, species.name, W / 2, y + 84, 36, '#ffffff', 'center', 800, 'Georgia, serif');
  text(ctx, `${stars(species.rarity)}   ${species.epithet}`, W / 2, y + 116, 15.5, DIM, 'center', 600);

  // The fish itself, still dripping.
  const bob = Math.sin(G.t * 2.4) * 5;
  drawFish(ctx, W / 2, y + 196 + bob, clamp(150 + Math.sqrt(specimen.weightKg) * 62, 170, 330), 1, species, G.t, { phase: 1.2 });
  for (let i = 0; i < 7; i++) {
    const dx = W / 2 - 130 + i * 44;
    const dy = y + 238 + ((G.t * 90 + i * 37) % 42);
    ctx.fillStyle = 'rgba(210,240,248,0.8)';
    ctx.beginPath(); ctx.arc(dx, dy, 2.6, 0, 7); ctx.fill();
  }

  const stats = [
    ['Weight', `${specimen.weightKg.toFixed(2)} kg`],
    ['Length', `${specimen.lengthCm} cm`],
    ['Condition', specimen.quality],
    ['Shop value', `${valueOf(specimen)} coins`],
  ];
  stats.forEach(([k, v], i) => {
    const sx = x + 44 + i * 132;
    ctx.fillStyle = 'rgba(246,236,212,0.09)';
    ctx.beginPath(); ctx.roundRect(sx, y + 292, 120, 62, 10); ctx.fill();
    text(ctx, k.toUpperCase(), sx + 60, y + 310, 11.5, DIM, 'center', 800);
    text(ctx, v, sx + 60, y + 334, 17, i === 3 ? GOLD : '#ffffff', 'center', 800);
  });
  text(ctx, species.blurb, W / 2, y + 380, 15, DIM, 'center', 550, 'Georgia, serif');
  text(ctx, `That makes ${G.caughtToday} landed today.`, W / 2, y + 406, 14.5, INK, 'center', 650);

  button(ctx, G, x + 44, y + h - 62, 238, 46, 'Keep in creel  ⏎', 'keep', { primary: true, size: 16.5 });
  button(ctx, G, x + w - 282, y + h - 62, 238, 46, `Release  (+${releaseValue(specimen)}c goodwill)`, 'release', { size: 15.5 });
}

export function drawLog(ctx, G) {
  ctx.fillStyle = 'rgba(8,24,32,0.55)';
  ctx.fillRect(0, 0, W, H);
  const x = 92, y = 74, w = 1096, h = 572;
  panel(ctx, x, y, w, h, 20);
  text(ctx, 'The Journal', x + 36, y + 42, 32, '#ffffff', 'left', 800, 'Georgia, serif');
  text(ctx, `Day ${G.day} at Heronmere · ${fmtClock(G.clock)} · ${spotById(G.spot).name}`, x + 36, y + 74, 15, DIM);
  button(ctx, G, x + w - 150, y + 24, 114, 40, 'Close  L', 'close-panel');

  // Species collection, left.
  const discovered = SPECIES.filter((s) => G.journal[s.id]?.count > 0).length;
  text(ctx, `SPECIES  ${discovered} / ${SPECIES.length}`, x + 36, y + 112, 14, GOLD, 'left', 850);
  SPECIES.forEach((s, i) => {
    const cx = x + 36 + (i % 2) * 318;
    const cy = y + 130 + Math.floor(i / 2) * 104;
    const rec = G.journal[s.id];
    ctx.fillStyle = rec?.count ? 'rgba(246,236,212,0.09)' : 'rgba(246,236,212,0.045)';
    ctx.beginPath(); ctx.roundRect(cx, cy, 304, 94, 12); ctx.fill();
    if (rec?.count) {
      drawFish(ctx, cx + 84, cy + 47, 100, 1, s, G.t, { phase: i });
      text(ctx, s.name, cx + 148, cy + 26, 16.5, '#ffffff', 'left', 800);
      text(ctx, stars(s.rarity), cx + 148, cy + 48, 13, GOLD);
      text(ctx, `caught × ${rec.count} · best ${rec.best.toFixed(2)} kg`, cx + 148, cy + 70, 13, DIM);
    } else {
      ctx.save();
      ctx.globalAlpha = 0.34;
      drawFish(ctx, cx + 84, cy + 47, 100, 1, { ...s, colors: { body: '#39525e', belly: '#39525e', fin: '#2c424e', mark: '#39525e' } }, G.t, { phase: i });
      ctx.restore();
      text(ctx, 'Not yet caught', cx + 148, cy + 32, 16, DIM, 'left', 750, 'Georgia, serif');
      text(ctx, `${stars(s.rarity)}  ${s.epithet}`, cx + 148, cy + 58, 12.5, DIM);
    }
  });

  // The day's ledger, right: what the day was worth, itemised.
  const lx = x + 706, lw = w - 706 - 36;
  ctx.fillStyle = 'rgba(242,193,78,0.1)';
  ctx.beginPath(); ctx.roundRect(lx, y + 104, lw, h - 140, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(242,193,78,0.4)';
  ctx.stroke();
  text(ctx, 'TODAY\u2019S LEDGER', lx + 22, y + 132, 14, GOLD, 'left', 850);
  const recent = G.ledger.slice(-7);
  if (!recent.length) text(ctx, 'Nothing landed yet today.', lx + 22, y + 164, 14.5, DIM);
  recent.forEach((e, i) => {
    const ey = y + 164 + i * 27;
    text(ctx, `${e.label}`, lx + 22, ey, 14.5, INK, 'left', 600);
    text(ctx, e.value == null ? 'released' : `${e.value}c`, lx + lw - 22, ey, 14.5, e.value == null ? DIM : GOLD, 'right', 750);
  });
  const ly = y + 164 + Math.max(recent.length, 1) * 27 + 12;
  ctx.strokeStyle = 'rgba(246,236,212,0.25)';
  ctx.beginPath(); ctx.moveTo(lx + 22, ly); ctx.lineTo(lx + lw - 22, ly); ctx.stroke();
  const rows = [
    [`Fish landed today`, `${G.caughtToday}`],
    [`Sold at the shop`, `${G.soldToday}c`],
    [`Creel unsold (${G.creel.length} fish)`, `${creelValue(G.creel)}c`],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, lx + 22, ly + 26 + i * 27, 14.5, DIM);
    text(ctx, v, lx + lw - 22, ly + 26 + i * 27, 14.5, INK, 'right', 750);
  });
  text(ctx, 'DAY WORTH', lx + 22, ly + 118, 16, GOLD, 'left', 850);
  text(ctx, `${dayWorth(G)} coins`, lx + lw - 22, ly + 118, 24, '#ffffff', 'right', 850);
  const goalsDone = GOALS.filter((g) => G.goalsDone.has(g.id)).length;
  text(ctx, `Goals ${goalsDone}/${GOALS.length} · purse ${G.coins}c · bait × ${G.bait}`, lx + 22, ly + 150, 13.5, DIM);
}

export function drawShop(ctx, G) {
  ctx.fillStyle = 'rgba(8,24,32,0.55)';
  ctx.fillRect(0, 0, W, H);
  const x = 92, y = 74, w = 1096, h = 572;
  panel(ctx, x, y, w, h, 20);
  text(ctx, 'Dockside Shop', x + 36, y + 42, 32, '#ffffff', 'left', 800, 'Georgia, serif');
  text(ctx, 'Old Mara buys every fish and sells the tackle to catch bigger ones.', x + 36, y + 74, 15, DIM);
  coinIcon(ctx, x + w - 296, y + 42, 11);
  text(ctx, `${G.coins} coins`, x + w - 278, y + 42, 20, GOLD, 'left', 850);
  button(ctx, G, x + w - 150, y + 24, 114, 40, 'Close  B', 'close-panel');

  // Sell side.
  const sx = x + 36, sw = 400;
  text(ctx, `SELL YOUR CATCH  (${G.creel.length} in the creel)`, sx, y + 112, 14, GOLD, 'left', 850);
  ctx.fillStyle = 'rgba(246,236,212,0.07)';
  ctx.beginPath(); ctx.roundRect(sx, y + 130, sw, 330, 14); ctx.fill();
  if (!G.creel.length) {
    text(ctx, 'The creel is empty.', sx + 24, y + 168, 16, DIM, 'left', 600, 'Georgia, serif');
    text(ctx, 'Land a fish and keep it, then come back.', sx + 24, y + 196, 14, DIM);
  }
  G.creel.slice(0, 9).forEach((f, i) => {
    const s = SPECIES.find((sp) => sp.id === f.speciesId);
    const fy = y + 158 + i * 33;
    drawFish(ctx, sx + 50, fy, 56, 1, s, G.t, { phase: i * 1.7 });
    text(ctx, `${s.name}  ${f.weightKg.toFixed(2)} kg`, sx + 86, fy, 14.5, INK, 'left', 650);
    text(ctx, `${valueOf(f)}c`, sx + sw - 22, fy, 15, GOLD, 'right', 800);
  });
  if (G.creel.length > 9) text(ctx, `…and ${G.creel.length - 9} more`, sx + 24, y + 158 + 9 * 33, 13.5, DIM);
  text(ctx, 'Creel total', sx + 22, y + 492, 16, DIM);
  text(ctx, `${creelValue(G.creel)} coins`, sx + sw - 22, y + 492, 22, '#ffffff', 'right', 850);
  button(ctx, G, sx, y + 514, sw, 46, G.creel.length ? `Sell all for ${creelValue(G.creel)} coins` : 'Nothing to sell',
    'sell-all', { primary: !!G.creel.length, disabled: !G.creel.length, size: 17 });

  // Buy side.
  const bx = x + 472, bw = w - 472 - 36;
  text(ctx, 'TACKLE & SUPPLIES', bx, y + 112, 14, GOLD, 'left', 850);
  shopShelf(G).forEach((row, i) => {
    const ry = y + 126 + i * 82;
    ctx.fillStyle = 'rgba(246,236,212,0.07)';
    ctx.beginPath(); ctx.roundRect(bx, ry, bw, 74, 12); ctx.fill();
    const kindLabel = row.kind === 'consumable' ? 'SUPPLIES' : `${row.kind.toUpperCase()} · yours: ${row.owned}`;
    text(ctx, kindLabel, bx + 20, ry + 18, 11.5, GOLD, 'left', 850);
    text(ctx, row.name, bx + 20, ry + 41, 17.5, '#ffffff', 'left', 800);
    text(ctx, row.note, bx + 20, ry + 62, 13, DIM);
    if (row.price == null) {
      text(ctx, 'finest owned', bx + bw - 20, ry + 38, 14, '#8fe0a8', 'right', 750);
    } else {
      button(ctx, G, bx + bw - 138, ry + 16, 118, 44, `Buy · ${row.price}c`, `buy:${row.id}`,
        { primary: row.affordable, disabled: !row.affordable, size: 15.5 });
    }
  });
  text(ctx, `Kit: ${LADDERS.rod[G.kit.rod].name} · ${LADDERS.line[G.kit.line].name} · ${LADDERS.lure[G.kit.lure].name} · bait × ${G.bait}`,
    bx, y + 126 + 5 * 82 + 8, 13, DIM);
}

export function drawSummary(ctx, G) {
  ctx.fillStyle = 'rgba(8,24,32,0.5)';
  ctx.fillRect(0, 0, W, H);
  const x = W / 2 - 320, y = 78, w = 640, h = 548;
  panel(ctx, x, y, w, h, 20);
  text(ctx, `Day ${G.day} at Heronmere`, W / 2, y + 46, 34, '#ffffff', 'center', 800, 'Georgia, serif');
  text(ctx, 'The light goes, the ledger closes.', W / 2, y + 82, 15.5, DIM, 'center', 550, 'Georgia, serif');

  const worth = dayWorth(G);
  const goalsDone = GOALS.filter((g) => G.goalsDone.has(g.id)).length;
  const grade = dayGrade(worth, goalsDone);
  ctx.fillStyle = 'rgba(242,193,78,0.14)';
  ctx.beginPath(); ctx.arc(x + w - 96, y + 150, 52, 0, 7); ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, grade, x + w - 96, y + 146, 52, GOLD, 'center', 850, 'Georgia, serif');
  text(ctx, 'day grade', x + w - 96, y + 186, 12, DIM, 'center', 700);

  const best = G.bestToday;
  const rows = [
    ['Fish landed', `${G.caughtToday}`],
    ['Species today', `${G.speciesToday.size} of ${SPECIES.length}`],
    ['Best catch', best ? `${SPECIES.find((s) => s.id === best.speciesId).name}, ${best.weightKg.toFixed(2)} kg` : '—'],
    ['Sold at the shop', `${G.soldToday} coins`],
    [`Creel still unsold (${G.creel.length})`, `${creelValue(G.creel)} coins`],
    ['Goals completed', `${goalsDone} of ${GOALS.length}`],
  ];
  rows.forEach(([k, v], i) => {
    const ry = y + 132 + i * 40;
    text(ctx, k, x + 48, ry, 16, DIM);
    text(ctx, v, x + w - 196, ry, 16.5, INK, 'right', 750);
  });
  ctx.strokeStyle = 'rgba(242,193,78,0.5)';
  ctx.beginPath(); ctx.moveTo(x + 48, y + 384); ctx.lineTo(x + w - 48, y + 384); ctx.stroke();
  text(ctx, 'WHAT THE DAY WAS WORTH', x + 48, y + 416, 15, GOLD, 'left', 850);
  text(ctx, `${worth} coins`, x + w - 48, y + 416, 30, '#ffffff', 'right', 850);
  text(ctx, `Purse for tomorrow: ${G.coins} coins · tackle and journal carry over.`, W / 2, y + 452, 14, DIM, 'center', 550);

  button(ctx, G, x + 48, y + h - 66, 262, 48,
    G.creel.length ? `Sell creel (+${creelValue(G.creel)}c) & sleep` : 'Sleep', 'next-day-sell', { primary: true, size: 15.5 });
  button(ctx, G, x + w - 310, y + h - 66, 262, 48, `Start day ${G.day + 1}`, 'next-day', { size: 16 });
}

export function drawPauseHelp(ctx, G) {
  ctx.fillStyle = 'rgba(8,24,32,0.62)';
  ctx.fillRect(0, 0, W, H);
  const x = W / 2 - 330, y = 110, w = 660, h = 470;
  panel(ctx, x, y, w, h, 20);
  text(ctx, G.help ? 'How to fish Heronmere' : 'Paused', W / 2, y + 48, 32, '#ffffff', 'center', 800, 'Georgia, serif');
  const lines = [
    ['Aim', 'Move the mouse (or ← →) to set the cast angle.'],
    ['Cast', 'Hold SPACE or mouse to charge power, release to cast.'],
    ['Depth', 'While waiting, ↑ ↓ (or W/S) raise and sink the lure.'],
    ['Strike', 'Nibbles tease; on the BITE flash press SPACE at once.'],
    ['Fight', 'Hold to reel. Tension in the green tires the fish;'],
    ['', 'the red frays your line. Ease off when it surges.'],
    ['Spots', '1 Reed Shallows · 2 Old Pier Deep · 3 Heron Cove.'],
    ['Paper', 'L journal · B shop · R reel in · P pause · M mute.'],
    ['The day', 'Dawn to dusk. Sell the creel, upgrade the tackle,'],
    ['', 'complete goals, and mind what the day was worth.'],
  ];
  lines.forEach(([k, v], i) => {
    text(ctx, k, x + 56, y + 104 + i * 32, 15.5, GOLD, 'left', 800);
    text(ctx, v, x + 150, y + 104 + i * 32, 15.5, INK, 'left', 550);
  });
  button(ctx, G, W / 2 - 110, y + h - 66, 220, 46, 'Back to the lake', 'resume', { primary: true, size: 16.5 });
}
