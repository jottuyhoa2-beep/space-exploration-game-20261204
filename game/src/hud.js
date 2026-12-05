// The HUD: resource bars, the mission clock, the discovery log, the target readout
// and the radar. Plain DOM, updated only when a value changes, so the text stays
// crisp in a screenshot.
import { MISSION, PLANETS } from './config.js';
import { formatTime } from './random.js';

export function createHud(renderer) {
  const el = (id) => document.getElementById(id);
  const fuelBar = el('fuelBar');
  const fuelText = el('fuelText');
  const hullBar = el('hullBar');
  const hullText = el('hullText');
  const crystalText = el('crystalText');
  const chartText = el('chartText');
  const clockText = el('clockText');
  const missionClock = el('missionClock');
  const surveyDots = el('surveyDots');
  const speedText = el('speedText');
  const targetText = el('targetText');
  const promptText = el('promptText');
  const logList = el('logList');
  const radar = el('radar');
  const sampleText = el('sampleText');

  const seen = {};
  function set(node, key, value) {
    if (seen[key] !== value) {
      seen[key] = value;
      node.textContent = value;
    }
  }
  function setBar(node, key, pct) {
    const v = Math.round(pct);
    if (seen[key] !== v) {
      seen[key] = v;
      node.style.width = `${v}%`;
    }
  }

  function planetLine(planet, shipPos) {
    const d = Math.hypot(
      planet.pos.x - shipPos.x,
      planet.pos.y - shipPos.y,
      planet.pos.z - shipPos.z,
    );
    return `${planet.name} ${Math.round(d)}u`;
  }

  function update(state, nearest, screen) {
    const ship = state.ship;
    setBar(fuelBar, 'fuelBar', (state.fuel / MISSION.fuelMax) * 100);
    set(fuelText, 'fuel', `FUEL ${Math.round(state.fuel)}%`);
    fuelBar.className = state.fuel < 25 ? 'bar low' : 'bar';
    setBar(hullBar, 'hullBar', (state.hull / MISSION.hullMax) * 100);
    set(hullText, 'hull', `HULL ${Math.round(state.hull)}%`);
    hullBar.className = state.hull < 50 ? 'bar low' : 'bar';
    set(crystalText, 'crystals', `◆ ${state.crystals} / ${MISSION.crystalsToCollect} crystals`);
    const charted = state.charted.filter(Boolean).length;
    set(chartText, 'chart', `◎ ${charted} / ${MISSION.planetsToChart} planets charted`);
    set(clockText, 'clock', `T-${formatTime(state.timeLeft)}`);
    set(missionClock, 'missionClock', `T-${formatTime(state.timeLeft)}`);
    // Survey progress as five dots: green filled once charted, hollow before.
    const dots = PLANETS.map((p, i) => `<span class="dot${state.charted[i] ? ' on' : ''}">●</span>`).join('');
    if (seen.dots !== dots) {
      seen.dots = dots;
      surveyDots.innerHTML = dots;
    }
    const speed = Math.hypot(ship.vel.x, ship.vel.y, ship.vel.z);
    set(speedText, 'speed', `${Math.round(speed * 0.9)} u/s`);
    const sampleCount = Object.values(state.samples).reduce((a, b) => a + b, 0);
    set(sampleText, 'samples', sampleCount > 0 ? `Samples: ${Object.entries(state.samples).map(([k, v]) => `${k} ×${v}`).join(' · ')}` : 'Samples: none yet');

    if (nearest) {
      set(targetText, 'target', `TARGET ${planetLine(nearest, ship.pos)}`);
      const d = Math.hypot(
        nearest.pos.x - ship.pos.x,
        nearest.pos.y - ship.pos.y,
        nearest.pos.z - ship.pos.z,
      );
      if (state.scan) set(promptText, 'prompt', `Scanning ${nearest.name}… hold steady`);
      else if (d < nearest.size + 280 && speed < 330) set(promptText, 'prompt', `Hold SPACE to scan ${nearest.name}`);
      else if (d < nearest.size + 280) set(promptText, 'prompt', `Too fast to scan ${nearest.name} — brake first`);
      else set(promptText, 'prompt', `Fly to ${nearest.name} to chart it`);
    } else {
      set(targetText, 'target', 'TARGET — all planets charted');
      set(promptText, 'prompt', 'Gather the remaining crystals');
    }

    // Discovery log: newest first, five visible. Each line starts with the
    // planet name and one vivid sentence, and carries its kind as a class so
    // pickups read yellow and warnings orange-red.
    const items = state.log.slice(0, 5);
    const key = items.map((e) => `${e.t.toFixed(1)}${e.text}`).join('|');
    if (seen.log !== key) {
      seen.log = key;
      logList.innerHTML = '';
      for (const entry of items) {
        const li = document.createElement('li');
        li.textContent = `T+${formatTime(entry.t)} — ${entry.text}`;
        if (entry.kind) li.className = `log-${entry.kind}`;
        logList.appendChild(li);
      }
    }

    if (screen !== 'title') renderer.drawRadar(radar, state);
  }

  return { update };
}
