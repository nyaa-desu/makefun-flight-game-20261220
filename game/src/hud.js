// The lit instrument panel, compass tape, mission card and minimap.
// Everything a pilot needs is readable at a glance: ALT, SPD, HDG, V/S.
import { W, H } from './render.js';
import { KT, compass, fmtTime, objective } from './sim.js';
import { MISSIONS, PILOT, PLANE_NAME, ISLANDS, RINGS, PADS, STRIP } from './config.js';
import { COUNTS } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const INK = '#f7ecd2', DIM = '#c9b896';
const GOLD = '#ffd24d', RED = '#ff7a5c', GREEN = '#8fe3a8';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(24,30,40,0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function gauge(ctx, x, y, r, label, value, unit, frac, colour = GOLD) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29);
  ctx.fillStyle = '#141a24'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = i % 5 === 0 ? r - 9 : r - 5;
    ctx.strokeStyle = i % 5 === 0 ? INK : DIM;
    ctx.lineWidth = i % 5 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    ctx.lineTo(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2));
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(na) * 6, y - Math.sin(na) * 6);
  ctx.lineTo(x + Math.cos(na) * (r - 8), y + Math.sin(na) * (r - 8));
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 6.29); ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = '700 15px "Trebuchet MS", sans-serif';
  ctx.fillText(value, x, y + r * 0.52);
  ctx.font = '700 9.5px "Trebuchet MS", sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(`${label} ${unit}`, x, y + r * 0.52 + 12);
}

function bar(ctx, x, y, w, label, frac, colour) {
  ctx.textAlign = 'left';
  ctx.font = '700 10.5px "Trebuchet MS", sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(label, x, y - 4);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 9, 4); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(4, w * clamp(frac, 0, 1)), 9, 4); ctx.fill();
}

function horizon(ctx, x, y, r, f) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-f.roll);
  const pitchPx = f.pitch * r * 1.5;
  ctx.fillStyle = '#7fb2d9';
  ctx.fillRect(-r - 6, -r - 6 + pitchPx, (r + 6) * 2, r + 6);
  ctx.fillStyle = '#8a6b48';
  ctx.fillRect(-r - 6, pitchPx, (r + 6) * 2, r + 6);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29);
  ctx.strokeStyle = 'rgba(255,214,140,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.18, y);
  ctx.moveTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.55, y);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(x, y, 3, 0, 6.29); ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = '700 9.5px "Trebuchet MS", sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('ATTITUDE', x, y + r + 13);
}

function minimap(ctx, x, y, r, f) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29);
  ctx.fillStyle = 'rgba(18,52,72,0.88)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r - 2, 0, 6.29); ctx.clip();
  const scale = r / 2500;
  for (const [ix, iz, ir, peak] of ISLANDS) {
    ctx.fillStyle = peak > 12 ? 'rgba(140,175,105,0.95)' : 'rgba(215,195,145,0.9)';
    ctx.beginPath();
    ctx.ellipse(x + ix * scale, y + iz * scale, ir * scale * 0.82, ir * scale * 0.66, 0.4, 0, 6.29);
    ctx.fill();
  }
  // Landing lane and objectives.
  ctx.strokeStyle = 'rgba(255,224,150,0.9)'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x + STRIP.x * scale, y + (STRIP.z - STRIP.length / 2) * scale);
  ctx.lineTo(x + STRIP.x * scale, y + (STRIP.z + STRIP.length / 2) * scale);
  ctx.stroke();
  const obj = objective(f);
  if (obj) {
    const ox = x + obj.x * scale, oy = y + obj.z * scale;
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(ox, oy, 5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,77,0.7)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(ox, oy, 9 + Math.sin(performance.now() / 240) * 2, 0, 6.29); ctx.stroke();
  }
  if (f.mission === 'rings') {
    ctx.fillStyle = 'rgba(255,230,170,0.75)';
    for (const ring of RINGS) { ctx.beginPath(); ctx.arc(x + ring.x * scale, y + ring.z * scale, 2.6, 0, 6.29); ctx.fill(); }
  }
  if (f.mission === 'mail') {
    ctx.fillStyle = 'rgba(255,180,150,0.85)';
    for (const pad of PADS) { ctx.beginPath(); ctx.arc(x + pad.x * scale, y + pad.z * scale, 2.8, 0, 6.29); ctx.fill(); }
  }
  // Little Gull as a red arrow.
  ctx.save();
  ctx.translate(x + f.x * scale, y + f.z * scale);
  ctx.rotate(f.heading);
  ctx.fillStyle = '#ff6a4d';
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5.4, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.4, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.font = '700 11px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', x, y - r + 14);
  ctx.fillStyle = DIM;
  ctx.font = '700 9.5px "Trebuchet MS", sans-serif';
  ctx.fillText('GULLMARSH', x, y + r + 13);
}

