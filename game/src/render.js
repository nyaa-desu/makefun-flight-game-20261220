// Hand-written pseudo-3D renderer: a projected terrain mesh, vector
// buildings, boats and buoys, and Little Gull herself in chase view.
// No libraries, no images — every pixel is drawn from the world data.
import { terrainHeight, PLACES, RINGS, PADS, STRIP } from './config.js';
import { HOUSES, TREES, BOATS, BUOYS, WINDMILLS, CLOUDS, GULLS } from './world.js';

export const W = 1280, H = 720;
const FOCAL = 640;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

function mix(c1, c2, t) {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// Golden-hour palette.
const SKY_TOP = [74, 116, 168], SKY_MID = [232, 168, 124], SKY_LOW = [250, 205, 140];
const SEA_DEEP = [24, 78, 102], SEA_LIT = [62, 138, 150];
const SAND = [232, 205, 155], MARSH = [128, 150, 92], GRASS = [94, 138, 78];
const MEADOW = [140, 166, 92], ROCK = [122, 112, 104];

export class Camera {
  constructor() {
    this.x = 0; this.y = 140; this.z = 800;
    this.look = [0, 0, -1]; this.right = [1, 0, 0]; this.up = [0, 1, 0];
    this.roll = 0; this.pitch = 0;
  }

  /** Chase camera behind the floatplane; cockpit sits in the cabin. */
  follow(f, mode, t) {
    const fx = Math.sin(f.heading), fz = -Math.cos(f.heading);
    if (mode === 'cockpit') {
      this.x = f.x + fx * 2; this.y = f.y + 3.4; this.z = f.z + fz * 2;
    } else {
      const back = 30, lift = 9.5;
      this.x = f.x - fx * back;
      this.z = f.z - fz * back;
      this.y = Math.max(f.y + lift - f.pitch * 16, terrainHeight(this.x, this.z) + 6, 7);
    }
    const lookY = f.y + 2 + f.pitch * 46;
    let lx = f.x + fx * 90 - this.x, ly = lookY - this.y, lz = f.z + fz * 90 - this.z;
    const ll = Math.hypot(lx, ly, lz);
    lx /= ll; ly /= ll; lz /= ll;
    this.look = [lx, ly, lz];
    // Right = look x world-up, then roll the whole frame a little.
    let rx = -lz, rz = lx;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl; rz /= rl;
    let ux = -rz * ly, uy = rz * lx - rx * lz, uz = rx * ly;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    this.roll = f.roll * (mode === 'cockpit' ? 0.92 : 0.55);
    const cr = Math.cos(this.roll), sr = Math.sin(this.roll);
    this.right = [rx * cr - ux * sr, -uy * sr, rz * cr - uz * sr];
    this.up = [rx * sr + ux * cr, uy * cr, rz * sr + uz * cr];
    this.pitch = Math.asin(clamp(ly, -1, 1));
    this.t = t;
  }

  /** Project a world point; null when behind the camera. */
  project(x, y, z) {
    const dx = x - this.x, dy = y - this.y, dz = z - this.z;
    const depth = dx * this.look[0] + dy * this.look[1] + dz * this.look[2];
    if (depth < 2) return null;
    const sx = W / 2 + (dx * this.right[0] + dy * this.right[1] + dz * this.right[2]) / depth * FOCAL;
    const sy = H / 2 - (dx * this.up[0] + dy * this.up[1] + dz * this.up[2]) / depth * FOCAL;
    return { x: sx, y: sy, depth, scale: FOCAL / depth };
  }
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawSky(ctx, cam, f) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  grad.addColorStop(0, css(SKY_TOP));
  grad.addColorStop(0.55, css(SKY_MID));
  grad.addColorStop(1, css(SKY_LOW));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // The low sun, west-north-west, with a warm halo.
  const sun = cam.project(cam.x - 2600, 260, cam.z - 1500);
  if (sun) {
    const halo = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 340);
    halo.addColorStop(0, 'rgba(255,236,190,0.95)');
    halo.addColorStop(0.18, 'rgba(255,205,130,0.55)');
    halo.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sun.x - 340, sun.y - 340, 680, 680);
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 30, 0, 6.29);
    ctx.fillStyle = '#fff3d0';
    ctx.fill();
  }

  // Sea base below the (rolled) horizon, so the mesh edge never shows.
  const horizonY = H / 2 + Math.tan(-cam.pitch) * FOCAL + 26;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-cam.roll);
  const sea = ctx.createLinearGradient(0, horizonY - H / 2, 0, H / 2 + 300);
  sea.addColorStop(0, css(mix(SEA_LIT, SKY_LOW, 0.45)));
  sea.addColorStop(0.25, css(SEA_LIT));
  sea.addColorStop(1, css(SEA_DEEP));
  ctx.fillStyle = sea;
  ctx.fillRect(-W, horizonY - H / 2, W * 2, H);
  // Sun glitter path on the water.
  ctx.fillStyle = 'rgba(255,214,150,0.20)';
  for (let i = 0; i < 46; i++) {
    const gy = horizonY - H / 2 + 8 + i * i * 0.16;
    const gw = 26 + i * 7;
    const gx = (sun ? sun.x - W / 2 : -260) + Math.sin(i * 12.9898) * gw * 0.7;
    ctx.fillRect(gx - gw / 2, gy, gw, 2.4);
  }
  ctx.restore();
}

