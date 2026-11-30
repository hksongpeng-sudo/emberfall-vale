// Boot and the game loop. A fixed-step accumulator (60 steps a second) keeps
// the simulation the same on any display; the renderer draws the current
// state each frame. Modes: title (a living backdrop), playing, paused, over,
// won. With ?shot=<name>&seed=<n> in the URL the game instead stages one
// screenshot scene and reports window.__shotReady.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DAY, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_NIGHT, EVENT_OVER, EVENT_WIN, EVENT_WOLF_DIE, EVENT_BUILD, EVENT_CHOP } from './world.js';
import { render, BUTTONS, PAUSE_BUTTON, MUTE_BUTTON } from './render.js';
import { createInput } from './input.js';
import { createSound } from './sound.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const world = createWorld(createRandom(seed));
const input = createInput(canvas);
const sound = createSound();

// A debug handle for play-testing (read the state, step the world by hand).
window.__emberfall = { world, mode: () => mode };

let best = 0;
try { best = Number.parseInt(window.localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch { best = 0; }

let mode = 'title';
let last = performance.now();
let acc = 0;
let clock = 0;
let announce = '';
let announceUntil = 0;
let view = { scale: 1, ox: 0, oy: 0 };

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = window.innerWidth + 'px';
  canvas.style.height = window.innerHeight + 'px';
}
window.addEventListener('resize', resize);
resize();

function showAnnounce(text, seconds) {
  announce = text;
  announceUntil = clock + seconds;
}

function saveBest() {
  if (world.state.score > best) {
    best = world.state.score;
    try { window.localStorage.setItem(BEST_KEY, String(best)); } catch { /* private mode */ }
  }
}

function startGame() {
  world.reset();
  mode = 'playing';
  showAnnounce('Day 1 — gather wood and stone before dark', 4);
}

function toField(clientX, clientY) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cx = clientX * dpr;
  const cy = clientY * dpr;
  return { x: (cx - view.ox) / view.scale, y: (cy - view.oy) / view.scale };
}

function hitButton(field) {
  for (const b of BUTTONS) {
    if (field.x >= b.x && field.x <= b.x + b.w && field.y >= b.y && field.y <= b.y + b.h) return b.id;
  }
  if (field.x >= PAUSE_BUTTON.x && field.x <= PAUSE_BUTTON.x + PAUSE_BUTTON.w && field.y >= PAUSE_BUTTON.y && field.y <= PAUSE_BUTTON.y + PAUSE_BUTTON.h) return 'pause';
  if (field.x >= MUTE_BUTTON.x && field.x <= MUTE_BUTTON.x + MUTE_BUTTON.w && field.y >= MUTE_BUTTON.y && field.y <= MUTE_BUTTON.y + MUTE_BUTTON.h) return 'mute';
  return null;
}

function handleEvents(events) {
  const s = world.state;
  if (events & EVENT_CHOP) sound.chop();
  if (events & EVENT_GATHER) sound.gather();
  if (events & EVENT_BUILD) sound.build();
  if (events & EVENT_EAT) sound.eat();
  if (events & EVENT_HIT) sound.hit();
  if (events & EVENT_WOLF_DIE) sound.wolfDie();
  if (events & EVENT_NIGHT) {
    sound.night();
    showAnnounce('Night ' + s.night + ' falls — stay near the firelight', 4);
  }
  if (events & EVENT_DAY) {
    if (!s.won) {
      sound.day();
      showAnnounce('Dawn of day ' + s.day, 3);
    }
  }
  if (events & EVENT_WIN) {
    sound.win();
    saveBest();
    mode = 'won';
  }
  if (events & EVENT_OVER) {
    sound.over();
    saveBest();
    mode = 'over';
  }
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  clock += dt;
  const polled = input.poll();
  const s = world.state;

  if (polled.mute) sound.toggleMute();
  if (polled.pause && (mode === 'playing' || mode === 'paused')) {
    mode = mode === 'playing' ? 'paused' : 'playing';
  }

  if (mode === 'title') {
    if (polled.act || polled.anyKey || polled.click) {
      sound.ensure();
      startGame();
    } else {
      acc += dt;
      while (acc >= STEP) {
        world.step(STEP, { x: 0, y: 0 }, false, false, false, false, false, true);
        acc -= STEP;
      }
    }
  } else if (mode === 'playing') {
    // A click on a button runs the button; a click on the field swings the axe.
    let act = polled.act;
    let fireReq = polled.fire;
    let wallReq = polled.wall;
    let eatBerryReq = polled.eatBerry;
    let eatMeatReq = polled.eatMeat;
    if (polled.click) {
      sound.ensure();
      const field = toField(polled.click.x, polled.click.y);
      const button = hitButton(field);
      if (button === 'fire') fireReq = true;
      else if (button === 'wall') wallReq = true;
      else if (button === 'eatBerry') eatBerryReq = true;
      else if (button === 'eatMeat') eatMeatReq = true;
      else if (button === 'pause') mode = 'paused';
      else if (button === 'mute') sound.toggleMute();
      else if (field.x >= 0 && field.x <= FIELD.width && field.y >= 0 && field.y <= FIELD.height) {
        const dx = field.x - s.player.x;
        const dy = field.y - s.player.y;
        const len = Math.hypot(dx, dy) || 1;
        s.player.faceX = dx / len;
        s.player.faceY = dy / len;
        act = true;
      }
    }
    acc += dt;
    while (acc >= STEP) {
      const events = world.step(STEP, polled.move, act, fireReq, wallReq, eatBerryReq, eatMeatReq, false);
      act = false;
      fireReq = false;
      wallReq = false;
      eatBerryReq = false;
      eatMeatReq = false;
      handleEvents(events);
      acc -= STEP;
      if (mode !== 'playing') break;
    }
  } else if (mode === 'over' || mode === 'won') {
    if (polled.act || polled.anyKey || polled.click) {
      sound.ensure();
      startGame();
    }
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view = render(ctx, world, {
    width: canvas.width,
    height: canvas.height,
    time: clock,
    mode,
    muted: sound.muted,
    best,
    announce: clock < announceUntil ? announce : '',
  });
  void dpr;
  requestAnimationFrame(frame);
}

// A screenshot scene: stage it once, draw it once, say it is ready.
if (shotName) {
  mode = applyShot(world, shotName);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view = render(ctx, world, {
    width: canvas.width,
    height: canvas.height,
    time: 3.7,
    mode,
    muted: true,
    best,
    announce: '',
  });
  void dpr;
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}
