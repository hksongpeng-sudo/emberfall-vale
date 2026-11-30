// The four scenes the entry's screenshots are taken from. Each one resets
// the world with a fixed seed and plays it forward with scripted input, so
// the same scene renders the same way every time. The names match shots.json.
//
//   1-start.jpg  Day 1 morning: the ranger chopping a tree by the fire ring.
//   2-play.jpg   Day 2 midday: campfire built, a wall up, gathering in full swing.
//   3-night.jpg  Night 2: wolves pacing at the edge of the firelight.
//   4-win.jpg    Dawn of day 6: five nights survived, the victory screen.
import { FIRE, STEP, WOLF } from './config.js';

function stepFor(world, seconds, move, act) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, move || { x: 0, y: 0 }, !!act, false, false, false, false, false);
  }
}

function moveToward(world, tx, ty, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const dx = tx - world.state.player.x;
    const dy = ty - world.state.player.y;
    const len = Math.hypot(dx, dy) || 1;
    world.step(STEP, { x: dx / len, y: dy / len }, false, false, false, false, false, false);
  }
}

function nearestTree(world) {
  const p = world.state.player;
  let best = null;
  let bestD = Infinity;
  for (const t of world.state.trees) {
    if (!t.alive) continue;
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    if (d < bestD) { bestD = d; best = t; }
  }
  return best;
}

function chopTree(world, seconds) {
  const tree = nearestTree(world);
  if (!tree) return;
  moveToward(world, tree.x, tree.y, seconds);
  // Two axe swings: the tree is still standing, mid-chop, for the picture.
  for (let i = 0; i < 2; i += 1) {
    world.step(STEP, { x: 0, y: 0 }, true, false, false, false, false, false);
    stepFor(world, 0.3, { x: 0, y: 0 }, false);
  }
}

function buildCamp(world) {
  world.state.inventory.wood = 14;
  world.state.inventory.stone = 8;
  world.state.inventory.berry = 4;
  world.state.inventory.meat = 2;
  world.doFire();
}

function placeWolf(world, angle, radius) {
  world.state.wolves.push({
    x: 640 + Math.cos(angle) * radius,
    y: 372 + Math.sin(angle) * radius,
    radius: WOLF.radius,
    hp: WOLF.hp, biteCd: 0, flash: 0, dead: false,
    stuck: 0, biteWallCd: 0, phase: angle,
  });
}

export const shots = {
  start(world) {
    world.reset();
    world.state.time = 0.12;
    chopTree(world, 1.1);
    return 'playing';
  },
  play(world) {
    world.reset();
    world.state.day = 2;
    world.state.time = 0.25;
    buildCamp(world);
    // A wall between the fire and the treeline.
    moveToward(world, 520, 520, 0.8);
    world.state.player.faceX = -1;
    world.state.player.faceY = 0;
    world.doWall();
    chopTree(world, 1.0);
    return 'playing';
  },
  night(world) {
    world.reset();
    world.state.day = 2;
    world.state.night = 2;
    world.state.time = 0.7;
    buildCamp(world);
    world.state.fire.fuel = 82;
    world.state.health = 78;
    world.state.hunger = 54;
    world.state.score = 486;
    world.state.wolvesSlain = 3;
    world.state.gathered = 41;
    // A wall on the dark side of the fire.
    moveToward(world, 780, 470, 0.7);
    world.state.player.faceX = 1;
    world.state.player.faceY = 0;
    world.doWall();
    // The ranger back inside the firelight.
    moveToward(world, 640, 440, 0.6);
    // Three wolves pacing at the firelight's edge.
    placeWolf(world, 0.6, FIRE.lightRadius + 28);
    placeWolf(world, 2.4, FIRE.lightRadius + 34);
    placeWolf(world, 4.1, FIRE.lightRadius + 24);
    world.state.spawnQueue = 0;
    stepFor(world, 2.0, { x: 0, y: 0 }, false);
    return 'playing';
  },
  win(world) {
    world.reset();
    world.state.day = 6;
    world.state.time = 0.12;
    world.state.won = true;
    world.state.score = 1240;
    world.state.wolvesSlain = 11;
    world.state.gathered = 96;
    world.state.health = 84;
    world.state.hunger = 71;
    buildCamp(world);
    world.state.fire.fuel = 64;
    world.state.inventory.wood = 9;
    world.state.inventory.stone = 5;
    world.state.inventory.berry = 6;
    world.state.inventory.meat = 4;
    stepFor(world, 1.2, { x: 0, y: 0 }, false);
    return 'won';
  },
};

export function applyShot(world, name) {
  const fn = shots[name];
  if (!fn) return 'playing';
  return fn(world);
}