function groundColour(h, shade, sparkle) {
  let c;
  if (h < 0.4) c = mix(SEA_DEEP, SEA_LIT, clamp((h + 6) / 7, 0, 1) * 0.75 + sparkle * 0.16);
  else if (h < 1.6) c = mix(SAND, [240, 220, 175], sparkle * 0.55);
  else if (h < 5) c = mix(MARSH, SAND, clamp((5 - h) / 4, 0, 1) * 0.4 + sparkle * 0.08);
  else if (h < 15) c = mix(GRASS, MEADOW, clamp((h - 5) / 10, 0, 1) * 0.85 + sparkle * 0.12);
  else if (h < 30) c = mix(MEADOW, ROCK, clamp((h - 15) / 16, 0, 1) * 0.7);
  else c = ROCK;
  const warm = 0.82 + shade * 0.3;
  return css([c[0] * warm + 14, c[1] * warm + 6, c[2] * warm]);
}

/** The archipelago itself: a projected heightfield mesh around the camera. */
export function drawTerrain(ctx, cam) {
  const spacing = 46, half = 29;
  const cx = Math.round(cam.x / spacing) * spacing;
  const cz = Math.round(cam.z / spacing) * spacing;
  const verts = [];
  for (let j = -half; j <= half; j++) {
    const row = [];
    for (let i = -half; i <= half; i++) {
      const x = cx + i * spacing, z = cz + j * spacing;
      const h = terrainHeight(x, z);
      row.push({ x, z, h, p: cam.project(x, Math.max(h, 0), z) });
    }
    verts.push(row);
  }
  const quads = [];
  for (let j = 0; j < half * 2; j++) {
    for (let i = 0; i < half * 2; i++) {
      const a = verts[j][i], b = verts[j][i + 1], c = verts[j + 1][i + 1], d = verts[j + 1][i];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      const depth = (a.p.depth + b.p.depth + c.p.depth + d.p.depth) / 4;
      if (depth > 2400) continue;
      const h = (a.h + b.h + c.h + d.h) / 4;
      const slope = clamp(1 - Math.abs(b.h - a.h) / 14 - Math.abs(d.h - a.h) / 18, 0, 1);
      const hash = Math.abs(Math.sin((cx / spacing + i) * 12.9898 + (cz / spacing + j) * 78.233)) % 1;
      quads.push({ pts: [a.p, b.p, c.p, d.p], depth, h, slope, hash });
    }
  }
  quads.sort((p, q) => q.depth - p.depth);
  for (const q of quads) {
    // Fade distant ground into the golden haze.
    const haze = clamp((q.depth - 900) / 1500, 0, 0.62);
    ctx.globalAlpha = 1;
    poly(ctx, q.pts, groundColour(q.h, q.slope, q.hash));
    if (haze > 0.02) poly(ctx, q.pts, css(SKY_MID, haze * 0.55));
    if (q.h >= 0.4 && q.h < 1.7 && q.depth < 900) {
      ctx.strokeStyle = 'rgba(255,250,230,0.5)'; // foam at the waterline
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(q.pts[0].x, q.pts[0].y);
      ctx.lineTo(q.pts[1].x, q.pts[1].y);
      ctx.stroke();
    }
  }
}

function drawHouse(ctx, cam, house) {
  const c = Math.cos(house.rot), s = Math.sin(house.rot);
  const corner = (dx, dz, dy) => cam.project(
    house.x + dx * c - dz * s, house.y + dy, house.z + dx * s + dz * c);
  const hw = house.w / 2, hd = house.d / 2;
  const base = [corner(-hw, -hd, 0), corner(hw, -hd, 0), corner(hw, hd, 0), corner(-hw, hd, 0)];
  const top = [corner(-hw, -hd, house.h), corner(hw, -hd, house.h), corner(hw, hd, house.h), corner(-hw, hd, house.h)];
  if (base.some((p) => !p) || top.some((p) => !p)) return;
  const shades = [0.78, 0.95, 1.06, 0.88];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    ctx.globalAlpha = 1;
    const wall = house.wall;
    poly(ctx, [base[i], base[j], top[j], top[i]], wall);
    poly(ctx, [base[i], base[j], top[j], top[i]], `rgba(70,40,30,${1 - shades[i]})`);
  }
  const apexF = corner(0, -hd, house.h + house.w * 0.34);
  const apexB = corner(0, hd, house.h + house.w * 0.34);
  if (apexF && apexB) {
    poly(ctx, [top[0], top[1], apexF], house.roof);
    poly(ctx, [top[2], top[3], apexB], house.roof);
    poly(ctx, [top[1], top[2], apexB, apexF], house.roof);
    poly(ctx, [top[1], top[2], apexB, apexF], 'rgba(255,190,120,0.22)');
    poly(ctx, [top[3], top[0], apexF, apexB], house.roof);
    poly(ctx, [top[3], top[0], apexF, apexB], 'rgba(40,30,40,0.25)');
  }
  if (house.church) {
    const spireBase = corner(0, -hd * 0.4, house.h + 16);
    const spireTip = corner(0, -hd * 0.4, house.h + 42);
    if (spireBase && spireTip) {
      ctx.strokeStyle = '#3c4c5e';
      ctx.lineWidth = Math.max(2, spireBase.scale * 7);
      ctx.beginPath(); ctx.moveTo(spireBase.x, spireBase.y); ctx.lineTo(spireTip.x, spireTip.y); ctx.stroke();
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(spireTip.x, spireTip.y, Math.max(1.6, spireTip.scale * 2), 0, 6.29); ctx.fill();
    }
  }
  // Lit windows: the town is putting its lamps on.
  if (house.lit && top[0].depth < 1100) {
    ctx.fillStyle = 'rgba(255,205,110,0.95)';
    for (let i = 0; i < 3; i++) {
      const p = corner(-hw * 0.55 + i * hw * 0.55, -hd - 0.3, house.h * 0.45);
      if (p) ctx.fillRect(p.x - p.scale * 1.1, p.y - p.scale * 1.4, p.scale * 2.2, p.scale * 2.8);
    }
  }
}

