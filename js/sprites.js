// 16-bit pixel art for Talisker: Ceiling Marshall.
//
// Data format: every frame is an array of equal-length strings, one character
// per pixel. A hex digit (0-f) indexes PALETTE; '.' is transparent. Index 0 is
// also transparent, so '.' and '0' are interchangeable.
//
// This module is importable in Node (no window/document at import time). Only
// drawSprite() touches the DOM, and it does so lazily on first draw.

/** 16-color palette. Index 0 is transparent (null). */
export const PALETTE = [
  null,      // 0  transparent
  '#f6ead8', // 1  cream (Talisker's coat)
  '#fdf6ec', // 2  warm white (highlight)
  '#d99a5b', // 3  orange point
  '#b5713a', // 4  dark orange point
  '#f0a8a0', // 5  pink (nose, inner ear)
  '#7ec8e3', // 6  pale blue (eyes)
  '#3a2f2a', // 7  dark outline / near-black
  '#8fb8d8', // 8  sky
  '#2e6b8a', // 9  sea
  '#f2a65a', // a  sunset
  '#b9b9c3', // b  light gray
  '#6e6e7a', // c  mid gray
  '#5aa15a', // d  green
  '#e8c04a', // e  gold
  '#c0392b', // f  red
];

// ---------------------------------------------------------------------------
// Talisker — flame point Siamese, 24x16, facing right.
//
// Chubby cream body (~2/3 of the sprite width), smallish head with big
// triangular ears, orange points on the ears / eye mask / tail / paws, pale
// blue eyes and a pink nose. Dark outline (7) traces the silhouette so the
// shape reads at 1x; the face interior stays outline-free so the eyes pop.
// ---------------------------------------------------------------------------

const CAT_IDLE_TAIL_UP = [
  '................7....7..',
  '...............747..747.',
  '..77..........745474547.',
  '.7447.........711111117.',
  '.7447.........711333317.',
  '.7117.........716636637.',
  '..71177777777771135537..',
  '...747222111111111117...',
  '...72221111111111117....',
  '..711111111111111117....',
  '..711111111111111117....',
  '..71111111111111117.....',
  '...711111111111117......',
  '...71117777771117.......',
  '...71117....71117.......',
  '...73337....73337.......',
];

const CAT_IDLE_TAIL_DOWN = [
  '................7....7..',
  '...............747..747.',
  '..............745474547.',
  '..............711111117.',
  '..............711333317.',
  '..............716636637.',
  '.......777777771135537..',
  '.....7222111111111117...',
  '...72221111111111117....',
  '..711111111111111117....',
  '..711111111111111117....',
  '.771111111111111117.....',
  '7447111111111111117.....',
  '73771117777771117.......',
  '.7471117....71117.......',
  '...73337....73337.......',
];

// Run: tail streams out behind, four-frame contact / pass / contact / pass.
const CAT_RUN_UPPER = [
  '................7....7..',
  '...............747..747.',
  '..............745474547.',
  '..............711111117.',
  '..............711333317.',
  '..............716636637.',
  '.......777777771135537..',
  '.....7222111111111117...',
  '74472221111111111117....',
  '43711111111111111117....',
  '77711111111111111117....',
  '..71111111111111117.....',
  '...711111111111117......',
  '...71117777771117.......',
];

const CAT_RUN = [
  // contact: back leg trailing, front leg reaching
  [...CAT_RUN_UPPER, '.7117.........7117......', '7337...........7337.....'],
  // pass: legs gathered forward under the body
  [...CAT_RUN_UPPER, '....7117....7117........', '....7337....7337........'],
  // contact: back leg driving under, front leg folded back
  [...CAT_RUN_UPPER, '......71177117..........', '......7337.7337.........'],
  // pass: mid-stride, legs half extended
  [...CAT_RUN_UPPER, '...7117......7117.......', '...7337......7337.......'],
];

const CAT_JUMP = [
  '................7....7..',
  '...............747..747.',
  '..77..........745474547.',
  '.7447.........711111117.',
  '.7447.........711333317.',
  '.7117.........716636637.',
  '..71177777777771135537..',
  '...747222111111111117...',
  '...72221111111111117....',
  '..711111111111111117....',
  '..711111111111111117....',
  '..71111111111111117.....',
  '...711111111111177337...',
  '..7117777777777777......',
  '.7337...................',
  '........................',
];

