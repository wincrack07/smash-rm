import { MAX_PITCH } from '../multiplayer/protocol.js';

// Mouse deltas already represent distance. Applying the animation frame's
// duration here would make sensitivity depend on how busy the GPU is.
export function rotateView(state, dx, dy) {
  const radians = 0.0024 * state.mouseSensitivity;
  state.yaw -= dx * radians;
  state.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, state.pitch - dy * radians));
}

export function createMouseLook(canvas, state, { pause, cancelCharge, copy }) {
  const hint = document.getElementById('hint-bar');
  const playing = () => state.screen === 'playing' && !state.isTouch;
  const captured = () => document.pointerLockElement === canvas;
  let locked = false,
    pending = false,
    drag = null;
  let fallback = !canvas.requestPointerLock;

  function updateHint() {
    const t = copy();
    hint.dataset.mode = locked ? 'fps' : fallback ? 'drag' : 'enter';
    hint.textContent = locked ? t.fpsHint : fallback ? t.dragHint : t.captureHint;
    document.body.classList.toggle('fps-active', locked);
  }

  function failed() {
    if (!pending || captured()) return;
    pending = false;
    fallback = true;
    updateHint();
  }

  function request() {
    if (!playing() || pending || captured() || !canvas.requestPointerLock) return;
    pending = true;
    try {
      // Also support implementations that only dispatch pointerlockerror.
      canvas.requestPointerLock()?.catch(failed);
    } catch {
      failed();
    }
  }

  function release() {
    drag = null;
    locked = pending = false;
    if (captured()) document.exitPointerLock();
    updateHint();
  }

  function enter() {
    if (!playing()) return release();
    canvas.focus({ preventScroll: true });
    updateHint();
    // An invited player can receive the start over a socket long after
    // their last click. Let them activate look without swinging the weapon.
    if (navigator.userActivation?.isActive !== false && document.hasFocus()) request();
  }

  document.addEventListener('pointerlockerror', failed);
  document.addEventListener('pointerlockchange', () => {
    const wasLocked = locked;
    locked = captured();
    pending = false;
    if (locked && !playing()) return release();
    if (locked) {
      drag = null;
      fallback = false;
    }
    updateHint();
    // Browsers may consume Escape themselves without sending a keydown.
    if (wasLocked && !locked && playing()) pause();
  });

  document.addEventListener('mousemove', event => {
    if (captured() && playing()) rotateView(state, event.movementX, event.movementY);
  });

  function begin(event) {
    if (!playing() || captured()) return false;
    if (!fallback) {
      request();
      return true;
    }
    if (event.button === 0) {
      canvas.setPointerCapture?.(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false };
    }
    return false;
  }

  // A browser or embedded frame can disallow pointer lock. A click then
  // attacks, while dragging turns the camera without throwing or striking.
  function move(event) {
    if (!drag || event.pointerId !== drag.id || !playing()) return;
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y;
    if (!drag.active && dx * dx + dy * dy < 16) return;
    if (!drag.active) cancelCharge();
    drag.active = true;
    drag.x = event.clientX;
    drag.y = event.clientY;
    rotateView(state, dx * 2, dy * 2);
  }

  function end(event) {
    if (event.pointerId === drag?.id) drag = null;
  }

  return { enter, release, begin, move, end, request, updateHint };
}
