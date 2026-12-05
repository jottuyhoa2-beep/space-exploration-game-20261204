// The 3D view: a perspective projection onto the canvas, drawn far-to-near.
// Stars, nebula, the sun, planets with bands and rings, the asteroid belt, crystals,
// drones, the station, particles, and the SS Lumen herself, plus the radar minimap.
import { CAMERA, FIELD, H, MISSION, SHIP, SUN, W } from './config.js';
import { createRandom, randomDirection } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_COMPLETE = 'complete';

function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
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

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const f = (H / 2) / Math.tan(((CAMERA.fov / 2) * Math.PI) / 180);

  // ---- fixed sky: stars and nebula blobs on a far sphere ----
  const skyRng = createRandom(20261204);
  const stars = [];
  for (let i = 0; i < FIELD.starCount; i += 1) {
    const d = randomDirection(skyRng);
    stars.push({
      pos: { x: d.x * FIELD.starRadius, y: d.y * FIELD.starRadius, z: d.z * FIELD.starRadius },
      size: 0.6 + skyRng() * 1.9,
      twinkle: skyRng() * Math.PI * 2,
      warm: skyRng() > 0.72,
    });
  }
  // A milky-way band: hundreds of faint stars clustered along one great circle,
  // plus a few dozen big bright stars, so empty sky still has depth and texture.
  // Layered stars at different sizes are depth for free. A great circle always
  // crosses the sky as a straight band, so the band reads as a galaxy arm from
  // every direction the camera looks.
  const bandNormal = randomDirection(skyRng);
  const bandStars = [];
  for (let i = 0; i < 900; i += 1) {
    const d = randomDirection(skyRng);
    const along = d.x * bandNormal.x + d.y * bandNormal.y + d.z * bandNormal.z;
    const px = d.x - bandNormal.x * along;
    const py = d.y - bandNormal.y * along;
    const pz = d.z - bandNormal.z * along;
    const l = Math.hypot(px, py, pz) || 1;
    const spread = (skyRng() - 0.5) * 0.42;
    bandStars.push({
      pos: {
        x: (px / l + bandNormal.x * spread) * FIELD.starRadius,
        y: (py / l + bandNormal.y * spread) * FIELD.starRadius,
        z: (pz / l + bandNormal.z * spread) * FIELD.starRadius,
      },
      size: 0.5 + skyRng() * 1.3,
      twinkle: skyRng() * Math.PI * 2,
      warm: skyRng() > 0.6,
    });
  }
  // Galaxy-arm glow: a chain of big soft blobs along the same great circle, so
  // the band has a luminous spine instead of bare dots. Built from an orthonormal
  // basis around the band normal, one blob per eighth of the circle.
  const bandRef = Math.abs(bandNormal.y) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
  const bandU = normalize(cross(bandNormal, bandRef));
  const bandV = cross(bandNormal, bandU);
  const armColors = ['150, 100, 220', '90, 120, 230', '220, 120, 180', '120, 90, 210'];
  const armBlobs = [];
  for (let k = 0; k < 8; k += 1) {
    const a = (k / 8) * Math.PI * 2 + 0.3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    armBlobs.push({
      pos: {
        x: (bandU.x * ca + bandV.x * sa) * FIELD.starRadius,
        y: (bandU.y * ca + bandV.y * sa) * FIELD.starRadius,
        z: (bandU.z * ca + bandV.z * sa) * FIELD.starRadius,
      },
      radius: 2200 + skyRng() * 1000,
      color: armColors[k % armColors.length],
      alpha: 0.13 + skyRng() * 0.05,
    });
  }
  // One hero star: a fixed bright point with a big halo, a landmark in the sky.
  const heroDir = randomDirection(skyRng);
  const heroStar = {
    pos: { x: heroDir.x * FIELD.starRadius, y: heroDir.y * FIELD.starRadius, z: heroDir.z * FIELD.starRadius },
  };
  const brightStars = [];
  for (let i = 0; i < 60; i += 1) {
    const d = randomDirection(skyRng);
    brightStars.push({
      pos: { x: d.x * FIELD.starRadius, y: d.y * FIELD.starRadius, z: d.z * FIELD.starRadius },
      size: 2.2 + skyRng() * 1.6,
      twinkle: skyRng() * Math.PI * 2,
      warm: skyRng() > 0.5,
    });
  }
  // Seven nebulae in varied hues, stronger than before: the sky should read as
  // deep, coloured space even where no planet is in frame.
  const nebulae = [
    { dir: randomDirection(skyRng), radius: 2600, color: '88, 60, 160' },
    { dir: randomDirection(skyRng), radius: 3200, color: '30, 90, 130' },
    { dir: randomDirection(skyRng), radius: 2100, color: '150, 60, 80' },
    { dir: randomDirection(skyRng), radius: 2800, color: '40, 110, 90' },
    { dir: randomDirection(skyRng), radius: 2400, color: '200, 90, 40' },
    { dir: randomDirection(skyRng), radius: 3000, color: '60, 40, 140' },
    { dir: randomDirection(skyRng), radius: 1900, color: '20, 130, 110' },
  ].map((n) => ({ pos: { x: n.dir.x * FIELD.starRadius, y: n.dir.y * FIELD.starRadius, z: n.dir.z * FIELD.starRadius }, radius: n.radius, color: n.color, alpha: 0.28 })).concat(armBlobs);

  // Ship model, ship-local space: x right, y up, z forward. The model is drawn
  // 1.15x so the Lumen reads bigger in frame; the collision radius is unchanged.
  const SHIP_SCALE = 1.15;
  const SHIP_VERTS = {};
  for (const [k, v] of Object.entries({
    nose: { x: 0, y: 1, z: 19 },
    cockpit: { x: 0, y: 4.5, z: 7 },
    tail: { x: 0, y: 2, z: -14 },
    leftTip: { x: -16, y: -1, z: -8 },
    rightTip: { x: 16, y: -1, z: -8 },
    leftRoot: { x: -5, y: 0, z: -11 },
    rightRoot: { x: 5, y: 0, z: -11 },
    leftEngine: { x: -4, y: 0.5, z: -14 },
    rightEngine: { x: 4, y: 0.5, z: -14 },
  })) {
    SHIP_VERTS[k] = { x: v.x * SHIP_SCALE, y: v.y * SHIP_SCALE, z: v.z * SHIP_SCALE };
  }

  function project(p, basis) {
    const d = sub(p, basis.camPos);
    const z = dot(d, basis.fwd);
    if (z < CAMERA.near) return null;
    const x = dot(d, basis.right);
    const y = dot(d, basis.up);
    const s = f / z;
    return { x: W / 2 + x * s, y: H / 2 - y * s, s, z };
  }

  function circle(p, r, fill) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.5, r), 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function drawPlanet(planet, basis, time, sunPos) {
    const c = project(planet.pos, basis);
    if (!c) return;
    const r = planet.size * c.s;
    if (r < 1.5) {
      circle(c, Math.max(1.5, r), planet.colors[1]);
      return;
    }
    // Light comes from the sun: highlight toward it on screen.
    const toSun = sub(sunPos, planet.pos);
    const sunScreen = project(add(planet.pos, toSun), basis);
    let lx = 0.4;
    let ly = -0.4;
    if (sunScreen) {
      const dx = sunScreen.x - c.x;
      const dy = sunScreen.y - c.y;
      const l = Math.hypot(dx, dy) || 1;
      lx = dx / l;
      ly = dy / l;
    }
    // Atmosphere glow. Cinder's glow is the hot orange of its lava, not the dark
    // red of its crust, so the lava world lights the space around it.
    const glowColor = planet.name === 'Cinder' ? planet.colors[3] : planet.colors[2];
    const glow = ctx.createRadialGradient(c.x, c.y, r * 0.7, c.x, c.y, r * 1.7);
    glow.addColorStop(0, hexA(glowColor, 0.38));
    glow.addColorStop(1, hexA(glowColor, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * 1.7, 0, Math.PI * 2);
    ctx.fill();
    // Body: clip to the disc, paint bands, then shade toward the sun.
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.clip();
    const base = ctx.createLinearGradient(c.x - r, c.y - r, c.x + r, c.y + r);
    base.addColorStop(0, planet.colors[0]);
    base.addColorStop(0.55, planet.colors[1]);
    base.addColorStop(1, planet.colors[2]);
    ctx.fillStyle = base;
    ctx.fillRect(c.x - r, c.y - r, r * 2, r * 2);
    // Bands, stronger than before so each world reads as its own place.
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 4; i += 1) {
      const by = c.y - r + ((i + 0.5) / 4) * r * 2;
      const bandH = r * (0.16 + 0.05 * ((i * 7) % 3));
      ctx.fillStyle = planet.colors[3 - (i % 2)];
      ctx.fillRect(c.x - r, by - bandH / 2, r * 2, bandH);
    }
    ctx.globalAlpha = 1;
    // Surface features: each world gets its own markings, clipped to the disc.
    if (planet.name === 'Cinder') {
      // Glowing lava cracks: a wide dim stroke with a bright hot core.
      ctx.lineCap = 'round';
      const crack = (pts, width, color) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, width);
        ctx.beginPath();
        ctx.moveTo(c.x + pts[0][0] * r, c.y + pts[0][1] * r);
        for (let i = 1; i < pts.length; i += 1) ctx.lineTo(c.x + pts[i][0] * r, c.y + pts[i][1] * r);
        ctx.stroke();
      };
      crack([[-0.7, -0.3], [-0.3, 0.1], [0.1, -0.2], [0.5, 0.3]], r * 0.10, 'rgba(255,90,20,0.55)');
      crack([[-0.7, -0.3], [-0.3, 0.1], [0.1, -0.2], [0.5, 0.3]], r * 0.045, 'rgba(255,200,90,0.9)');
      crack([[-0.2, 0.6], [0.2, 0.3], [0.6, 0.55]], r * 0.08, 'rgba(255,90,20,0.5)');
      crack([[-0.2, 0.6], [0.2, 0.3], [0.6, 0.55]], r * 0.035, 'rgba(255,200,90,0.9)');
      crack([[0.3, -0.7], [0.5, -0.4], [0.75, -0.55]], r * 0.07, 'rgba(255,90,20,0.5)');
    } else if (planet.name === 'Verdant') {
      // Green continents on the blue ocean, then white cloud swirls above them.
      ctx.fillStyle = 'rgba(46,174,95,0.85)';
      ctx.beginPath();
      ctx.ellipse(c.x - 0.35 * r, c.y - 0.1 * r, 0.3 * r, 0.2 * r, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(c.x + 0.4 * r, c.y + 0.3 * r, 0.24 * r, 0.15 * r, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(c.x + 0.1 * r, c.y - 0.55 * r, 0.2 * r, 0.12 * r, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(76,200,120,0.7)';
      ctx.beginPath();
      ctx.ellipse(c.x - 0.1 * r, c.y + 0.55 * r, 0.18 * r, 0.1 * r, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineCap = 'round';
      const cloud = (cx, cy, rr, a0, a1) => {
        ctx.lineWidth = Math.max(1.5, r * 0.07);
        ctx.beginPath();
        ctx.arc(c.x + cx * r, c.y + cy * r, rr * r, a0, a1);
        ctx.stroke();
      };
      cloud(-0.3, -0.25, 0.28, 0.3, 2.4);
      cloud(0.35, 0.15, 0.22, 3.6, 5.6);
      cloud(0.0, 0.5, 0.18, 0.6, 2.8);
      cloud(-0.55, 0.4, 0.14, 1.0, 3.4);
    }
    else if (planet.name === 'Aurelia') {
      // Dune arcs in darker gold.
      ctx.strokeStyle = 'rgba(120,70,10,0.45)';
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i += 1) {
        ctx.lineWidth = Math.max(1.5, r * 0.06);
        ctx.beginPath();
        ctx.arc(c.x, c.y + (0.55 - i * 0.28) * r, (0.55 + i * 0.12) * r, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
    } else if (planet.name === 'Glaciem') {
      // Ice-canyon cracks in bright blue-white.
      ctx.strokeStyle = 'rgba(220,242,255,0.7)';
      ctx.lineCap = 'round';
      const iceCrack = (pts, width) => {
        ctx.lineWidth = Math.max(1, width);
        ctx.beginPath();
        ctx.moveTo(c.x + pts[0][0] * r, c.y + pts[0][1] * r);
        for (let i = 1; i < pts.length; i += 1) ctx.lineTo(c.x + pts[i][0] * r, c.y + pts[i][1] * r);
        ctx.stroke();
      };
      iceCrack([[-0.6, -0.5], [-0.2, -0.1], [0.3, -0.35]], r * 0.05);
      iceCrack([[0.1, 0.6], [0.4, 0.2], [0.7, 0.45]], r * 0.045);
      iceCrack([[-0.4, 0.3], [-0.1, 0.55], [0.2, 0.4]], r * 0.04);
    }
    else if (planet.name === 'Umbra') {
      // A pale storm swirl and a bright cloud patch on the giant.
      ctx.strokeStyle = 'rgba(230,215,255,0.5)';
      ctx.lineWidth = Math.max(1.5, r * 0.06);
      ctx.beginPath();
      ctx.arc(c.x + 0.25 * r, c.y - 0.15 * r, 0.22 * r, 0.2, 4.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(c.x + 0.25 * r, c.y - 0.15 * r, 0.12 * r, 0.8, 5.2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(240,228,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(c.x - 0.4 * r, c.y + 0.35 * r, 0.16 * r, 0.08 * r, 0.4, 0, Math.PI * 2);
      ctx.fill();
      // A second storm swirl low on the disc, and a pale storm band across it,
      // so the giant reads as weather, not a flat purple ball.
      ctx.strokeStyle = 'rgba(200,170,255,0.45)';
      ctx.lineWidth = Math.max(1.5, r * 0.05);
      ctx.beginPath();
      ctx.arc(c.x - 0.3 * r, c.y + 0.25 * r, 0.16 * r, 0.5, 4.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(c.x - 0.3 * r, c.y + 0.25 * r, 0.08 * r, 1.2, 5.4);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(230,215,255,0.35)';
      ctx.lineWidth = Math.max(1, r * 0.04);
      ctx.beginPath();
      ctx.arc(c.x, c.y - 0.55 * r, 0.85 * r, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    // Terminator shading: bright toward the sun, dark away.
    const shade = ctx.createRadialGradient(
      c.x + lx * r * 0.9, c.y + ly * r * 0.9, r * 0.1,
      c.x, c.y, r * 1.35,
    );
    shade.addColorStop(0, 'rgba(255,255,255,0.30)');
    shade.addColorStop(0.45, 'rgba(255,255,255,0.02)');
    shade.addColorStop(1, 'rgba(0,0,10,0.55)');
    ctx.fillStyle = shade;
    ctx.fillRect(c.x - r, c.y - r, r * 2, r * 2);
    ctx.restore();
    // Umbra's ring.
    if (planet.name === 'Umbra') {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(-0.42);
      ctx.strokeStyle = 'rgba(216,200,245,0.75)';
      ctx.lineWidth = Math.max(1, r * 0.09);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.9, r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(216,200,245,0.3)';
      ctx.lineWidth = Math.max(1, r * 0.04);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 2.15, r * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Charted marker: a green ring only. The name and the SURVEYED line are
    // drawn with the other planet labels, below the disc.
    if (planet.charted) {
      ctx.strokeStyle = '#7dff9a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r + 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function add(a, b) {
    return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
  }

  function drawShip(state, basis) {
    const ship = state.ship;
    const fwd = basis.fwd;
    const right = basis.right;
    const up = basis.up;
    const local = (v) => add(ship.pos, {
      x: right.x * v.x + up.x * v.y + fwd.x * v.z,
      y: right.y * v.x + up.y * v.y + fwd.y * v.z,
      z: right.z * v.x + up.z * v.y + fwd.z * v.z,
    });
    const P = {};
    for (const [k, v] of Object.entries(SHIP_VERTS)) P[k] = project(local(v), basis);
    if (!P.nose || !P.tail) return;
    const poly = (pts, fill) => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,14,30,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    };
    // Rear faces first, nose last: the camera sits behind the ship.
    // White hull with an orange spine, so the Lumen pops against dark space
    // instead of blending into grey planets and black sky.
    poly([P.leftTip, P.leftRoot, P.tail], '#8a94a8');
    poly([P.rightTip, P.tail, P.rightRoot], '#97a2b6');
    poly([P.leftTip, P.tail, P.nose], '#d7dee9');
    poly([P.tail, P.rightTip, P.nose], '#c3cedd');
    poly([P.nose, P.cockpit, P.leftTip], '#f8fafc');
    poly([P.nose, P.rightTip, P.cockpit], '#eef2f7');
    poly([P.cockpit, P.tail, P.nose], '#ff7a2f');
    // Canopy.
    circle(P.cockpit, Math.min(11, Math.max(2, 1.4 * P.cockpit.s)), '#7df9ff');
    // Wing tip lights.
    circle(P.leftTip, Math.min(4, Math.max(1.5, 1.1 * P.leftTip.s)), '#ff5a3c');
    circle(P.rightTip, Math.min(4, Math.max(1.5, 1.1 * P.rightTip.s)), '#7dff9a');
    // Engine glow.
    const flame = ship.thrusting ? 1 : 0.35;
    for (const e of [P.leftEngine, P.rightEngine]) {
      const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, 16 * flame + 6);
      g.addColorStop(0, 'rgba(255,190,90,0.95)');
      g.addColorStop(0.4, 'rgba(255,120,40,0.55)');
      g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 16 * flame + 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Long flame trail: an elongated flame triangle behind each engine, plus a
    // dotted trajectory fading behind the tail, so the ship always shows where
    // it came from and which way it is flying.
    {
      const dx = P.tail.x - P.nose.x;
      const dy = P.tail.y - P.nose.y;
      const dl = Math.hypot(dx, dy) || 1;
      const ux = dx / dl;
      const uy = dy / dl;
      const px = -uy;
      const py = ux;
      const flameLen = ship.thrusting ? 46 : 16;
      for (const e of [P.leftEngine, P.rightEngine]) {
        ctx.fillStyle = 'rgba(255,140,50,0.85)';
        ctx.beginPath();
        ctx.moveTo(e.x + px * 5, e.y + py * 5);
        ctx.lineTo(e.x - px * 5, e.y - py * 5);
        ctx.lineTo(e.x + ux * flameLen, e.y + uy * flameLen);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,220,120,0.95)';
        ctx.beginPath();
        ctx.moveTo(e.x + px * 2.5, e.y + py * 2.5);
        ctx.lineTo(e.x - px * 2.5, e.y - py * 2.5);
        ctx.lineTo(e.x + ux * flameLen * 0.6, e.y + uy * flameLen * 0.6);
        ctx.closePath();
        ctx.fill();
      }
      for (let i = 0; i < 6; i += 1) {
        const t = flameLen + 12 + i * 15;
        const a = 0.5 * (1 - i / 6);
        ctx.globalAlpha = a;
        circle({ x: P.tail.x + ux * t, y: P.tail.y + uy * t }, Math.max(1, 3 - i * 0.35), '#ffd9a0');
      }
      ctx.globalAlpha = 1;
    }
  }

  function draw(state, screen, best) {
    const basis = state.__basis;
    ctx.save();
    // Deep space background: indigo-violet, so the frame never reads as flat black.
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0b0619');
    bg.addColorStop(0.5, '#150f30');
    bg.addColorStop(1, '#1e1238');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    if (state.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }

    // Nebula blobs first (far), then stars.
    for (const n of nebulae) {
      const p = project(n.pos, basis);
      if (!p) continue;
      const r = n.radius * p.s;
      if (r < 4) continue;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, `rgba(${n.color},${n.alpha ?? 0.28})`);
      g.addColorStop(1, `rgba(${n.color},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const star of stars) {
      const p = project(star.pos, basis);
      if (!p) continue;
      const tw = 0.75 + 0.25 * Math.sin(state.time * 2 + star.twinkle);
      ctx.globalAlpha = tw;
      circle(p, star.size, star.warm ? '#ffe9c4' : '#dfe9ff');
    }
    // Milky-way band: brighter now, so it textures the sky without shouting.
    for (const star of bandStars) {
      const p = project(star.pos, basis);
      if (!p) continue;
      const tw = 0.7 + 0.3 * Math.sin(state.time * 2 + star.twinkle);
      ctx.globalAlpha = tw * 0.95;
      circle(p, star.size, star.warm ? '#ffe9c4' : '#c9d8f2');
    }
    // Bright stars get a bigger halo so they read as near and brilliant.
    for (const star of brightStars) {
      const p = project(star.pos, basis);
      if (!p) continue;
      const tw = 0.8 + 0.2 * Math.sin(state.time * 2 + star.twinkle);
      ctx.globalAlpha = tw * 0.4;
      circle(p, star.size * 4, star.warm ? '#ffe9c4' : '#dfe9ff');
      ctx.globalAlpha = tw;
      circle(p, star.size, '#ffffff');
    }
    // The hero star: one fixed landmark, big glow plus a four-point sparkle.
    {
      const p = project(heroStar.pos, basis);
      if (p) {
        const tw = 0.85 + 0.15 * Math.sin(state.time * 1.5);
        const hg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 90);
        hg.addColorStop(0, `rgba(255,240,200,${0.5 * tw})`);
        hg.addColorStop(0.35, `rgba(190,200,255,${0.18 * tw})`);
        hg.addColorStop(1, 'rgba(190,200,255,0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 90, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${0.75 * tw})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x - 26, p.y);
        ctx.lineTo(p.x + 26, p.y);
        ctx.moveTo(p.x, p.y - 26);
        ctx.lineTo(p.x, p.y + 26);
        ctx.stroke();
        circle(p, 4, '#ffffff');
      }
    }
    ctx.globalAlpha = 1;

    // Collect everything drawable with a depth, paint far to near.
    const sunPos = { x: 0, y: 0, z: 0 };
    const items = [];
    const sunP = project(sunPos, basis);
    if (sunP) items.push({ z: sunP.z, kind: 'sun', p: sunP });
    for (const planet of state.planets) {
      const p = project(planet.pos, basis);
      if (p) items.push({ z: p.z, kind: 'planet', planet, p });
    }
    const stationP = project(state.station.pos, basis);
    if (stationP) items.push({ z: stationP.z, kind: 'station', p: stationP });
    for (const rock of state.asteroids) {
      const p = project(rock.pos, basis);
      if (p) items.push({ z: p.z, kind: 'rock', rock, p });
    }
    for (const node of state.crystalNodes) {
      if (!node.active) continue;
      const p = project(node.pos, basis);
      if (p) items.push({ z: p.z, kind: 'crystal', node, p });
    }
    for (const cell of state.fuelCells) {
      if (!cell.active) continue;
      const p = project(cell.pos, basis);
      if (p) items.push({ z: p.z, kind: 'cell', cell, p });
    }
    for (const drone of state.drones) {
      const p = project(drone.pos, basis);
      if (p) items.push({ z: p.z, kind: 'drone', drone, p });
    }
    for (const part of state.particles) {
      const p = project(part.pos, basis);
      if (p) items.push({ z: p.z, kind: 'particle', part, p });
    }
    items.sort((a, b) => b.z - a.z);

    for (const item of items) {
      if (item.kind === 'sun') {
        const r = SUN.radius * item.p.s;
        const g = ctx.createRadialGradient(item.p.x, item.p.y, r * 0.2, item.p.x, item.p.y, r * 3.2);
        g.addColorStop(0, 'rgba(255,200,90,0.55)');
        g.addColorStop(0.35, 'rgba(255,150,60,0.20)');
        g.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(item.p.x, item.p.y, r * 3.2, 0, Math.PI * 2);
        ctx.fill();
        circle(item.p, Math.max(2, r), SUN.core);
        ctx.fillStyle = SUN.color;
        ctx.globalAlpha = 0.85;
        circle(item.p, Math.max(2, r * 0.92), SUN.color);
        ctx.globalAlpha = 1;
      } else if (item.kind === 'planet') {
        drawPlanet(item.planet, basis, state.time, sunPos);
      } else if (item.kind === 'station') {
        const r = 26 * item.p.s;
        circle(item.p, Math.max(2, r), '#c8d2e0');
        ctx.strokeStyle = '#8b98ad';
        ctx.lineWidth = Math.max(1, r * 0.14);
        ctx.beginPath();
        ctx.moveTo(item.p.x - r * 2.4, item.p.y);
        ctx.lineTo(item.p.x + r * 2.4, item.p.y);
        ctx.stroke();
        ctx.fillStyle = '#3f6fb5';
        ctx.fillRect(item.p.x - r * 2.4, item.p.y - r * 0.28, r * 1.1, r * 0.56);
        ctx.fillRect(item.p.x + r * 1.3, item.p.y - r * 0.28, r * 1.1, r * 0.56);
        label(item.p, 'HAVEN STATION', r + 16, '#ffd76a');
      } else if (item.kind === 'rock') {
        const r = Math.min(320, item.rock.radius * item.p.s);
        if (r < 1) continue;
        circle(item.p, r, `rgba(${Math.floor(120 * item.rock.shade)},${Math.floor(105 * item.rock.shade)},${Math.floor(95 * item.rock.shade)},1)`);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        for (const c of item.rock.craters) {
          const ca = Math.cos(item.rock.spin + c.dx * 6) * c.dx;
          const cb = Math.sin(item.rock.spin + c.dy * 6) * c.dy;
          circle({ x: item.p.x + ca * r, y: item.p.y + cb * r }, Math.max(0.6, c.r * r), 'rgba(0,0,0,0.35)');
        }
      } else if (item.kind === 'crystal') {
        const pulse = 1 + 0.25 * Math.sin(state.time * 3 + item.node.phase);
        const r = Math.min(34, item.node.size * item.p.s * pulse);
        if (r < 0.8) continue;
        const g = ctx.createRadialGradient(item.p.x, item.p.y, 0, item.p.x, item.p.y, r * 3);
        g.addColorStop(0, 'rgba(125,249,255,0.65)');
        g.addColorStop(1, 'rgba(125,249,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(item.p.x, item.p.y, r * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.translate(item.p.x, item.p.y);
        ctx.rotate(state.time * 0.8 + item.node.phase);
        ctx.fillStyle = '#b8fbff';
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.5);
        ctx.lineTo(r, 0);
        ctx.lineTo(0, r * 1.5);
        ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.7);
        ctx.lineTo(r * 0.4, 0);
        ctx.lineTo(0, r * 0.7);
        ctx.lineTo(-r * 0.4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (item.kind === 'cell') {
        const r = Math.min(20, 12 * item.p.s);
        if (r < 0.8) continue;
        ctx.save();
        ctx.translate(item.p.x, item.p.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#7dff9a';
        ctx.fillRect(-r * 0.5, -r * 0.5, r, r);
        ctx.fillStyle = '#0b3d1e';
        ctx.font = `bold ${Math.max(6, r)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('F', 0, 1);
        ctx.restore();
      } else if (item.kind === 'drone') {
        const r = Math.min(30, 15 * item.p.s);
        if (r < 1) continue;
        const shipP = project(state.ship.pos, basis);
        let ang = 0;
        if (shipP) ang = Math.atan2(shipP.y - item.p.y, shipP.x - item.p.x);
        ctx.save();
        ctx.translate(item.p.x, item.p.y);
        ctx.rotate(ang);
        ctx.fillStyle = '#ff5a3c';
        ctx.beginPath();
        ctx.moveTo(r * 1.6, 0);
        ctx.lineTo(-r, -r * 0.9);
        ctx.lineTo(-r * 0.4, 0);
        ctx.lineTo(-r, r * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        circle(item.p, Math.max(1, r * 0.25), '#ffd7cf');
      } else if (item.kind === 'particle') {
        // Particles the camera is about to fly through would explode in size:
        // skip the closest ones and cap the rest.
        if (item.p.z < 6) continue;
        const ageK = 1 - item.part.age / item.part.life;
        ctx.globalAlpha = Math.max(0, ageK);
        circle(item.p, Math.min(5, Math.max(0.6, item.part.size * item.p.s)), item.part.color);
        ctx.globalAlpha = 1;
      }
    }

    // Planet name labels for anything near enough to read: the white uppercase
    // name above the disc, and a subtitle below it — SURVEYED with the resource
    // once charted, otherwise the resource and the distance. A second world in
    // frame now reads as a place worth reaching, not an anonymous dot.
    ctx.textAlign = 'center';
    for (const planet of state.planets) {
      const d = Math.hypot(
        planet.pos.x - state.ship.pos.x,
        planet.pos.y - state.ship.pos.y,
        planet.pos.z - state.ship.pos.z,
      );
      if (d > 2600) continue;
      const p = project(planet.pos, basis);
      if (!p) continue;
      const r = planet.size * p.s;
      // On the title screen the menu text sits over the top of the planet, so the
      // name-above label would crowd it; the subtitle below the disc stays.
      if (screen !== SCREEN_TITLE) label(p, planet.name.toUpperCase(), -(r + 34), '#ffffff', 14);
      const sub = planet.charted
        ? `✓ SURVEYED · ${planet.resource}`
        : `${planet.resource} · ${Math.round(d)}u`;
      label(p, sub, r + 30, planet.charted ? '#7dff9a' : '#dfe9ff', 11);
    }

    // The ship, always last: it is the closest thing to the camera.
    drawShip(state, basis);

    // Speed lines when really moving.
    const speed = Math.hypot(state.ship.vel.x, state.ship.vel.y, state.ship.vel.z);
    if (speed > 260 && screen === SCREEN_PLAY) {
      const k = Math.min(1, (speed - 260) / 170);
      ctx.strokeStyle = `rgba(220,235,255,${0.28 * k})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < 14; i += 1) {
        const a = (i / 14) * Math.PI * 2 + state.time * 0.4;
        const r0 = 260 + ((i * 53) % 120);
        const r1 = r0 + 26 + k * 40;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.62);
        ctx.lineTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1 * 0.62);
        ctx.stroke();
      }
    }

    // Crosshair and scan ring.
    if (screen === SCREEN_PLAY) {
      ctx.strokeStyle = 'rgba(223,233,255,0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2 - 40, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(W / 2 - 16, H / 2 - 40);
      ctx.lineTo(W / 2 - 6, H / 2 - 40);
      ctx.moveTo(W / 2 + 6, H / 2 - 40);
      ctx.lineTo(W / 2 + 16, H / 2 - 40);
      ctx.moveTo(W / 2, H / 2 - 56);
      ctx.lineTo(W / 2, H / 2 - 46);
      ctx.moveTo(W / 2, H / 2 - 34);
      ctx.lineTo(W / 2, H / 2 - 24);
      ctx.stroke();
      if (state.scan) {
        const prog = state.scan.progress;
        ctx.strokeStyle = '#8fd8ff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(W / 2, H / 2 - 40, 22, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#8fd8ff';
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`SCANNING ${state.scan.planet.name.toUpperCase()} ${Math.round(prog * 100)}%`, W / 2, H / 2 - 84);
      }
    }

    ctx.restore();
  }

  function label(p, text, offsetY, color, size) {
    const fs = size || 12;
    ctx.font = `bold ${fs}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(2,4,12,0.65)';
    const w = ctx.measureText(text).width + 10;
    ctx.fillRect(p.x - w / 2, p.y + offsetY - fs + 1, w, fs + 5);
    ctx.fillStyle = color;
    ctx.fillText(text, p.x, p.y + offsetY + 2);
  }

  function hexA(hex, alpha) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  /** Top-down radar: sun, orbits, planets, station, crystals, drones, ship. */
  function drawRadar(radar, state) {
    const rctx = radar.getContext('2d');
    const S = radar.width;
    const cx = S / 2;
    const cy = S / 2;
    const scale = (S / 2 - 8) / 3600;
    rctx.clearRect(0, 0, S, S);
    rctx.fillStyle = 'rgb(4,8,20)';
    rctx.fillRect(0, 0, S, S);
    rctx.strokeStyle = 'rgba(120,140,180,0.35)';
    rctx.lineWidth = 1;
    for (const planet of state.planets) {
      rctx.beginPath();
      rctx.arc(cx, cy, planet.orbit * scale, 0, Math.PI * 2);
      rctx.stroke();
    }
    const dot = (x, z, r, color) => {
      rctx.fillStyle = color;
      rctx.beginPath();
      rctx.arc(cx + x * scale, cy + z * scale, r, 0, Math.PI * 2);
      rctx.fill();
    };
    dot(0, 0, 5, '#ffb347');
    dot(state.station.pos.x, state.station.pos.z, 3, '#ffd76a');
    for (const node of state.crystalNodes) {
      if (node.active) dot(node.pos.x, node.pos.z, 1.2, 'rgba(125,249,255,0.7)');
    }
    for (const drone of state.drones) dot(drone.pos.x, drone.pos.z, 2.2, '#ff5a3c');
    for (const planet of state.planets) {
      dot(planet.pos.x, planet.pos.z, 4, planet.charted ? '#7dff9a' : '#dfe9ff');
      if (planet.charted) {
        rctx.strokeStyle = '#7dff9a';
        rctx.beginPath();
        rctx.arc(cx + planet.pos.x * scale, cy + planet.pos.z * scale, 6.5, 0, Math.PI * 2);
        rctx.stroke();
      }
    }
    // Ship: white triangle pointing along its yaw.
    const sx = cx + state.ship.pos.x * scale;
    const sy = cy + state.ship.pos.z * scale;
    rctx.save();
    rctx.translate(sx, sy);
    rctx.rotate(Math.atan2(Math.sin(state.ship.yaw), -Math.cos(state.ship.yaw)) + Math.PI / 2);
    rctx.fillStyle = '#ffffff';
    rctx.beginPath();
    rctx.moveTo(0, -6);
    rctx.lineTo(4.5, 5);
    rctx.lineTo(-4.5, 5);
    rctx.closePath();
    rctx.fill();
    rctx.restore();
    rctx.strokeStyle = 'rgba(120,140,180,0.5)';
    rctx.strokeRect(0.5, 0.5, S - 1, S - 1);
  }

  return { draw, drawRadar };
}
