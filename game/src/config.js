// Starlight Survey: a 3D space exploration game. Original code, no libraries, no network.
// Fly the scout ship SS Lumen through the Solara system, chart five planets, gather
// star crystals, mind your fuel and hull, and bring the survey log home.
export const W = 1280;
export const H = 720;
export const STEP = 1 / 60;
export const BEST_KEY = 'starlight-survey-best';

// ---- mission ----
export const MISSION = {
  planetsToChart: 5,
  crystalsToCollect: 40,
  timeLimitSeconds: 600, // 10:00 on the mission clock
  fuelMax: 100,
  hullMax: 100,
};

// ---- ship ----
export const SHIP = {
  accel: 300, // thrust acceleration, world units / s^2
  brakeAccel: 340,
  maxSpeed: 430,
  drag: 0.045, // gentle space drag so drift stays controllable
  yawRate: 2.0, // rad / s
  pitchRate: 1.5,
  radius: 14,
  scanRangeExtra: 280, // scan works within planet radius + this
  scanSeconds: 1.6,
  collectRadius: 90,
};

// ---- the Solara system (all distances in world units) ----
export const SUN = { name: 'Solara', radius: 230, color: '#ffb347', core: '#fff3c4' };

export const PLANETS = [
  {
    name: 'Cinder', orbit: 950, size: 72, period: 260,
    colors: ['#7a1f0d', '#c33d12', '#ff7a2f', '#ffd27a'],
    resource: 'Magma crystals', flavor: 'a lava world, rivers of molten rock under black basalt',
    find: 'Volcanic vents rich in magma crystals. Landing beacons would hold here.',
  },
  {
    name: 'Verdant', orbit: 1450, size: 96, period: 340,
    colors: ['#0b3d3a', '#14655a', '#2fae8f', '#bfe8c9'],
    resource: 'Bio samples', flavor: 'an ocean world, green shallows and drifting kelp forests',
    find: 'Shallow seas full of drifting life. Bio samples unlike anything in the archive.',
  },
  {
    name: 'Aurelia', orbit: 1950, size: 82, period: 430,
    colors: ['#6b4a12', '#b98a2e', '#e8b64c', '#ffe9a8'],
    resource: 'Solar shards', flavor: 'a golden desert world, dunes that glitter at noon',
    find: 'Dune fields glittering with solar shards. The sand itself stores light.',
  },
  {
    name: 'Glaciem', orbit: 2550, size: 86, period: 520,
    colors: ['#274b63', '#5d8fb0', '#a8d0e6', '#eef7ff'],
    resource: 'Ice cores', flavor: 'an ice world, frozen seas cracked into blue canyons',
    find: 'Blue canyon ice, pure enough to drink. Ice cores cut clean from the shelf.',
  },
  {
    name: 'Umbra', orbit: 3200, size: 132, period: 640,
    colors: ['#2a1b4d', '#5b3a8e', '#8f6cc0', '#d9c8f5'],
    resource: 'Void spores', flavor: 'a ringed giant, purple storms rolling under a thin ring',
    find: 'Storms that never end, and void spores riding the ring. Worth the long flight.',
  },
];

export const STATION = {
  name: 'Haven Station', orbit: 700, period: 220, refuelRadius: 240,
};

// ---- field objects ----
export const FIELD = {
  asteroids: 36, beltInner: 2120, beltOuter: 2380,
  crystals: 56, crystalClusterNearPlanets: 8,
  fuelCells: 12, drones: 3,
  starCount: 420, starRadius: 8200,
};

// ---- costs and damage ----
export const COST = {
  thrustFuelPerSecond: 1.6,
  brakeFuelPerSecond: 0.9,
  scanFuel: 1.5,
  asteroidHull: 5,
  droneHull: 4,
  fuelCellRestore: 25,
};

// ---- camera ----
export const CAMERA = {
  distance: 68, height: 18, lookAhead: 64, side: 8, fov: 78, near: 2, far: 9000,
};

// ---- keyboard ----
export const KEYS = {
  thrust: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  yawLeft: ['KeyA', 'ArrowLeft'],
  yawRight: ['KeyD', 'ArrowRight'],
  pitchUp: ['KeyQ'],
  pitchDown: ['KeyE'],
  scan: ['Space'],
  pause: ['KeyP'],
  restart: ['KeyR'],
  mute: ['KeyM'],
  confirm: ['Enter', 'Space'],
};
