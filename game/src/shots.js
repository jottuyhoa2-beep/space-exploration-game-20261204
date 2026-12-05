// Staged screenshot scenes behind ?shot=start|approach|harvest|complete. Each one plays
// the real rules forward from a fresh world, steered by a simple autopilot (turn toward
// the target, thrust when lined up, brake when close or fast, scan when in range and
// slow, refuel at the station when low), so the frame is what a real game looks like
// and the same seed always gives the same frame.
import { CAMERA, H, SHIP, STEP, W } from './config.js';
import { EVENT_COMPLETE, forwardOf } from './world.js';
import { SCREEN_COMPLETE, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const APPROACH_LIMIT_SECONDS = 90;
const HARVEST_LIMIT_SECONDS = 200;
const COMPLETE_LIMIT_SECONDS = 590;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function length(v) {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

// Screen projection for staging decisions: the same camera math main.js uses,
// so a staged frame is judged the way it will actually render.
function basisFor(world, zoom) {
  const base = world.cameraBasis(zoom);
  const sub2 = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  const cross2 = (a, b) => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  });
  const norm = (a) => {
    const l = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z) || 1;
    return { x: a.x / l, y: a.y / l, z: a.z / l };
  };
  const fwd = norm(sub2(base.look, base.camPos));
  const right = norm(cross2(fwd, base.up));
  const up = cross2(right, fwd);
  return { camPos: base.camPos, fwd, right, up };
}

/** How many planets show as a real disc inside the frame. Used to stage shots
 *  with more than one world in view, so a frame reads as a system to explore. */
function planetsOnScreen(world, zoom) {
  const basis = basisFor(world, zoom);
  const f = (H / 2) / Math.tan(((CAMERA.fov / 2) * Math.PI) / 180);
  let count = 0;
  for (const planet of world.state.planets) {
    const d = {
      x: planet.pos.x - basis.camPos.x,
      y: planet.pos.y - basis.camPos.y,
      z: planet.pos.z - basis.camPos.z,
    };
    const z = d.x * basis.fwd.x + d.y * basis.fwd.y + d.z * basis.fwd.z;
    if (z < CAMERA.near) continue;
    const x = d.x * basis.right.x + d.y * basis.right.y + d.z * basis.right.z;
    const y = d.x * basis.up.x + d.y * basis.up.y + d.z * basis.up.z;
    const s = f / z;
    const sx = W / 2 + x * s;
    const sy = H / 2 - y * s;
    const r = planet.size * s;
    if (r >= 8 && sx > 40 && sx < W - 40 && sy > 40 && sy < H - 40) count += 1;
  }
  return count;
}

/** Where the autopilot wants to go next: station when fuel is low, else the nearest
 *  uncharted planet, else the nearest crystal. */
function pickTarget(world) {
  const state = world.state;
  const ship = state.ship;
  const dStation = Math.hypot(
    state.station.pos.x - ship.pos.x,
    state.station.pos.y - ship.pos.y,
    state.station.pos.z - ship.pos.z,
  );
  // Docked at the station, stay until the tanks are full.
  if (dStation < 400 && state.fuel < 92) return { pos: state.station.pos, kind: 'station' };
  if (state.fuel < 50 && dStation > 200) return { pos: state.station.pos, kind: 'station' };
  // Low on fuel, a green cell nearby is worth the detour.
  if (state.fuel < 60) {
    let best = null;
    let bestD = 900;
    for (const cell of state.fuelCells) {
      if (!cell.active) continue;
      const d = Math.hypot(cell.pos.x - ship.pos.x, cell.pos.y - ship.pos.y, cell.pos.z - ship.pos.z);
      if (d < bestD) { bestD = d; best = cell; }
    }
    if (best) return { pos: best.pos, kind: 'cell' };
  }
  const planet = world.nearestUnchartedPlanet();
  // Between planets, sweep up a crystal that lies close by instead of flying past it.
  if (planet) {
    const pd = Math.hypot(
      planet.pos.x - ship.pos.x,
      planet.pos.y - ship.pos.y,
      planet.pos.z - ship.pos.z,
    );
    if (pd > 700) {
      let best = null;
      let bestD = 500;
      for (const node of state.crystalNodes) {
        if (!node.active) continue;
        const d = Math.hypot(node.pos.x - ship.pos.x, node.pos.y - ship.pos.y, node.pos.z - ship.pos.z);
        if (d < bestD) { bestD = d; best = node; }
      }
      if (best) return { pos: best.pos, kind: 'crystal' };
    }
    return { pos: planet.pos, kind: 'planet', planet };
  }
  let best = null;
  let bestD = Infinity;
  for (const node of state.crystalNodes) {
    if (!node.active) continue;
    const d = Math.hypot(node.pos.x - ship.pos.x, node.pos.y - ship.pos.y, node.pos.z - ship.pos.z);
    if (d < bestD) { bestD = d; best = node; }
  }
  if (best) return { pos: best.pos, kind: 'crystal' };
  return { pos: state.station.pos, kind: 'station' };
}