function drawTree(ctx, cam, tree) {
  const p = cam.project(tree.x, tree.y, tree.z);
  if (!p || p.depth > 1500) return;
  const s = p.scale * tree.s;
  ctx.strokeStyle = '#5a4230';
  ctx.lineWidth = Math.max(1, s * 1.1);
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - s * 5); ctx.stroke();
  if (tree.pine) {
    const green = tree.hue < 0.5 ? '#2f5d3a' : '#3a6b42';
    for (let i = 0; i < 3; i++) {
      const wdt = s * (7.5 - i * 1.9), y0 = p.y - s * (3.5 + i * 4.4);
      poly(ctx, [
        { x: p.x - wdt, y: y0 }, { x: p.x + wdt, y: y0 }, { x: p.x, y: y0 - s * 7 },
      ], i === 2 ? '#47784e' : green);
    }
  } else {
    ctx.fillStyle = tree.hue < 0.5 ? '#7fa653' : '#a8b45e';
    for (const [dx, dy, r] of [[-3.4, -9, 4.6], [3.4, -9.6, 4.2], [0, -13, 5.2]]) {
      ctx.beginPath(); ctx.arc(p.x + dx * s, p.y + dy * s, r * s, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,196,120,0.35)';
    ctx.beginPath(); ctx.arc(p.x - s * 1.6, p.y - s * 13.6, s * 3.4, 0, 6.29); ctx.fill();
  }
}

function drawLighthouse(ctx, cam, t) {
  const { x, z } = PLACES.lighthouse;
  const baseY = Math.max(terrainHeight(x, z), 2);
  const foot = cam.project(x, baseY, z);
  if (!foot) return;
  const s = foot.scale;
  const towerH = 62;
  // Keeper's cottage.
  drawHouse(ctx, cam, { x: x + 34, z: z + 18, y: terrainHeight(x + 34, z + 18), w: 22, d: 16, h: 11, rot: 0.5, wall: '#fdf6e3', roof: '#a63d2f', lit: true });
  // Striped tapered tower.
  const bands = ['#f7f1e2', '#c23b2e', '#f7f1e2', '#c23b2e', '#f7f1e2'];
  for (let i = 0; i < bands.length; i++) {
    const y0 = baseY + (towerH / bands.length) * i;
    const y1 = baseY + (towerH / bands.length) * (i + 1);
    const w0 = (8.5 - i * 0.85) * s, w1 = (8.5 - (i + 1) * 0.85) * s;
    const p0 = cam.project(x, y0, z), p1 = cam.project(x, y1, z);
    if (!p0 || !p1) return;
    poly(ctx, [
      { x: p0.x - w0, y: p0.y }, { x: p0.x + w0, y: p0.y },
      { x: p1.x + w1, y: p1.y }, { x: p1.x - w1, y: p1.y },
    ], bands[i]);
    poly(ctx, [
      { x: p0.x + w0 * 0.25, y: p0.y }, { x: p0.x + w0, y: p0.y },
      { x: p1.x + w1, y: p1.y }, { x: p1.x + w1 * 0.25, y: p1.y },
    ], 'rgba(60,40,50,0.20)');
  }
  const lamp = cam.project(x, baseY + towerH + 5, z);
  if (!lamp) return;
  ctx.fillStyle = '#2e3a46';
  ctx.fillRect(lamp.x - 6.4 * s, lamp.y + 2 * s, 12.8 * s, 3 * s); // gallery
  const glow = ctx.createRadialGradient(lamp.x, lamp.y, 1, lamp.x, lamp.y, 46 * s + 12);
  glow.addColorStop(0, 'rgba(255,240,190,0.95)');
  glow.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lamp.x, lamp.y, 46 * s + 12, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#fff6cf';
  ctx.fillRect(lamp.x - 3.4 * s, lamp.y - 4.4 * s, 6.8 * s, 7.6 * s);
  poly(ctx, [
    { x: lamp.x - 5 * s, y: lamp.y - 4.4 * s }, { x: lamp.x + 5 * s, y: lamp.y - 4.4 * s },
    { x: lamp.x, y: lamp.y - 11 * s },
  ], '#2e3a46');
  // Rotating beam, sweeping the channels.
  const ang = t * 0.45;
  const bx = x + Math.sin(ang) * 620, bz = z - Math.cos(ang) * 620;
  const beamEnd = cam.project(bx, baseY + 8, bz);
  if (beamEnd) {
    const beamGrad = ctx.createLinearGradient(lamp.x, lamp.y, beamEnd.x, beamEnd.y);
    beamGrad.addColorStop(0, 'rgba(255,238,180,0.34)');
    beamGrad.addColorStop(1, 'rgba(255,238,180,0)');
    poly(ctx, [
      { x: lamp.x, y: lamp.y },
      { x: beamEnd.x, y: beamEnd.y - 26 * beamEnd.scale },
      { x: beamEnd.x, y: beamEnd.y + 26 * beamEnd.scale },
    ], beamGrad);
  }
}

