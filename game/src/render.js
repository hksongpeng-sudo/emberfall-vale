// Everything drawn, nothing simulated: the valley, the ranger, the wolves,
// the campfire's light, the HUD and the title / pause / end screens. The
// world is drawn in a 1280x720 logical field and scaled to the canvas, so
// the screenshots and the window show the same picture.
import { FIELD, FIRE, FIRE_RING, PALETTE, WALL, WOLF } from './config.js';
import { daylightAt } from './world.js';

const TAU = Math.PI * 2;

// The bottom action bar's buttons, in field coordinates. render() returns
// these rects so the caller can hit-test clicks.
export const BUTTONS = [
  { id: 'fire', label: 'Campfire', key: 'F', x: 300, y: 668, w: 160, h: 40 },
  { id: 'wall', label: 'Wall', key: 'B', x: 472, y: 668, w: 160, h: 40 },
  { id: 'eatBerry', label: 'Eat Berry', key: 'E', x: 644, y: 668, w: 160, h: 40 },
  { id: 'eatMeat', label: 'Eat Meat', key: 'Q', x: 816, y: 668, w: 160, h: 40 },
];
export const PAUSE_BUTTON = { id: 'pause', label: 'II', x: 1220, y: 8, w: 40, h: 40 };
export const MUTE_BUTTON = { id: 'mute', label: 'Snd', x: 1172, y: 8, w: 40, h: 40 };

let lightCanvas = null;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function bar(ctx, x, y, w, h, frac, fill, bg) {
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
}

function drawTree(ctx, t, time) {
  const sway = Math.sin(time * 0.9 + t.phase) * 2;
  ctx.fillStyle = PALETTE.treeTrunk;
  ctx.fillRect(t.x - 4, t.y - 6, 8, 22);
  ctx.fillStyle = t.autumn ? PALETTE.treeAutumn : PALETTE.treeLeaf;
  circle(ctx, t.x - 10 + sway, t.y - 16, 15);
  circle(ctx, t.x + 10 + sway, t.y - 16, 15);
  ctx.fillStyle = t.autumn ? '#d98d3a' : PALETTE.treeLeaf2;
  circle(ctx, t.x + sway, t.y - 28, 16);
}

function drawRock(ctx, r) {
  ctx.fillStyle = PALETTE.rockDark;
  ctx.beginPath();
  ctx.moveTo(r.x - 20, r.y + 8);
  ctx.lineTo(r.x - 12, r.y - 12);
  ctx.lineTo(r.x + 6, r.y - 16);
  ctx.lineTo(r.x + 20, r.y - 2);
  ctx.lineTo(r.x + 14, r.y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.rock;
  ctx.beginPath();
  ctx.moveTo(r.x - 16, r.y + 4);
  ctx.lineTo(r.x - 10, r.y - 10);
  ctx.lineTo(r.x + 4, r.y - 12);
  ctx.lineTo(r.x + 14, r.y - 2);
  ctx.lineTo(r.x + 10, r.y + 6);
  ctx.closePath();
  ctx.fill();
}

function drawBush(ctx, b, time) {
  const sway = Math.sin(time * 1.3 + b.phase) * 1.5;
  ctx.fillStyle = PALETTE.berryLeaf;
  circle(ctx, b.x - 10 + sway, b.y - 4, 13);
  circle(ctx, b.x + 10 + sway, b.y - 4, 13);
  circle(ctx, b.x + sway, b.y - 12, 14);
  if (b.berries > 0) {
    ctx.fillStyle = PALETTE.berry;
    circle(ctx, b.x - 8 + sway, b.y - 10, 3.5);
    circle(ctx, b.x + 6 + sway, b.y - 6, 3.5);
    if (b.berries > 1) circle(ctx, b.x + sway, b.y - 16, 3.5);
  }
}

function drawWall(ctx, w) {
  ctx.fillStyle = PALETTE.wallDark;
  ctx.fillRect(w.x - WALL.width / 2 - 2, w.y - WALL.height / 2 - 2, WALL.width + 4, WALL.height + 4);
  ctx.fillStyle = PALETTE.wall;
  ctx.fillRect(w.x - WALL.width / 2, w.y - WALL.height / 2, WALL.width, WALL.height);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (let i = -1; i <= 1; i += 1) {
    ctx.fillRect(w.x + i * 18 - 1, w.y - WALL.height / 2, 2, WALL.height);
  }
  // Damage shows as cracks.
  if (w.hp <= 3) {
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w.x - 14, w.y - 6);
    ctx.lineTo(w.x - 6, w.y + 4);
    ctx.lineTo(w.x + 2, w.y - 4);
    ctx.stroke();
  }
}

