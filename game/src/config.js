// Tidewater Mail — the Gullmarsh archipelago, as data.
// World axes: x east, z south, y up, all in metres. Heading 0 = north (-z),
// growing clockwise seen from above, like a compass.

export const PILOT = 'Wren Halloway';
export const PLANE_NAME = 'Little Gull, a red-and-cream floatplane';

// Islands are soft gaussian hills: [x, z, radius, peakHeight, name].
// Where hills stay under the tide they read as sandbars and marsh; where
// they rise they carry grass, the harbour town, windmills and the light.
export const ISLANDS = [
  [0, 0, 520, 26, 'Harbour Isle'],
  [-900, -650, 430, 34, 'Kittiwake Rock'],
  [950, -700, 470, 30, 'Saltmarsh Holm'],
  [-1150, 500, 520, 22, 'Eelgrass Flat'],
  [1050, 620, 560, 38, 'Windmill Isle'],
  [150, -1450, 620, 44, 'Gullmarsh Head'],
  [-350, 1350, 640, 20, 'Oyster Beds'],
  [1500, -150, 420, 18, 'Seal Skerry'],
  [-1600, -250, 460, 28, 'Cormorant Isle'],
  [420, 950, 380, 14, 'Mudlark Bank'],
  [-700, -1500, 480, 24, 'Far Shoal'],
  [1650, 1250, 520, 26, 'Puffin Holm'],
  [-1750, 1250, 540, 30, 'Heron Isle'],
  [60, 420, 300, 7, 'Low Sandbar'],
  [-480, -420, 300, 6, 'Tern Bar'],
];

// Named places the HUD and mission cards refer to.
export const PLACES = {
  harbour: { x: 120, z: 60, name: 'Gullmarsh Harbour' },
  lighthouse: { x: -900, z: -650, name: 'Kittiwake Light' },
  windmills: { x: 1050, z: 620, name: 'Windmill Isle' },
  headland: { x: 150, z: -1450, name: 'Gullmarsh Head' },
};

// The water runway off Kittiwake Light: a buoy-lined lane heading north.
export const STRIP = { x: -620, z: -300, heading: 0, length: 520, width: 46 };

// Mission 1: eight harbour rings, flown in order.
export const RINGS = [
  { x: 60, y: 95, z: -420, r: 30, label: 'Harbour Mouth' },
  { x: -380, y: 120, z: -760, r: 30, label: 'Tern Bar' },
  { x: -760, y: 150, z: -980, r: 32, label: 'Kittiwake Light' },
  { x: -260, y: 185, z: -1330, r: 34, label: 'Gullmarsh Head' },
  { x: 520, y: 170, z: -1080, r: 32, label: 'Saltmarsh Holm' },
  { x: 980, y: 135, z: -520, r: 30, label: 'Seal Skerry' },
  { x: 900, y: 110, z: 240, r: 30, label: 'Windmill Isle' },
  { x: 300, y: 90, z: 560, r: 30, label: 'Mudlark Bank' },
];

// Mission 2: five island mail pads. Drop a crate (Space) so it lands close.
export const PADS = [
  { x: 120, z: 60, name: 'Harbour Post Office' },
  { x: 1050, z: 620, name: 'Windmill Isle miller' },
  { x: -1150, z: 500, name: 'Eelgrass Flat fisher' },
  { x: 950, z: -700, name: 'Saltmarsh shepherd' },
  { x: 150, z: -1450, name: 'Headland keeper' },
];

export const MISSIONS = [
  {
    id: 'rings', name: '1 · Harbour Ring Run',
    brief: 'Thread all 8 harbour rings in order, against the clock.',
    detail: 'Rings glow gold; the next one pulses with a light beacon.',
  },
  {
    id: 'mail', name: '2 · Island Mail Drops',
    brief: 'Drop mail crates (Space) onto 5 island pads.',
    detail: 'Crates drift with the wind under a little parachute — lead the pad.',
  },
  {
    id: 'landing', name: '3 · Lighthouse Landing',
    brief: 'Land on the buoy lane off Kittiwake Light and taxi to a stop.',
    detail: 'Graded on sink rate, speed, alignment and centreline.',
  },
  {
    id: 'free', name: '4 · Free Flight',
    brief: 'No clock, no cargo. Gullmarsh at golden hour is yours.',
    detail: 'Splash down anywhere calm, take off again, chase the light.',
  },
];

// Deterministic scatter so every visit to Gullmarsh is the same place.
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Terrain height (m) at a world point; <= 0 is open water. */
export function terrainHeight(x, z) {
  let h = -6;
  for (const [ix, iz, r, peak] of ISLANDS) {
    const dx = x - ix, dz = z - iz;
    const d2 = (dx * dx + dz * dz) / (r * r);
    if (d2 < 4) h += peak * Math.exp(-d2 * 1.6);
  }
  // Gentle marsh undulation so flats are not billiard tables.
  h += Math.sin(x * 0.004 + z * 0.0021) * 1.1 + Math.cos(z * 0.0034 - x * 0.0016) * 0.9;
  // The dredged buoy lane off Kittiwake Light is kept clear of the bars.
  const laneDx = Math.abs(x - STRIP.x);
  const laneDz = Math.max(0, Math.abs(z - STRIP.z) - STRIP.length / 2);
  const laneDist = Math.hypot(laneDx, laneDz);
  if (laneDist < 110) {
    const t = Math.max(0, Math.min(1, (110 - laneDist) / 70));
    const smooth = t * t * (3 - 2 * t);
    h = h * (1 - smooth) + -4.5 * smooth;
  }
  return h;
}
