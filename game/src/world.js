// The Solara system: planets on their orbits, the asteroid belt, crystals, fuel cells,
// sentinel drones, and the scout ship. One fixed step advances physics, scanning,
// collecting, collisions and the mission clock. Nothing here touches the screen.
import {
  CAMERA, COST, FIELD, MISSION, PLANETS, SHIP, STATION, SUN,
} from './config.js';
import { clamp, createRandom, randomDirection } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_SCAN = 1 << 0; // a planet was charted
export const EVENT_PICKUP = 1 << 1; // a crystal or fuel cell was taken
export const EVENT_HIT = 1 << 2; // hull damage
export const EVENT_FUEL_LOW = 1 << 3; // fuel crossed below 25
export const EVENT_COMPLETE = 1 << 4; // mission complete
export const EVENT_OVER = 1 << 5; // hull or time ran out

const TAU = Math.PI * 2;

function vec(x, y, z) {
  return { x, y, z };
}

function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function scale(a, s) {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function len(a) {
  return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
}

function dist(a, b) {
  return len(sub(a, b));
}

/** Ship forward vector from yaw (around Y) and pitch. */
export function forwardOf(yaw, pitch) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return { x: sy * cp, y: sp, z: -cy * cp };
}

function planetPosition(planet, time) {
  const a = planet.angle0 + (TAU * time) / planet.period;
  return { x: Math.cos(a) * planet.orbit, y: Math.sin(a * 0.7) * 60, z: Math.sin(a) * planet.orbit };
}