function drawFireRing(ctx, fire, time) {
  // A ring of stones, always there: the one place a campfire can be built.
  ctx.fillStyle = PALETTE.fireRing;
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * TAU;
    circle(ctx, FIRE_RING.x + Math.cos(a) * FIRE_RING.radius, FIRE_RING.y + Math.sin(a) * FIRE_RING.radius * 0.8, 6);
  }
  if (!fire.built) return;
  // Charred logs.
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(FIRE_RING.x - 14, FIRE_RING.y - 4, 28, 7);
  ctx.fillRect(FIRE_RING.x - 14, FIRE_RING.y + 2, 28, 7);
  if (!fire.lit) {
    ctx.fillStyle = '#6b6b72';
    ctx.font = '12px ' + 'system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('fire out — press F to relight', FIRE_RING.x, FIRE_RING.y + 48);
    return;
  }
  // The flame, drawn bright after the night overlay (see render()).
}

function drawFlame(ctx, time, fire) {
  if (!fire.built || !fire.lit) return;
  const flick = Math.sin(time * 11) * 2 + Math.sin(time * 23 + 1) * 1.5;
  const h = 26 + Math.sin(time * 7) * 3;
  ctx.fillStyle = PALETTE.fireOuter;
  ctx.beginPath();
  ctx.moveTo(FIRE_RING.x - 11, FIRE_RING.y);
  ctx.quadraticCurveTo(FIRE_RING.x - 12 + flick, FIRE_RING.y - h, FIRE_RING.x + flick * 0.4, FIRE_RING.y - h - 6);
  ctx.quadraticCurveTo(FIRE_RING.x + 12 + flick, FIRE_RING.y - h, FIRE_RING.x + 11, FIRE_RING.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.fireInner;
  ctx.beginPath();
  ctx.moveTo(FIRE_RING.x - 6, FIRE_RING.y);
  ctx.quadraticCurveTo(FIRE_RING.x - 6 + flick * 0.6, FIRE_RING.y - h * 0.62, FIRE_RING.x + flick * 0.3, FIRE_RING.y - h * 0.7);
  ctx.quadraticCurveTo(FIRE_RING.x + 6 + flick * 0.6, FIRE_RING.y - h * 0.62, FIRE_RING.x + 6, FIRE_RING.y);
  ctx.closePath();
  ctx.fill();
}

function drawPlayer(ctx, p, time) {
  const bob = p.moving ? Math.sin(time * 12) * 2 : 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ellipse(ctx, p.x, p.y + 14, 14, 5);
  const blink = p.invulnerable > 0 && Math.floor(time * 12) % 2 === 0;
  if (blink) ctx.globalAlpha = 0.45;
  // Body: a green cloak.
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(p.x, p.y + 2 + bob, 15, 0, TAU);
  ctx.fill();
  // Hood and face, turned toward where the ranger looks.
  const fx = p.faceX;
  const fy = p.faceY;
  ctx.fillStyle = PALETTE.playerHood;
  circle(ctx, p.x + fx * 4, p.y - 2 + bob + fy * 3, 10);
  ctx.fillStyle = PALETTE.playerSkin;
  circle(ctx, p.x + fx * 8, p.y - 1 + bob + fy * 5, 6);
  // The axe: at rest it hangs at the side; mid-swing it sweeps in an arc.
  const restAngle = Math.atan2(fy, fx) + 1.1;
  let angle = restAngle;
  if (p.swing > 0) {
    const prog = 1 - p.swing / 0.28;
    angle = restAngle - prog * 2.4;
  }
  const ax = p.x + Math.cos(angle) * 20;
  const ay = p.y + Math.sin(angle) * 20;
  ctx.strokeStyle = '#7a5a34';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x + fx * 6, p.y + 4 + bob);
  ctx.lineTo(ax, ay);
  ctx.stroke();
  ctx.fillStyle = PALETTE.axe;
  ctx.beginPath();
  ctx.arc(ax, ay, 6, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawWolf(ctx, w, time) {
  const bob = Math.sin(time * 10 + w.phase) * 1.5;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ellipse(ctx, w.x, w.y + 12, 13, 4);
  ctx.fillStyle = w.flash > 0 ? '#e8e8ef' : PALETTE.wolf;
  // Body, stretched along the direction it runs.
  ellipse(ctx, w.x, w.y + bob, 18, 11);
  // Head, ears, tail.
  const dx = w.x - 0;
  void dx;
  ctx.beginPath();
  ctx.moveTo(w.x - 16, w.y - 4 + bob);
  ctx.lineTo(w.x - 26, w.y - 2 + bob);
  ctx.lineTo(w.x - 16, w.y + 2 + bob);
  ctx.closePath();
  ctx.fill();
  circle(ctx, w.x + 14, w.y - 4 + bob, 10);
  ctx.fillStyle = w.flash > 0 ? '#e8e8ef' : PALETTE.wolfDark;
  ctx.beginPath();
  ctx.moveTo(w.x + 8, w.y - 12 + bob);
  ctx.lineTo(w.x + 11, w.y - 20 + bob);
  ctx.lineTo(w.x + 14, w.y - 12 + bob);
  ctx.closePath();
  ctx.fill();
  // Legs.
  ctx.strokeStyle = w.flash > 0 ? '#e8e8ef' : PALETTE.wolfDark;
  ctx.lineWidth = 3;
  const legSwing = Math.sin(time * 14 + w.phase) * 4;
  ctx.beginPath();
  ctx.moveTo(w.x - 8, w.y + 8);
  ctx.lineTo(w.x - 8 + legSwing, w.y + 14);
  ctx.moveTo(w.x + 8, w.y + 8);
  ctx.lineTo(w.x + 8 - legSwing, w.y + 14);
  ctx.stroke();
  // Health pips above a hurt wolf.
  if (w.hp < 3) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(w.x - 12, w.y - 30, 24, 4);
    ctx.fillStyle = PALETTE.heart;
    ctx.fillRect(w.x - 12, w.y - 30, 24 * (w.hp / 3), 4);
  }
}

function drawWolfEyes(ctx, w) {
  // Eyes glow after the night overlay, so a wolf in the dark is two red dots.
  ctx.fillStyle = PALETTE.wolfEye;
  circle(ctx, w.x + 17, w.y - 6, 2);
  circle(ctx, w.x + 17, w.y - 2, 2);
}

function drawHUD(ctx, s, time, muted) {
  const inv = s.inventory;
  // Top bar.
  ctx.fillStyle = PALETTE.hudBg;
  ctx.fillRect(0, 0, FIELD.width, 56);
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.beginPath();
  ctx.moveTo(0, 56.5);
  ctx.lineTo(FIELD.width, 56.5);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 13px system-ui, sans-serif';
  // Health and hunger.
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('HP', 16, 18);
  bar(ctx, 56, 10, 150, 14, s.health / 100, PALETTE.heart, 'rgba(255,255,255,0.15)');
  ctx.fillText('FOOD', 16, 42);
  bar(ctx, 56, 34, 150, 14, s.hunger / 100, PALETTE.hunger, 'rgba(255,255,255,0.15)');
  // Day and time.
  const night = s.time >= 0.55 && s.time < 0.95;
  const cx = FIELD.width / 2;
  ctx.fillStyle = night ? '#c9d4ff' : PALETTE.gold;
  circle(ctx, cx - 130, 28, night ? 9 : 11);
  if (!night) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TAU;
      ctx.beginPath();
      ctx.moveTo(cx - 130 + Math.cos(a) * 14, 28 + Math.sin(a) * 14);
      ctx.lineTo(cx - 130 + Math.cos(a) * 18, 28 + Math.sin(a) * 18);
      ctx.stroke();
    }
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText((night ? 'Night ' : 'Day ') + s.day, cx - 70, 28);
  // Day progress: a thin arc of the day, dawn to dawn.
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx + 20, 28, 14, -Math.PI / 2, Math.PI * 1.5);
  ctx.stroke();
  ctx.strokeStyle = night ? '#8fa3ff' : PALETTE.gold;
  ctx.beginPath();
  ctx.arc(cx + 20, 28, 14, -Math.PI / 2, -Math.PI / 2 + TAU * s.time);
  ctx.stroke();
  // Inventory chips, right side.
  const chips = [
    { label: 'Wood', n: inv.wood, color: '#a08050' },
    { label: 'Stone', n: inv.stone, color: '#9d9da6' },
    { label: 'Berry', n: inv.berry, color: PALETTE.berry },
    { label: 'Meat', n: inv.meat, color: '#e88aa0' },
  ];
  let chipX = 700;
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px system-ui, sans-serif';
  for (const c of chips) {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(chipX, 12, 78, 32);
    ctx.fillStyle = c.color;
    circle(ctx, chipX + 12, 28, 6);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(String(c.n), chipX + 22, 29);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(c.label, chipX + 22, 41);
    ctx.font = 'bold 14px system-ui, sans-serif';
    chipX += 84;
  }
  // Score, far right (before the pause/mute buttons).
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Score ' + s.score, 1160, 28);
  ctx.textAlign = 'left';
  // Pause and mute buttons.
  for (const b of [MUTE_BUTTON, PAUSE_BUTTON]) {
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w, b.h);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.id === 'mute' ? (muted ? 'Mut' : 'Snd') : 'II', b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.textAlign = 'left';
  }
  // Bottom action bar.
  ctx.fillStyle = PALETTE.hudBg;
  ctx.fillRect(0, 660, FIELD.width, 60);
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.beginPath();
  ctx.moveTo(0, 659.5);
  ctx.lineTo(FIELD.width, 659.5);
  ctx.stroke();
  for (const b of BUTTONS) {
    const ok = buttonEnabled(b.id, s);
    ctx.fillStyle = ok ? 'rgba(242, 201, 76, 0.18)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = ok ? PALETTE.gold : PALETTE.hudBorder;
    ctx.lineWidth = ok ? 2 : 1;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w, b.h);
    ctx.fillStyle = ok ? PALETTE.text : PALETTE.muted;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label + '  [' + b.key + ']', b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.textAlign = 'left';
  }
  // A one-line hint early on day 1.
  if (s.day === 1 && s.time < 0.35 && s.gathered < 3) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WASD / arrows to move  ·  Space or click to gather & attack  ·  F builds the campfire', FIELD.width / 2, 648);
    ctx.textAlign = 'left';
  }
  void time;
}

