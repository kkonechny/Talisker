// Pure level data for the three Vancouver stages.
// No `window`/`document`/`fetch` references — must import cleanly in Node.
//
// Coordinate system: the world is one screen tall (180px), so world Y equals
// screen Y and the camera only scrolls horizontally. `GROUND_TOP` is the top
// edge of the sea-wall / boardwalk / beach that runs along the bottom; every
// raised platform is a solid whose top edge sits above it.
//
// Layout budget (derived from js/physics.js): a jump rises ~57px and carries
// the cat ~78px horizontally, so authored gaps stay <= 80px and every raised
// platform has a step-up no more than ~48px below it. tests/levels.test.mjs
// enforces the looser brief limits (64px climb / 96px gap).

export const SCREEN_W = 320;
export const SCREEN_H = 180;
/** Top edge of the ground strip; the player spawns standing on it. */
export const GROUND_TOP = 152;
/** Ground strip thickness (reaches the bottom of the screen). */
export const GROUND_H = SCREEN_H - GROUND_TOP;
/** Player spawn x (left edge of the 20x14 body). */
export const SPAWN_X = 16;
/** Distance from the right edge at which the level-end trigger fires. */
export const END_ZONE = 200;

/** A ground segment: full-height floor from `x` to `x + w`. */
function ground(x, w) {
  return { x, y: GROUND_TOP, w, h: GROUND_H };
}

/** A raised platform 8px thick whose *top* edge is at `y`. */
function plat(x, y, w) {
  return { x, y, w, h: 8 };
}

