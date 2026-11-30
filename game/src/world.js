// Emberfall Vale's rules and state, with no drawing and no browser in it:
// the ranger, the valley's trees, rocks and berry bushes, the campfire and
// walls, the shade wolves, day and night, hunger and health, gathering,
// building and combat. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react (sound, announcements)
// without the world knowing about screens or sound. Nothing here allocates
// after createWorld returns.
import {
  BUSH, DAY_LENGTH, DAYS_TO_WIN, FIELD, FIRE, FIRE_RING, NIGHT_END,
  NIGHT_START, PLAYER, ROCK, SCORE, SPAWN, STEP, TREE, VITALS, WALL, WOLF,
  wolvesForNight,
} from './config.js';

export const EVENT_HIT = 1;
export const EVENT_GATHER = 2;
export const EVENT_BUILD = 4;
export const EVENT_EAT = 8;
export const EVENT_WOLF_DIE = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;
export const EVENT_DAY = 128;
export const EVENT_NIGHT = 256;
export const EVENT_CHOP = 512;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Daylight factor 0..1 for a time-of-day fraction: 1 in full day, 0 at night. */
export function daylightAt(time) {
  // Dawn 0.00, noon 0.25, dusk 0.50, midnight 0.75, next dawn 1.00.
  // Smooth ramps: day 0.04..0.50, night 0.58..0.96.
  if (time < 0.04 || time >= 0.96) return 0;
  if (time < 0.5) {
    if (time < 0.08) return (time - 0.04) / 0.04;
    if (time <= 0.46) return 1;
    return 1 - (time - 0.46) / 0.04;
  }
  if (time < 0.54) return 1 - (time - 0.5) / 0.04;
  if (time < 0.58) return 0;
  if (time < 0.92) return 0;
  return (time - 0.92) / 0.04;
}

export function isNight(time) {
  return time >= NIGHT_START && time < NIGHT_END;
}

const POND = { x: 1050, y: 150, radius: 95 };

