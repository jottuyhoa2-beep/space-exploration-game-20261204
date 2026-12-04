// Keyboard input: held keys as a steering vector, plus edge-triggered actions.
import { KEYS } from './config.js';

export const ACTION_NONE = 0;
export const ACTION_CONFIRM = 1 << 0;
export const ACTION_PAUSE = 1 << 1;
export const ACTION_RESTART = 1 << 2;
export const ACTION_MUTE = 1 << 3;

export function createInput() {
  const held = new Set();
  let actions = ACTION_NONE;

  function isDown(list) {
    return list.some((code) => held.has(code));
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.code);
    if (KEYS.confirm.includes(event.code)) actions |= ACTION_CONFIRM;
    if (KEYS.pause.includes(event.code)) actions |= ACTION_PAUSE;
    if (KEYS.restart.includes(event.code)) actions |= ACTION_RESTART;
    if (KEYS.mute.includes(event.code)) actions |= ACTION_MUTE;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  return {
    /** Steering for this frame: -1, 0 or 1 per axis, plus scan held. */
    direction() {
      return {
        thrust: isDown(KEYS.thrust) ? 1 : 0,
        brake: isDown(KEYS.brake) ? 1 : 0,
        yaw: (isDown(KEYS.yawLeft) ? -1 : 0) + (isDown(KEYS.yawRight) ? 1 : 0),
        pitch: (isDown(KEYS.pitchUp) ? 1 : 0) + (isDown(KEYS.pitchDown) ? -1 : 0),
        scan: isDown(KEYS.scan) ? 1 : 0,
      };
    },
    takeActions() {
      const taken = actions;
      actions = ACTION_NONE;
      return taken;
    },
  };
}
