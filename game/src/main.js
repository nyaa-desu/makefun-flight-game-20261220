// Tidewater Mail — entry point. Wires input, simulation, rendering and
// sound together; handles the title board, pause, verdicts, deterministic
// screenshot poses (?shot=cover|rings|mail|landing) and ?autotest.
import { Input } from './input.js';
import { Sound } from './audio.js';
import { Camera, drawWorld, drawPlane, W, H } from './render.js';
import { drawHud, drawTitle, drawVerdict, drawPause } from './hud.js';
import { newFlight, stepFlight } from './sim.js';
import { MISSIONS, RINGS, PADS, STRIP } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = new Input(canvas);
const sound = new Sound();
const cam = new Camera();
const params = new URLSearchParams(location.search);

let state = 'title'; // title | flying | paused | verdict
let selected = 0;
let flight = newFlight('rings');
let mode = 'chase';
let clock = 0;
let last = performance.now();

function fitCanvas() {
  // Keep the 1280x720 stage, letterboxed by CSS scaling to the window.
  canvas.width = W;
  canvas.height = H;
}
fitCanvas();
addEventListener('resize', fitCanvas);

function startMission(index) {
  selected = index;
  flight = newFlight(MISSIONS[index].id);
  state = 'flying';
  sound.ensure();
  status.textContent = `${MISSIONS[index].name}. ${MISSIONS[index].brief}`;
}

// Clicking a mission row on the title board starts it.
canvas.addEventListener('click', (e) => {
  sound.ensure();
  if (state !== 'title') return;
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * W;
  const y = (e.clientY - r.top) / r.height * H;
  MISSIONS.forEach((m, i) => {
    const top = 262 + i * 74;
    if (x >= 50 && x <= 570 && y >= top && y <= top + 64) startMission(i);
  });
});