function drawWindmill(ctx, cam, mill, t) {
  const p = cam.project(mill.x, mill.y, mill.z);
  if (!p || p.depth > 1900) return;
  const s = p.scale;
  const top = cam.project(mill.x, mill.y + 34, mill.z);
  if (!top) return;
  poly(ctx, [
    { x: p.x - 8 * s, y: p.y }, { x: p.x + 8 * s, y: p.y },
    { x: top.x + 4.6 * s, y: top.y }, { x: top.x - 4.6 * s, y: top.y },
  ], '#f0e4c8');
  poly(ctx, [
    { x: top.x - 5.6 * s, y: top.y }, { x: top.x + 5.6 * s, y: top.y },
    { x: top.x, y: top.y - 8 * s },
  ], '#7a4a35');
  const hubY = top.y - 3 * s;
  ctx.strokeStyle = '#4a3828';
  ctx.lineWidth = Math.max(1.2, s * 1.5);
  for (let i = 0; i < 4; i++) {
    const a = mill.phase + t * 0.7 + i * Math.PI / 2;
    const ex = top.x + Math.cos(a) * 21 * s, ey = hubY + Math.sin(a) * 21 * s;
    ctx.beginPath(); ctx.moveTo(top.x, hubY); ctx.lineTo(ex, ey); ctx.stroke();
    // Sail cloth on each blade.
    const px = Math.cos(a + 1.57) * 4.4 * s, py = Math.sin(a + 1.57) * 4.4 * s;
    poly(ctx, [
      { x: top.x + Math.cos(a) * 8 * s, y: hubY + Math.sin(a) * 8 * s },
      { x: ex, y: ey }, { x: ex + px, y: ey + py },
      { x: top.x + Math.cos(a) * 8 * s + px, y: hubY + Math.sin(a) * 8 * s + py },
    ], 'rgba(250,242,220,0.92)');
  }
  ctx.fillStyle = '#2e3a46';
  ctx.beginPath(); ctx.arc(top.x, hubY, Math.max(1.6, s * 2), 0, 6.29); ctx.fill();
}

function drawBoat(ctx, cam, boat, t) {
  const bob = Math.sin(t * 1.3 + boat.phase) * 0.5;
  const p = cam.project(boat.x, bob, boat.z);
  if (!p || p.depth > 2000) return;
  const s = p.scale;
  const hullColours = ['#a63d2f', '#31556e', '#e8e0cc', '#51624a', '#7a3b4f'];
  const hull = hullColours[Math.floor(boat.hue * hullColours.length) % hullColours.length];
  poly(ctx, [
    { x: p.x - 11 * s, y: p.y - 2.4 * s }, { x: p.x + 11 * s, y: p.y - 2.4 * s },
    { x: p.x + 7.5 * s, y: p.y + 1.6 * s }, { x: p.x - 7.5 * s, y: p.y + 1.6 * s },
  ], hull);
  ctx.fillStyle = 'rgba(255,250,235,0.55)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 2.4 * s, 13 * s, 1.8 * s, 0, 0, 6.29); ctx.fill();
  if (boat.sail) {
    const mastTop = p.y - 26 * s;
    ctx.strokeStyle = '#5a4230';
    ctx.lineWidth = Math.max(1, s * 1.1);
    ctx.beginPath(); ctx.moveTo(p.x, p.y - 2 * s); ctx.lineTo(p.x, mastTop); ctx.stroke();
    poly(ctx, [
      { x: p.x + 0.8 * s, y: mastTop + 1 * s },
      { x: p.x + 0.8 * s, y: p.y - 3 * s },
      { x: p.x + 10.5 * s, y: p.y - 3.4 * s },
    ], '#fdf6e3');
    poly(ctx, [
      { x: p.x - 0.8 * s, y: mastTop + 3 * s },
      { x: p.x - 0.8 * s, y: p.y - 3 * s },
      { x: p.x - 8 * s, y: p.y - 3.4 * s },
    ], '#f3e2c2');
    ctx.fillStyle = '#c23b2e';
    poly(ctx, [
      { x: p.x, y: mastTop }, { x: p.x + 5 * s, y: mastTop + 1.4 * s }, { x: p.x, y: mastTop + 2.8 * s },
    ], '#c23b2e');
  } else {
    ctx.fillStyle = '#efe6d0';
    ctx.fillRect(p.x - 4.5 * s, p.y - 7 * s, 9 * s, 4.8 * s);
  }
}

function drawBuoy(ctx, cam, buoy, t) {
  const bob = Math.sin(t * 1.7 + buoy.x * 0.05) * 0.45;
  const p = cam.project(buoy.x, bob, buoy.z);
  if (!p || p.depth > 1700) return;
  const s = p.scale;
  const colour = buoy.red ? '#c23b2e' : '#2e7d4f';
  poly(ctx, [
    { x: p.x - 3.2 * s, y: p.y }, { x: p.x + 3.2 * s, y: p.y }, { x: p.x, y: p.y - 7.5 * s },
  ], colour);
  const blink = Math.sin(t * 2.4 + buoy.x) > 0.55;
  if (blink) {
    ctx.fillStyle = buoy.red ? '#ff9a7a' : '#9affc4';
    ctx.beginPath(); ctx.arc(p.x, p.y - 8.6 * s, Math.max(1.4, s * 1.7), 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,250,235,0.4)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 0.8 * s, 4.6 * s, 1.1 * s, 0, 0, 6.29); ctx.fill();
}

