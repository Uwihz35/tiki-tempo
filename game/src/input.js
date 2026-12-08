// Keyboard and mouse input. Held keys steer; one-shot presses (pass, shoot,
// sprint is held, start, pause) are queued as flags and taken once by the
// loop, so a press between two frames is never lost or counted twice.
// Mouse position is kept in logical field coordinates for aimed shots.

export const ACTION_PASS = 1;
export const ACTION_SHOOT = 2;
export const ACTION_CONFIRM = 4;
export const ACTION_PAUSE = 8;
export const ACTION_SWITCH = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const PASS = new Set(['Space', 'KeyX', 'KeyJ']);
const SHOOT = new Set(['KeyK', 'KeyZ']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SWITCH = new Set(['Tab', 'KeyC']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(canvas, toLogical) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let sprint = false;
  let actions = 0;
  let mouse = { x: 640, y: 360 };
  let mouseDown = false;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else if (PASS.has(event.code)) { if (!event.repeat) actions |= ACTION_PASS; }
    else if (SHOOT.has(event.code)) { if (!event.repeat) actions |= ACTION_SHOOT; }
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (SWITCH.has(event.code)) { if (!event.repeat) actions |= ACTION_SWITCH; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (SPRINT.has(event.code)) sprint = false;
  });
  window.addEventListener('blur', () => {
    up = down = left = right = sprint = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    mouse = toLogical(event.clientX, event.clientY);
  });
  canvas.addEventListener('pointerdown', (event) => {
    mouse = toLogical(event.clientX, event.clientY);
    mouseDown = true;
    // A click shoots during play and starts (or restarts) on a panel screen.
    actions |= ACTION_SHOOT | ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => { mouseDown = false; });

  return {
    move() {
      return {
        x: (right ? 1 : 0) - (left ? 1 : 0),
        y: (down ? 1 : 0) - (up ? 1 : 0),
      };
    },
    get sprint() { return sprint; },
    get mouse() { return mouse; },
    get mouseDown() { return mouseDown; },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
