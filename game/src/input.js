// Gol Kilat — input. Keyboard and mouse, read every frame. Held keys give
// movement axes; presses are edge-triggered and consumed once, so a single
// tap never fires twice and a held key never re-triggers a pass. The game
// never reads the mouse position as a substitute for a key: both work.
export const KEY = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  shoot: ['Space'],
  pass: ['KeyE', 'KeyX'],
  tackle: ['KeyF', 'ControlLeft'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  switch: ['KeyQ'],
  pause: ['KeyP', 'Escape'],
  confirm: ['Enter', 'Space'],
  rematch: ['KeyR'],
  mute: ['KeyM'],
  // Player 2 (local 2P): arrows move, Period shoots, Comma passes,
  // Slash tackles, Right Shift sprints.
  p2Up: ['ArrowUp'],
  p2Down: ['ArrowDown'],
  p2Left: ['ArrowLeft'],
  p2Right: ['ArrowRight'],
  p2Shoot: ['Period'],
  p2Pass: ['Comma'],
  p2Tackle: ['Slash'],
  p2Sprint: ['ShiftRight'],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 640, y: 360, clicked: false, clickX: 0, clickY: 0, movedAt: -99 };
  let time = 0;

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.code);
    pressed.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 1280;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 720;
    mouse.movedAt = time;
  }
  function onMouseDown(event) {
    onMouseMove(event);
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
    pressed.add('MouseClick');
  }
  function onBlur() {
    held.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  function anyHeld(codes) {
    return codes.some((c) => held.has(c));
  }
  function anyPressed(codes) {
    return codes.some((c) => pressed.has(c));
  }
  function consume(codes) {
    let hit = false;
    for (const c of codes) {
      if (pressed.has(c)) {
        pressed.delete(c);
        hit = true;
      }
    }
    return hit;
  }

  return {
    held,
    pressed,
    mouse,
    // Advance the input clock (seconds). Called once per rendered frame.
    tick(dt) {
      time += dt;
    },
    axis(codes) {
      const x = (anyHeld(codes.right) ? 1 : 0) - (anyHeld(codes.left) ? 1 : 0);
      const y = (anyHeld(codes.down) ? 1 : 0) - (anyHeld(codes.up) ? 1 : 0);
      return { x, y };
    },
    heldAny(codes) {
      return anyHeld(codes);
    },
    pressedAny(codes) {
      return anyPressed(codes);
    },
    // Consume one press of any of the codes. True once per physical press.
    consume(codes) {
      return consume(codes);
    },
    consumeClick() {
      const hit = mouse.clicked;
      mouse.clicked = false;
      pressed.delete('MouseClick');
      return hit;
    },
    clearPressed() {
      pressed.clear();
      mouse.clicked = false;
    },
    // The mouse aims the shot when it moved recently; otherwise the player
    // shoots where it faces.
    mouseFresh(seconds) {
      return time - mouse.movedAt < seconds;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
    },
  };
}
