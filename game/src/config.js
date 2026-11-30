// Every tuning number and colour in one place. The world is a fixed 1280x720
// logical field; the renderer scales it to the window, so no rule below
// depends on the screen size.
//
// Emberfall Vale: a ranger stranded in a valley. Gather wood, stone and
// berries by day; build and keep a campfire burning; at night the shade
// wolves come out of the dark. Survive five nights to see the dawn of day 6.

export const FIELD = { width: 1280, height: 720 };

// The simulation's fixed step, in seconds: 60 updates a second whatever the
// display's rate.
export const STEP = 1 / 60;

// One full day (dawn to dawn), in seconds. Night is the middle 40% of it.
export const DAY_LENGTH = 80;
export const NIGHT_START = 0.55; // fraction of the day when night falls
export const NIGHT_END = 0.95; // fraction when dawn breaks
export const DAYS_TO_WIN = 5; // survive this many nights; dawn of day 6 wins

export const PLAYER = {
  radius: 16,
  speed: 230,
  // Axe reach: how far away a tree, rock, bush or wolf can be gathered or hit.
  reach: 78,
  swingSeconds: 0.28,
  invulnerable: 1.0,
  biteKnockback: 260,
};

export const VITALS = {
  healthMax: 100,
  hungerMax: 100,
  hungerDrain: 0.38, // per second
  starveDamage: 2.5, // health per second while hunger is 0
  dayHeal: 1.6, // health per second in daylight while hunger is above half
  fireHeal: 2.0, // health per second near a lit campfire at night
  berryHunger: 26,
  berryHealth: 2,
  meatHunger: 48,
  meatHealth: 10,
};

export const TREE = { hp: 3, woodPerHit: 1, woodBonus: 2, regrowPerDawn: 2 };
export const ROCK = { hp: 3, stonePerHit: 1, stoneBonus: 2 };
export const BUSH = { berries: 2, berryYield: 2 };

export const FIRE = {
  woodCost: 5,
  stoneCost: 3,
  relightWood: 2,
  lightRadius: 190,
  fuelMax: 100,
  fuelDrain: 0.8, // per second while lit (~2 minutes a full tank)
  fuelPerWood: 45, // fuel gained by feeding one wood
  healRadius: 150,
};

export const WALL = { woodCost: 3, hp: 6, width: 54, height: 18 };

export const WOLF = {
  radius: 15,
  speed: 148,
  speedPerNight: 7,
  hp: 3,
  biteDamage: 10,
  biteCooldown: 1.0,
  meatDrop: 2,
  // Wolves will not step inside a lit campfire's light; they pace at its edge.
  fireMargin: 14,
};

// How many wolves the night brings: 1 + the night number (night 1: 2, ...).
export const wolvesForNight = (night) => 1 + night;

export const SCORE = {
  perDay: 100,
  perWolf: 15,
  perGather: 2,
  perBuild: 25,
};

export const PALETTE = {
  backdrop: '#10141c',
  grassA: '#4a7a3f',
  grassB: '#3f6d37',
  grassDry: '#6d7a3a',
  dirt: '#8a6b46',
  dirtDark: '#6f5638',
  pond: '#3f7d9e',
  pondDeep: '#2f5f7d',
  treeTrunk: '#6b4a2b',
  treeLeaf: '#2f6b2f',
  treeLeaf2: '#3f8a35',
  treeAutumn: '#c47a2e',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berryLeaf: '#2e6b2e',
  berry: '#d43d4f',
  fireRing: '#7d7d84',
  fireOuter: '#ff9a2e',
  fireInner: '#ffd94d',
  ember: '#ff6b1a',
  player: '#2e7d4f',
  playerHood: '#1f5c39',
  playerSkin: '#e8b98a',
  axe: '#c9c9cf',
  wolf: '#3a3a4d',
  wolfDark: '#2a2a38',
  wolfEye: '#ff5a3c',
  wall: '#7a5a34',
  wallDark: '#5f4526',
  hudBg: 'rgba(12, 16, 24, 0.72)',
  hudBorder: 'rgba(255, 255, 255, 0.16)',
  text: '#f2f0e6',
  muted: '#b9bfae',
  gold: '#f2c94c',
  heart: '#e5484d',
  hunger: '#f2a03d',
  panel: '#1c2230',
  panelBorder: '#3a4358',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberfall-vale.best';

/** The fire ring's centre: the one place a campfire can be built. */
export const FIRE_RING = { x: 640, y: 372, radius: 30 };

/** Where the ranger starts, beside the fire ring. */
export const SPAWN = { x: 640, y: 450 };