export function createWorld(random) {
  const player = {
    x: SPAWN.x, y: SPAWN.y, radius: PLAYER.radius,
    faceX: 0, faceY: -1, swing: 0, swingCd: 0, invulnerable: 0, moving: false,
  };
  const fire = { built: false, lit: false, fuel: 0 };
  const inventory = { wood: 0, stone: 0, berry: 0, meat: 0 };
  const trees = [];
  const rocks = [];
  const bushes = [];
  const wolves = [];
  const walls = [];
  const particles = [];
  for (let i = 0; i < 160; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, color: '#fff', size: 2, gravity: 0 });
  }
  // Deterministic grass tufts and flowers, fixed at world creation.
  const tufts = [];
  for (let i = 0; i < 130; i += 1) {
    tufts.push({
      x: 40 + random() * (FIELD.width - 80),
      y: 40 + random() * (FIELD.height - 80),
      kind: random() < 0.72 ? 0 : random() < 0.6 ? 1 : 2, // grass, flower, dry grass
      phase: random() * TAU,
    });
  }

  const state = {
    day: 1, time: 0.1, night: 0,
    health: VITALS.healthMax, hunger: VITALS.hungerMax,
    inventory, score: 0, gathered: 0, wolvesSlain: 0, built: 0,
    player, fire, trees, rocks, bushes, wolves, walls, particles, tufts,
    pond: POND, fireRing: FIRE_RING,
    over: false, won: false,
    rain: { raining: false, timer: 18 + random() * 20, drops: [] },
    spawnQueue: 0, spawnTimer: 0, nightSpawned: 0,
    eatCd: 0, buildCd: 0,
    kills: 0,
  };
  for (let i = 0; i < 70; i += 1) {
    state.rain.drops.push({ x: random() * FIELD.width, y: random() * FIELD.height, speed: 520 + random() * 260 });
  }

  function scatter(minDist, tries) {
    for (let i = 0; i < tries; i += 1) {
      const x = 70 + random() * (FIELD.width - 140);
      const y = 90 + random() * (FIELD.height - 160);
      if (dist(x, y, FIRE_RING.x, FIRE_RING.y) < 120) continue;
      if (dist(x, y, POND.x, POND.y) < POND.radius + 40) continue;
      if (dist(x, y, SPAWN.x, SPAWN.y) < 70) continue;
      let ok = true;
      for (const t of trees) if (dist(x, y, t.x, t.y) < minDist) { ok = false; break; }
      if (ok) for (const r of rocks) if (dist(x, y, r.x, r.y) < minDist) { ok = false; break; }
      if (ok) for (const b of bushes) if (dist(x, y, b.x, b.y) < minDist) { ok = false; break; }
      if (ok) return { x, y };
    }
    return null;
  }

  function plantTree() {
    const spot = scatter(70, 24);
    if (!spot) return;
    trees.push({ x: spot.x, y: spot.y, hp: TREE.hp, alive: true, autumn: random() < 0.25, phase: random() * TAU });
  }
  function plantRock() {
    const spot = scatter(70, 24);
    if (!spot) return;
    rocks.push({ x: spot.x, y: spot.y, hp: ROCK.hp, alive: true, phase: random() * TAU });
  }
  function plantBush() {
    const spot = scatter(70, 24);
    if (!spot) return;
    bushes.push({ x: spot.x, y: spot.y, berries: BUSH.berries, alive: true, phase: random() * TAU });
  }

  function reset() {
    player.x = SPAWN.x; player.y = SPAWN.y;
    player.faceX = 0; player.faceY = -1;
    player.swing = 0; player.swingCd = 0; player.invulnerable = 0; player.moving = false;
    fire.built = false; fire.lit = false; fire.fuel = 0;
    inventory.wood = 0; inventory.stone = 0; inventory.berry = 0; inventory.meat = 0;
    trees.length = 0; rocks.length = 0; bushes.length = 0; wolves.length = 0; walls.length = 0;
    for (const p of particles) p.active = false;
    state.day = 1; state.time = 0.1; state.night = 0;
    state.health = VITALS.healthMax; state.hunger = VITALS.hungerMax;
    state.score = 0; state.gathered = 0; state.wolvesSlain = 0; state.built = 0; state.kills = 0;
    state.over = false; state.won = false;
    state.spawnQueue = 0; state.spawnTimer = 0; state.nightSpawned = 0;
    state.eatCd = 0; state.buildCd = 0;
    state.rain.raining = false; state.rain.timer = 18 + random() * 20;
    for (let i = 0; i < 10; i += 1) plantTree();
    for (let i = 0; i < 6; i += 1) plantRock();
    for (let i = 0; i < 6; i += 1) plantBush();
  }

  function spawnParticle(x, y, vx, vy, life, color, size, gravity) {
    for (const p of particles) {
      if (p.active) continue;
      p.active = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.life = life; p.maxLife = life; p.color = color; p.size = size; p.gravity = gravity;
      return;
    }
  }
  function burst(x, y, color, count, speed, life, size) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * TAU;
      const s = speed * (0.4 + random() * 0.8);
      spawnParticle(x, y, Math.cos(a) * s, Math.sin(a) * s - speed * 0.4, life * (0.6 + random() * 0.7), color, size, 300);
    }
  }

  function fireLit() {
    return fire.built && fire.lit;
  }
  function fireLightRadius() {
    return fireLit() ? FIRE.lightRadius : 0;
  }
  function nearFire(x, y) {
    return fireLit() && dist(x, y, FIRE_RING.x, FIRE_RING.y) < FIRE.healRadius;
  }

  function pushOutOfCircle(obj, cx, cy, radius) {
    const d = dist(obj.x, obj.y, cx, cy);
    const min = radius + obj.radius;
    if (d < min && d > 0.001) {
      const push = min - d;
      obj.x += ((obj.x - cx) / d) * push;
      obj.y += ((obj.y - cy) / d) * push;
      return true;
    }
    return false;
  }
  function pushOutOfRect(obj, rx, ry, rw, rh) {
    const cx = clamp(obj.x, rx - rw / 2, rx + rw / 2);
    const cy = clamp(obj.y, ry - rh / 2, ry + rh / 2);
    const dx = obj.x - cx;
    const dy = obj.y - cy;
    const d = Math.hypot(dx, dy);
    if (d < obj.radius) {
      if (d > 0.001) {
        obj.x = cx + (dx / d) * obj.radius;
        obj.y = cy + (dy / d) * obj.radius;
      } else {
        obj.y = ry - rh / 2 - obj.radius;
      }
      return true;
    }
    return false;
  }

  function collideWorld(obj) {
    obj.x = clamp(obj.x, 24 + obj.radius, FIELD.width - 24 - obj.radius);
    obj.y = clamp(obj.y, 60 + obj.radius, FIELD.height - 72 - obj.radius);
    pushOutOfCircle(obj, POND.x, POND.y, POND.radius - 6);
    for (const t of trees) if (t.alive) pushOutOfCircle(obj, t.x, t.y, 16);
    for (const r of rocks) if (r.alive) pushOutOfCircle(obj, r.x, r.y, 18);
    for (const w of walls) pushOutOfRect(obj, w.x, w.y, WALL.width, WALL.height);
  }

  function nearestTarget() {
    let best = null;
    let bestD = PLAYER.reach;
    const px = player.x;
    const py = player.y;
    for (const w of wolves) {
      const d = dist(px, py, w.x, w.y) - WOLF.radius;
      if (d < bestD) { bestD = d; best = { kind: 'wolf', ref: w }; }
    }
    for (const t of trees) {
      if (!t.alive) continue;
      const d = dist(px, py, t.x, t.y) - 20;
      if (d < bestD) { bestD = d; best = { kind: 'tree', ref: t }; }
    }
    for (const r of rocks) {
      if (!r.alive) continue;
      const d = dist(px, py, r.x, r.y) - 22;
      if (d < bestD) { bestD = d; best = { kind: 'rock', ref: r }; }
    }
    for (const b of bushes) {
      if (!b.alive || b.berries <= 0) continue;
      const d = dist(px, py, b.x, b.y) - 18;
      if (d < bestD) { bestD = d; best = { kind: 'bush', ref: b }; }
    }
    return best;
  }

  function doAction() {
    if (player.swingCd > 0) return 0;
    const target = nearestTarget();
    player.swing = PLAYER.swingSeconds;
    player.swingCd = PLAYER.swingSeconds;
    if (target === null) return EVENT_CHOP; // an axe swing at the air
    let events = EVENT_CHOP;
    if (target.kind === 'wolf') {
      const w = target.ref;
      w.hp -= 1;
      w.flash = 0.18;
      burst(w.x, w.y, '#e8e8ef', 6, 130, 0.35, 3);
      if (w.hp <= 0) {
        w.dead = true;
        inventory.meat += WOLF.meatDrop;
        state.wolvesSlain += 1;
        state.kills += 1;
        state.score += SCORE.perWolf;
        burst(w.x, w.y, '#8a8a9d', 16, 170, 0.6, 4);
        events |= EVENT_WOLF_DIE;
      }
      return events;
    }
    if (target.kind === 'tree') {
      const t = target.ref;
      t.hp -= 1;
      inventory.wood += TREE.woodPerHit;
      state.gathered += 1;
      state.score += SCORE.perGather;
      burst(t.x, t.y - 10, '#c9a35a', 8, 120, 0.5, 3);
      if (t.hp <= 0) {
        t.alive = false;
        inventory.wood += TREE.woodBonus;
        state.score += SCORE.perGather * 2;
        burst(t.x, t.y - 20, '#8a6b46', 14, 160, 0.7, 4);
      }
      return events | EVENT_GATHER;
    }
    if (target.kind === 'rock') {
      const r = target.ref;
      r.hp -= 1;
      inventory.stone += ROCK.stonePerHit;
      state.gathered += 1;
      state.score += SCORE.perGather;
      burst(r.x, r.y - 6, '#b9b9c0', 8, 120, 0.5, 3);
      if (r.hp <= 0) {
        r.alive = false;
        inventory.stone += ROCK.stoneBonus;
        state.score += SCORE.perGather * 2;
        burst(r.x, r.y - 10, '#8d8d94', 14, 160, 0.7, 4);
      }
      return events | EVENT_GATHER;
    }
    const b = target.ref;
    const take = Math.min(BUSH.berryYield, b.berries);
    b.berries -= take;
    inventory.berry += take;
    state.gathered += take;
    state.score += SCORE.perGather * take;
    burst(b.x, b.y - 8, '#d43d4f', 8, 100, 0.5, 3);
    return events | EVENT_GATHER;
  }

  function doFire() {
    if (state.buildCd > 0) return 0;
    const d = dist(player.x, player.y, FIRE_RING.x, FIRE_RING.y);
    if (d > 110) return 0;
    state.buildCd = 0.4;
    if (!fire.built) {
      if (inventory.wood < FIRE.woodCost || inventory.stone < FIRE.stoneCost) return 0;
      inventory.wood -= FIRE.woodCost;
      inventory.stone -= FIRE.stoneCost;
      fire.built = true; fire.lit = true; fire.fuel = FIRE.fuelMax;
      state.built += 1;
      state.score += SCORE.perBuild;
      burst(FIRE_RING.x, FIRE_RING.y - 10, '#ff9a2e', 18, 140, 0.8, 4);
      return EVENT_BUILD;
    }
    if (!fire.lit) {
      if (inventory.wood < FIRE.relightWood) return 0;
      inventory.wood -= FIRE.relightWood;
      fire.lit = true; fire.fuel = 60;
      burst(FIRE_RING.x, FIRE_RING.y - 10, '#ff9a2e', 14, 130, 0.7, 4);
      return EVENT_BUILD;
    }
    if (inventory.wood < 1 || fire.fuel >= FIRE.fuelMax) return 0;
    inventory.wood -= 1;
    fire.fuel = Math.min(FIRE.fuelMax, fire.fuel + FIRE.fuelPerWood);
    burst(FIRE_RING.x, FIRE_RING.y - 14, '#ffd94d', 8, 90, 0.6, 3);
    return EVENT_BUILD;
  }

  function doWall() {
    if (state.buildCd > 0) return 0;
    if (inventory.wood < WALL.woodCost) return 0;
    const x = player.x + player.faceX * 44;
    const y = player.y + player.faceY * 44;
    if (x < 50 || x > FIELD.width - 50 || y < 90 || y > FIELD.height - 40) return 0;
    if (dist(x, y, FIRE_RING.x, FIRE_RING.y) < 60) return 0;
    if (dist(x, y, POND.x, POND.y) < POND.radius + 30) return 0;
    inventory.wood -= WALL.woodCost;
    walls.push({ x, y, hp: WALL.hp });
    state.built += 1;
    state.score += SCORE.perBuild;
    state.buildCd = 0.4;
    burst(x, y, '#a08050', 10, 110, 0.5, 3);
    return EVENT_BUILD;
  }

  function eat(kind) {
    if (state.eatCd > 0) return 0;
    if (kind === 'berry') {
      if (inventory.berry < 1) return 0;
      inventory.berry -= 1;
      state.hunger = Math.min(VITALS.hungerMax, state.hunger + VITALS.berryHunger);
      state.health = Math.min(VITALS.healthMax, state.health + VITALS.berryHealth);
    } else {
      if (inventory.meat < 1) return 0;
      inventory.meat -= 1;
      state.hunger = Math.min(VITALS.hungerMax, state.hunger + VITALS.meatHunger);
      state.health = Math.min(VITALS.healthMax, state.health + VITALS.meatHealth);
    }
    state.eatCd = 0.5;
    burst(player.x, player.y - 18, '#7ddc7d', 8, 90, 0.5, 3);
    return EVENT_EAT;
  }

  function spawnWolf() {
    const side = Math.floor(random() * 4);
    let x; let y;
    if (side === 0) { x = 40 + random() * (FIELD.width - 80); y = 70; }
    else if (side === 1) { x = 40 + random() * (FIELD.width - 80); y = FIELD.height - 30; }
    else if (side === 2) { x = 40; y = 90 + random() * (FIELD.height - 180); }
    else { x = FIELD.width - 40; y = 90 + random() * (FIELD.height - 180); }
    wolves.push({
      x, y, radius: WOLF.radius,
      hp: WOLF.hp, biteCd: 0, flash: 0, dead: false,
      stuck: 0, biteWallCd: 0, phase: random() * TAU,
    });
  }

  function stepWolf(w, dt) {
    if (w.flash > 0) w.flash -= dt;
    if (w.biteCd > 0) w.biteCd -= dt;
    if (w.biteWallCd > 0) w.biteWallCd -= dt;
    const d = dist(w.x, w.y, player.x, player.y);
    const light = fireLightRadius();
    const playerInLight = light > 0 && dist(player.x, player.y, FIRE_RING.x, FIRE_RING.y) < light;
    const speed = WOLF.speed + WOLF.speedPerNight * (state.night - 1);
    let tx = player.x;
    let ty = player.y;
    if (light > 0 && playerInLight) {
      // Pace at the firelight's edge: circle the fire, never step inside.
      const a = Math.atan2(w.y - FIRE_RING.y, w.x - FIRE_RING.x) + dt * 0.35;
      tx = FIRE_RING.x + Math.cos(a) * (light + WOLF.fireMargin + 20);
      ty = FIRE_RING.y + Math.sin(a) * (light + WOLF.fireMargin + 20);
    }
    const dx = tx - w.x;
    const dy = ty - w.y;
    const len = Math.hypot(dx, dy) || 1;
    w.x += (dx / len) * speed * dt;
    w.y += (dy / len) * speed * dt;
    // A lit fire's light is a wall to a wolf.
    if (light > 0) {
      const fd = dist(w.x, w.y, FIRE_RING.x, FIRE_RING.y);
      if (fd < light + WOLF.fireMargin) {
        const push = (light + WOLF.fireMargin) - fd;
        const nx = (w.x - FIRE_RING.x) / (fd || 1);
        const ny = (w.y - FIRE_RING.y) / (fd || 1);
        w.x += nx * push;
        w.y += ny * push;
      }
    }
    // Walls block wolves; a wolf held up by one chews through it.
    let blocked = false;
    for (const wall of walls) {
      if (pushOutOfRect(w, wall.x, wall.y, WALL.width, WALL.height)) blocked = true;
    }
    if (blocked) {
      w.stuck += dt;
      if (w.stuck > 0.5 && w.biteWallCd <= 0) {
        w.biteWallCd = 0.8;
        for (const wall of walls) {
          if (dist(w.x, w.y, wall.x, wall.y) < 60) {
            wall.hp -= 1;
            burst(wall.x, wall.y, '#a08050', 5, 90, 0.4, 3);
            break;
          }
        }
      }
    } else {
      w.stuck = 0;
    }
    w.x = clamp(w.x, 24 + w.radius, FIELD.width - 24 - w.radius);
    w.y = clamp(w.y, 60 + w.radius, FIELD.height - 16 - w.radius);
    pushOutOfCircle(w, POND.x, POND.y, POND.radius - 6);
    for (const t of trees) if (t.alive) pushOutOfCircle(w, t.x, t.y, 16);
    for (const r of rocks) if (r.alive) pushOutOfCircle(w, r.x, r.y, 18);
    // Bite the ranger.
    if (d < w.radius + player.radius + 4 && w.biteCd <= 0 && player.invulnerable <= 0) {
      w.biteCd = WOLF.biteCooldown;
      state.health -= WOLF.biteDamage;
      player.invulnerable = PLAYER.invulnerable;
      const kb = PLAYER.biteKnockback;
      player.x += ((player.x - w.x) / (d || 1)) * kb * dt * 4;
      player.y += ((player.y - w.y) / (d || 1)) * kb * dt * 4;
      collideWorld(player);
      burst(player.x, player.y, '#e5484d', 10, 150, 0.5, 4);
      return EVENT_HIT;
    }
    return 0;
  }

  function stepParticles(dt) {
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    // Fire embers rise while the campfire burns.
    if (fireLit() && random() < dt * 22) {
      spawnParticle(
        FIRE_RING.x + (random() - 0.5) * 26, FIRE_RING.y - 12,
        (random() - 0.5) * 14, -34 - random() * 30,
        0.9 + random() * 0.7, random() < 0.5 ? '#ff9a2e' : '#ffd94d', 2.5, -20,
      );
    }
  }

  function stepRain(dt) {
    const rain = state.rain;
    rain.timer -= dt;
    if (rain.timer <= 0) {
      rain.raining = !rain.raining;
      rain.timer = rain.raining ? 10 + random() * 14 : 16 + random() * 26;
    }
    if (rain.raining) {
      for (const drop of rain.drops) {
        drop.y += drop.speed * dt;
        drop.x -= drop.speed * 0.22 * dt;
        if (drop.y > FIELD.height) {
          drop.y = -10 - random() * 40;
          drop.x = random() * (FIELD.width + 120);
        }
      }
    }
  }

  /**
   * One fixed step. `move` is {x, y} (-1..1 each); `act` asks for an axe
   * swing; `fire`, `wall`, `eatBerry`, `eatMeat` are one-shot requests.
   * With `harmless` set (the title screen's backdrop) the world idles: the
   * clock runs but nothing drains, nothing spawns and nothing scores.
   */
  function step(dt, move, act, fireReq, wallReq, eatBerryReq, eatMeatReq, harmless) {
    let events = 0;
    const prevTime = state.time;
    state.time += dt / DAY_LENGTH;
    if (state.time >= 1) {
      state.time -= 1;
      state.day += 1;
      state.night = state.day - 1;
      for (const b of bushes) if (b.alive) b.berries = BUSH.berries;
      for (let i = 0; i < TREE.regrowPerDawn; i += 1) plantTree();
      for (let i = wolves.length - 1; i >= 0; i -= 1) wolves.splice(i, 1);
      state.spawnQueue = 0;
      events |= EVENT_DAY;
      if (!harmless) {
        state.score += SCORE.perDay;
        if (state.day > DAYS_TO_WIN && !state.won) {
          state.won = true;
          state.score += 200;
          events |= EVENT_WIN;
        }
      }
    }
    const nightNow = isNight(state.time);
    if (nightNow && !isNight(prevTime) && !harmless) {
      state.night = state.day;
      state.spawnQueue = wolvesForNight(state.night);
      state.spawnTimer = 0;
      state.nightSpawned = 0;
      events |= EVENT_NIGHT;
    }
    if (nightNow && state.spawnQueue > 0 && !harmless) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnWolf();
        state.spawnQueue -= 1;
        state.nightSpawned += 1;
        state.spawnTimer = 1.6;
      }
    }

    if (player.swingCd > 0) player.swingCd -= dt;
    if (player.swing > 0) player.swing -= dt;
    if (player.invulnerable > 0) player.invulnerable -= dt;
    if (state.eatCd > 0) state.eatCd -= dt;
    if (state.buildCd > 0) state.buildCd -= dt;

    // Movement.
    const len = Math.hypot(move.x, move.y);
    player.moving = len > 0.01;
    if (player.moving) {
      const nx = move.x / (len || 1);
      const ny = move.y / (len || 1);
      player.faceX = nx;
      player.faceY = ny;
      player.x += nx * PLAYER.speed * dt;
      player.y += ny * PLAYER.speed * dt;
      collideWorld(player);
    }

    if (!harmless) {
      if (act) events |= doAction();
      if (fireReq) events |= doFire();
      if (wallReq) events |= doWall();
      if (eatBerryReq) events |= eat('berry');
      if (eatMeatReq) events |= eat('meat');

      // Hunger and health.
      state.hunger = Math.max(0, state.hunger - VITALS.hungerDrain * dt);
      const light = daylightAt(state.time);
      if (state.hunger <= 0) {
        state.health -= VITALS.starveDamage * dt;
      } else if (light > 0.5 && state.hunger > VITALS.hungerMax / 2) {
        state.health = Math.min(VITALS.healthMax, state.health + VITALS.dayHeal * dt);
      }
      if (nearFire(player.x, player.y)) {
        state.health = Math.min(VITALS.healthMax, state.health + VITALS.fireHeal * dt);
      }
      // The fire burns fuel; rain makes it burn faster.
      if (fireLit()) {
        fire.fuel -= FIRE.fuelDrain * (state.rain.raining ? 1.5 : 1) * dt;
        if (fire.fuel <= 0) {
          fire.fuel = 0;
          fire.lit = false;
        }
      }
      // Wolves.
      for (let i = wolves.length - 1; i >= 0; i -= 1) {
        const w = wolves[i];
        events |= stepWolf(w, dt);
        if (w.dead) wolves.splice(i, 1);
      }
      for (let i = walls.length - 1; i >= 0; i -= 1) {
        if (walls[i].hp <= 0) {
          burst(walls[i].x, walls[i].y, '#a08050', 12, 140, 0.6, 4);
          walls.splice(i, 1);
        }
      }
      if (state.health <= 0 && !state.over) {
        state.health = 0;
        state.over = true;
        events |= EVENT_OVER;
      }
    }

    stepParticles(dt);
    stepRain(dt);
    return events;
  }

  reset();
  return {
    state, reset, step, daylightAt,
    fireLit, fireLightRadius, nearFire, isNight,
    doAction, doFire, doWall, eat,
  };
}