// Pounce: stretched horizontal leap, forelegs reaching past the head.
const CAT_POUNCE = [
  '........................',
  '........................',
  '........................',
  '..............7....7....',
  '.............747..747...',
  '............745474547...',
  '............711111117...',
  '7447........711333317...',
  '433777777777716636637...',
  '..711111111171135537....',
  '.711111111111111117.....',
  '.71111111111111111117...',
  '.71111777777777777777...',
  '7337....................',
  '........................',
  '........................',
];

// Flop: on his back, four paws in the air, squinty happy face.
const CAT_FLOP = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '733773377337............',
  '711771177117............',
  '711771177117............',
  '.7777777777777777777777.',
  '7111111111111171135537..',
  '71111111111111717737737.',
  '71111111111111711333317.',
  '71111111111111711111117.',
  '.7777777777777745474547.',
  '...............747..747.',
];

// Wiggle: crouched butt-shift, the pre-pounce anticipation.
const CAT_WIGGLE = [
  [
    '........................',
    '........................',
    '................7....7..',
    '...............747..747.',
    '..77..........745474547.',
    '.7447.........711111117.',
    '.7447.........711333317.',
    '.7117.........716636637.',
    '..71177777777771135537..',
    '...747222111111111117...',
    '...72221111111111117....',
    '..711111111111111117....',
    '..71111111111111117.....',
    '...711111111111117......',
    '...71117777771117.......',
    '...73337....73337.......',
  ],
  [
    '........................',
    '........................',
    '................7....7..',
    '...............747..747.',
    '...77.........745474547.',
    '..7447........711111117.',
    '..7447........711333317.',
    '..7117........716636637.',
    '...7117777777771135537..',
    '....747222111111111117..',
    '....72221111111111117...',
    '...711111111111111117...',
    '...7111111111111117.....',
    '....71111111111117......',
    '....71117777711117......',
    '....73337...73337.......',
  ],
];

const CAT_VICTORY = [
  '..77...........7....7...',
  '.7447.........747..747..',
  '.7447........745474547..',
  '.7117........711111117..',
  '.7117........711333317..',
  '.7447........716636637..',
  '..7117777777771135537...',
  '...747222111111111117...',
  '...72221111111111117....',
  '..711111111111111117....',
  '..7111111111111111117...',
  '..711111111111111117....',
  '...711111111111117......',
  '...71117777771117.......',
  '...7117....71111117.....',
  '...7337.....7333337.....',
];

// ---------------------------------------------------------------------------
// Items and hazards
// ---------------------------------------------------------------------------

// Sparkle of reflected light — the thing Talisker actually chases.
const REFLECTION = [
  [
    '..6...',
    '..2...',
    '62226.',
    '..2...',
    '..6...',
    '......',
  ],
  [
    '......',
    '.6.6..',
    '..2...',
    '.6.6..',
    '......',
    '......',
  ],
];

// A loop of red string with a gold catchlight.
const STRING = [
  [
    '...faaf...',
    '..f....f..',
    '.f......f.',
    '.f......f.',
    '..f....f..',
    '...ffff...',
  ],
];

// Canadian $50: red/pink note, dark portrait dot at left, gold denomination.
const BILL = [
  [
    'ffffffffffff',
    'f5555555555f',
    'f5725555ee5f',
    'f5775555ee5f',
    'f5775555555f',
    'f55555ffff5f',
    'ffffffffffff',
  ],
];

// Seagull: white body, gray wingtips, gold beak.
const GULL = [
  [
    '............',
    '...7....7...',
    '...72..27...',
    '....7227....',
    '....7227....',
    '.722222272ee',
    '7b22222227..',
    '7bb222227...',
    '..77777.....',
    '............',
  ],
  [
    '............',
    '............',
    '............',
    '............',
    '....7777....',
    '.722222272ee',
    '7b22222227..',
    '7bb222227...',
    '..72..27....',
    '.7......7...',
  ],
];

// Crow: near-black with gray sheen and a gold eye.
const CROW = [
  [
    '............',
    '...7....7...',
    '...7c..c7...',
    '....7cc7....',
    '....7cc7....',
    '.7777777e7cc',
    '7c77777777..',
    '7cc777777...',
    '..77777.....',
    '............',
  ],
  [
    '............',
    '............',
    '............',
    '............',
    '....7777....',
    '.7777777e7cc',
    '7c77777777..',
    '7cc777777...',
    '..7c..c7....',
    '.7......7...',
  ],
];