function buttonEnabled(id, s) {
  if (id === 'fire') {
    if (!s.fire.built) return s.inventory.wood >= FIRE.woodCost && s.inventory.stone >= FIRE.stoneCost;
    if (!s.fire.lit) return s.inventory.wood >= FIRE.relightWood;
    return s.inventory.wood >= 1 && s.fire.fuel < FIRE.fuelMax;
  }
  if (id === 'wall') return s.inventory.wood >= WALL.woodCost;
  if (id === 'eatBerry') return s.inventory.berry >= 1;
  if (id === 'eatMeat') return s.inventory.meat >= 1;
  return false;
}

function panel(ctx, w, h, title, lines, accent) {
  const pw = 560;
  const ph = 110 + lines.length * 30;
  const px = (w - pw) / 2;
  const py = (h - ph) / 2;
  ctx.fillStyle = 'rgba(8, 10, 18, 0.35)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = accent || PALETTE.panelBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, w / 2, py + 52);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.muted;
  lines.forEach((line, i) => {
    ctx.fillText(line, w / 2, py + 92 + i * 30);
  });
  ctx.textAlign = 'left';
}

export function render(ctx, world, opts) {
  const { width, height, time, mode, muted, announce, best } = opts;
  const s = world.state;
  const scale = Math.min(width / FIELD.width, height / FIELD.height);
  const ox = (width - FIELD.width * scale) / 2;
  const oy = (height - FIELD.height * scale) / 2;
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  const daylight = daylightAt(s.time);
  // Ground.
  ctx.fillStyle = PALETTE.grassA;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Patches of darker and drier grass.
  ctx.fillStyle = PALETTE.grassB;
  for (let i = 0; i < 14; i += 1) {
    const t = s.tufts[i * 9];
    ellipse(ctx, t.x, t.y, 90, 46);
  }
  ctx.fillStyle = PALETTE.grassDry;
  for (let i = 0; i < 6; i += 1) {
    const t = s.tufts[i * 17 + 3];
    ellipse(ctx, t.x, t.y, 60, 30);
  }
  // Grass tufts and flowers.
  for (const t of s.tufts) {
    if (t.kind === 0) {
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.lineTo(t.x - 3, t.y - 7);
      ctx.moveTo(t.x + 2, t.y);
      ctx.lineTo(t.x + 4, t.y - 8);
      ctx.stroke();
    } else if (t.kind === 1) {
      ctx.fillStyle = '#e8e0a0';
      circle(ctx, t.x, t.y - 4, 2.5);
    } else {
      ctx.strokeStyle = 'rgba(200,180,90,0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.lineTo(t.x + 3, t.y - 8);
      ctx.stroke();
    }
  }
  // The dirt clearing around the fire ring.
  ctx.fillStyle = PALETTE.dirt;
  ellipse(ctx, FIRE_RING.x, FIRE_RING.y + 6, 120, 70);
  ctx.fillStyle = PALETTE.dirtDark;
  ellipse(ctx, FIRE_RING.x, FIRE_RING.y + 10, 84, 46);
  // The pond, top right.
  ctx.fillStyle = PALETTE.pondDeep;
  ellipse(ctx, s.pond.x, s.pond.y, s.pond.radius, s.pond.radius * 0.72);
  ctx.fillStyle = PALETTE.pond;
  ellipse(ctx, s.pond.x, s.pond.y, s.pond.radius - 12, s.pond.radius * 0.72 - 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(s.pond.x - 20, s.pond.y - 12, 34, 10, -0.2, 0, TAU);
  ctx.stroke();
  // Reeds at the pond's edge.
  ctx.strokeStyle = '#2f6b2f';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i += 1) {
    const a = Math.PI * (0.15 + i * 0.14);
    const rx = s.pond.x + Math.cos(a) * (s.pond.radius - 4);
    const ry = s.pond.y + Math.sin(a) * (s.pond.radius * 0.72 - 2);
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + 2, ry - 16);
    ctx.stroke();
  }
  // The valley's resources.
  for (const t of s.trees) if (t.alive) drawTree(ctx, t, time);
  for (const r of s.rocks) if (r.alive) drawRock(ctx, r);
  for (const b of s.bushes) if (b.alive) drawBush(ctx, b, time);
  for (const w of s.walls) drawWall(ctx, w);
  drawFireRing(ctx, s.fire, time);
  // The ranger and the wolves.
  drawPlayer(ctx, s.player, time);
  for (const w of s.wolves) drawWolf(ctx, w, time);
  // Particles.
  for (const p of s.particles) {
    if (!p.active) continue;
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    circle(ctx, p.x, p.y, p.size);
  }
  ctx.globalAlpha = 1;
  // Rain, if it is raining.
  if (s.rain.raining) {
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const drop of s.rain.drops) {
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x + 6, drop.y + 16);
    }
    ctx.stroke();
  }
  // Night: a lightmap punched with holes at the fire and the ranger.
  if (daylight < 1) {
    if (!lightCanvas) {
      lightCanvas = document.createElement('canvas');
      lightCanvas.width = FIELD.width;
      lightCanvas.height = FIELD.height;
    }
    const lctx = lightCanvas.getContext('2d');
    lctx.clearRect(0, 0, FIELD.width, FIELD.height);
    lctx.fillStyle = 'rgba(6, 10, 26, ' + (0.58 * (1 - daylight)).toFixed(3) + ')';
    lctx.fillRect(0, 0, FIELD.width, FIELD.height);
    lctx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, strength) => {
      const g = lctx.createRadialGradient(x, y, r * 0.15, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, r, 0, TAU);
      lctx.fill();
    };
    if (s.fire.built && s.fire.lit) hole(FIRE_RING.x, FIRE_RING.y, FIRE.lightRadius + 70, 0.95);
    hole(s.player.x, s.player.y, 110, 0.55);
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
    // The flame burns bright after the dark, and wolf eyes glow in it.
    drawFlame(ctx, time, s.fire);
    for (const w of s.wolves) drawWolfEyes(ctx, w);
  } else {
    drawFlame(ctx, time, s.fire);
  }
  drawHUD(ctx, s, time, muted);
  ctx.restore();
  // Mode overlays, in screen space.
  if (mode === 'title') {
    const titleLines = [
      'A ranger, a valley, five nights.',
      'Gather wood, stone and berries by day. Build a campfire before dark.',
      'The shade wolves will not step into firelight — keep it burning.',
      'Survive to the dawn of day 6.  ·  Click or press Space to begin.',
    ];
    if (best > 0) titleLines.push('Best score so far: ' + best);
    panel(ctx, width, height, 'EMBERFALL VALE', titleLines, PALETTE.gold);
  } else if (mode === 'paused') {
    panel(ctx, width, height, 'PAUSED', [
      'The valley waits. Press P or click II to carry on.',
      'WASD move · Space gather & attack · F campfire · B wall',
      'E eat a berry · Q eat meat · M mute',
    ]);
  } else if (mode === 'over') {
    panel(ctx, width, height, 'THE VALE CLAIMS YOU', [
      'You fell on day ' + s.day + ' — score ' + s.score + '.',
      'Wolves slain: ' + s.wolvesSlain + ' · gathered: ' + s.gathered + '.',
      'Press Space or click to try again.',
    ], PALETTE.heart);
  } else if (mode === 'won') {
    panel(ctx, width, height, 'DAWN OF DAY 6', [
      'Five nights survived — the vale is yours. Score ' + s.score + '.',
      'Wolves slain: ' + s.wolvesSlain + ' · gathered: ' + s.gathered + '.',
      'Press Space or click to play again.',
    ], PALETTE.gold);
  }
  if (announce) {
    ctx.fillStyle = 'rgba(8, 10, 18, 0.75)';
    const aw = ctx.measureText(announce).width + 48;
    ctx.fillRect((width - aw) / 2, 84, aw, 40);
    ctx.strokeStyle = PALETTE.gold;
    ctx.strokeRect((width - aw) / 2 + 0.5, 84.5, aw, 40);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(announce, width / 2, 110);
    ctx.textAlign = 'left';
  }
  return { scale, ox, oy, buttons: BUTTONS };
}