function drawClouds(ctx, cam, t) {
  for (const cloud of CLOUDS) {
    const drift = (t * 4 + cloud.seed * 60) % 5600 - 2800;
    const p = cam.project(cloud.x + drift * 0.12, cloud.y, cloud.z);
    if (!p || p.depth > 4200) continue;
    const s = p.scale;
    for (let i = 0; i < cloud.puffs; i++) {
      const dx = (i - cloud.puffs / 2) * cloud.s * 0.3 * s;
      const dy = Math.sin(cloud.seed + i * 1.7) * cloud.s * 0.05 * s;
      const r = cloud.s * (0.42 - Math.abs(i - cloud.puffs / 2) * 0.045) * s;
      if (r < 2) continue;
      const g = ctx.createRadialGradient(p.x + dx, p.y + dy - r * 0.3, r * 0.1, p.x + dx, p.y + dy, r);
      g.addColorStop(0, 'rgba(255,242,222,0.75)');
      g.addColorStop(0.65, 'rgba(248,208,172,0.42)');
      g.addColorStop(1, 'rgba(240,190,160,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(p.x + dx, p.y + dy, r * 1.35, r * 0.62, 0, 0, 6.29);
      ctx.fill();
    }
  }
}

function drawGulls(ctx, cam, t) {
  ctx.strokeStyle = 'rgba(255,252,244,0.9)';
  for (const gull of GULLS) {
    const a = gull.phase + t * gull.speed;
    const x = gull.cx + Math.cos(a) * gull.r;
    const z = gull.cz + Math.sin(a) * gull.r;
    const p = cam.project(x, gull.h + Math.sin(t + gull.phase) * 3, z);
    if (!p || p.depth > 900) continue;
    const s = Math.max(2.2, p.scale * 4.4);
    const flap = Math.sin(t * 7 + gull.phase * 5) * s * 0.55;
    ctx.lineWidth = Math.max(1.1, s * 0.22);
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - flap);
    ctx.quadraticCurveTo(p.x - s * 0.4, p.y + s * 0.3, p.x, p.y);
    ctx.quadraticCurveTo(p.x + s * 0.4, p.y + s * 0.3, p.x + s, p.y - flap);
    ctx.stroke();
  }
}

