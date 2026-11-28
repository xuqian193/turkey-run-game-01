// Gobble & Go — keyboard + mouse input.
// One clear job: turn raw key / pointer events into game intents, with the
// two forgiveness timers good jumps need: a jump pressed just before landing
// still fires (buffer), and a jump pressed just after leaving the ground
// still fires (coyote, tracked in physics.js).

export function createInput() {
  return {
    jumpHeld: false,
    jumpPressed: false, // consumed by the update step each frame
    jumpBuffer: 0, // seconds left on the buffered jump press
    slideHeld: false,
    slidePressed: false,
    hidePressed: false,
    pausePressed: false,
    restartPressed: false,
    confirmPressed: false, // Enter / Space / click to start or restart
    mutePressed: false,
    pointerX: 0,
    pointerY: 0,
    pointerPressed: false, // a click this frame (canvas coordinates)
    pointerDown: false,
    keys: new Set(),
  };
}

// Keys that scroll the page if we do not stop them.
const HANDLED = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);

export function attachInput(input, canvas) {
  const pressJump = () => {
    if (!input.jumpHeld) input.jumpPressed = true;
    input.jumpHeld = true;
    input.jumpBuffer = 0.12;
  };
  const releaseJump = () => { input.jumpHeld = false; };

  function onKeyDown(event) {
    if (HANDLED.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    input.keys.add(event.code);
    switch (event.code) {
      case 'Space':
      case 'ArrowUp':
      case 'KeyW': pressJump(); input.confirmPressed = true; break;
      case 'ArrowDown':
      case 'KeyS': input.slideHeld = true; input.slidePressed = true; input.hidePressed = true; break;
      case 'ShiftLeft':
      case 'ShiftRight': input.slideHeld = true; input.slidePressed = true; break;
      case 'KeyE': input.hidePressed = true; break;
      case 'Enter': input.confirmPressed = true; break;
      case 'KeyP':
      case 'Escape': input.pausePressed = true; break;
      case 'KeyR': input.restartPressed = true; break;
      case 'KeyM': input.mutePressed = true; break;
      default: break;
    }
  }
  function onKeyUp(event) {
    input.keys.delete(event.code);
    switch (event.code) {
      case 'Space':
      case 'ArrowUp':
      case 'KeyW': releaseJump(); break;
      case 'ArrowDown':
      case 'KeyS':
      case 'ShiftLeft':
      case 'ShiftRight': input.slideHeld = false; break;
      default: break;
    }
  }
  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  function onPointerDown(event) {
    const p = toCanvas(event);
    input.pointerX = p.x; input.pointerY = p.y;
    input.pointerDown = true;
    input.pointerPressed = true;
    input.confirmPressed = true;
    pressJump();
  }
  function onPointerUp() { input.pointerDown = false; releaseJump(); }
  function onPointerMove(event) {
    const p = toCanvas(event);
    input.pointerX = p.x; input.pointerY = p.y;
  }
  function onBlur() {
    input.jumpHeld = false; input.slideHeld = false; input.pointerDown = false;
    input.keys.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  return function detachInput() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
  };
}

// Called at the end of every fixed update step: one-frame intents expire.
export function endInputFrame(input, dt) {
  input.jumpPressed = false;
  input.slidePressed = false;
  input.hidePressed = false;
  input.pausePressed = false;
  input.restartPressed = false;
  input.confirmPressed = false;
  input.mutePressed = false;
  input.pointerPressed = false;
  if (input.jumpBuffer > 0) input.jumpBuffer -= dt;
}
