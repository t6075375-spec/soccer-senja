// Keyboard and pointer input. Held keys give a steering direction; one-shot presses
// (start, shoot, pause, restart, pass) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice. Shift is sprint.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SHOOT = 4;
export const ACTION_RESTART = 8;
export const ACTION_PASS = 16;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Enter']);
const SHOOT = new Set(['Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const PASS = new Set(['KeyX']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(target) {
  const held = { left: false, right: false, up: false, down: false, sprint: false };
  let actions = 0;
  // Charged shot: holding Space builds power (up to 0.8 s); releasing shoots.
  // A quick tap still shoots at base power, so nothing about the old tap
  // behaviour is lost.
  let shootHeld = false;
  let shootHeldAt = 0;
  let lastShootPower = 820;
  const CHARGE_MS = 800;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (SPRINT.has(event.code)) held.sprint = true;
    else if (SHOOT.has(event.code)) {
      if (!event.repeat) { shootHeld = true; shootHeldAt = performance.now(); }
    }
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (RESTART.has(event.code)) { if (!event.repeat) actions |= ACTION_RESTART; }
    else if (PASS.has(event.code)) { if (!event.repeat) actions |= ACTION_PASS; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (SPRINT.has(event.code)) held.sprint = false;
    else if (SHOOT.has(event.code)) {
      if (shootHeld) {
        shootHeld = false;
        const charge = Math.min(1, (performance.now() - shootHeldAt) / CHARGE_MS);
        lastShootPower = 620 + 380 * charge;
        actions |= ACTION_SHOOT;
      }
    }
  });
  window.addEventListener('blur', () => {
    held.left = false; held.right = false; held.up = false; held.down = false; held.sprint = false;
  });
  // Clicking the pitch shoots (and starts the game from a panel).
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    actions |= ACTION_CONFIRM;
    if (x > 0.05 && x < 0.95 && y > 0.15) { lastShootPower = 700; actions |= ACTION_SHOOT; }
  });

  return {
    direction() {
      return {
        dx: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        dy: (held.down ? 1 : 0) - (held.up ? 1 : 0),
      };
    },
    sprint() { return held.sprint; },
    /** 0..1 while Space is held to charge a shot, 0 otherwise. */
    charge() {
      if (!shootHeld) return 0;
      return Math.min(1, (performance.now() - shootHeldAt) / CHARGE_MS);
    },
    /** Power of the most recent shot, for the world step to use. */
    shootPower() { return lastShootPower; },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
