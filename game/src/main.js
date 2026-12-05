// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, complete and over.
//
// ?seed=N fixes the star system. ?shot=start|approach|harvest|complete (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_COMPLETE, EVENT_HIT, EVENT_OVER, EVENT_PICKUP, EVENT_SCAN, createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import {
  SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer,
} from './render.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { autopilot, stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261204;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const hud = createHud(renderer);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normalize(a) {
  const l = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
}

/** A view basis for the renderer: camera behind the ship, looking along its nose,
 * with the up vector orthogonalized against the view direction. zoom < 1 moves the
 * camera closer (title screen only, so the ship reads bigger); gameplay uses 1. */
function makeBasis(zoom) {
  const base = world.cameraBasis(zoom);
  const fwd = normalize(sub(base.look, base.camPos));
  const right = normalize(cross(fwd, base.up));
  const up = cross(right, fwd);
  return { camPos: base.camPos, look: base.look, fwd, right, up };
}

function show(id) {
  for (const name of ['menu', 'results', 'paused']) {
    document.getElementById(name).classList.toggle('hidden', name !== id);
  }
  document.getElementById('hud').classList.toggle('hidden', id === 'menu');
  // On the results screen the live log box and prompt bar would collide with the
  // results log panel at the bottom, so they stay hidden there.
  document.getElementById('wrap').classList.toggle('on-results', id === 'results');
}

function fillResults(state, complete) {
  const charted = state.charted.filter(Boolean).length;
  document.getElementById('resultTitle').textContent = complete ? 'SURVEY COMPLETE' : 'MISSION FAILED';
  document.getElementById('resultLine').textContent = complete
    ? 'Every planet charted. The log goes home a hero.'
    : state.hull <= 0
      ? 'Hull breached. The Lumen is coming home on the rescue tug.'
      : 'The mission clock ran out over an uncharted sky.';
  document.getElementById('resPlanets').textContent = `${charted} / 5`;
  document.getElementById('resCrystals').textContent = `${state.crystals} / 40`;
  document.getElementById('resTime').textContent = `${Math.floor(state.time / 60)}:${String(Math.floor(state.time % 60)).padStart(2, '0')}`;
  document.getElementById('resTop').textContent = `${Math.round(state.stats.topSpeed * 0.9)} u/s`;
  const list = document.getElementById('resultLog');
  list.innerHTML = '';
  for (const entry of state.log.slice(0, 6)) {
    const li = document.createElement('li');
    li.textContent = entry.text;
    if (entry.kind) li.className = `log-${entry.kind}`;
    list.appendChild(li);
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  world.state.__basis = makeBasis(scene.screen === SCREEN_TITLE ? 0.75 : 1);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 0);
    hud.update(world.state, world.nearestUnchartedPlanet(), scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  show(scene.screen === SCREEN_TITLE ? 'menu' : scene.screen === SCREEN_COMPLETE ? 'results' : null);
  if (scene.screen === SCREEN_COMPLETE) fillResults(world.state, true);
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let prevScan = false;
  let prevCrystals = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    prevScan = false;
    prevCrystals = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    show(null);
    announce('Flying. Chart 5 planets, gather 40 crystals.');
  }

  function endGame(complete) {
    screen = complete ? SCREEN_COMPLETE : SCREEN_OVER;
    if (complete) {
      audio.complete();
      const score = world.state.stats.scans * 100 + world.state.crystals;
      if (score > best) {
        best = score;
        saveBest(best);
      }
    }
    fillResults(world.state, complete);
    show('results');
    announce(complete ? 'Survey complete.' : 'Mission failed.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      document.getElementById('soundBtn').textContent = audio.isMuted() ? 'Sound: Off' : 'Sound: On';
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) startGame();
    else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_COMPLETE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      show('paused');
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      show(null);
      announce('Flying.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title screen flies itself: a slow cruise toward the nearest planet, never
      // scanning. If the demo flight ever runs the clock out, restart it so the
      // backdrop lives.
      if (world.state.over) world.reset();
      world.step(STEP, autopilot(world, { scan: false, maxSpeed: 160 }), true);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, input.direction(), false);
    const state = world.state;
    if (state.scan && !prevScan) audio.scanStart();
    if (events & EVENT_SCAN) audio.scanDone();
    if (events & EVENT_PICKUP) {
      if (state.crystals > prevCrystals) audio.pickup();
      else audio.fuel();
    }
    if (events & EVENT_HIT) audio.hit();
    prevScan = !!state.scan;
    prevCrystals = state.crystals;
    if (events & EVENT_COMPLETE) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const state = world.state;
    state.__basis = makeBasis(screen === SCREEN_TITLE ? 0.75 : 1);
    renderer.draw(state, screen, best);
    if (screen !== SCREEN_TITLE) hud.update(state, world.nearestUnchartedPlanet(), screen);
    const speed = Math.hypot(state.ship.vel.x, state.ship.vel.y, state.ship.vel.z);
    audio.engine(speed, state.ship.thrusting);
  }

  document.getElementById('startBtn').addEventListener('click', () => {
    audio.unlock();
    startGame();
  });
  document.getElementById('againBtn').addEventListener('click', startGame);
  document.getElementById('resumeBtn').addEventListener('click', () => {
    screen = SCREEN_PLAY;
    show(null);
  });
  document.getElementById('soundBtn').addEventListener('click', () => {
    audio.unlock();
    audio.setMuted(!audio.isMuted());
    document.getElementById('soundBtn').textContent = audio.isMuted() ? 'Sound: Off' : 'Sound: On';
  });

  // Leaving the tab pauses a running game rather than letting it drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      show('paused');
      announce('Paused.');
    }
  });

  show('menu');
  announce('Starlight Survey. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

// Debug handle for screenshots and playtests: read-only snapshots of the live game.
window.__game = {
  get state() {
    return shot ? 'shot' : 'game';
  },
  ship() {
    const s = world.state.ship;
    const speed = Math.hypot(s.vel.x, s.vel.y, s.vel.z);
    return {
      x: Math.round(s.pos.x), y: Math.round(s.pos.y), z: Math.round(s.pos.z),
      speed: Math.round(speed), yaw: +s.yaw.toFixed(2), pitch: +s.pitch.toFixed(2),
    };
  },
  status() {
    const s = world.state;
    return {
      time: +s.time.toFixed(1),
      timeLeft: +s.timeLeft.toFixed(1),
      fuel: Math.round(s.fuel),
      hull: Math.round(s.hull),
      crystals: s.crystals,
      charted: s.charted.filter(Boolean).length,
      log: s.log.length,
      scan: s.scan ? +s.scan.progress.toFixed(2) : null,
      complete: s.complete,
      over: s.over,
      topSpeed: Math.round(s.stats.topSpeed),
    };
  },
  stageShot(name) {
    return stageShot(name, world);
  },
};
