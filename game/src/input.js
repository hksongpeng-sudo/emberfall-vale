// Keyboard and mouse, kept apart from the world: poll() returns this step's
// movement vector and one-shot requests, and clears them, so holding a key
// never repeats an action. Mouse coordinates are canvas-relative; the caller
// converts them into field coordinates with the render's scale and offset.
const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  const queue = {
    act: false, fire: false, wall: false,
    eatBerry: false, eatMeat: false, pause: false, mute: false, anyKey: false,
  };
  const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

  function onKeyDown(e) {
    if (MOVE_KEYS[e.code]) {
      held.add(e.code);
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    queue.anyKey = true;
    if (e.code === 'Space') { queue.act = true; e.preventDefault(); }
    else if (e.code === 'KeyF') queue.fire = true;
    else if (e.code === 'KeyB') queue.wall = true;
    else if (e.code === 'KeyE') queue.eatBerry = true;
    else if (e.code === 'KeyQ') queue.eatMeat = true;
    else if (e.code === 'KeyP' || e.code === 'Escape') queue.pause = true;
    else if (e.code === 'KeyM') queue.mute = true;
  }
  function onKeyUp(e) {
    held.delete(e.code);
  }
  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  }
  function onPointerDown(e) {
    onPointerMove(e);
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);

  function poll() {
    let mx = 0;
    let my = 0;
    for (const code of held) {
      const v = MOVE_KEYS[code];
      mx += v[0];
      my += v[1];
    }
    const out = {
      move: { x: mx, y: my },
      act: queue.act,
      fire: queue.fire,
      wall: queue.wall,
      eatBerry: queue.eatBerry,
      eatMeat: queue.eatMeat,
      pause: queue.pause,
      mute: queue.mute,
      anyKey: queue.anyKey,
      click: mouse.clicked ? { x: mouse.clickX, y: mouse.clickY } : null,
      mouse: { x: mouse.x, y: mouse.y },
    };
    queue.act = false;
    queue.fire = false;
    queue.wall = false;
    queue.eatBerry = false;
    queue.eatMeat = false;
    queue.pause = false;
    queue.mute = false;
    queue.anyKey = false;
    mouse.clicked = false;
    return out;
  }

  return { poll };
}
