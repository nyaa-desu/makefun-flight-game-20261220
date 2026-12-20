// Flight model and mission logic for Little Gull.
// A friendly arcade model with real teeth: throttle, drag, lift, stall,
// gusts, fuel, hull damage, water take-offs and graded splashdowns.
import { RINGS, PADS, STRIP, terrainHeight } from './config.js';

export const KT = 1.94384; // m/s -> knots
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function newFlight(missionId) {
  return {
    mission: missionId,
    // Start airborne south of the harbour, heading north into the scene.
    x: 40, y: 130, z: 780,
    heading: 0, pitch: 0.02, roll: 0,
    speed: 46, throttle: 0.62, vspeed: 0,
    fuel: 100, hull: 100, onWater: false, stalled: false,
    time: 0, score: 0, done: false, verdict: '', message: '', messageT: 0,
    ringIndex: 0, ringsHit: 0, ringFlash: 0,
    padIndex: 0, padsHit: 0, crates: [], crateCooldown: 0,
    touchdown: null, splashes: [], shake: 0,
    windX: 3.2, windZ: -1.4, gustPhase: 0,
  };
}

function say(f, text) { f.message = text; f.messageT = 4.2; }

/**
 * Advance the flight by dt seconds.
 * input: { pitch, roll, throttleDelta, drop } each in [-1, 1] (drop boolean).
 * Returns events that happened this step, for sound and effects.
 */