export function drawHud(ctx, f, t, mode) {
  const mission = MISSIONS.find((m) => m.id === f.mission);
  const hdg = compass(f.heading);

  // Mission card, top-left.
  panel(ctx, 16, 14, 332, 84);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText(mission.name, 30, 40);
  const obj = objective(f);
  ctx.fillStyle = INK;
  ctx.font = '600 14.5px "Trebuchet MS", sans-serif';
  if (obj) {
    const dist = Math.round(Math.hypot(obj.x - f.x, obj.z - f.z));
    const bearing = Math.atan2(obj.x - f.x, -(obj.z - f.z));
    let rel = bearing - f.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    ctx.fillText(obj.label, 30, 63);
    ctx.fillStyle = DIM;
    ctx.fillText(`${dist} m`, 30, 84);
    // Guidance arrow, rotated to the relative bearing.
    ctx.save();
    ctx.translate(316, 66);
    ctx.rotate(rel);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(0, -13); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  } else {
    ctx.fillText(f.mission === 'free' ? 'Golden hour over Gullmarsh' : 'Bring her home', 30, 63);
    ctx.fillStyle = DIM;
    ctx.fillText(`${PILOT} · ${PLANE_NAME.split(',')[0]}`, 30, 84);
  }

  // Compass tape, top-centre.
  panel(ctx, W / 2 - 190, 14, 380, 46);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(W / 2 - 190, 14, 380, 46, 12); ctx.clip();
  const pxPerDeg = 3.1;
  for (let raw = Math.floor((hdg.deg - 70) / 5) * 5; raw <= hdg.deg + 70; raw += 5) {
    const deg = ((raw % 360) + 360) % 360;
    const x = W / 2 + (raw - hdg.deg) * pxPerDeg;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x, 46); ctx.lineTo(x, major ? 34 : 40); ctx.stroke();
    if (major) {
      ctx.fillStyle = deg === 0 ? RED : INK;
      ctx.font = '700 14px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][deg / 45], x, 30);
    }
  }
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, 14); ctx.lineTo(W / 2 + 7, 14); ctx.lineTo(W / 2, 25);
  ctx.closePath(); ctx.fill();

  // Score and clock, top-right.
  panel(ctx, W - 216, 14, 200, 84);
  ctx.textAlign = 'right';
  ctx.fillStyle = DIM;
  ctx.font = '700 10.5px "Trebuchet MS", sans-serif';
  ctx.fillText('SCORE', W - 32, 36);
  ctx.fillStyle = INK;
  ctx.font = '700 27px "Trebuchet MS", sans-serif';
  ctx.fillText(String(f.score), W - 32, 64);
  ctx.fillStyle = GOLD;
  ctx.font = '700 15px "Trebuchet MS", sans-serif';
  ctx.fillText(`TIME ${fmtTime(f.time)}`, W - 32, 86);

  // Message banner.
  if (f.messageT > 0 && f.message) {
    ctx.font = '700 19px Georgia, serif';
    const w = ctx.measureText(f.message).width + 44;
    panel(ctx, W / 2 - w / 2, 108, w, 40, 20);
    ctx.textAlign = 'center';
    ctx.fillStyle = INK;
    ctx.fillText(f.message, W / 2, 135);
  }
  if (f.stalled && Math.sin(t * 9) > -0.2) {
    ctx.textAlign = 'center';
    ctx.font = '700 30px "Trebuchet MS", sans-serif';
    ctx.fillStyle = 'rgba(60,16,10,0.65)';
    ctx.fillText('STALL', W / 2 + 2, 192);
    ctx.fillStyle = RED;
    ctx.fillText('STALL', W / 2, 190);
  }
  if (f.fuel < 18 && !f.done) {
    ctx.textAlign = 'center';
    ctx.font = '700 15px "Trebuchet MS", sans-serif';
    ctx.fillStyle = Math.sin(t * 6) > 0 ? RED : INK;
    ctx.fillText(f.fuel <= 0 ? 'FUEL DRY' : 'LOW FUEL', W / 2, 216);
  }

  // Instrument panel along the bottom.
  const py = H - 122;
  panel(ctx, 0, py, W, 122, 0);
  ctx.fillStyle = 'rgba(255,190,110,0.10)';
  ctx.fillRect(0, py, W, 3);
  const gy = py + 56, gr = 42;
  gauge(ctx, 86, gy, gr, 'SPD', String(Math.round(f.speed * KT)), 'KT', f.speed * KT / 170);
  gauge(ctx, 206, gy, gr, 'ALT', String(Math.max(0, Math.round(f.y * 3.281))), 'FT', f.y / 640);
  horizon(ctx, 326, gy, gr, f);
  gauge(ctx, 446, gy, gr, 'HDG', `${String(hdg.deg).padStart(3, '0')}°`, hdg.name, hdg.deg / 360, GREEN);
  gauge(ctx, 566, gy, gr, 'V/S', `${f.vspeed >= 0 ? '+' : ''}${f.vspeed.toFixed(1)}`, 'M/S',
    (clamp(f.vspeed, -12, 12) + 12) / 24, f.vspeed < -5 ? RED : GREEN);

  bar(ctx, 648, py + 34, 150, `THROTTLE ${Math.round(f.throttle * 100)}%`, f.throttle, GOLD);
  bar(ctx, 648, py + 66, 150, `FUEL ${Math.round(f.fuel)}%`, f.fuel / 100, f.fuel < 18 ? RED : GREEN);
  bar(ctx, 648, py + 98, 150, `HULL ${Math.round(f.hull)}%`, f.hull / 100, f.hull < 45 ? RED : '#7fc7d9');

  // Wind and state readout.
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = '700 10.5px "Trebuchet MS", sans-serif';
  ctx.fillText('WIND', 830, py + 30);
  ctx.fillStyle = INK;
  ctx.font = '700 15px "Trebuchet MS", sans-serif';
  const windKt = Math.round(Math.hypot(f.windX, f.windZ) * KT);
  ctx.fillText(`${windKt} kt SW`, 830, py + 50);
  ctx.fillStyle = DIM;
  ctx.font = '700 10.5px "Trebuchet MS", sans-serif';
  ctx.fillText('STATE', 830, py + 74);
  ctx.fillStyle = f.onWater ? '#7fc7d9' : GREEN;
  ctx.font = '700 15px "Trebuchet MS", sans-serif';
  ctx.fillText(f.onWater ? (f.speed > 3 ? 'ON THE STEP' : 'AFLOAT') : 'AIRBORNE', 830, py + 94);
  ctx.fillStyle = DIM;
  ctx.font = '600 11px "Trebuchet MS", sans-serif';
  ctx.fillText(mode === 'cockpit' ? 'COCKPIT · C' : 'CHASE · C', 830, py + 112);

  minimap(ctx, W - 96, py + 54, 52, f);
}

