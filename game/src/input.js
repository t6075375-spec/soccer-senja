// Keyboard and pointer input. Held keys give a steering direction; one-shot presses
// (start, shoot, pause, restart, pass) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice. Shift is sprint.
//
// Mouse is a first-class way to play, not a tap-to-shoot shortcut: pressing the
// pointer starts a charge (like holding Space) and moving it aims; releasing shoots
// with the charged power. That is what makes the free-kick and penalty modes
// playable with a mouse at all — the old code shot at a fixed power of 700 on
// pointerdown, which the free-kick maths turned into 0.21 power, so every mouse
// free kick died in the wall, and the click point was never used to aim.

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

// Logical playfield size (see config.js FIELD): the canvas is scaled to fit
// the window with letterboxing, so a pointer position has to be un-scaled
// back into logical coordinates before it can be used to aim.
const FIELD_W = 1280;
const FIELD_H = 720;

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
  // Pointer state: where the pointer is in logical coordinates, whether it is
  // held down (charging a shot), and whether the most recent shot came from
  // the mouse (so the game can aim that shot at the click point).
  let pointer = { x: FIELD_W / 2, y: FIELD_H / 2, held: false, heldAt: 0, activeAt: 0, seen: false };
  let mouseShotPending = false;

  function toLogical(event) {
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const scale = Math.min(rect.width / FIELD_W, rect.height / FIELD_H);
    const offX = (rect.width - FIELD_W * scale) / 2;
    const offY = (rect.height - FIELD_H * scale) / 2;
    return {
      x: (event.clientX - rect.left - offX) / scale,
      y: (event.clientY - rect.top - offY) / scale,
    };
  }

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
    pointer.held = false;
  });
  // Pointer down starts a charge and records the aim; pointer up releases the
  // shot with the charged power. A tap on a panel still confirms it (the
  // ACTION_CONFIRM below), but it no longer also fires a weak shot.
  target.addEventListener('pointerdown', (event) => {
    const pos = toLogical(event);
    if (pos) {
      pointer.x = pos.x;
      pointer.y = pos.y;
      pointer.seen = true;
      pointer.activeAt = performance.now();
    }
    pointer.held = true;
    pointer.heldAt = performance.now();
    actions |= ACTION_CONFIRM;
    event.preventDefault();
  });
  target.addEventListener('pointermove', (event) => {
    const pos = toLogical(event);
    if (pos) {
      pointer.x = pos.x;
      pointer.y = pos.y;
      pointer.seen = true;
      pointer.activeAt = performance.now();
    }
  });
  function pointerRelease(event) {
    if (!pointer.held) return;
    pointer.held = false;
    const pos = event ? toLogical(event) : null;
    if (pos) {
      pointer.x = pos.x;
      pointer.y = pos.y;
      pointer.activeAt = performance.now();
    }
    const charge = Math.min(1, (performance.now() - pointer.heldAt) / CHARGE_MS);
    lastShootPower = 620 + 380 * charge;
    mouseShotPending = true;
    actions |= ACTION_SHOOT;
  }
  target.addEventListener('pointerup', pointerRelease);
  target.addEventListener('pointercancel', () => { pointer.held = false; });

  return {
    direction() {
      return {
        dx: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        dy: (held.down ? 1 : 0) - (held.up ? 1 : 0),
      };
    },
    sprint() { return held.sprint; },
    /** 0..1 while Space or the pointer is held to charge a shot, 0 otherwise. */
    charge() {
      if (shootHeld) return Math.min(1, (performance.now() - shootHeldAt) / CHARGE_MS);
      if (pointer.held) return Math.min(1, (performance.now() - pointer.heldAt) / CHARGE_MS);
      return 0;
    },
    /** Power of the most recent shot, for the world step to use. */
    shootPower() { return lastShootPower; },
    /** Logical pointer position, or null if the mouse has never been used. */
    aimPoint() { return pointer.seen ? { x: pointer.x, y: pointer.y } : null; },
    /** True if the pointer moved or was held in the last 2 seconds. */
    mouseAimFresh() { return pointer.seen && performance.now() - pointer.activeAt < 2000; },
    /** True once if the most recent shot was released from the pointer. */
    mouseShot() {
      const was = mouseShotPending;
      mouseShotPending = false;
      return was;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