export function createWorld(rng) {
  const state = {
    time: 0,
    timeLeft: MISSION.timeLimitSeconds,
    fuel: MISSION.fuelMax,
    hull: MISSION.hullMax,
    crystals: 0,
    samples: {},
    charted: PLANETS.map(() => false),
    log: [],
    ship: null,
    planets: [],
    station: null,
    asteroids: [],
    crystalNodes: [],
    fuelCells: [],
    drones: [],
    particles: [],
    scan: null, // { planet, progress }
    shake: 0,
    fuelLowWarned: false,
    over: false,
    complete: false,
    stats: { scans: 0, pickups: 0, hits: 0, topSpeed: 0, distance: 0 },
  };

  function logEntry(text, kind) {
    state.log.unshift({ t: state.time, text, kind: kind || 'info' });
    if (state.log.length > 40) state.log.length = 40;
  }

  function reset() {
    state.time = 0;
    state.timeLeft = MISSION.timeLimitSeconds;
    state.fuel = MISSION.fuelMax;
    state.hull = MISSION.hullMax;
    state.crystals = 0;
    state.samples = {};
    state.charted = PLANETS.map(() => false);
    state.log = [];
    state.particles = [];
    state.scan = null;
    state.shake = 0;
    state.fuelLowWarned = false;
    state.over = false;
    state.complete = false;
    state.stats = { scans: 0, pickups: 0, hits: 0, topSpeed: 0, distance: 0 };

    // Ship starts parked off Haven Station, nose toward open space: the station sits
    // on the far side of the system from Cinder, so the first leg is a real flight.
    const stationAngle = 2.6;
    const sx = Math.cos(stationAngle) * STATION.orbit;
    const sz = Math.sin(stationAngle) * STATION.orbit;
    state.ship = {
      pos: vec(sx + 90, 26, sz - 60),
      vel: vec(0, 0, 0),
      yaw: Math.atan2(-sx, -sz) + 0.5,
      pitch: 0,
      roll: 0,
      thrusting: false,
      braking: false,
    };
    state.station = { angle0: stationAngle, pos: vec(sx, 0, sz) };

    state.planets = PLANETS.map((p, i) => ({
      ...p,
      angle0: (i * 1.35 + 0.4) % TAU,
      charted: false,
      pos: vec(0, 0, 0),
    }));
    for (const planet of state.planets) planet.pos = planetPosition(planet, 0);

    // Asteroid belt between Aurelia and Glaciem.
    state.asteroids = [];
    for (let i = 0; i < FIELD.asteroids; i += 1) {
      const a = rng() * TAU;
      const r = FIELD.beltInner + rng() * (FIELD.beltOuter - FIELD.beltInner);
      state.asteroids.push({
        pos: vec(Math.cos(a) * r, (rng() - 0.5) * 160, Math.sin(a) * r),
        radius: 16 + rng() * 34,
        spin: rng() * TAU,
        spinSpeed: (rng() - 0.5) * 0.6,
        shade: 0.55 + rng() * 0.4,
        craters: [0, 1, 2].map(() => ({ dx: (rng() - 0.5) * 0.9, dy: (rng() - 0.5) * 0.9, r: 0.14 + rng() * 0.2 })),
      });
    }

    // Star crystals: clusters near each planet plus a loose scatter.
    state.crystalNodes = [];
    const scatter = (centre, spread, count) => {
      for (let i = 0; i < count; i += 1) {
        const d = randomDirection(rng);
        const rr = spread * (0.35 + rng() * 0.65);
        state.crystalNodes.push({
          pos: add(centre, scale(d, rr)),
          active: true,
          phase: rng() * TAU,
          size: 7 + rng() * 5,
        });
      }
    };
    for (const planet of state.planets) scatter(planet.pos, planet.size + 320, FIELD.crystalClusterNearPlanets);
    scatter(vec(0, 0, 0), 2600, FIELD.crystals - PLANETS.length * FIELD.crystalClusterNearPlanets);
    // A rich little field inside the belt for the harvest shot.
    scatter(vec(-1500, 40, 1650), 260, 8);

    state.fuelCells = [];
    for (let i = 0; i < FIELD.fuelCells; i += 1) {
      const a = rng() * TAU;
      const r = 800 + rng() * 2400;
      state.fuelCells.push({
        pos: vec(Math.cos(a) * r, (rng() - 0.5) * 220, Math.sin(a) * r),
        active: true,
        phase: rng() * TAU,
      });
    }

    // Sentinel drones guard the outer planets.
    state.drones = [];
    for (let i = 0; i < FIELD.drones; i += 1) {
      const planet = state.planets[3 + (i % 2)];
      state.drones.push({
        pos: add(planet.pos, scale(randomDirection(rng), planet.size + 260)),
        vel: vec(0, 0, 0),
        home: planet,
        cooldown: 0,
      });
    }

    logEntry('Survey launched from Haven Station. Chart 5 planets, gather 40 star crystals.');
  }

  function nearestUnchartedPlanet() {
    let best = null;
    let bestD = Infinity;
    for (const planet of state.planets) {
      if (planet.charted) continue;
      const d = dist(state.ship.pos, planet.pos);
      if (d < bestD) { bestD = d; best = planet; }
    }
    return best;
  }

  function burst(pos, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const d = randomDirection(rng);
      state.particles.push({
        pos: { ...pos },
        vel: scale(d, speed * (0.4 + rng() * 0.8)),
        life: 0.7 + rng() * 0.6,
        age: 0,
        color,
        size: 2 + rng() * 3,
      });
    }
  }

  function damage(amount, at) {
    state.hull = Math.max(0, state.hull - amount);
    state.shake = Math.min(14, state.shake + 7);
    state.stats.hits += 1;
    burst(at, '#ff5a3c', 14, 160);
    if (state.hull <= 0) {
      state.over = true;
      logEntry('Hull breached. The Lumen is coming home on the rescue tug.', 'warn');
      return EVENT_OVER;
    }
    return EVENT_HIT;
  }

  /** Advance the world one fixed step. `input` is { thrust, brake, yaw, pitch, scan }. */
  function step(dt, input, attract) {
    if (state.over || state.complete) return EVENT_NONE;
    let events = EVENT_NONE;
    state.time += dt;
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.over = true;
      logEntry('Mission clock ran out. The survey ends here.', 'warn');
      return EVENT_OVER;
    }

    const ship = state.ship;
    const fwd = forwardOf(ship.yaw, ship.pitch);

    // Steering: yaw and pitch turn the ship; roll banks into the turn.
    ship.yaw += input.yaw * SHIP.yawRate * dt;
    ship.pitch = clamp(ship.pitch + input.pitch * SHIP.pitchRate * dt, -1.1, 1.1);
    const targetRoll = clamp(-input.yaw * 0.55, -0.6, 0.6);
    ship.roll += (targetRoll - ship.roll) * Math.min(1, dt * 6);

    // Thrust and brake, paid for in fuel.
    ship.thrusting = false;
    ship.braking = false;
    if (input.thrust && state.fuel > 0) {
      ship.vel = add(ship.vel, scale(fwd, SHIP.accel * dt));
      state.fuel = Math.max(0, state.fuel - COST.thrustFuelPerSecond * dt);
      ship.thrusting = true;
    }
    if (input.brake) {
      const speed = len(ship.vel);
      if (speed > 1) {
        const damp = Math.min(1, (SHIP.brakeAccel * dt) / speed);
        ship.vel = scale(ship.vel, 1 - damp);
      }
      state.fuel = Math.max(0, state.fuel - COST.brakeFuelPerSecond * dt);
      ship.braking = true;
    }
    // Gentle drag keeps drift readable.
    ship.vel = scale(ship.vel, Math.max(0, 1 - SHIP.drag * dt));
    const speed = len(ship.vel);
    if (speed > SHIP.maxSpeed) ship.vel = scale(ship.vel, SHIP.maxSpeed / speed);
    const prevPos = { ...ship.pos };
    ship.pos = add(ship.pos, scale(ship.vel, dt));
    state.stats.distance += dist(prevPos, ship.pos);
    state.stats.topSpeed = Math.max(state.stats.topSpeed, speed);

    // Planets drift on their orbits; the station too.
    for (const planet of state.planets) planet.pos = planetPosition(planet, state.time);
    const sa = state.station.angle0 + (TAU * state.time) / STATION.period;
    state.station.pos = { x: Math.cos(sa) * STATION.orbit, y: 0, z: Math.sin(sa) * STATION.orbit };

    // Docking at the station refuels.
    if (dist(ship.pos, state.station.pos) < STATION.refuelRadius) {
      if (state.fuel < MISSION.fuelMax - 0.5) {
        state.fuel = Math.min(MISSION.fuelMax, state.fuel + 30 * dt);
        if (Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) {
          state.particles.push({
            pos: add(ship.pos, scale(fwd, -18)),
            vel: scale(fwd, -30), life: 0.5, age: 0, color: '#7dff9a', size: 2,
          });
        }
      }
    }

    // Low-fuel warning once.
    if (state.fuel < 25 && !state.fuelLowWarned) {
      state.fuelLowWarned = true;
      logEntry('Fuel below 25. Head for Haven Station or a green fuel cell.', 'warn');
      events |= EVENT_FUEL_LOW;
    }
    if (state.fuel > 40) state.fuelLowWarned = false;

    // Scanning: hold scan near an uncharted planet while slow enough.
    const target = nearestUnchartedPlanet();
    if (state.scan) {
      const planet = state.scan.planet;
      const inRange = dist(ship.pos, planet.pos) < planet.size + SHIP.scanRangeExtra;
      if (!inRange || speed > 330) {
        state.scan = null;
        logEntry(`Scan of ${planet.name} broke off. Hold still, closer in.`, 'warn');
      } else {
        state.scan.progress += dt / SHIP.scanSeconds;
        if (Math.floor(state.scan.progress * 8) !== Math.floor((state.scan.progress - dt / SHIP.scanSeconds) * 8)) {
          burst(planet.pos, '#8fd8ff', 3, 60);
        }
        if (state.scan.progress >= 1) {
          planet.charted = true;
          state.charted[PLANETS.indexOf(PLANETS.find((p) => p.name === planet.name))] = true;
          state.samples[planet.resource] = (state.samples[planet.resource] || 0) + 3;
          state.stats.scans += 1;
          // Chart lines open with the planet name and one vivid sentence, so the
          // log reads as a survey story, not a checklist.
          logEntry(`${planet.name} charted — ${planet.flavor}. ${planet.find}`, 'chart');
          burst(planet.pos, '#ffd76a', 26, 220);
          state.scan = null;
          events |= EVENT_SCAN;
        }
      }
    } else if (input.scan && target && !target.charted) {
      const inRange = dist(ship.pos, target.pos) < target.size + SHIP.scanRangeExtra;
      if (inRange && speed < 330) {
        state.scan = { planet: target, progress: 0 };
        state.fuel = Math.max(0, state.fuel - COST.scanFuel);
      }
    }

    // Crystal pickups.
    for (const node of state.crystalNodes) {
      if (!node.active) continue;
      if (dist(ship.pos, node.pos) < SHIP.collectRadius) {
        node.active = false;
        state.crystals += 1;
        state.stats.pickups += 1;
        burst(node.pos, '#7df9ff', 12, 140);
        events |= EVENT_PICKUP;
      }
    }

    // Fuel cells.
    for (const cell of state.fuelCells) {
      if (!cell.active) continue;
      if (dist(ship.pos, cell.pos) < SHIP.collectRadius + 10) {
        cell.active = false;
        state.fuel = Math.min(MISSION.fuelMax, state.fuel + COST.fuelCellRestore);
        burst(cell.pos, '#7dff9a', 12, 140);
        logEntry('Fuel cell taken. Fuel up.', 'pickup');
        events |= EVENT_PICKUP;
      }
    }

    // Asteroid collisions: bounce off, lose hull.
    for (const rock of state.asteroids) {
      rock.spin += rock.spinSpeed * dt;
      const d = dist(ship.pos, rock.pos);
      if (d < rock.radius + SHIP.radius) {
        const away = scale(sub(ship.pos, rock.pos), 1 / (d || 1));
        ship.pos = add(rock.pos, scale(away, rock.radius + SHIP.radius + 2));
        ship.vel = add(scale(ship.vel, -0.35), scale(away, 90));
        events |= damage(COST.asteroidHull, ship.pos);
        if (state.over) return events | EVENT_OVER;
      }
    }

    // Drones: patrol their planet, chase when close, bump on contact.
    for (const drone of state.drones) {
      drone.cooldown = Math.max(0, drone.cooldown - dt);
      const toShip = sub(ship.pos, drone.pos);
      const dShip = len(toShip);
      let desired;
      if (dShip < 420) desired = scale(toShip, 1 / (dShip || 1));
      else {
        const toHome = sub(drone.home.pos, drone.pos);
        const dHome = len(toHome);
        desired = dHome > 200 ? scale(toHome, 1 / dHome) : { x: 0, y: 0, z: 0 };
      }
      const chaseSpeed = dShip < 420 ? 180 : 170;
      drone.vel = add(scale(drone.vel, 0.94), scale(desired, chaseSpeed * dt * 6));
      const dv = len(drone.vel);
      if (dv > chaseSpeed) drone.vel = scale(drone.vel, chaseSpeed / dv);
      drone.pos = add(drone.pos, scale(drone.vel, dt));
      if (dShip < SHIP.radius + 18 && drone.cooldown <= 0) {
        drone.cooldown = 3.5;
        const away = scale(toShip, 1 / (dShip || 1));
        ship.vel = add(ship.vel, scale(away, 110));
        // The drone backs off after a hit instead of grinding the ship down.
        drone.vel = scale(away, -200);
        events |= damage(COST.droneHull, ship.pos);
        if (state.over) return events | EVENT_OVER;
      }
    }

    // Particles age out.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.age += dt;
      p.pos = add(p.pos, scale(p.vel, dt));
      if (p.age >= p.life) state.particles.splice(i, 1);
    }

    // Thrust trail.
    if (ship.thrusting) {
      state.particles.push({
        pos: add(ship.pos, scale(fwd, -16)),
        vel: add(scale(fwd, -120), { x: (rng() - 0.5) * 30, y: (rng() - 0.5) * 30, z: (rng() - 0.5) * 30 }),
        life: 0.45, age: 0, color: '#ffa94d', size: 2.5,
      });
    }

    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 22);

    // Mission complete: every planet charted and the crystal hold full.
    if (state.charted.every(Boolean) && state.crystals >= MISSION.crystalsToCollect) {
      state.complete = true;
      logEntry(`Survey complete. ${MISSION.planetsToChart} planets charted, ${state.crystals} crystals aboard.`);
      events |= EVENT_COMPLETE;
    }

    // The `attract` flag is used by staged screenshots: crystals drift gently toward
    // a slow ship so a staged run gathers a few on its way.
    if (attract) {
      for (const node of state.crystalNodes) {
        if (!node.active) continue;
        const d = dist(ship.pos, node.pos);
        if (d < 520 && speed < 260) {
          const pull = sub(ship.pos, node.pos);
          node.pos = add(node.pos, scale(pull, (dt * 26) / (d || 1)));
        }
      }
    }

    return events;
  }

  function sunPosition() {
    return { x: 0, y: 0, z: 0 };
  }

  reset();

  return {
    state,
    reset,
    step,
    sunPosition,
    nearestUnchartedPlanet,
    // zoom < 1 moves the camera closer, so the ship reads bigger on screen.
    // The title screen uses 0.75; gameplay always uses 1.
    cameraBasis(zoom) {
      const z = zoom || 1;
      const ship = state.ship;
      const fwd = forwardOf(ship.yaw, ship.pitch);
      const right = { x: Math.cos(ship.yaw), y: 0, z: Math.sin(ship.yaw) };
      const up0 = { x: 0, y: 1, z: 0 };
      // Roll the camera with the ship's bank.
      const cr = Math.cos(ship.roll);
      const sr = Math.sin(ship.roll);
      const up = {
        x: up0.x * cr - right.x * sr,
        y: up0.y * cr - right.y * sr,
        z: up0.z * cr - right.z * sr,
      };
      const camPos = {
        x: ship.pos.x - fwd.x * CAMERA.distance * z + up.x * CAMERA.height * z + right.x * CAMERA.side * z,
        y: ship.pos.y - fwd.y * CAMERA.distance * z + up.y * CAMERA.height * z + right.y * CAMERA.side * z,
        z: ship.pos.z - fwd.z * CAMERA.distance * z + up.z * CAMERA.height * z + right.z * CAMERA.side * z,
      };
      const look = add(ship.pos, scale(fwd, CAMERA.lookAhead));
      return { camPos, look, up, fwd };
    },
  };
}