export function stepFlight(f, input, dt) {
  const events = [];
  if (f.done) return events;
  f.time += dt;
  f.messageT = Math.max(0, f.messageT - dt);
  f.ringFlash = Math.max(0, f.ringFlash - dt);
  f.crateCooldown = Math.max(0, f.crateCooldown - dt);
  f.shake = Math.max(0, f.shake - dt * 2.2);
  f.gustPhase += dt;

  // --- controls ---------------------------------------------------------
  f.throttle = clamp(f.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const authority = clamp(f.speed / 38, 0.25, 1.15);
  f.roll += (input.roll * 0.95 - f.roll) * Math.min(1, dt * 3.2);
  f.pitch = clamp(f.pitch + input.pitch * dt * 0.62 * authority, -0.52, 0.5);
  if (input.pitch === 0) f.pitch += (0.015 - f.pitch) * dt * 0.55; // gentle trim
  f.heading = wrapPi(f.heading + Math.sin(f.roll) * dt * 0.62 * authority);

  // --- engine, drag, gravity along the flight path ----------------------
  const thrust = f.fuel > 0 ? f.throttle * 15.5 : 0;
  const drag = 0.0042 * f.speed * f.speed + (f.onWater ? f.speed * 0.26 : 0);
  const gravityPull = -Math.sin(f.pitch) * 9.81;
  f.speed = clamp(f.speed + (thrust - drag + gravityPull) * dt, 0, 86);
  f.fuel = Math.max(0, f.fuel - dt * (0.16 + f.throttle * 0.85));
  if (f.fuel === 0 && !f.fuelWarned) { f.fuelWarned = true; say(f, 'Fuel dry — glide for the water!'); events.push('warn'); }

  // --- lift, stall, vertical speed --------------------------------------
  const liftSpeed = 24; // below this the wing gives up
  f.stalled = !f.onWater && f.speed < liftSpeed && f.y > terrainHeight(f.x, f.z) + 4;
  let targetVs = Math.sin(f.pitch) * f.speed;
  if (f.speed < 34) targetVs -= (34 - f.speed) * 0.34; // mushy, sinking wing
  if (f.stalled) {
    targetVs = -9 - (liftSpeed - f.speed) * 0.5;
    f.pitch += (-0.34 - f.pitch) * dt * 1.6; // nose drops on its own
    f.shake = Math.max(f.shake, 0.45);
    if (!f.stallWarned) { f.stallWarned = true; say(f, 'STALL — nose down, let her breathe!'); events.push('warn'); }
  } else if (f.speed > 32) f.stallWarned = false;
  f.vspeed += (targetVs - f.vspeed) * Math.min(1, dt * 2.4);

  // --- gusts -------------------------------------------------------------
  const gust = Math.sin(f.gustPhase * 0.9) * Math.sin(f.gustPhase * 0.37 + 1.7);
  const gustX = gust * 2.6, gustZ = Math.cos(f.gustPhase * 0.53) * 2.0;
  f.shake = Math.max(f.shake, Math.abs(gust) * 0.12 * clamp(f.speed / 50, 0, 1));

  // --- move --------------------------------------------------------------
  const windFactor = f.onWater ? 0.22 : 1;
  const vx = Math.sin(f.heading) * Math.cos(f.pitch) * f.speed + (f.windX + gustX) * windFactor;
  const vz = -Math.cos(f.heading) * Math.cos(f.pitch) * f.speed + (f.windZ + gustZ) * windFactor;
  f.x += vx * dt;
  f.z += vz * dt;
  f.y += f.vspeed * dt;
  f.y = Math.min(f.y, 640);
  // Soft edge of the world: a rising headwind turns you home.
  const edge = Math.hypot(f.x, f.z);
  if (edge > 2600) {
    f.heading = wrapPi(f.heading + wrapPi(Math.atan2(-f.x, f.z) - f.heading) * dt * 0.5);
    if (!f.edgeWarned) { f.edgeWarned = true; say(f, 'Open sea that way — turning for Gullmarsh.'); }
  } else f.edgeWarned = false;

  // --- surface contact ---------------------------------------------------
  const ground = terrainHeight(f.x, f.z);
  const surface = Math.max(ground, 0);
  if (f.onWater && f.speed > 27 && f.pitch > 0.08) {
    // On the step and rotating: she leaves the surface, water or marsh.
    f.onWater = false;
    f.y = surface + 4;
    f.vspeed = Math.max(f.vspeed, 1.6);
    say(f, 'Up and away!');
    events.push('liftoff');
  } else if (f.y <= surface + 2.2) {
    const sink = -f.vspeed;
    if (ground <= 0.5) {
      // Water: a gentle arrival is a landing, a hard one hurts.
      if (!f.onWater && sink > 1.2) {
        events.push('splash');
        f.splashes.push({ x: f.x, z: f.z, t: 0, big: sink > 4 });
        if (sink > 5.5 || Math.abs(f.roll) > 0.5) {
          const dmg = Math.round((sink - 4) * 7 + Math.abs(f.roll) * 22);
          f.hull = Math.max(0, f.hull - dmg);
          f.shake = 1;
          say(f, `Hard splashdown — hull ${f.hull}%`);
          events.push('thud');
        } else if (f.mission === 'landing' && !f.touchdown) {
          gradeTouchdown(f, sink);
          events.push('chime');
        } else say(f, 'Down on the water. Full throttle to take off again.');
      }
      f.onWater = true;
      f.y = 2.2;
      f.vspeed = 0;
      f.pitch += (0.04 - f.pitch) * dt * 3;
      if (f.mission === 'landing' && f.touchdown && f.speed < 2.5) finishLanding(f);
    } else {
      // Land: floats on grass is never graceful.
      if (!f.onWater && f.vspeed < -1) {
        const dmg = Math.round(16 + sink * 6);
        f.hull = Math.max(0, f.hull - dmg);
        f.shake = 1;
        say(f, `Floats on dry land! Hull ${f.hull}% — throttle up and hop off.`);
        events.push('thud');
      }
      f.onWater = true;
      f.y = surface + 2.2;
      f.vspeed = 0;
    }
  } else if (f.y > surface + 6) {
    f.onWater = false;
  }

  if (f.hull <= 0) {
    f.done = true;
    f.verdict = 'Little Gull is holed and settling. The harbour launch tows her home.';
    events.push('fail');
    return events;
  }

  // --- mission logic -----------------------------------------------------
  if (f.mission === 'rings') stepRings(f, events);
  if (f.mission === 'mail') stepMail(f, input, dt, events);
  if (f.mission === 'landing' && !f.touchdown && f.time > 2 && !f.laneHinted) {
    f.laneHinted = true;
    say(f, 'The buoy lane lies off Kittiwake Light, north-west. Land heading north.');
  }
  stepCrates(f, dt, events);
  for (const s of f.splashes) s.t += dt;
  f.splashes = f.splashes.filter((s) => s.t < 2.4);
  return events;
}

function stepRings(f, events) {
  const ring = RINGS[f.ringIndex];
  if (!ring) return;
  const d = Math.hypot(f.x - ring.x, f.y - ring.y, f.z - ring.z);
  if (d < ring.r) {
    f.ringsHit++;
    f.ringIndex++;
    f.ringFlash = 1;
    const gained = 400 + Math.max(0, Math.round(300 - d * 8));
    f.score += gained;
    events.push('chime');
    if (f.ringIndex >= RINGS.length) {
      const bonus = Math.max(0, Math.round(2400 - f.time * 9));
      f.score += bonus;
      f.done = true;
      f.verdict = `All 8 rings in ${fmtTime(f.time)} — time bonus ${bonus}. Wren grins all the way home.`;
      events.push('fanfare');
    } else {
      say(f, `Ring ${f.ringsHit}/8 — ${ring.label}! Next: ${RINGS[f.ringIndex].label}.`);
    }
  }
}

function stepMail(f, input, dt, events) {
  if (input.drop && f.crateCooldown <= 0 && !f.onWater) {
    f.crateCooldown = 1.1;
    f.crates.push({
      x: f.x, y: f.y - 3, z: f.z,
      vx: Math.sin(f.heading) * f.speed * 0.85, vz: -Math.cos(f.heading) * f.speed * 0.85,
      vy: f.vspeed - 2, landed: false, t: 0,
    });
    events.push('drop');
    say(f, 'Mail away!');
  }
}

function stepCrates(f, dt, events) {
  for (const c of f.crates) {
    if (c.landed) { c.t += dt; continue; }
    c.vy = Math.max(c.vy - 9.81 * dt, -7.5); // parachute terminal sink
    c.vx += (f.windX - c.vx) * dt * 0.55;
    c.vz += (f.windZ - c.vz) * dt * 0.55;
    c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt;
    const ground = Math.max(terrainHeight(c.x, c.z), 0);
    if (c.y <= ground + 1) {
      c.y = ground + 1;
      c.landed = true;
      if (f.mission === 'mail') {
        const pad = PADS[f.padIndex];
        if (pad) {
          const d = Math.hypot(c.x - pad.x, c.z - pad.z);
          if (d < 95) {
            const gained = Math.round(900 - d * 7);
            f.score += gained;
            f.padsHit++;
            f.padIndex++;
            events.push('chime');
            if (f.padIndex >= PADS.length) {
              f.done = true;
              f.verdict = `Every island has its letters, in ${fmtTime(f.time)}. The Gullmarsh post is delivered.`;
              events.push('fanfare');
            } else say(f, `Delivered to ${pad.name} (+${gained}). Next: ${PADS[f.padIndex].name}.`);
          } else {
            say(f, `That crate landed ${Math.round(d)} m from ${pad.name}. Lead the pad, mind the wind.`);
            events.push('miss');
          }
        }
      }
    }
  }
  f.crates = f.crates.filter((c) => !c.landed || c.t < 14);
}

function gradeTouchdown(f, sink) {
  const lateral = Math.abs(f.x - STRIP.x);
  const along = Math.abs(f.z - STRIP.z);
  const align = Math.abs(wrapPi(f.heading - STRIP.heading));
  const inLane = lateral < STRIP.width && along < STRIP.length / 2;
  let grade = 100;
  grade -= Math.max(0, sink - 1.2) * 11;
  grade -= Math.max(0, f.speed - 30) * 1.1;
  grade -= align * 55;
  grade -= lateral * 0.55;
  if (!inLane) grade -= 38;
  grade = clamp(Math.round(grade), 2, 100);
  f.touchdown = { sink, speed: f.speed, lateral, align, inLane, grade };
  f.score += grade * 14;
  say(f, inLane
    ? `Touchdown in the lane — sink ${sink.toFixed(1)} m/s. Taxi to a stop.`
    : 'Down, but outside the buoy lane. Taxi to a stop for your grade.');
}

function finishLanding(f) {
  const t = f.touchdown;
  f.done = true;
  const word = t.grade >= 88 ? 'a feather on glass' : t.grade >= 70 ? 'smooth and sure'
    : t.grade >= 50 ? 'a working landing' : t.grade >= 30 ? 'bumpy, but she floats' : 'the launch crew winced';
  f.verdict = `Grade ${t.grade}/100 — ${word}. Sink ${t.sink.toFixed(1)} m/s at ${Math.round(t.speed * KT)} kt, ` +
    `${Math.round(t.lateral)} m off the centreline${t.inLane ? '' : ', outside the lane'}.`;
}

export function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function compass(heading) {
  const deg = ((heading * 180 / Math.PI) % 360 + 360) % 360;
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return { deg: Math.round(deg), name: names[Math.round(deg / 45) % 8] };
}

/** Where the pilot should look next, for the HUD guidance arrow. */
export function objective(f) {
  if (f.mission === 'rings' && RINGS[f.ringIndex]) {
    const r = RINGS[f.ringIndex];
    return { x: r.x, y: r.y, z: r.z, label: `Ring ${f.ringIndex + 1}/8 · ${r.label}` };
  }
  if (f.mission === 'mail' && PADS[f.padIndex]) {
    const p = PADS[f.padIndex];
    return { x: p.x, y: Math.max(terrainHeight(p.x, p.z), 0) + 6, z: p.z, label: `Mail ${f.padIndex + 1}/5 · ${p.name}` };
  }
  if (f.mission === 'landing' && !f.touchdown) {
    return { x: STRIP.x, y: 4, z: STRIP.z + 120, label: 'Buoy lane off Kittiwake Light' };
  }
  return null;
}
