// Gullmarsh dressing: every building, boat, buoy and tree, placed once
// from a fixed seed so the archipelago is identical on every visit.
import { mulberry, terrainHeight, PLACES, STRIP } from './config.js';

const rng = mulberry(20261220);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

export const HOUSES = [];
export const TREES = [];
export const BOATS = [];
export const BUOYS = [];
export const WINDMILLS = [];
export const CLOUDS = [];
export const GULLS = [];

const HOUSE_COLOURS = ['#f3e5c8', '#e8b4a0', '#b7cdd6', '#f0d48a', '#d9e2c0', '#e6c9d4', '#fdf6e3'];
const ROOF_COLOURS = ['#a63d2f', '#6b4a35', '#44586b', '#7a3b4f', '#51624a'];

// Harbour town: two curving rows of cottages above the quay on Harbour Isle,
// plus a church with a spire and a row of harbour sheds.
(function harbourTown() {
  const cx = PLACES.harbour.x, cz = PLACES.harbour.z;
  for (let i = 0; i < 34; i++) {
    const t = i / 33;
    const ang = -0.9 + t * 2.1;
    const rad = 150 + (i % 3) * 62 + rng() * 26;
    const x = cx + Math.sin(ang) * rad;
    const z = cz + Math.cos(ang) * rad * 0.8 + 40;
    const y = terrainHeight(x, z);
    if (y < 1.5) continue;
    HOUSES.push({
      x, z, y, w: 16 + rng() * 12, d: 13 + rng() * 8, h: 10 + rng() * 9,
      rot: ang + (rng() - 0.5) * 0.5,
      wall: pick(HOUSE_COLOURS), roof: pick(ROOF_COLOURS), lit: rng() < 0.75,
    });
  }
  // Church on the rise.
  const x = cx - 60, z = cz + 190;
  HOUSES.push({ x, z, y: terrainHeight(x, z), w: 26, d: 40, h: 22, rot: 0.2, wall: '#efe6d0', roof: '#44586b', lit: true, church: true });
  // Outlying farmsteads on the other inhabited isles.
  for (const [ix, iz, n] of [[1050, 620, 7], [950, -700, 6], [-1150, 500, 5], [150, -1450, 4], [-1600, -250, 4], [1650, 1250, 5]]) {
    for (let i = 0; i < n; i++) {
      const x = ix + (rng() - 0.5) * 420, z = iz + (rng() - 0.5) * 420;
      const y = terrainHeight(x, z);
      if (y < 2) continue;
      HOUSES.push({
        x, z, y, w: 15 + rng() * 10, d: 12 + rng() * 7, h: 9 + rng() * 7,
        rot: rng() * Math.PI, wall: pick(HOUSE_COLOURS), roof: pick(ROOF_COLOURS), lit: rng() < 0.7,
      });
    }
  }
})();

// Pine and birch clusters wherever the ground is dry and not built on.
(function trees() {
  let placed = 0, guard = 0;
  while (placed < 340 && guard++ < 6000) {
    const x = (rng() - 0.5) * 4200, z = (rng() - 0.5) * 4200;
    const y = terrainHeight(x, z);
    if (y < 2.5 || y > 34) continue;
    if (HOUSES.some((h) => Math.abs(h.x - x) < 34 && Math.abs(h.z - z) < 34)) continue;
    TREES.push({ x, z, y, s: 0.8 + rng() * 0.9, pine: rng() < 0.72, hue: rng() });
    placed++;
  }
})();

// Windmills on Windmill Isle and one by the harbour.
for (const [x, z] of [[980, 540], [1120, 700], [1040, 470], [300, -60]]) {
  WINDMILLS.push({ x, z, y: terrainHeight(x, z), phase: rng() * 6.28, rot: rng() * 3.14 });
}

// Boats: fishing smacks under sail in the channels, moored hulls in harbour.
(function boats() {
  for (let i = 0; i < 26; i++) {
    const x = (rng() - 0.5) * 3400, z = (rng() - 0.5) * 3400;
    if (terrainHeight(x, z) > -2) continue;
    BOATS.push({
      x, z, heading: rng() * 6.28, speed: 1.5 + rng() * 2.5,
      sail: rng() < 0.7, hue: rng(), phase: rng() * 6.28,
    });
  }
  for (let i = 0; i < 10; i++) {
    const x = PLACES.harbour.x - 190 + i * 34, z = PLACES.harbour.z - 120 + Math.sin(i) * 22;
    BOATS.push({ x, z, heading: 1.4 + rng() * 0.4, speed: 0, sail: false, hue: rng(), phase: rng() * 6.28 });
  }
})();

// Channel buoys (red to port, green to starboard) and the landing-lane buoys.
(function buoys() {
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    BUOYS.push({ x: -80 + t * -420, z: -260 - t * 620, red: i % 2 === 0 });
    BUOYS.push({ x: 240 + t * 560, z: -300 - t * 380, red: i % 2 === 1 });
  }
  for (let i = 0; i <= 10; i++) {
    const z = STRIP.z + STRIP.length / 2 - (i / 10) * STRIP.length;
    BUOYS.push({ x: STRIP.x - STRIP.width / 2, z, red: true, lane: true });
    BUOYS.push({ x: STRIP.x + STRIP.width / 2, z, red: false, lane: true });
  }
})();

// Golden-hour clouds and wheeling gulls.
for (let i = 0; i < 46; i++) {
  CLOUDS.push({
    x: (rng() - 0.5) * 5200, y: 330 + rng() * 260, z: (rng() - 0.5) * 5200,
    s: 90 + rng() * 190, puffs: 4 + Math.floor(rng() * 4), seed: rng() * 10,
  });
}
for (let i = 0; i < 22; i++) {
  GULLS.push({
    cx: (rng() - 0.5) * 2600, cz: (rng() - 0.5) * 2600,
    r: 40 + rng() * 90, h: 45 + rng() * 90, phase: rng() * 6.28, speed: 0.25 + rng() * 0.3,
  });
}

export const COUNTS = {
  houses: HOUSES.length, trees: TREES.length, boats: BOATS.length,
  buoys: BUOYS.length, windmills: WINDMILLS.length, clouds: CLOUDS.length, gulls: GULLS.length,
};