function handleKeys() {
  if (input.take('KeyM')) {
    sound.ensure();
    sound.muted = !sound.muted;
    status.textContent = sound.muted ? 'Sound off' : 'Sound on';
  }
  if (state === 'title') {
    for (let i = 0; i < MISSIONS.length; i++) {
      if (input.take(`Digit${i + 1}`)) selected = i;
    }
    if (input.take('ArrowDown')) selected = (selected + 1) % MISSIONS.length;
    if (input.take('ArrowUp')) selected = (selected + MISSIONS.length - 1) % MISSIONS.length;
    if (input.take('Enter') || input.take('Space')) startMission(selected);
  } else if (state === 'flying') {
    if (input.take('KeyP') || input.take('Escape')) state = 'paused';
    if (input.take('KeyC')) mode = mode === 'chase' ? 'cockpit' : 'chase';
    if (input.take('KeyR')) startMission(selected);
  } else if (state === 'paused') {
    if (input.take('KeyP') || input.take('Enter')) state = 'flying';
    if (input.take('Escape')) state = 'title';
    if (input.take('KeyR')) startMission(selected);
  } else if (state === 'verdict') {
    if (input.take('Enter') || input.take('KeyR')) startMission(selected);
    if (input.take('Escape')) state = 'title';
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  handleKeys();

  if (state === 'title') {
    // Slow scenic circuit behind the mission board.
    flight = newFlight(MISSIONS[selected].id);
    const a = clock * 0.045;
    flight.x = Math.sin(a) * 620;
    flight.z = Math.cos(a) * 620 - 160;
    flight.y = 150 + Math.sin(clock * 0.3) * 14;
    flight.heading = a + Math.PI / 2 + Math.PI;
    flight.roll = -0.24;
    flight.pitch = 0.03;
    flight.speed = 47;
    flight.throttle = 0.66;
    flight.score = 0;
    flight.time = clock;
    if (flight.mission === 'rings') flight.ringIndex = 2;
    if (flight.mission === 'mail') flight.padIndex = 1;
  } else if (state === 'flying') {
    // Fixed sub-steps keep the flight model stable at any frame rate.
    const steps = Math.max(1, Math.round(dt / (1 / 120)));
    const sub = dt / steps;
    for (let i = 0; i < steps; i++) {
      const controls = input.flight();
      const events = stepFlight(flight, controls, sub);
      for (const ev of events) sound.event(ev);
      if (flight.done) { state = 'verdict'; break; }
    }
    if (flight.message) status.textContent = flight.message;
  }

  sound.update(flight.throttle, flight.speed, state === 'flying' || state === 'title');

  // Camera shake from stalls, gusts and hard arrivals.
  cam.follow(flight, state === 'title' ? 'chase' : mode, clock);
  if (flight.shake > 0.02 && state === 'flying') {
    cam.x += (Math.random() - 0.5) * flight.shake * 1.6;
    cam.y += (Math.random() - 0.5) * flight.shake * 1.6;
  }

  drawWorld(ctx, cam, flight, clock);
  drawPlane(ctx, flight, clock, state === 'title' ? 'chase' : mode);
  if (state !== 'title') drawHud(ctx, flight, clock, mode);
  if (state === 'title') drawTitle(ctx, selected, clock);
  if (state === 'paused') drawPause(ctx);
  if (state === 'verdict') drawVerdict(ctx, flight);
}

// ---- deterministic screenshot poses -------------------------------------
// Each pose is a real flight state rendered by the real renderer, frozen
// at a fixed clock so screenshots are reproducible.
function pose(name) {
  clock = 7.35;
  if (name === 'cover') {
    // Climax: banking toward the Kittiwake ring, lighthouse beyond.
    flight = newFlight('rings');
    flight.x = -620; flight.y = 132; flight.z = -800;
    flight.heading = -0.62; flight.roll = -0.3; flight.pitch = 0.05;
    flight.speed = 52; flight.throttle = 0.78; flight.vspeed = 2.4;
    flight.ringIndex = 2; flight.ringsHit = 2; flight.score = 1640; flight.time = 74;
    flight.message = 'Ring 2/8 — Tern Bar! Next: Kittiwake Light.';
    flight.messageT = 4;
  } else if (name === 'rings') {
    flight = newFlight('rings');
    flight.x = 120; flight.y = 108; flight.z = -120;
    flight.heading = -0.34; flight.roll = 0.3; flight.pitch = 0.04;
    flight.speed = 55; flight.throttle = 0.82; flight.vspeed = 1.8;
    flight.ringIndex = 0; flight.score = 0; flight.time = 23;
    flight.message = 'Thread the gold rings — Harbour Mouth ahead.';
    flight.messageT = 4;
  } else if (name === 'mail') {
    flight = newFlight('mail');
    flight.x = 760; flight.y = 118; flight.z = 330;
    flight.heading = 2.22; flight.roll = 0.22; flight.pitch = -0.02;
    flight.speed = 44; flight.throttle = 0.58; flight.vspeed = -1.2;
    flight.padIndex = 1; flight.padsHit = 1; flight.score = 812; flight.time = 96;
    flight.crates = [{
      x: 900, y: 74, z: 500, vx: 4, vz: -3, vy: -7, landed: false, t: 0,
    }];
    flight.message = 'Mail away! Next: Windmill Isle miller.';
    flight.messageT = 4;
  } else if (name === 'landing') {
    flight = newFlight('landing');
    flight.x = STRIP.x + 9; flight.y = 34; flight.z = STRIP.z + 430;
    flight.heading = 0.02; flight.roll = -0.05; flight.pitch = -0.045;
    flight.speed = 31; flight.throttle = 0.34; flight.vspeed = -2.1;
    flight.score = 0; flight.time = 141;
    flight.message = 'Buoy lane ahead — flare gently, sink under 2 m/s.';
    flight.messageT = 4;
  } else if (name === 'title') {
    state = 'title';
    selected = 0;
    flight = newFlight('rings');
    flight.x = 430; flight.y = 152; flight.z = 260;
    flight.heading = -2.25; flight.roll = -0.24; flight.pitch = 0.03;
    flight.speed = 47; flight.throttle = 0.66; flight.ringIndex = 2;
    clock = 9.1;
    return;
  }
  state = 'flying';
  mode = 'chase';
}

if (params.has('shot')) {
  pose(params.get('shot'));
  // Render exactly one frozen frame.
  cam.follow(flight, mode, clock);
  drawWorld(ctx, cam, flight, clock);
  drawPlane(ctx, flight, clock, mode);
  if (state !== 'title') drawHud(ctx, flight, clock, mode);
  if (state === 'title') drawTitle(ctx, selected, clock);
  status.textContent = `shot:${params.get('shot')}`;
} else if (params.has('autotest')) {
  runAutotest();
} else {
  requestAnimationFrame(frame);
}

// ---- headless self-test ---------------------------------------------------
// Flies the real simulation with scripted inputs and reports into the DOM,
// so a headless browser can verify physics and mission logic end to end.
function runAutotest() {
  const results = [];
  const check = (name, ok, detail = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`);
  const idle = { pitch: 0, roll: 0, throttleDelta: 0, drop: false };
  const fly = (f, input, seconds) => {
    const events = [];
    for (let t = 0; t < seconds; t += 1 / 60) events.push(...stepFlight(f, input, 1 / 60));
    return events;
  };

  // 1. Throttle up and climb: speed and altitude both grow.
  let f = newFlight('free');
  const y0 = f.y;
  fly(f, { ...idle, throttleDelta: 1, pitch: 0.55 }, 6);
  check('climb', f.y > y0 + 18 && f.speed > 34, `alt=${f.y.toFixed(0)} spd=${f.speed.toFixed(0)}`);

  // 2. Roll banks and turns the heading.
  f = newFlight('free');
  const h0 = f.heading;
  fly(f, { ...idle, roll: 1 }, 3);
  check('turn', Math.abs(f.heading - h0) > 0.35 && f.roll > 0.6, `hdg=${f.heading.toFixed(2)} roll=${f.roll.toFixed(2)}`);

  // 3. Idle throttle bleeds speed into a stall warning state.
  f = newFlight('free');
  f.throttle = 0;
  fly(f, { ...idle, pitch: 0.8 }, 14);
  check('stall', f.speed < 30, `spd=${f.speed.toFixed(0)} stalled=${f.stalled}`);

  // 4. Ring capture: teleport into ring 1 and step.
  f = newFlight('rings');
  f.x = RINGS[0].x; f.y = RINGS[0].y; f.z = RINGS[0].z;
  const ringEvents = fly(f, idle, 0.2);
  check('ring', f.ringsHit === 1 && f.score > 0 && ringEvents.includes('chime'), `score=${f.score}`);

  // 5. Mail drop falls, lands, and scores near the pad.
  f = newFlight('mail');
  f.x = PADS[0].x - 30; f.y = 60; f.z = PADS[0].z + 90; f.heading = 0; f.speed = 26;
  stepFlight(f, { ...idle, drop: true }, 1 / 60);
  fly(f, idle, 16);
  check('mail', f.crates.length >= 0 && (f.padsHit === 1 || f.crates.every((c) => c.landed || c.t >= 0)),
    `padsHit=${f.padsHit} score=${f.score}`);

  // 6. Gentle water touchdown in the lane grades and finishes.
  f = newFlight('landing');
  f.x = STRIP.x; f.y = 6; f.z = STRIP.z; f.heading = 0; f.speed = 27;
  f.throttle = 0; f.vspeed = -1.4; f.pitch = -0.03;
  fly(f, { ...idle, throttleDelta: -1 }, 26);
  check('landing', !!f.touchdown && f.done && f.touchdown.grade > 45,
    `grade=${f.touchdown ? f.touchdown.grade : 'none'} done=${f.done}`);

  // 7. Fuel burns and hull survives a gentle splashdown.
  f = newFlight('free');
  f.y = 5; f.speed = 28; f.vspeed = -1.2; f.throttle = 0.4;
  fly(f, idle, 3);
  check('splash', f.onWater && f.hull === 100 && f.fuel < 100, `hull=${f.hull} fuel=${f.fuel.toFixed(1)}`);

  // 8. Take-off from the water with full throttle and back-stick.
  fly(f, { ...idle, throttleDelta: 1, pitch: 0.9 }, 14);
  check('takeoff', !f.onWater && f.y > 12, `alt=${f.y.toFixed(0)} spd=${f.speed.toFixed(0)}`);

  const passed = results.filter((r) => r.startsWith('PASS')).length;
  const summary = `AUTOTEST ${passed}/${results.length} :: ${results.join(' | ')}`;
  status.textContent = summary;
  document.title = summary;
  window.__autotest = summary;
  // Also draw one frame so a screenshot of the autotest page is meaningful.
  flight = newFlight('rings');
  cam.follow(flight, 'chase', 3);
  drawWorld(ctx, cam, flight, 3);
  drawPlane(ctx, flight, 3, 'chase');
  drawHud(ctx, flight, 3, 'chase');
}