function drawRing(ctx, cam, ring, state, t) {
  const p = cam.project(ring.x, ring.y, ring.z);
  if (!p) return;
  const r = ring.r * p.scale;
  if (r < 3) return;
  const next = state === 'next';
  const pulse = next ? 1 + Math.sin(t * 4.2) * 0.05 : 1;
  if (next) {
    // Beacon column so the next ring can be found across the marsh.
    const foot = cam.project(ring.x, 0, ring.z);
    if (foot) {
      const g = ctx.createLinearGradient(p.x, p.y, foot.x, foot.y);
      g.addColorStop(0, 'rgba(255,214,110,0.30)');
      g.addColorStop(1, 'rgba(255,214,110,0)');
      ctx.fillStyle = g;
      ctx.fillRect(Math.min(p.x, foot.x) - 3, Math.min(p.y, foot.y), Math.abs(foot.x - p.x) + 6, Math.abs(foot.y - p.y));
    }
  }
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * pulse, 0, 6.29);
  ctx.strokeStyle = state === 'done' ? 'rgba(150,220,170,0.35)'
    : next ? 'rgba(255,205,80,0.98)' : 'rgba(255,225,160,0.55)';
  ctx.lineWidth = Math.max(2, r * 0.075);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * pulse * 0.9, 0, 6.29);
  ctx.strokeStyle = next ? 'rgba(255,246,210,0.9)' : 'rgba(255,240,200,0.3)';
  ctx.lineWidth = Math.max(1, r * 0.028);
  ctx.stroke();
  // Pennant flags around the rim, snapping in the sea breeze.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + t * 0.15;
    const fx = p.x + Math.cos(a) * r * pulse, fy = p.y + Math.sin(a) * r * pulse;
    const fl = Math.max(3, r * 0.14);
    poly(ctx, [
      { x: fx, y: fy }, { x: fx + fl, y: fy + fl * 0.32 }, { x: fx, y: fy + fl * 0.62 },
    ], i % 2 ? '#c23b2e' : '#fdf6e3');
  }
  if (next && p.depth < 1500) {
    ctx.font = `700 ${Math.max(13, Math.min(21, r * 0.22))}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(40,28,18,0.55)';
    ctx.fillText(ring.label, p.x + 1.5, p.y - r * pulse - 11.5);
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(ring.label, p.x, p.y - r * pulse - 13);
  }
}

function drawPad(ctx, cam, pad, state, t) {
  const y = Math.max(terrainHeight(pad.x, pad.z), 0);
  const centre = cam.project(pad.x, y + 1, pad.z);
  if (!centre) return;
  // A painted target disc on the ground, drawn as a projected circle.
  const pts = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const p = cam.project(pad.x + Math.cos(a) * 34, y + 1.2, pad.z + Math.sin(a) * 34);
    if (!p) return;
    pts.push(p);
  }
  poly(ctx, pts, state === 'next' ? 'rgba(194,59,46,0.55)' : 'rgba(120,90,70,0.4)');
  const inner = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const p = cam.project(pad.x + Math.cos(a) * 17, y + 1.4, pad.z + Math.sin(a) * 17);
    if (p) inner.push(p);
  }
  if (inner.length === 20) poly(ctx, inner, 'rgba(253,246,227,0.75)');
  // Flag pole with a mail pennant; the next pad gets a beacon.
  const top = cam.project(pad.x, y + 30, pad.z);
  if (top) {
    ctx.strokeStyle = '#4a3828';
    ctx.lineWidth = Math.max(1.4, centre.scale * 1.4);
    ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const wave = Math.sin(t * 5 + pad.x) * 2;
    poly(ctx, [
      { x: top.x, y: top.y },
      { x: top.x + 17 * centre.scale + 6, y: top.y + 4 * centre.scale + wave },
      { x: top.x, y: top.y + 8 * centre.scale },
    ], state === 'next' ? '#ffd24d' : '#c8bfa8');
  }
  if (state === 'next') {
    const beamTop = cam.project(pad.x, y + 190, pad.z);
    if (beamTop) {
      const g = ctx.createLinearGradient(centre.x, centre.y, beamTop.x, beamTop.y);
      g.addColorStop(0, 'rgba(255,214,110,0.34)');
      g.addColorStop(1, 'rgba(255,214,110,0)');
      ctx.fillStyle = g;
      ctx.fillRect(centre.x - 4, beamTop.y, 8, centre.y - beamTop.y);
    }
    if (centre.depth < 1600) {
      ctx.font = '700 16px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(40,28,18,0.55)';
      ctx.fillText(pad.name, centre.x + 1.5, centre.y - 30 * centre.scale - 15.5);
      ctx.fillStyle = '#ffe9b0';
      ctx.fillText(pad.name, centre.x, centre.y - 30 * centre.scale - 17);
    }
  }
}

function drawLane(ctx, cam, active) {
  const corners = [
    [STRIP.x - STRIP.width / 2, STRIP.z - STRIP.length / 2],
    [STRIP.x + STRIP.width / 2, STRIP.z - STRIP.length / 2],
    [STRIP.x + STRIP.width / 2, STRIP.z + STRIP.length / 2],
    [STRIP.x - STRIP.width / 2, STRIP.z + STRIP.length / 2],
  ].map(([x, z]) => cam.project(x, 0.6, z));
  if (corners.some((p) => !p)) return;
  poly(ctx, corners, active ? 'rgba(255,220,130,0.20)' : 'rgba(200,220,220,0.08)');
  ctx.strokeStyle = active ? 'rgba(255,224,150,0.75)' : 'rgba(220,235,235,0.3)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Centreline dashes.
  ctx.strokeStyle = 'rgba(255,250,230,0.65)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    const z0 = STRIP.z - STRIP.length / 2 + (i / 9) * STRIP.length;
    const a = cam.project(STRIP.x, 0.7, z0 + 8);
    const b = cam.project(STRIP.x, 0.7, z0 + 30);
    if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
}

function drawCratesAndSplashes(ctx, cam, f, t) {
  for (const c of f.crates) {
    const p = cam.project(c.x, c.y, c.z);
    if (!p) continue;
    const s = Math.max(0.6, p.scale);
    if (!c.landed) {
      // Little red-and-cream parachute.
      ctx.beginPath();
      ctx.arc(p.x, p.y - 7 * s, 8.5 * s, Math.PI, 0);
      ctx.fillStyle = '#c23b2e';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y - 7 * s, 5.4 * s, Math.PI, 0);
      ctx.fillStyle = '#fdf6e3';
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,45,35,0.8)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x - 8 * s, p.y - 7 * s); ctx.lineTo(p.x - 2.4 * s, p.y - 1.6 * s);
      ctx.moveTo(p.x + 8 * s, p.y - 7 * s); ctx.lineTo(p.x + 2.4 * s, p.y - 1.6 * s);
      ctx.stroke();
    }
    ctx.fillStyle = '#a97c50';
    ctx.fillRect(p.x - 3.2 * s, p.y - 2.4 * s, 6.4 * s, 4.8 * s);
    ctx.strokeStyle = '#6b4a35';
    ctx.strokeRect(p.x - 3.2 * s, p.y - 2.4 * s, 6.4 * s, 4.8 * s);
    ctx.fillStyle = '#fdf6e3';
    ctx.fillRect(p.x - 1.4 * s, p.y - 1.2 * s, 2.8 * s, 2 * s); // the letter label
  }
  for (const splash of f.splashes) {
    const p = cam.project(splash.x, 0.5, splash.z);
    if (!p) continue;
    const grow = splash.t * (splash.big ? 46 : 26);
    ctx.strokeStyle = `rgba(255,252,240,${0.75 * (1 - splash.t / 2.4)})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, (8 + grow) * p.scale, (2.6 + grow * 0.3) * p.scale, 0, 0, 6.29);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,252,240,${0.8 * (1 - splash.t / 2.4)})`;
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, r = (5 + splash.t * 22) * p.scale;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * r, p.y - Math.abs(Math.sin(a * 3)) * 12 * p.scale * (1 - splash.t / 2), 1.8, 0, 6.29);
      ctx.fill();
    }
  }
  void t;
}

/** Everything in the world, painter-sorted by depth where it matters. */
export function drawWorld(ctx, cam, f, t) {
  drawSky(ctx, cam, f);
  drawClouds(ctx, cam, t);
  drawTerrain(ctx, cam);
  drawLane(ctx, cam, f.mission === 'landing');

  const items = [];
  const add = (x, y, z, draw) => {
    const p = cam.project(x, y, z);
    if (p && p.depth < 2400 && p.x > -260 && p.x < W + 260 && p.y > -200 && p.y < H + 200) {
      items.push({ depth: p.depth, draw });
    }
  };
  for (const h of HOUSES) add(h.x, h.y + h.h / 2, h.z, () => drawHouse(ctx, cam, h));
  for (const tr of TREES) add(tr.x, tr.y + 8, tr.z, () => drawTree(ctx, cam, tr));
  for (const b of BOATS) {
    // Sailing boats creep along their heading.
    const bx = b.x + Math.sin(b.heading) * b.speed * ((t * 0.6) % 240);
    const bz = b.z - Math.cos(b.heading) * b.speed * ((t * 0.6) % 240);
    add(bx, 6, bz, () => drawBoat(ctx, cam, { ...b, x: bx, z: bz }, t));
  }
  for (const bu of BUOYS) add(bu.x, 3, bu.z, () => drawBuoy(ctx, cam, bu, t));
  for (const m of WINDMILLS) add(m.x, m.y + 18, m.z, () => drawWindmill(ctx, cam, m, t));
  add(PLACES.lighthouse.x, 40, PLACES.lighthouse.z, () => drawLighthouse(ctx, cam, t));
  if (f.mission === 'rings' || f.mission === 'free') {
    RINGS.forEach((ring, i) => {
      const state = f.mission === 'free' ? 'later'
        : i < f.ringIndex ? 'done' : i === f.ringIndex ? 'next' : 'later';
      add(ring.x, ring.y, ring.z, () => drawRing(ctx, cam, ring, state, t));
    });
  }
  if (f.mission === 'mail' || f.mission === 'free') {
    PADS.forEach((pad, i) => {
      const state = f.mission === 'free' ? 'later'
        : i < f.padIndex ? 'done' : i === f.padIndex ? 'next' : 'later';
      add(pad.x, 8, pad.z, () => drawPad(ctx, cam, pad, state, t));
    });
  }
  items.sort((a, b) => b.depth - a.depth);
  for (const item of items) item.draw();
  drawCratesAndSplashes(ctx, cam, f, t);
  drawGulls(ctx, cam, t);

  // The floatplane's shadow racing over water and marsh.
  const groundY = Math.max(terrainHeight(f.x, f.z), 0);
  const shadow = cam.project(f.x + 14, groundY + 0.6, f.z + 10);
  if (shadow && f.y - groundY < 260) {
    const fade = clamp(1 - (f.y - groundY) / 260, 0, 1) * 0.34;
    ctx.fillStyle = `rgba(20,34,44,${fade})`;
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, 17 * shadow.scale, 5 * shadow.scale, 0, 0, 6.29);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, 4.5 * shadow.scale, 11 * shadow.scale, 0, 0, 6.29);
    ctx.fill();
  }
}

/**
 * Little Gull in chase view: red-and-cream high-wing floatplane, big in
 * frame, banking with the pilot's roll, propeller a translucent blur.
 */
export function drawPlane(ctx, f, t, mode) {
  if (mode === 'cockpit') {
    // Nose cowl and propeller arc over the instrument panel.
    ctx.save();
    ctx.translate(W / 2, H - 118);
    ctx.rotate(f.roll * 0.35);
    const cowl = ctx.createLinearGradient(0, -70, 0, 40);
    cowl.addColorStop(0, '#d84a38');
    cowl.addColorStop(1, '#8f2a1e');
    ctx.fillStyle = cowl;
    ctx.beginPath();
    ctx.ellipse(0, 34, 215, 86, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#fdf6e3';
    ctx.beginPath();
    ctx.ellipse(0, 30, 120, 52, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,36,34,0.30)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.ellipse(0, -26, 148, 118, 0, 0, 6.29);
    ctx.stroke();
    const a = t * (14 + f.throttle * 46);
    ctx.strokeStyle = 'rgba(52,44,40,0.75)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -140, -26 + Math.sin(a) * -110);
    ctx.lineTo(Math.cos(a) * 140, -26 + Math.sin(a) * 110);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const cx = W / 2 + f.roll * 26;
  const cy = H * 0.585 - f.pitch * 130 + Math.sin(t * 2.1) * 2.2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(f.roll * 0.82);
  const S = 1.12;
  ctx.scale(S, S);

  const cream = '#fdf3da', creamShade = '#e8d5ae', red = '#c23b2e', redDark = '#8f2a1e';
  const outline = 'rgba(74,42,30,0.55)';
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = outline;

  // Tailplane and fin (behind everything).
  poly(ctx, [{ x: -64, y: 6 }, { x: 64, y: 6 }, { x: 52, y: 20 }, { x: -52, y: 20 }], red);
  poly(ctx, [
    { x: -7, y: 14 }, { x: 7, y: 14 }, { x: 5, y: -34 }, { x: -5, y: -34 },
  ], red);
  ctx.fillStyle = cream;
  ctx.font = '700 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('G', 0, -12);

  // Wing struts down to the floats, with a cross-brace between them.
  ctx.strokeStyle = '#6b4a35';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 30, 26); ctx.lineTo(side * 56, 66); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 96, -16); ctx.lineTo(side * 58, 64); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 18, 40); ctx.lineTo(side * 54, 66); ctx.stroke();
  }
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-56, 70); ctx.lineTo(56, 70); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-56, 70); ctx.lineTo(20, 42); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(56, 70); ctx.lineTo(-20, 42); ctx.stroke();

  // Floats: two long pontoons with red tips and step.
  for (const side of [-1, 1]) {
    const fx = side * 57;
    const grad = ctx.createLinearGradient(fx - 13, 0, fx + 13, 0);
    grad.addColorStop(0, creamShade);
    grad.addColorStop(0.45, cream);
    grad.addColorStop(1, '#cbb489');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(fx - 12, 102);
    ctx.quadraticCurveTo(fx - 13, 64, fx - 6, 52);
    ctx.lineTo(fx + 7, 52);
    ctx.quadraticCurveTo(fx + 13, 70, fx + 11, 102);
    ctx.quadraticCurveTo(fx, 112, fx - 12, 102);
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = red;
    ctx.fillRect(fx - 12.4, 88, 24.8, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(fx - 8, 56, 4, 38);
  }

  // Fuselage: tapered body seen from behind-above, cream with red cheatline.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, creamShade);
  body.addColorStop(0.42, cream);
  body.addColorStop(0.72, '#fffaf0');
  body.addColorStop(1, '#d9c49a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-17, 34);
  ctx.quadraticCurveTo(-35, 6, -31, -34);
  ctx.quadraticCurveTo(-28, -66, 0, -72);
  ctx.quadraticCurveTo(28, -66, 31, -34);
  ctx.quadraticCurveTo(35, 6, 17, 34);
  ctx.quadraticCurveTo(0, 44, -17, 34);
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Red cheatline sweeping along both flanks.
  ctx.fillStyle = red;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 31, -6);
    ctx.quadraticCurveTo(side * 34, 16, side * 19, 36);
    ctx.lineTo(side * 13, 34);
    ctx.quadraticCurveTo(side * 26, 12, side * 24, -8);
    ctx.closePath();
    ctx.fill();
  }
  // Mail sacks strapped behind the cabin.
  ctx.fillStyle = '#a97c50';
  ctx.beginPath(); ctx.ellipse(-11, 22, 11, 8, 0.3, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.ellipse(11, 23, 10, 7.4, -0.25, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#fdf6e3';
  ctx.font = '700 8px Georgia, serif';
  ctx.fillText('POST', 0, 26);

  // Cabin glass, warmly lit, Wren's silhouette at the controls.
  const glass = ctx.createLinearGradient(0, -64, 0, -18);
  glass.addColorStop(0, '#bfe0ea');
  glass.addColorStop(0.6, '#5f8fa8');
  glass.addColorStop(1, '#3d6478');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-24, -20);
  ctx.quadraticCurveTo(-26, -56, 0, -62);
  ctx.quadraticCurveTo(26, -56, 24, -20);
  ctx.quadraticCurveTo(0, -13, -24, -20);
  ctx.fill();
  ctx.strokeStyle = '#6b4a35';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -61); ctx.lineTo(0, -16); ctx.stroke();
  ctx.fillStyle = 'rgba(46,34,30,0.85)';
  ctx.beginPath(); ctx.arc(-8, -34, 7.5, 0, 6.29); ctx.fill(); // pilot's head
  ctx.beginPath(); ctx.ellipse(-8, -19, 10, 7, 0, Math.PI, 0); ctx.fill(); // shoulders
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath(); ctx.arc(-8, -38, 5.4, Math.PI, 0); ctx.fill(); // flying cap
  ctx.fillStyle = 'rgba(255,240,200,0.75)';
  ctx.beginPath(); ctx.ellipse(12, -46, 7, 13, 0.35, 0, 6.29); ctx.fill(); // glass glint

  // High wing across the cabin, red tips, cream centre, rib shading.
  const wingY = -58;
  for (const side of [-1, 1]) {
    const tipX = side * 196, rootX = side * 16;
    const grad = ctx.createLinearGradient(0, wingY - 14, 0, wingY + 16);
    grad.addColorStop(0, '#fffaf0');
    grad.addColorStop(0.55, cream);
    grad.addColorStop(1, creamShade);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(rootX, wingY - 13);
    ctx.lineTo(tipX - side * 16, wingY - 7 + Math.abs(f.roll) * -4);
    ctx.quadraticCurveTo(tipX, wingY - 2, tipX - side * 10, wingY + 7);
    ctx.lineTo(rootX, wingY + 14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Red tip band and aileron line.
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.moveTo(side * 158, wingY - 8.6);
    ctx.lineTo(tipX - side * 16, wingY - 7);
    ctx.quadraticCurveTo(tipX, wingY - 2, tipX - side * 10, wingY + 7);
    ctx.lineTo(side * 158, wingY + 9.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,60,0.4)';
    ctx.lineWidth = 1.2;
    for (let i = 1; i <= 5; i++) {
      const rx = side * (34 + i * 26);
      ctx.beginPath(); ctx.moveTo(rx, wingY - 11 + i * 0.8); ctx.lineTo(rx, wingY + 12 - i * 0.4); ctx.stroke();
    }
    // Navigation lights: port red, starboard green, blinking strobe.
    const navColour = side < 0 ? '#ff5a3c' : '#3cff7a';
    ctx.fillStyle = navColour;
    ctx.beginPath(); ctx.arc(tipX - side * 6, wingY + 1, 3.4, 0, 6.29); ctx.fill();
    if (Math.sin(t * 5.2) > 0.86) {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.arc(tipX - side * 6, wingY + 1, 6.5, 0, 6.29); ctx.fill();
    }
  }

  // Engine cowl ring and propeller blur ahead of the cabin.
  ctx.fillStyle = redDark;
  ctx.beginPath(); ctx.ellipse(0, -70, 19, 9, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#3a3432';
  ctx.beginPath(); ctx.arc(0, -72, 5.5, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(52,44,40,0.34)';
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.ellipse(0, -72, 66, 52, 0, 0, 6.29); ctx.stroke();
  const pa = t * (16 + f.throttle * 52);
  ctx.strokeStyle = 'rgba(52,44,40,0.8)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * -62, -72 + Math.sin(pa) * -49);
  ctx.lineTo(Math.cos(pa) * 62, -72 + Math.sin(pa) * 49);
  ctx.stroke();
  ctx.fillStyle = '#f4d35e';
  for (const end of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(Math.cos(pa) * 62 * end, -72 + Math.sin(pa) * 49 * end, 4, 0, 6.29);
    ctx.fill();
  }
  ctx.restore();

  // Spray off the floats when she is on the step.
  if (f.onWater && f.speed > 9) {
    ctx.fillStyle = 'rgba(255,252,240,0.75)';
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      const back = (i * 37 % 90) + Math.sin(t * 22 + i) * 6;
      ctx.beginPath();
      ctx.arc(cx + side * (58 + back * 0.35), cy + 112 + back * 0.5, 2.6 - back * 0.014, 0, 6.29);
      ctx.fill();
    }
  }
}