function autopilot(world, opts) {
  const options = opts || {};
  const allowScan = options.scan !== false;
  const maxSpeed = options.maxSpeed || 400;
  const state = world.state;
  const ship = state.ship;
  const target = pickTarget(world);
  const to = {
    x: target.pos.x - ship.pos.x,
    y: target.pos.y - ship.pos.y,
    z: target.pos.z - ship.pos.z,
  };
  const dist = length(to);
  const dir = { x: to.x / (dist || 1), y: to.y / (dist || 1), z: to.z / (dist || 1) };
  const fwd = forwardOf(ship.yaw, ship.pitch);
  const align = fwd.x * dir.x + fwd.y * dir.y + fwd.z * dir.z;
  const speed = length(ship.vel);

  // Desired yaw/pitch to face the target.
  const desiredYaw = Math.atan2(dir.x, -dir.z);
  const desiredPitch = Math.asin(clamp(dir.y, -1, 1));
  let yaw = clamp(wrapAngle(desiredYaw - ship.yaw) * 2.4, -1, 1);
  let pitch = clamp((desiredPitch - ship.pitch) * 2.4, -1, 1);

  // Dodge the nearest rock dead ahead, and slow down inside the belt.
  const sunDist = length(ship.pos);
  let beltSlow = false;
  if (sunDist > 1950 && sunDist < 2560) beltSlow = true;
  for (const rock of state.asteroids) {
    const rel = { x: rock.pos.x - ship.pos.x, y: rock.pos.y - ship.pos.y, z: rock.pos.z - ship.pos.z };
    const d = length(rel);
    if (d > 460 || d < 1) continue;
    const ahead = (rel.x * fwd.x + rel.y * fwd.y + rel.z * fwd.z) / d;
    if (ahead > 0.7 && d < rock.radius + 260) {
      // Steer away from the rock: a rock on the right means turn left, and v.v.
      const side = (rel.x * fwd.z - rel.z * fwd.x) > 0 ? 1 : -1;
      yaw = clamp(yaw + side * 1.0, -1, 1);
      if (d < rock.radius + 130) beltSlow = true;
    }
  }
  // Keep clear of the sun.
  const sunD = length(ship.pos);
  if (sunD < 480) {
    const away = { x: ship.pos.x / (sunD || 1), y: 0, z: ship.pos.z / (sunD || 1) };
    const awayYaw = Math.atan2(away.x, -away.z);
    yaw = clamp(wrapAngle(awayYaw - ship.yaw) * 2.4, -1, 1);
  }

  // Speed control: cruise fast far away, creep in close, crawl through the belt.
  // Crystals are collected on the fly, so the ship stays fast for them.
  let wantSpeed = target.kind === 'station'
    ? 300
    : target.kind === 'crystal'
      ? clamp(dist * 0.8, 150, 420)
      : clamp(dist * 0.5, 70, maxSpeed);
  if (beltSlow) wantSpeed = Math.min(wantSpeed, 165);
  let thrust = 0;
  let brake = 0;
  // Park in orbit when the target planet is reached: hold position and circle gently
  // instead of flying through the planet.
  if (target.kind === 'planet' && dist < target.planet.size + 200) {
    thrust = 0;
    brake = speed > 60 ? 1 : 0;
    yaw = 0.3;
    pitch = 0;
    if (allowScan && !state.scan) {
      const inRange = dist < target.planet.size + SHIP.scanRangeExtra - 40;
      if (inRange && speed < 300) return { thrust, brake, yaw, pitch, scan: 1 };
    }
    return { thrust, brake, yaw, pitch, scan: state.scan ? 1 : 0 };
  }
  // Docked at the station: hold still while the tanks fill.
  if (target.kind === 'station' && dist < 240) {
    return { thrust: 0, brake: speed > 60 ? 1 : 0, yaw: 0.25, pitch: 0, scan: 0 };
  }
  if (state.scan) {
    thrust = 0;
    brake = speed > 120 ? 1 : 0;
  } else if (speed > wantSpeed) {
    brake = 1;
  } else if (align > 0.45) {
    thrust = 1;
  } else if (speed > 220) {
    brake = 1;
  }

  // Scan when the target planet is near and slow.
  let scan = 0;
  if (allowScan && target.kind === 'planet' && !state.scan) {
    const inRange = dist < target.planet.size + SHIP.scanRangeExtra - 40;
    if (inRange && speed < 300) scan = 1;
  }
  if (state.scan) scan = 1;

  return { thrust, brake, yaw, pitch, scan };
}