export const LEVELS = [
  // -------------------------------------------------------------------------
  // 1 — Stanley Park Seawall. Wide, gentle, forgiving gaps; gulls patrol the
  // rail and a couple of bike carts trundle along the path.
  // -------------------------------------------------------------------------
  {
    name: 'Stanley Park Seawall',
    subtitle: 'Sun off the water, gulls off the rail',
    widthPx: 2400,
    parTime: 120,
    skyColors: ['#8fb8d8', '#cfe6f2'],
    parallax: [
      { kind: 'mountains', color: '#6e8ea8', amplitude: 22, speed: 0.2 },
      { kind: 'sea', color: '#2e6b8a', amplitude: 6, speed: 0.5 },
      { kind: 'trees', color: '#3f6b45', amplitude: 14, speed: 0.8 },
    ],
    solids: [
      ground(0, 560),
      ground(608, 440),
      ground(1104, 420),
      ground(1572, 828),
      plat(120, 120, 48),
      plat(210, 104, 40),
      plat(330, 120, 56),
      plat(460, 112, 40),
      plat(660, 120, 48),
      plat(760, 96, 40),
      plat(870, 120, 56),
      plat(980, 112, 32),
      plat(1150, 116, 48),
      plat(1250, 92, 40),
      plat(1350, 120, 56),
      plat(1450, 104, 40),
      plat(1620, 120, 48),
      plat(1720, 100, 40),
      plat(1840, 120, 64),
      plat(1960, 112, 40),
      plat(2060, 96, 48),
      plat(2200, 120, 56),
    ],
    spawns: {
      reflections: [
        [60, 138], [140, 110], [200, 138], [230, 94], [300, 138], [350, 110],
        [420, 138], [478, 102], [520, 138], [640, 138], [678, 110], [780, 86],
        [830, 138], [890, 110], [1000, 102], [1130, 138], [1170, 106],
        [1268, 82], [1370, 110], [1466, 94], [1600, 138], [1740, 90],
        [1860, 110], [1975, 102], [2075, 86], [2220, 110], [2300, 138],
      ],
      strings: [
        [200, 146], [470, 106], [520, 146], [760, 90],
        [900, 146], [1160, 110], [1700, 146], [2210, 114],
      ],
      bills: [[1255, 80]],
      hazards: [
        ['gull', 300, 110, 260, 380],
        ['gull', 700, 100, 660, 790],
        ['cart', 920, 140, 870, 1010],
        ['gull', 1180, 96, 1140, 1270],
        ['gull', 1650, 104, 1610, 1740],
        ['cart', 1850, 140, 1800, 1940],
        ['gull', 2100, 100, 2050, 2190],
      ],
    },
    checkpoints: [640, 1200, 1800],
    bossType: 'prism',
  },

  // -------------------------------------------------------------------------
  // 2 — Granville Island Market. Stacked stalls and awnings: more verticality,
  // raccoons under the tables, produce carts on the concrete.
  // -------------------------------------------------------------------------
  {
    name: 'Granville Island Market',
    subtitle: 'Awnings, raccoons and runaway carts',
    widthPx: 2800,
    parTime: 130,
    skyColors: ['#84b0cf', '#d8e3ea'],
    parallax: [
      { kind: 'mountains', color: '#7a93a8', amplitude: 18, speed: 0.2 },
      { kind: 'skyline', color: '#5b6b80', amplitude: 26, speed: 0.5 },
      { kind: 'stalls', color: '#a8563f', amplitude: 12, speed: 0.8 },
    ],
    solids: [
      ground(0, 520),
      ground(576, 400),
      ground(1040, 460),
      ground(1556, 480),
      ground(2100, 700),
      plat(100, 120, 48),
      plat(190, 96, 40),
      plat(280, 120, 56),
      plat(380, 100, 40),
      plat(450, 124, 48),
      plat(600, 124, 48),
      plat(690, 100, 40),
      plat(780, 76, 40),
      plat(880, 104, 48),
      plat(1060, 120, 48),
      plat(1150, 96, 48),
      plat(1250, 120, 56),
      plat(1350, 92, 40),
      plat(1440, 116, 48),
      plat(1580, 124, 48),
      plat(1670, 100, 40),
      plat(1760, 76, 48),
      plat(1870, 104, 40),
      plat(1960, 124, 48),
      plat(2120, 120, 56),
      plat(2220, 96, 40),
      plat(2320, 120, 48),
      plat(2420, 100, 40),
      plat(2520, 124, 56),
      plat(2640, 108, 48),
    ],
    spawns: {
      reflections: [
        [60, 138], [124, 110], [200, 86], [300, 110], [360, 138], [395, 90],
        [470, 114], [500, 138], [620, 114], [700, 90], [790, 66], [830, 138],
        [900, 94], [950, 138], [1070, 110], [1160, 86], [1270, 110],
        [1360, 82], [1450, 106], [1490, 138], [1600, 114], [1690, 90],
        [1780, 66], [1890, 94], [1980, 114], [2010, 138], [2140, 110],
        [2240, 86], [2340, 110], [2440, 90], [2545, 114], [2660, 98],
        [2740, 138],
      ],
      strings: [
        [240, 146], [600, 118], [790, 70], [1100, 146],
        [1360, 86], [1770, 70], [2300, 146],
      ],
      bills: [[2225, 84]],
      hazards: [
        ['raccoon', 300, 142, 250, 400],
        ['cart', 640, 140, 590, 740],
        ['raccoon', 900, 142, 850, 950],
        ['raccoon', 1200, 142, 1120, 1300],
        ['cart', 1650, 140, 1600, 1800],
        ['raccoon', 1900, 142, 1850, 1990],
        ['cart', 2300, 140, 2200, 2450],
        ['raccoon', 2600, 142, 2550, 2700],
      ],
    },
    checkpoints: [700, 1300, 2200],
    bossType: 'disco',
  },

  // -------------------------------------------------------------------------
  // 3 — English Bay Sunset. Longest stage, widest gaps, tallest climbs; crows
  // instead of gulls and concession carts on the sand.
  // -------------------------------------------------------------------------
  {
    name: 'English Bay Sunset',
    subtitle: 'Low sun, long shadows, loud crows',
    widthPx: 3200,
    parTime: 140,
    skyColors: ['#7a4f8a', '#f2a65a'],
    parallax: [
      { kind: 'mountains', color: '#5d5a86', amplitude: 20, speed: 0.2 },
      { kind: 'sea', color: '#2e5f8a', amplitude: 6, speed: 0.5 },
      { kind: 'skyline', color: '#3a3350', amplitude: 24, speed: 0.8 },
    ],
    solids: [
      ground(0, 480),
      ground(552, 380),
      ground(1004, 400),
      ground(1484, 420),
      ground(1984, 440),
      ground(2496, 704),
      plat(90, 124, 40),
      plat(170, 100, 40),
      plat(250, 120, 48),
      plat(340, 96, 40),
      plat(420, 120, 40),
      plat(570, 124, 40),
      plat(650, 100, 40),
      plat(730, 76, 40),
      plat(820, 104, 48),
      plat(890, 124, 40),
      plat(1020, 120, 40),
      plat(1100, 96, 40),
      plat(1180, 120, 48),
      plat(1270, 92, 40),
      plat(1350, 116, 40),
      plat(1500, 124, 40),
      plat(1580, 100, 40),
      plat(1660, 76, 40),
      plat(1750, 104, 40),
      plat(1830, 124, 48),
      plat(2000, 120, 40),
      plat(2080, 96, 40),
      plat(2160, 120, 48),
      plat(2250, 92, 40),
      plat(2340, 116, 40),
      plat(2520, 124, 48),
      plat(2610, 100, 40),
      plat(2700, 120, 48),
      plat(2790, 96, 40),
      plat(2880, 120, 48),
      plat(2970, 104, 40),
      plat(3060, 124, 48),
    ],
    spawns: {
      reflections: [
        [50, 138], [100, 114], [180, 90], [265, 110], [350, 86], [430, 110],
        [460, 138], [590, 114], [665, 90], [745, 66], [835, 94], [905, 114],
        [1035, 110], [1115, 86], [1195, 110], [1285, 82], [1365, 106],
        [1395, 138], [1515, 114], [1595, 90], [1675, 66], [1765, 94],
        [1845, 114], [2015, 110], [2095, 86], [2175, 110], [2265, 82],
        [2355, 106], [2535, 114], [2625, 90], [2715, 110], [2805, 86],
        [2895, 110], [2985, 94], [3075, 114], [3150, 138],
      ],
      strings: [
        [220, 146], [740, 70], [1190, 114], [1670, 70], [2170, 114], [2900, 114],
      ],
      bills: [[1275, 84], [2255, 84]],
      hazards: [
        ['crow', 280, 104, 240, 360],
        ['cart', 600, 140, 560, 880],
        ['crow', 700, 92, 650, 800],
        ['crow', 1150, 100, 1100, 1260],
        ['cart', 1520, 140, 1490, 1850],
        ['crow', 1620, 92, 1560, 1720],
        ['crow', 2100, 100, 2050, 2220],
        ['cart', 2550, 140, 2510, 2900],
        ['crow', 2750, 96, 2700, 2880],
      ],
    },
    checkpoints: [700, 1200, 1700, 2600],
    bossType: 'glare',
  },
];

export default LEVELS;