export function drawTitle(ctx, selected, t) {
  // A soft vignette so the panel reads over the living scene behind it.
  const v = ctx.createLinearGradient(0, 0, W * 0.72, 0);
  v.addColorStop(0, 'rgba(16,24,36,0.72)');
  v.addColorStop(1, 'rgba(16,24,36,0)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = '700 15px "Trebuchet MS", sans-serif';
  ctx.fillText('G U L L M A R S H   A I R   P O S T', 54, 78);
  ctx.fillStyle = INK;
  ctx.font = '700 64px Georgia, serif';
  ctx.fillText('Tidewater Mail', 50, 142);
  ctx.font = 'italic 600 21px Georgia, serif';
  ctx.fillStyle = '#f3d9ae';
  ctx.fillText('Seaplane runs over Gullmarsh, at golden hour', 54, 176);
  ctx.font = '600 15.5px "Trebuchet MS", sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(`${PILOT} flies ${PLANE_NAME} —`, 54, 208);
  ctx.fillText('the islands’ letters, parcels and gossip, by floatplane.', 54, 231);

  // Mission list; number keys or click to choose, Enter to fly.
  MISSIONS.forEach((m, i) => {
    const y = 262 + i * 74;
    const active = i === selected;
    panel(ctx, 50, y, 520, 64, 12);
    if (active) {
      ctx.beginPath(); ctx.roundRect(50, y, 520, 64, 12);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.moveTo(66, y + 24); ctx.lineTo(80, y + 32); ctx.lineTo(66, y + 40);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = active ? GOLD : INK;
    ctx.font = '700 19px Georgia, serif';
    ctx.fillText(m.name, 94, y + 27);
    ctx.fillStyle = INK;
    ctx.font = '600 14px "Trebuchet MS", sans-serif';
    ctx.fillText(m.brief, 94, y + 49);
  });

  ctx.fillStyle = INK;
  ctx.font = '700 16px "Trebuchet MS", sans-serif';
  const blink = Math.sin(t * 3.4) > -0.55;
  if (blink) ctx.fillText('Press ENTER to fly', 54, 592);
  ctx.fillStyle = DIM;
  ctx.font = '600 13.5px "Trebuchet MS", sans-serif';
  ctx.fillText('Arrows / A,D pitch & roll · W/S throttle · mouse steers · wheel throttle', 54, 620);
  ctx.fillText('Space / click drop mail · C camera · P pause · R restart · M mute', 54, 642);
  ctx.fillText(
    `${COUNTS.houses} cottages · ${COUNTS.trees} trees · ${COUNTS.boats} boats · ` +
    `${COUNTS.buoys} buoys · ${COUNTS.windmills} windmills · 8 rings · 5 mail pads · 1 lighthouse`,
    54, 672);
}

export function drawVerdict(ctx, f) {
  ctx.fillStyle = 'rgba(14,20,30,0.55)';
  ctx.fillRect(0, 0, W, H);
  const w = 720, h = 300, x = W / 2 - w / 2, y = H / 2 - h / 2 - 30;
  panel(ctx, x, y, w, h, 18);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = '700 15px "Trebuchet MS", sans-serif';
  ctx.fillText('G U L L M A R S H   A I R   P O S T', W / 2, y + 44);
  ctx.fillStyle = INK;
  ctx.font = '700 40px Georgia, serif';
  ctx.fillText(f.hull <= 0 ? 'Towed Home' : 'Delivered', W / 2, y + 92);
  ctx.font = '600 17px "Trebuchet MS", sans-serif';
  // Wrap the verdict to the panel.
  const words = f.verdict.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > w - 110 && line) { lines.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, W / 2, y + 132 + i * 26));
  ctx.fillStyle = GOLD;
  ctx.font = '700 30px "Trebuchet MS", sans-serif';
  ctx.fillText(`Score ${f.score} · Time ${fmtTime(f.time)}`, W / 2, y + h - 72);
  ctx.fillStyle = DIM;
  ctx.font = '600 15px "Trebuchet MS", sans-serif';
  ctx.fillText('ENTER fly again · ESC back to the mission board', W / 2, y + h - 36);
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(14,20,30,0.5)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 240, H / 2 - 110, 480, 220, 16);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = '700 38px Georgia, serif';
  ctx.fillText('Paused', W / 2, H / 2 - 44);
  ctx.font = '600 15.5px "Trebuchet MS", sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('Arrows / A,D pitch & roll · W/S throttle', W / 2, H / 2 - 4);
  ctx.fillText('Mouse steers · wheel throttle · Space drops mail', W / 2, H / 2 + 22);
  ctx.fillText('C camera · R restart · M mute · ESC missions', W / 2, H / 2 + 48);
  ctx.fillStyle = GOLD;
  ctx.font = '700 16px "Trebuchet MS", sans-serif';
  ctx.fillText('Press P to fly on', W / 2, H / 2 + 84);
}