// Results-screen framing: after the survey is done, move the camera (through
// the ship) to a park distance from the nearest world and turn it so a big
// disc sits cropped at the frame's edge, behind the results panel instead of
// empty sky. Pure staging: no stepping, so the clock, the log and the results
// numbers do not move, and the frame is still the real renderer. The planet's
// labels fall off-screen with its centre, so only the limb shows and no label
// can end up half-hidden behind a panel.
function reframeResults(world) {
  const state = world.state;
  const ship = state.ship;
  let planet = null;
  let best = Infinity;
  for (const p of state.planets) {
    const d = Math.hypot(p.pos.x - ship.pos.x, p.pos.y - ship.pos.y, p.pos.z - ship.pos.z);
    if (d < best) { best = d; planet = p; }
  }
  if (!planet) return;
  // Park close enough for a big disc, far enough to stay outside it. Keep the
  // direction the ship already has from the planet, so the rest of the sky
  // stays as it was; just pull the ship in, level with the world.
  const park = planet.size + 100;
  const dir = {
    x: ship.pos.x - planet.pos.x,
    y: 0,
    z: ship.pos.z - planet.pos.z,
  };
  const dl = Math.hypot(dir.x, dir.y, dir.z) || 1;
  ship.pos = {
    x: planet.pos.x + (dir.x / dl) * park,
    y: planet.pos.y + 20,
    z: planet.pos.z + (dir.z / dl) * park,
  };
  ship.vel = { x: 0, y: 0, z: 0 };
  ship.thrusting = false;
  ship.braking = false;
  ship.roll = 0;
  // Aim the planet just off the left or right edge, cropped like a world too
  // big for the frame. Search yaw and pitch in small steps and keep the
  // closest, so the framing is computed, not guessed. The ship stays centred;
  // only the planet moves.
  const f = (H / 2) / Math.tan(((CAMERA.fov / 2) * Math.PI) / 180);
  const targets = [{ x: -130, y: 330 }, { x: W + 130, y: 330 }];
  let bestScore = Infinity;
  let bestYaw = ship.yaw;
  let bestPitch = ship.pitch;
  for (let yaw = 0; yaw < Math.PI * 2; yaw += Math.PI / 36) {
    for (let pitch = -0.2; pitch <= 0.2001; pitch += 0.05) {
      ship.yaw = yaw;
      ship.pitch = pitch;
      const basis = basisFor(world, 1);
      const d = {
        x: planet.pos.x - basis.camPos.x,
        y: planet.pos.y - basis.camPos.y,
        z: planet.pos.z - basis.camPos.z,
      };
      const z = d.x * basis.fwd.x + d.y * basis.fwd.y + d.z * basis.fwd.z;
      if (z < CAMERA.near) continue;
      const x = d.x * basis.right.x + d.y * basis.right.y + d.z * basis.right.z;
      const y = d.x * basis.up.x + d.y * basis.up.y + d.z * basis.up.z;
      const s = f / z;
      const sx = W / 2 + x * s;
      const sy = H / 2 - y * s;
      const r = planet.size * s;
      if (r < 150) continue;
      for (const t of targets) {
        const score = Math.hypot(sx - t.x, sy - t.y);
        if (score < bestScore) {
          bestScore = score;
          bestYaw = yaw;
          bestPitch = pitch;
        }
      }
    }
  }
  ship.yaw = bestYaw;
  ship.pitch = bestPitch;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title moment, ship leaving the station. approach: mid-scan at the first
 * planet. harvest: crystals flowing in, log filling up. complete: the survey done.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'approach' && name !== 'harvest' && name !== 'complete') {
    // The title moment: a slow cruise toward the nearest planet, never scanning, so
    // the frame shows the ship in open space with a world ahead and nothing charted.
    // Stop early on a frame with two worlds in view, so the title reads as a
    // system to explore instead of one planet in empty space.
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, autopilot(world, { scan: false, maxSpeed: 160 }), true);
      if (i > 0 && i % 15 === 0 && planetsOnScreen(world, 0.75) >= 2) break;
    }
    return { screen: SCREEN_TITLE };
  }
  const limit = name === 'complete'
    ? COMPLETE_LIMIT_SECONDS
    : name === 'harvest' ? HARVEST_LIMIT_SECONDS : APPROACH_LIMIT_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    const events = world.step(STEP, autopilot(world), true);
    if (name === 'approach' && state.scan && state.scan.progress > 0.35) break;
    if (name === 'harvest' && state.crystals >= 14 && state.stats.scans >= 1) {
      // Wait until the ship is inside a dense crystal field, so the frame
      // shows the harvest instead of empty space, and until a second world is
      // in view, so the frame reads as a system. Fall back to the frame at
      // 30 crystals or after 170 s, so staging can never get stuck hunting
      // for a second planet that never lines up.
      let near = 0;
      for (const node of state.crystalNodes) {
        if (!node.active) continue;
        const d = Math.hypot(node.pos.x - state.ship.pos.x, node.pos.y - state.ship.pos.y, node.pos.z - state.ship.pos.z);
        if (d < 550) near += 1;
      }
      if (near >= 6 && (planetsOnScreen(world, 1) >= 2 || state.crystals >= 30 || i * STEP > 170)) break;
    }
    if (name === 'complete' && (events & EVENT_COMPLETE)) break;
    if (state.over) break;
  }
  if (name === 'complete' && state.complete) {
    reframeResults(world);
    return { screen: SCREEN_COMPLETE };
  }
  return { screen: SCREEN_PLAY };
}

export { autopilot };