// Raccoon: gray, bandit mask with white eye dots, ringed bushy tail.
const RACCOON = [
  [
    '................',
    '.7c.c7..........',
    '.7cccc7....777..',
    '7777777c..7ccc7.',
    '727277ccccc77777',
    '7ccccccccccc7cc7',
    '.7cccccccccc777.',
    '..7ccccccccc7...',
    '..7cc7.7cc7.....',
    '..7777.7777.....',
  ],
  [
    '................',
    '.7c.c7..........',
    '.7cccc7....777..',
    '7777777c..7ccc7.',
    '727277ccccc77777',
    '7ccccccccccc7cc7',
    '.7cccccccccc777.',
    '..7ccccccccc7...',
    '...7cc7.7cc7....',
    '...7777.7777....',
  ],
];

// Vendor cart.
const CART = [
  [
    '..........77777.',
    '..............7.',
    '..............7.',
    '.77777777777777.',
    '.7cccccccccccc7.',
    '.7c7c7c7c7c7c77.',
    '.7cccccccccccc7.',
    '.77777777777777.',
    '...7........7...',
    '...7........7...',
    '..7b7......7b7..',
    '..777......777..',
  ],
];

/** All sprite frame data, keyed by name. */
export const SPRITES = {
  cat_idle: [CAT_IDLE_TAIL_UP, CAT_IDLE_TAIL_DOWN],
  cat_run: CAT_RUN,
  cat_jump: [CAT_JUMP],
  cat_pounce: [CAT_POUNCE],
  cat_flop: [CAT_FLOP],
  cat_wiggle: CAT_WIGGLE,
  cat_victory: [CAT_VICTORY],
  reflection: REFLECTION,
  string: STRING,
  bill: BILL,
  gull: GULL,
  crow: CROW,
  raccoon: RACCOON,
  cart: CART,
};

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

/** `name|index|flip` -> offscreen canvas. Populated lazily on first draw. */
const frameCache = new Map();

/**
 * Wrap an arbitrary frame number into a valid index for `name`. Callers are
 * expected to pass a free-running animation counter, so this is the single
 * place that normalizes it — everything downstream (including the frame cache
 * key) must use the wrapped index, or the cache would grow without bound.
 * Pure: safe to call in Node.
 */
export function frameIndex(name, frame) {
  const frames = SPRITES[name];
  if (!frames) throw new Error(`sprites: unknown sprite "${name}"`);
  const n = frames.length;
  const f = Number.isFinite(frame) ? Math.floor(frame) : 0;
  return ((f % n) + n) % n;
}

/**
 * Cache key for a baked frame. Exported so the wrapping contract is testable
 * without a canvas: equivalent frames must produce an identical key.
 */
export function frameCacheKey(name, frame, flip = false) {
  return `${name}|${frameIndex(name, frame)}|${flip ? 1 : 0}`;
}

function frameData(name, frame) {
  return SPRITES[name][frameIndex(name, frame)];
}

/** Pixel dimensions of a sprite. Safe to call in Node. */
export function spriteSize(name) {
  const rows = frameData(name, 0);
  return { w: rows[0].length, h: rows.length };
}

function bakeFrame(name, index, flip) {
  const rows = SPRITES[name][index];
  const w = rows[0].length;
  const h = rows.length;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  const image = c.createImageData(w, h);
  const data = image.data;

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[flip ? w - 1 - x : x];
      if (ch === '.' || ch === '0') continue;
      const color = PALETTE[parseInt(ch, 16)];
      if (!color) continue;
      const o = (y * w + x) * 4;
      data[o] = parseInt(color.slice(1, 3), 16);
      data[o + 1] = parseInt(color.slice(3, 5), 16);
      data[o + 2] = parseInt(color.slice(5, 7), 16);
      data[o + 3] = 255;
    }
  }

  c.putImageData(image, 0, 0);
  return canvas;
}

/**
 * Draw a sprite frame at integer coordinates. `frame` may be a free-running
 * animation counter; it is wrapped to a valid index first, so each
 * (name, wrapped index, flip) combination is baked to an offscreen canvas
 * exactly once and the cache stays bounded.
 */
export function drawSprite(ctx, name, frame = 0, x = 0, y = 0, flip = false) {
  const index = frameIndex(name, frame);
  const key = `${name}|${index}|${flip ? 1 : 0}`;
  let canvas = frameCache.get(key);
  if (!canvas) {
    canvas = bakeFrame(name, index, flip);
    frameCache.set(key, canvas);
  }
  ctx.drawImage(canvas, Math.round(x), Math.round(y));
}
