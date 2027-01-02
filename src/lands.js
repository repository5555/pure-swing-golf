// The other kinds of country: a desert (Ember Mesa) and a seaside links (Gannet Links), eighteen holes of each. The holes themselves,
// how the land lies, its colours, and what grows there. (What the plants look like is in flora.js. Every hole here is made up.)
import { mulberry32, distToPolyline, dist } from './util.js';
import { fbm } from './terrain.js';
import { COUNTRIES } from './countries.js';

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const LANDS = {
  desert: {
    // grass only where it's watered: this many yards of rough round the short grass, then open desert ('waste')
    rim: { fairway: 7, green: 8, tee: 4 },
    wind: 9,
    paint: { forestFloor: '#bd9068', rough: '#6f9546', deep: '#628a3f', firstCut: '#6d9f49', fairway: '#76ae50', tee: '#7cb353', bank: '#8f7a52' },
    waste: ['#c39a70', '#b5835a', '#cfae84', '#a8764f'],
    fog: [260, 2600],
    rock: [1.85, 0.98, 0.64], // the bare rock, next to the coast's grey
    bare: '#bb8d63',
    ridges: [
      { r: 720, lo: 14, hi: 105, haze: 0.4, col: 0xa05a3c, mesa: 0.85 },
      { r: 1050, lo: 60, hi: 210, haze: 0.64, col: 0x86586a, mesa: 0.6 },
    ],
  },
  links: {
    wind: 20,
    calm: 5, // (never stiller than this)
    firm: true, // the ground's hard and dry: the ball runs
    paint: { forestFloor: '#8f8f50', rough: '#7f8c48', deep: '#93934f', firstCut: '#7f9c4b', fairway: '#83aa52', tee: '#86ad54', fringe: '#7fa84c', green: '#8cbb59', bank: '#7b7a44' },
    fog: [170, 1700],
    ridges: [{ r: 1050, lo: 0, hi: 62, haze: 0.6, col: 0x5c6f52, mesa: 0 }],
  },
};

Object.assign(LANDS, COUNTRIES); // (the courses after the first three)
/** Cactus and bare ground? */
export const arid = (land) => land === 'desert' || LANDS[land]?.like === 'desert';

const DESERT = [
  {
    name: 'First Light',
    par: 4,
    seed: 211,
    line: [[0, 0], [4, -130], [16, -250], [52, -350], [78, -404]],
    fairways: [{ s: [150, 382], widths: [14, 20, 21, 18, 13] }],
    green: { rx: 15, ry: 13, rot: 0.3, slope: { x: 0.2, y: 0.26 } },
    bunkers: [[228, 20, 7.5, 4.4, 0.4], [268, -20, 7, 4.2, -0.4], [398, -16, 6.5, 3.8, 0.8], [406, 17, 6.5, 3.8, -0.5]],
    clear: 34,
    teeHeight: 5,
  },
  {
    name: 'Rattlesnake',
    par: 3,
    seed: 223,
    line: [[0, 0], [10, -172]],
    fairways: [{ s: [142, 160], widths: [10, 13] }],
    green: { rx: 17, ry: 12, rot: -0.2, slope: { x: -0.2, y: 0.22 } },
    bunkers: [[156, -19, 6.5, 3.8, 0.5], [160, 19, 6.5, 3.8, -0.6], [192, 3, 7, 3.4, 0.1]],
    clear: 38,
    teeHeight: 8,
  },
  {
    name: 'The Oasis',
    par: 5,
    seed: 227,
    line: [[0, 0], [-6, -140], [-34, -262], [-40, -372], [4, -470], [40, -524]],
    fairways: [
      { s: [410, 500], widths: [16, 18, 14] },
      { s: [160, 366], widths: [15, 21, 22, 17] },
    ],
    green: { rx: 16, ry: 13, rot: 0.2, slope: { x: 0.18, y: 0.28 } },
    bunkers: [[236, 21, 7.5, 4.4, 0.3], [276, -21, 7, 4.2, -0.5], [350, 19, 6.5, 4, 0.6], [452, -19, 6.5, 3.8, 0.2], [536, -16, 6.5, 3.8, 0.7]],
    ponds: [[512, 31, 19, 27, 0.35]],
    clear: 35,
    teeHeight: 6,
  },
  {
    // round the corner to the right: the more of it you cut off, the more desert there is to carry
    name: 'Coyote Bend',
    par: 4,
    seed: 229,
    line: [[0, 0], [-8, -120], [-4, -212], [44, -288], [122, -340]],
    fairways: [{ s: [140, 350], widths: [15, 21, 24, 20, 14] }],
    green: { rx: 15, ry: 13, rot: -0.3, slope: { x: -0.24, y: 0.2 } },
    bunkers: [[212, 23, 7.5, 4.6, 0.6], [238, 26, 6.5, 4, 0.2], [262, -21, 7, 4.2, -0.4], [366, 17, 6.5, 3.8, 0.5], [380, -17, 6.5, 3.8, -0.3]],
    clear: 35,
    teeHeight: 6,
  },
  {
    // two pieces of fairway with a dry river of sand between them
    name: 'The Wash',
    par: 4,
    seed: 233,
    line: [[0, 0], [6, -150], [-2, -290], [-26, -400], [-38, -438]],
    fairways: [
      { s: [318, 420], widths: [15, 18, 14] },
      { s: [152, 278], widths: [15, 22, 21, 14] },
    ],
    green: { rx: 17, ry: 13, rot: 0.25, slope: { x: 0.2, y: 0.24 } },
    bunkers: [[246, -21, 7, 4.2, -0.3], [256, 22, 6.5, 4, 0.5], [424, -18, 6.5, 3.8, 0.4], [434, 19, 7, 4, -0.5]],
    clear: 36,
    teeHeight: 7,
  },
  {
    // short, from high up, with sand nearly all the way round
    name: 'The Scorpion',
    par: 3,
    seed: 257,
    line: [[0, 0], [-6, -138]],
    fairways: [{ s: [112, 126], widths: [9, 11] }],
    green: { rx: 14, ry: 11, rot: 0.15, slope: { x: 0.2, y: 0.24 } },
    bunkers: [[124, -14, 5.5, 3.6, 0.6], [123, 14, 5.5, 3.6, -0.6], [142, -19, 6, 3.6, 1.2], [143, 19, 6, 3.6, -1.2], [157, 0, 7.5, 3.4, 0]],
    clear: 38,
    teeHeight: 12,
  },
  {
    name: 'Long Shadows',
    par: 5,
    seed: 263,
    line: [[0, 0], [10, -150], [42, -262], [40, -372], [-4, -474], [-22, -558]],
    fairways: [
      { s: [438, 548], widths: [15, 19, 14] },
      { s: [158, 404], widths: [15, 22, 23, 21, 16] },
    ],
    green: { rx: 16, ry: 14, rot: -0.2, slope: { x: -0.2, y: 0.26 } },
    bunkers: [[242, -22, 7.5, 4.4, 0.4], [268, 23, 7, 4.2, -0.4], [372, -21, 7, 4.2, 0.2], [470, 20, 6.5, 4, -0.6], [556, 18, 6.5, 3.8, -0.4], [562, -18, 7, 3.8, 0.5]],
    clear: 36,
    teeHeight: 7,
  },
  {
    // a big hitter can get there in one, if it goes between the sand where the fairway pinches in
    name: 'The Hourglass',
    par: 4,
    seed: 269,
    line: [[0, 0], [4, -110], [-6, -210], [-22, -306]],
    fairways: [{ s: [128, 290], widths: [17, 21, 11, 13, 17, 13] }],
    green: { rx: 14, ry: 12, rot: 0.3, slope: { x: 0.22, y: 0.22 } },
    bunkers: [[202, -17, 7, 4.4, 0.3], [205, 17, 7, 4.4, -0.3], [226, -18, 6.5, 4, -0.4], [290, 17, 6.5, 3.8, -0.5], [306, -17, 6.5, 3.8, 0.4]],
    clear: 34,
    teeHeight: 6,
  },
  {
    name: 'Ember',
    par: 4,
    seed: 271,
    line: [[0, 0], [-6, -140], [-22, -256], [-8, -356], [20, -428]],
    fairways: [{ s: [150, 412], widths: [15, 21, 23, 20, 18, 13] }],
    green: { rx: 17, ry: 14, rot: -0.25, slope: { x: -0.2, y: 0.26 } },
    bunkers: [[238, 22, 7.5, 4.4, 0.4], [262, -23, 7, 4.2, -0.3], [424, 19, 6.5, 3.8, -0.5], [444, 8, 6.5, 3.4, 0.2]],
    ponds: [[418, -31, 18, 26, 0.3]],
    clear: 36,
    teeHeight: 8,
  },
  // ——— the back nine ———
  {
    name: 'Dust Devil',
    par: 4,
    seed: 313,
    line: [[0, 0], [-8, -140], [-4, -250], [-34, -346], [-52, -398]],
    fairways: [{ s: [148, 380], widths: [15, 21, 23, 19, 14] }],
    green: { rx: 16, ry: 13, rot: 0.35, slope: { x: 0.24, y: 0.2 } },
    bunkers: [[224, -21, 7.5, 4.6, -0.3], [254, 22, 7, 4.2, 0.4], [270, 26, 6, 3.8, 0.8], [392, 18, 6.5, 3.8, -0.5], [404, -17, 6.5, 3.8, 0.4]],
    clear: 35,
    teeHeight: 6,
  },
  {
    // three pieces of fairway, each across a gully from the last
    name: 'The Three Crossings',
    par: 5,
    seed: 317,
    line: [[0, 0], [12, -150], [-6, -270], [-44, -372], [-40, -470], [-14, -545]],
    fairways: [
      { s: [462, 536], widths: [14, 18, 14] },
      { s: [318, 430], widths: [15, 21, 20, 14] },
      { s: [156, 288], widths: [15, 22, 22, 14] },
    ],
    green: { rx: 17, ry: 13, rot: -0.3, slope: { x: -0.2, y: 0.28 } },
    bunkers: [[238, 23, 7.5, 4.4, 0.5], [256, -22, 7, 4.2, -0.3], [376, 21, 7, 4.2, 0.2], [408, -19, 6.5, 4, -0.5], [546, -19, 7, 4, 0.4], [552, 19, 6.5, 3.8, -0.5]],
    clear: 36,
    teeHeight: 8,
  },
  {
    // over the one bit of water for miles
    name: 'The Watering Hole',
    par: 3,
    seed: 331,
    line: [[0, 0], [8, -164]],
    fairways: [{ s: [136, 150], widths: [11, 13] }],
    green: { rx: 18, ry: 12, rot: -0.15, slope: { x: -0.16, y: 0.24 } },
    bunkers: [[164, -24, 6.5, 3.8, 0.7], [184, -8, 7, 3.6, 0.1], [182, 14, 6.5, 3.6, -0.3]],
    ponds: [[98, 2, 36, 27, 0.1]],
    clear: 38,
    teeHeight: 7,
  },
  {
    // short, and nearly back on itself: as much desert as you dare, straight at the flag
    name: 'Roadrunner',
    par: 4,
    seed: 337,
    line: [[0, 0], [6, -110], [-2, -190], [-52, -256], [-118, -280]],
    fairways: [{ s: [124, 326], widths: [16, 22, 23, 18, 13] }],
    green: { rx: 14, ry: 12, rot: 0.4, slope: { x: 0.22, y: 0.22 } },
    bunkers: [[188, -24, 7, 4.4, 0.5], [212, -27, 6.5, 4.2, 0.1], [236, 21, 7, 4.2, -0.5], [330, 17, 6.5, 3.8, -0.4], [336, -16, 6, 3.6, 0.3]],
    clear: 35,
    teeHeight: 7,
  },
  {
    name: 'Sidewinder',
    par: 4,
    seed: 347,
    line: [[0, 0], [-16, -130], [2, -236], [38, -330], [30, -424]],
    fairways: [{ s: [146, 418], widths: [15, 20, 23, 21, 18, 13] }],
    green: { rx: 15, ry: 14, rot: -0.3, slope: { x: -0.22, y: 0.24 } },
    bunkers: [[216, 21, 7, 4.2, 0.4], [248, -21, 7.5, 4.4, -0.4], [318, 19, 6.5, 4, 0.5], [344, -20, 6.5, 4, -0.2], [428, -18, 6.5, 3.8, 0.5], [440, 17, 6.5, 3.8, -0.4]],
    clear: 35,
    teeHeight: 7,
  },
  {
    // from the top of everything: you can see all of it from up here
    name: "Hawk's Perch",
    par: 4,
    seed: 349,
    line: [[0, 0], [8, -150], [34, -262], [64, -360], [70, -384]],
    fairways: [{ s: [156, 372], widths: [17, 24, 24, 20, 14] }],
    green: { rx: 17, ry: 13, rot: 0.2, slope: { x: 0.2, y: 0.26 } },
    bunkers: [[232, -23, 7.5, 4.6, 0.2], [262, 24, 7.5, 4.6, -0.3], [300, -20, 6.5, 4, 0.6], [382, -18, 7, 4, 0.4], [392, 18, 6.5, 3.8, -0.5]],
    clear: 37,
    teeHeight: 15,
  },
  {
    // long, and the green's long too, but there's hardly any width to it
    name: "The Needle's Eye",
    par: 3,
    seed: 353,
    line: [[0, 0], [-10, -198]],
    fairways: [{ s: [150, 182], widths: [10, 12] }],
    green: { rx: 11.5, ry: 18, rot: 0.05, slope: { x: 0.12, y: 0.26 } },
    bunkers: [[184, -16, 5, 7, 0.2], [186, 16, 5, 7, -0.2], [206, -17, 4.6, 6, -0.1], [209, 17, 4.6, 6, 0.1]],
    clear: 38,
    teeHeight: 9,
  },
  {
    // two good ones will get you there, if the second carries the water
    name: 'Mirage',
    par: 5,
    seed: 359,
    line: [[0, 0], [-12, -150], [8, -270], [56, -368], [76, -450], [70, -506]],
    fairways: [
      { s: [428, 462], widths: [13, 15] },
      { s: [158, 412], widths: [16, 23, 24, 21, 15] },
    ],
    green: { rx: 17, ry: 13, rot: 0.15, slope: { x: -0.2, y: 0.26 } },
    bunkers: [[234, -22, 7.5, 4.4, 0.3], [262, 23, 7, 4.2, -0.5], [350, -21, 7, 4.2, 0.4], [520, 20, 6.5, 3.8, -0.5], [532, 2, 7.5, 3.6, 0.1], [396, 20, 6.5, 4, -0.3]],
    ponds: [[490, -25, 22, 19, 0.5]],
    clear: 36,
    teeHeight: 12,
  },
  {
    name: 'The Last of the Light',
    par: 4,
    seed: 367,
    line: [[0, 0], [10, -150], [24, -270], [4, -376], [-24, -452]],
    fairways: [{ s: [156, 444], widths: [16, 22, 24, 21, 19, 14] }],
    green: { rx: 18, ry: 14, rot: 0.25, slope: { x: 0.2, y: 0.26 } },
    bunkers: [[242, -22, 7.5, 4.6, 0.4], [258, 23, 7.5, 4.4, -0.4], [276, 27, 6, 3.8, 0.2], [398, 19, 7, 4.2, 0.3], [452, -20, 7, 4, 0.6], [462, 20, 7, 4, -0.6], [480, 2, 7.5, 3.4, 0]],
    clear: 36,
    teeHeight: 9,
  },
];

// (sea: which side it's on, and how far from the tee's line the shore runs)
const LINKS = [
  {
    name: 'Out Along the Strand',
    par: 4,
    seed: 239,
    line: [[0, 0], [-4, -130], [6, -250], [22, -350], [26, -412]],
    fairways: [{ s: [150, 392], widths: [16, 23, 24, 21, 15] }],
    green: { rx: 17, ry: 14, rot: 0.2, slope: { x: 0.24, y: 0.2 } },
    bunkers: [[224, 17, 4.4, 3.6, 0.2], [236, 22, 4, 3.4, 0.6], [262, -19, 4.6, 3.6, -0.3], [330, 14, 4.2, 3.4, 0.2], [402, -17, 4.4, 3.4, 0.3], [410, 18, 4.6, 3.6, -0.4]],
    sea: { side: 'left', at: 74 },
    clear: 34,
    teeHeight: 5,
  },
  {
    name: 'The Gull',
    par: 3,
    seed: 241,
    line: [[0, 0], [-8, -156]],
    fairways: [{ s: [124, 146], widths: [11, 15] }],
    green: { rx: 16, ry: 13, rot: -0.3, slope: { x: 0.2, y: 0.24 } },
    bunkers: [[138, -17, 4.4, 3.6, 0.3], [141, 16, 4.6, 3.6, -0.4], [160, 21, 4.2, 3.4, 0.2]],
    sea: { side: 'top', at: 60 },
    clear: 36,
    teeHeight: 7,
  },
  {
    name: 'Home by the Dunes',
    par: 5,
    seed: 251,
    line: [[0, 0], [8, -140], [38, -260], [44, -380], [14, -470], [2, -530]],
    fairways: [{ s: [160, 508], widths: [16, 23, 25, 21, 22, 20, 15] }],
    green: { rx: 17, ry: 14, rot: 0.35, slope: { x: -0.22, y: 0.24 } },
    bunkers: [[232, -19, 4.6, 3.6, 0.2], [246, 21, 4.4, 3.6, -0.3], [300, 16, 4.4, 3.4, 0.5], [392, -18, 4.6, 3.6, -0.2], [440, 17, 4.4, 3.4, 0.4], [522, -18, 4.6, 3.6, 0.3], [530, 18, 4.4, 3.4, -0.5]],
    sea: { side: 'right', at: 112 },
    clear: 35,
    teeHeight: 5,
  },
  {
    // in among the dunes, round to the left
    name: 'The Hollow',
    par: 4,
    seed: 277,
    line: [[0, 0], [6, -126], [2, -220], [-44, -304], [-104, -350]],
    fairways: [{ s: [138, 358], widths: [16, 23, 25, 21, 15] }],
    green: { rx: 16, ry: 14, rot: 0.3, slope: { x: 0.22, y: 0.22 } },
    bunkers: [[206, -20, 4.6, 3.6, 0.3], [218, -25, 4.2, 3.4, 0.7], [246, 20, 4.6, 3.6, -0.3], [312, -17, 4.4, 3.4, 0.2], [374, 17, 4.6, 3.6, -0.4], [380, -17, 4.2, 3.4, 0.3]],
    sea: { side: 'right', at: 190 },
    clear: 34,
    teeHeight: 6,
  },
  {
    // the shortest of them all, to a green no bigger than it has to be
    name: 'The Thimble',
    par: 3,
    seed: 281,
    line: [[0, 0], [6, -126]],
    fairways: [{ s: [100, 114], widths: [10, 12] }],
    green: { rx: 12, ry: 10.5, rot: 0.2, slope: { x: -0.18, y: 0.22 } },
    bunkers: [[112, -13, 4.2, 3.4, 0.4], [115, 14, 4.4, 3.4, -0.3], [131, -15, 4.2, 3.4, 0.2], [139, 9, 4.2, 3.2, 0.1]],
    sea: { side: 'left', at: 72 },
    clear: 36,
    teeHeight: 8,
  },
  {
    name: 'The Long Grass',
    par: 4,
    seed: 283,
    line: [[0, 0], [-6, -150], [-16, -280], [4, -390], [16, -446]],
    fairways: [{ s: [156, 430], widths: [16, 23, 25, 22, 20, 15] }],
    green: { rx: 18, ry: 14, rot: -0.2, slope: { x: 0.2, y: 0.2 } },
    bunkers: [[238, 21, 4.6, 3.6, 0.3], [252, 25, 4.2, 3.4, 0.6], [268, -21, 4.6, 3.6, -0.3], [392, 17, 4.4, 3.4, 0.4], [438, -19, 4.6, 3.6, 0.2]],
    sea: { side: 'left', at: 150 },
    clear: 35,
    teeHeight: 5,
  },
  {
    // short, and bent round towards the beach: the brave way's over the bunkers on the corner
    name: 'Herring Row',
    par: 4,
    seed: 293,
    line: [[0, 0], [-4, -116], [10, -206], [48, -278], [76, -318]],
    fairways: [{ s: [126, 318], widths: [16, 22, 22, 18, 14] }],
    green: { rx: 15, ry: 12, rot: -0.35, slope: { x: -0.22, y: 0.22 } },
    bunkers: [[196, 20, 4.6, 3.6, 0.2], [208, 23, 4.4, 3.6, 0.5], [221, 21, 4.4, 3.4, 0.1], [246, -19, 4.6, 3.6, -0.4], [326, 16, 4.4, 3.4, -0.3], [334, -16, 4.4, 3.4, 0.4]],
    sea: { side: 'right', at: 142 },
    clear: 34,
    teeHeight: 6,
  },
  {
    name: 'Two Tides',
    par: 5,
    seed: 307,
    line: [[0, 0], [-10, -150], [-40, -270], [-34, -384], [6, -486], [14, -548]],
    fairways: [{ s: [160, 536], widths: [16, 24, 25, 20, 23, 21, 15] }],
    green: { rx: 17, ry: 14, rot: 0.25, slope: { x: 0.22, y: 0.24 } },
    bunkers: [[236, 21, 4.6, 3.6, 0.2], [262, -21, 4.6, 3.6, -0.3], [344, 18, 4.4, 3.4, 0.3], [356, 22, 4.2, 3.4, 0.6], [452, -18, 4.4, 3.4, -0.3], [540, 18, 4.6, 3.6, -0.4], [550, -18, 4.4, 3.4, 0.3]],
    sea: { side: 'left', at: 138 },
    clear: 35,
    teeHeight: 6,
  },
  {
    name: 'Lantern Light',
    par: 4,
    seed: 311,
    line: [[0, 0], [8, -140], [22, -256], [12, -360], [-6, -420]],
    fairways: [{ s: [150, 404], widths: [16, 23, 24, 22, 20, 15] }],
    green: { rx: 18, ry: 15, rot: 0.2, slope: { x: -0.22, y: 0.22 } },
    bunkers: [[230, -20, 4.6, 3.6, 0.3], [244, 21, 4.6, 3.6, -0.3], [256, 24, 4.2, 3.4, 0.4], [350, -16, 4.4, 3.4, 0.3], [414, 19, 4.6, 3.6, -0.3], [422, -19, 4.4, 3.4, 0.4]],
    sea: { side: 'right', at: 122 },
    clear: 35,
    teeHeight: 6,
  },
  // ——— the back nine ———
  {
    name: 'The Turn for Home',
    par: 4,
    seed: 373,
    line: [[0, 0], [-6, -140], [-24, -256], [-20, -352], [-8, -394]],
    fairways: [{ s: [148, 378], widths: [16, 23, 25, 21, 15] }],
    green: { rx: 17, ry: 14, rot: -0.25, slope: { x: 0.22, y: 0.22 } },
    bunkers: [[218, 19, 4.6, 3.6, 0.2], [232, 24, 4.2, 3.4, 0.5], [258, -20, 4.6, 3.6, -0.3], [338, -16, 4.2, 3.4, 0.2], [388, 18, 4.6, 3.6, -0.3], [398, -18, 4.4, 3.4, 0.4]],
    sea: { side: 'right', at: 96 },
    clear: 34,
    teeHeight: 6,
  },
  {
    name: "The Smuggler's Path",
    par: 4,
    seed: 379,
    line: [[0, 0], [10, -130], [-4, -240], [-42, -336], [-62, -412]],
    fairways: [{ s: [150, 412], widths: [15, 22, 24, 21, 19, 14] }],
    green: { rx: 16, ry: 14, rot: 0.35, slope: { x: -0.2, y: 0.24 } },
    bunkers: [[226, -20, 4.6, 3.6, 0.3], [240, -24, 4.2, 3.4, 0.6], [256, 21, 4.6, 3.6, -0.3], [356, 17, 4.4, 3.4, 0.2], [424, -18, 4.6, 3.6, 0.3], [432, 17, 4.4, 3.4, -0.4]],
    sea: { side: 'left', at: 148 },
    clear: 35,
    teeHeight: 6,
  },
  {
    // pots all the way round: on the green or in one of them
    name: 'The Lobster Pots',
    par: 3,
    seed: 383,
    line: [[0, 0], [-8, -170]],
    fairways: [{ s: [132, 152], widths: [9, 12] }],
    green: { rx: 15, ry: 13, rot: 0.1, slope: { x: 0.18, y: 0.2 } },
    bunkers: [[152, -14, 4.2, 3.4, 0.3], [151, 13, 4.2, 3.4, -0.3], [166, -20, 4.4, 3.4, 0.1], [168, 20, 4.4, 3.4, 0.2], [184, -14, 4.2, 3.2, 0.5], [187, 12, 4.2, 3.2, -0.4]],
    sea: { side: 'right', at: 78 },
    clear: 36,
    teeHeight: 7,
  },
  {
    // the beach all down the one side
    name: 'The Long Strand',
    par: 5,
    seed: 389,
    line: [[0, 0], [-4, -150], [14, -280], [36, -396], [30, -490], [14, -560]],
    fairways: [{ s: [160, 548], widths: [16, 24, 25, 22, 23, 20, 15] }],
    green: { rx: 17, ry: 15, rot: 0.2, slope: { x: 0.22, y: 0.24 } },
    bunkers: [[238, 20, 4.6, 3.6, 0.3], [252, 24, 4.2, 3.4, 0.6], [286, -20, 4.6, 3.6, -0.2], [382, 19, 4.6, 3.6, 0.3], [404, -18, 4.4, 3.4, 0.4], [470, 17, 4.4, 3.4, -0.3], [556, -18, 4.6, 3.6, 0.3], [564, 18, 4.4, 3.4, -0.4]],
    sea: { side: 'left', at: 84 },
    clear: 34,
    teeHeight: 6,
  },
  {
    name: 'Two Dunes',
    par: 4,
    seed: 397,
    line: [[0, 0], [-8, -126], [0, -216], [42, -296], [88, -340]],
    fairways: [{ s: [136, 342], widths: [16, 23, 24, 20, 14] }],
    green: { rx: 15, ry: 13, rot: -0.3, slope: { x: -0.22, y: 0.22 } },
    bunkers: [[204, 21, 4.6, 3.6, 0.3], [218, 25, 4.4, 3.4, 0.6], [242, -20, 4.6, 3.6, -0.4], [318, 16, 4.2, 3.4, 0.3], [352, -17, 4.6, 3.6, 0.3], [362, 16, 4.2, 3.4, -0.4]],
    sea: { side: 'left', at: 170 },
    clear: 33,
    teeHeight: 7,
  },
  {
    // straight out at the sea, into whatever it's sending
    name: 'The Puffin',
    par: 3,
    seed: 401,
    line: [[0, 0], [10, -190]],
    fairways: [{ s: [138, 178], widths: [11, 15] }],
    green: { rx: 18, ry: 14, rot: 0.25, slope: { x: -0.18, y: 0.22 } },
    bunkers: [[170, -19, 4.6, 3.6, 0.3], [176, 20, 4.6, 3.6, -0.3], [158, 15, 4.2, 3.4, 0.2], [198, -21, 4.4, 3.4, 0.4]],
    sea: { side: 'top', at: 52 },
    clear: 36,
    teeHeight: 9,
  },
  {
    // wide open, but for three little bunkers right where you'd want to be
    name: 'The Three Sisters',
    par: 4,
    seed: 409,
    line: [[0, 0], [4, -130], [-6, -240], [-14, -338]],
    fairways: [{ s: [130, 322], widths: [18, 27, 29, 22, 15] }],
    green: { rx: 14, ry: 12, rot: 0.3, slope: { x: 0.24, y: 0.2 } },
    bunkers: [[214, -7, 4, 3.2, 0.2], [224, 2, 4, 3.2, -0.2], [215, 11, 4, 3.2, 0.3], [282, -19, 4.4, 3.4, 0.4], [330, 16, 4.6, 3.6, -0.4], [340, -16, 4.4, 3.4, 0.3]],
    sea: { side: 'right', at: 128 },
    clear: 36,
    teeHeight: 6,
  },
  {
    name: 'The Skerries',
    par: 5,
    seed: 419,
    line: [[0, 0], [8, -150], [-8, -272], [-52, -374], [-76, -458], [-72, -514]],
    fairways: [{ s: [158, 510], widths: [16, 24, 25, 21, 22, 19, 14] }],
    green: { rx: 16, ry: 13, rot: -0.3, slope: { x: 0.2, y: 0.26 } },
    bunkers: [[232, -21, 4.6, 3.6, 0.2], [248, 21, 4.6, 3.6, -0.3], [330, -20, 4.4, 3.4, 0.5], [344, -24, 4.2, 3.4, 0.2], [436, 18, 4.6, 3.6, -0.2], [460, -17, 4.4, 3.4, 0.4], [528, 18, 4.6, 3.6, -0.4], [534, -17, 4.4, 3.4, 0.4]],
    sea: { side: 'left', at: 172 },
    clear: 35,
    teeHeight: 7,
  },
  {
    name: 'The Harbour Wall',
    par: 4,
    seed: 421,
    line: [[0, 0], [-8, -146], [-2, -270], [18, -376], [20, -438]],
    fairways: [{ s: [154, 424], widths: [16, 24, 25, 22, 21, 16] }],
    green: { rx: 19, ry: 15, rot: -0.15, slope: { x: 0.2, y: 0.24 } },
    bunkers: [[234, 20, 4.6, 3.6, 0.3], [248, -21, 4.6, 3.6, -0.3], [262, -25, 4.2, 3.4, 0.4], [366, 17, 4.4, 3.4, 0.3], [430, -20, 4.6, 3.6, 0.3], [440, 21, 4.6, 3.6, -0.3], [420, 15, 4.2, 3.2, 0.2]],
    sea: { side: 'left', at: 92 },
    clear: 36,
    teeHeight: 7,
  },
];

/** The holes of each, set out by course.js's localize. */
export const landHoles = (localize) =>
  Object.fromEntries(
    Object.entries({ desert: DESERT, links: LINKS }).map(([land, list]) => [
      land,
      list.map((d) => {
        const { frame, ...h } = localize(d);
        return { ...h, land, sea: d.sea };
      }),
    ])
  );

/**
 * The links' ground at a spot: { h, d, … } as world.js's worldAt gives it. A sandy shore on one side, low ground along the line of
 * play, and dunes heaped up either side of it (lower towards the sea, so you see over them).
 */
export function linksWorld(def) {
  const { side, at } = def.sea;
  const S = LANDS[def.land]?.shore || { dune: 13, lump: 3.5, top: 3.4, all: 1 };
  const s = def.seed * 5 + 1;
  const T = def.tee;
  const shoreAt = (u) => (fbm(u / 130, 3.3, s, 2) - 0.5) * 34 + (fbm(u / 38, 9.1, s + 3, 2) - 0.5) * 9;
  // how far a spot is inland of the water's edge (- out at sea)
  const inland =
    side === 'left' ? (x, y) => x - (T.x - at) - shoreAt(y) : side === 'right' ? (x, y) => T.x + at + shoreAt(y) - x : (x, y) => y - (def.green.cy - at) - shoreAt(x);
  const world = (x, y) => {
    const d = inland(x, y);
    const dl = distToPolyline(x, y, def.centerline);
    if (S.cliff) {
      // cliffs: level ground to the edge of them, then straight down to the sea
      const jag = (fbm(x / 11, y / 11, s + 51, 2) - 0.5) * 7 * (S.rough || 1) + (fbm(x / 3.4, y / 3.4, s + 57, 2) - 0.5) * 2;
      if (d < -2) return { h: Math.max(-16, -2.2 + d * 0.32 + Math.max(0, jag) * 0.5), d, cliff: d > -9 ? 1 : 0, beach: 0, coastal: 1, bank: 0, sea: true };
      const face = smooth(-1, 7.5, d + jag * 0.7);
      const up = smooth(def.clear * 0.7, def.clear + 30, dl);
      const land = S.top + (fbm(x / 95, y / 95, s + 7, 2) - 0.5) * 7 + up * (S.dune || 2) * fbm(x / 24, y / 24, s + 21, 2) * 1.6;
      const edge = Math.max(0, d + jag * 0.7);
      return { h: -2 + (land + 2) * face, d, cliff: 1 - smooth(6.5, 9.5, edge), beach: 0, coastal: (1 - smooth(14, 80, d)) * 0.9, bank: 0, sea: d < 0 };
    }
    if (d < 0) return { h: Math.max(-16, d * (S.marsh ? (d > -46 ? 0.016 : 0.05) : 0.11)), d, cliff: 0, beach: S.marsh ? 0 : 1, coastal: 1, bank: 0, sea: true };
    const ridge = 1 - Math.abs(fbm(x / 46, y / 46, s + 21, 3) * 2 - 1);
    const lump = fbm(x / 19, y / 19, s + 33, 2);
    const seaSide = 1 - smooth(60, 120, d); // (kept low between you and the sea)
    const up = smooth(def.clear * 0.62, def.clear + 26, dl) * (1 - 0.62 * seaSide);
    const dune = up * (Math.pow(ridge, 2.2) * S.dune + lump * S.lump) * (1 - 0.45 * smooth(200, 700, dl));
    const land = S.top + (fbm(x / 95, y / 95, s + 7, 2) - 0.5) * 3 + dune;
    const shore = smooth(6, 44, d);
    const h = d * 0.055 * (1 - shore) + land * shore;
    return { h, d, cliff: 0, beach: S.marsh ? 0 : 1 - smooth(15, 25, d + (lump - 0.5) * 12), coastal: S.all ?? 1 - smooth(8, S.marsh ? 20 : 40, d), bank: 0, sea: false };
  };
  // the sea's outline: along the shore, then round behind it
  const far = 3000;
  const line = [];
  for (let u = -far; u <= far; u += 12) {
    if (side === 'left') line.push([T.x - at + shoreAt(u), u]);
    else if (side === 'right') line.push([T.x + at + shoreAt(u), u]);
    else line.push([u, def.green.cy - at + shoreAt(u)]);
  }
  const ocean = side === 'left' ? [...line, [-far * 2, far], [-far * 2, -far]] : side === 'right' ? [...line, [far * 2, far], [far * 2, -far]] : [...line, [far, -far * 2], [-far, -far * 2]];
  return { world, inland, ocean };
}

/** The desert beyond the hole: an open plain, then tables of red rock standing up out of it. */
export function desertHills(x, y, out, s, flat) {
  if (out <= 0) return 0;
  const plain = smooth(0, 130, out) * (1 + 9 * fbm(x / 150, y / 150, s + 13));
  if (out < 70 || flat) return plain;
  // (kept well back from the hole: they end in a face of their own, rather than sloping away to nothing)
  const M = (a, b) => fbm(a / 185, b / 185, s + 71, 2);
  const m = M(x, y) - 0.3 * (1 - smooth(70, 250, out));
  if (m < 0.36) return plain;
  // how far in from the edge of the table this is, in yards (- outside it): every face comes out as steep as the next
  const e = 9;
  const g = Math.max(0.0016, Math.hypot(M(x + e, y) - M(x - e, y), M(x, y + e) - M(x, y - e)) / (2 * e));
  const d = (m - 0.61) / g + (fbm(x / 26, y / 26, s + 97, 2) - 0.5) * 30;
  if (d < -52) return plain;
  const top = 20 + 46 * fbm(x / 330, y / 330, s + 83, 2);
  // (a skirt of fallen rock, a sheer face, a ledge, another face, and a nearly level top)
  const skirt = Math.pow(smooth(-60, 4, d), 1.5) * 0.3;
  return plain + top * (skirt + smooth(0, 9, d) * 0.38 + smooth(9, 26, d) * 0.04 + smooth(26, 34, d) * 0.24 + smooth(34, 140, d) * 0.05);
}

/**
 * What grows on a hole: trees (a ball hits them) and scrub (it doesn't). Each { x, y, r, h, rot, v, as } where `as` is a plant in
 * flora.js. open(x, y, r): is there room for one there, clear of the grass and the hazards?
 */
export function plant(hole, open) {
  const rnd = mulberry32(hole.seed * 131 + 7);
  const { w, h } = hole.bounds;
  const trees = [];
  const scrub = [];
  const pick = (list) => {
    let k = rnd() * list.reduce((a, q) => a + q[1], 0);
    return list.find((q) => (k -= q[1]) <= 0) || list[0];
  };
  const put = (list, x, y, [as, , lo, hi, wide]) => {
    const tall = lo + rnd() * (hi - lo);
    list.push({ as, x, y, h: tall, r: tall * wide, rot: rnd() * 6.283, v: Math.floor(rnd() * 8) });
  };
  const off = (x, y) => distToPolyline(x, y, hole.centerline);
  // how steep the hills are there: nothing grows up a rock face
  const hill = (x, y) => desertHills(x, y, Math.hypot(Math.max(0, -x, x - w), Math.max(0, -y, y - h)), (hole.seed || 1) * 7 + 3, LANDS[hole.land].flat);
  const steep = (x, y) => (x > -70 && y > -70 && x < w + 70 && y < h + 70 ? 0 : Math.hypot(hill(x + 3, y) - hill(x - 3, y), hill(x, y + 3) - hill(x, y - 3)) / 6);
  const free = (x, y, room, list) => !list.some((t) => Math.abs(t.x - x) < room && Math.abs(t.y - y) < room && dist(t.x, t.y, x, y) < room);
  if (arid(hole.land)) {
    // name, how common, how tall (yd, from and to), how wide next to that
    const C = LANDS[hole.land];
    const BIG = C.big || [['saguaro', 5, 3.6, 7.4, 0.16], ['saguaro2', 4, 3.2, 6.4, 0.2], ['saguaro3', 2, 2.2, 4, 0.1], ['paloverde', 3, 3.6, 5.6, 0.5], ['joshua', 1.6, 2.8, 4.6, 0.34]];
    const LOW = C.low || [['brush', 9, 0.6, 1.25, 0.6], ['brush2', 7, 0.5, 1.1, 0.7], ['pear', 3.4, 0.7, 1.35, 0.6], ['agave', 3, 0.5, 0.95, 0.7], ['barrel', 2.6, 0.45, 0.85, 0.42], ['tuft', 6, 0.35, 0.7, 0.5]];
    const M = 120;
    for (let i = 0; i < ((w + M * 2) * (h + M * 2)) / 150; i++) {
      const x = -M + rnd() * (w + M * 2);
      const y = -M + rnd() * (h + M * 2);
      const d = off(x, y);
      if (d < hole.clear - 4 || rnd() > (0.24 + 0.36 * smooth(hole.clear, hole.clear + 40, d)) * (C.big ? C.thin * Math.max(0, 1 - (d - hole.clear) / (C.band || 46)) : 1)) continue; // (an oasis: palms round the grass, and then nothing)
      const kind = pick(BIG);
      if (open(x, y, 2.5) && free(x, y, 7, trees) && steep(x, y) < 0.17) put(trees, x, y, kind);
    }
    for (let i = 0; i < ((w + M * 2) * (h + M * 2)) / 17; i++) {
      const x = -M + rnd() * (w + M * 2);
      const y = -M + rnd() * (h + M * 2);
      // (in drifts, thin near the grass)
      if (C.sparse && rnd() > C.sparse) continue;
      if (rnd() > (0.18 + 0.7 * smooth(0.35, 0.65, fbm(x / 26, y / 26, hole.seed + 9, 2))) * (off(x, y) < hole.clear ? 0.45 : 1)) continue;
      if (open(x, y, 0.8) && steep(x, y) < 0.34) put(scrub, x, y, pick(LOW));
    }
    if (hole.land !== 'desert') scrub.push(...undergrowth(hole, open, trees));
    return { trees, scrub };
  }
  // the links: no trees at all; gorse in thickets, and long pale grass over the dunes
  const M = 70;
  const dry = (x, y) => hole.coastDist(x, y) > 24;
  for (let i = 0; i < (w * h) / 700; i++) {
    const cx = -M + rnd() * (w + M * 2);
    const cy = -M + rnd() * (h + M * 2);
    if (off(cx, cy) < hole.clear + 6 || !dry(cx, cy)) continue;
    const n = 3 + Math.floor(rnd() * 7);
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.283;
      const q = rnd() * 7;
      const x = cx + Math.cos(a) * q;
      const y = cy + Math.sin(a) * q;
      if (off(x, y) > hole.clear && dry(x, y) && open(x, y, 1.6) && free(x, y, 1.7, trees)) put(trees, x, y, ['gorse', 1, 1, 1.9, 0.75]);
    }
  }
  for (let i = 0; i < ((w + M * 2) * (h + M * 2)) / 5.2; i++) {
    const x = -M + rnd() * (w + M * 2);
    const y = -M + rnd() * (h + M * 2);
    const d = off(x, y);
    const thick = smooth(hole.clear * 0.55, hole.clear + 18, d) * (0.25 + 0.75 * smooth(0.36, 0.6, fbm(x / 21, y / 21, hole.seed + 9, 2)));
    if (rnd() > thick || !dry(x, y) || !open(x, y, 0.6)) continue;
    put(scrub, x, y, rnd() < 0.62 ? ['fescue', 1, 0.4, 0.8, 0.6] : ['fescue2', 1, 0.45, 0.95, 0.6]);
  }
  return { trees, scrub };
}

/** What this tree is: groves of one kind here, another there, by how common each is in this country. */
export function dress(t, hole) {
  const C = LANDS[hole.land];
  if (!C?.trees || t.as) return t;
  const r1 = Math.abs(Math.sin(t.x * 12.9898 + t.y * 78.233) * 43758.5453) % 1;
  const r2 = Math.abs(Math.sin(t.x * 39.346 + t.y * 11.135) * 24634.6345) % 1;
  const u = (fbm(t.x / 34, t.y / 34, hole.seed + 77, 2) * 2.6 + r1 * 0.5) % 1;
  let k = u * C.trees.reduce((a, q) => a + q[1], 0);
  const [as, , lo, hi, wide] = C.trees.find((q) => (k -= q[1]) <= 0) || C.trees[0];
  t.as = as;
  t.bush = t.pine = false;
  t.h = lo + (hi - lo) * r2;
  t.r = Math.max(0.9, t.h * wide);
  return t;
}

/** Each plant along each line of a field (see rows in countries2.js): told where it stands and which line it's in. The ground under them is painted to match. */
export function eachRow(hole, tell, step) {
  const R = LANDS[hole.land]?.rows;
  if (!R || hole.range) return;
  const M = 90;
  const F = R.field || 46; // (how big a field is)
  const { w, h } = hole.bounds;
  for (let fy = Math.floor(-M / F); fy * F < h + M; fy++)
    for (let fx = Math.floor(-M / F); fx * F < w + M; fx++) {
      const n = mulberry32((fx * 7919 + fy * 104729 + hole.seed * 31) >>> 0);
      const turn = (n() - 0.5) * (R.turn ?? 1.5);
      if (n() > R.share) continue;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const [mx, my] = [(fx + 0.5) * F, (fy + 0.5) * F];
      if (distToPolyline(mx, my, hole.centerline) < hole.clear - 6) continue;
      let k = 0;
      for (let v = -F * 0.72; v < F * 0.72; v += R.gap, k++)
        for (let u = -F * 0.72; u < F * 0.72; u += step || R.step) {
          const bow = R.curl ? Math.sin(u / 11 + fx) * 2.6 + Math.sin(v / 17) * 2 : 0;
          const x = mx + u * c - (v + bow) * s;
          const y = my + u * s + (v + bow) * c;
          if (Math.abs(x - mx) > F / 2 - 2 || Math.abs(y - my) > F / 2 - 2) continue; // (a way round the edge of it)
          if (distToPolyline(x, y, hole.centerline) < hole.clear + 5) continue;
          tell(x, y, Math.floor(k / (R.band || 1)) + fx + fy + 400, turn);
        }
    }
}

/** Everything lower than a tree: what grows wild in the rough, along the water, and the flower beds. None of it stops a ball. */
export function undergrowth(hole, open, trees) {
  const C = LANDS[hole.land];
  const rnd = mulberry32(hole.seed * 173 + 5);
  const { w, h } = hole.bounds;
  const out = [];
  const pick = (list) => {
    let k = rnd() * list.reduce((a, q) => a + q[1], 0);
    return list.find((q) => (k -= q[1]) <= 0) || list[0];
  };
  const put = (x, y, [as, , lo, hi, wide]) => {
    const tall = lo + rnd() * (hi - lo);
    out.push({ as, x, y, h: tall, r: tall * wide, rot: rnd() * 6.283, v: Math.floor(rnd() * 8) });
  };
  const off = (x, y) => distToPolyline(x, y, hole.centerline);
  const dry = (x, y) => {
    if (!hole.world) return true;
    const W = hole.world(x, y);
    return !W.sea && W.cliff < 0.05 && W.beach < 0.35 && W.d > 4;
  };
  const M = 34;
  if (C.under) {
    const thickness = C.drifts || 1;
    const tries = Math.min(C.drifts ? 21000 : 9000, ((w + M * 2) * (h + M * 2) * thickness) / 20) / 2.6;
    for (let i = 0; i < tries; i++) {
      const x = -M + rnd() * (w + M * 2);
      const y = -M + rnd() * (h + M * 2);
      const d = off(x, y);
      const thick = (hole.rim ? 0.3 + 0.7 * smooth(13, 30, d) : smooth(hole.clear * 0.6, hole.clear + 16, d)) * (0.1 + 0.8 * smooth(0.38, 0.62, fbm(x / 24, y / 24, hole.seed + 9, 2)));
      if (rnd() > thick || !dry(x, y) || !open(x, y, 0.8)) continue;
      // (in clumps, as wild things grow: one big one and its young round it, more of the same kind over there)
      const q = pick(C.under);
      const n = 1 + Math.floor(rnd() * rnd() * 7);
      const s = q[3] * (0.55 + 0.3 * rnd());
      put(x, y, q);
      for (let k = 1, a = rnd() * 6.283; k < n; k++) {
        a += 1.3 + rnd() * 1.6;
        const o = s * (0.7 + 0.35 * k * rnd());
        const [px, py] = [x + Math.cos(a) * o, y + Math.sin(a) * o];
        if (!open(px, py, 0.8) || !dry(px, py)) continue;
        put(px, py, [q[0], 1, q[2] * 0.62, q[3] * 0.85, q[4]]);
      }
    }
  }
  // fields planted in lines, each its own way round
  if (C.rows) {
    let left = 4200;
    eachRow(hole, (x, y, k) => {
      const d = off(x, y);
      if (left <= 0 || d > hole.clear + 78 || !dry(x, y) || !open(x, y, 0.9)) return;
      if (trees.some((t) => Math.abs(t.x - x) < 2 && Math.abs(t.y - y) < 2)) return;
      const [as, lo, hi, wide] = C.rows.plants[k % C.rows.plants.length];
      put(x, y, [as, 1, lo, hi, wide]);
      left--;
    });
  }
  // along the edges of the water
  if (C.banks || C.shore?.marsh) {
    for (const p of hole.water || []) {
      if (p.wall || p.line) continue;
      const n = Math.round((p.rx + p.ry) * 2.4);
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.283;
        if (fbm(Math.cos(a) * 1.4 + 9, Math.sin(a) * 1.4 + 9, hole.seed + 3, 1) < 0.45) continue;
        const k = 1.0 + rnd() * 0.16;
        const [u, v] = [Math.cos(a) * p.rx * k, Math.sin(a) * p.ry * k];
        const [c, s] = [Math.cos(p.rot || 0), Math.sin(p.rot || 0)];
        const x = p.cx + u * c - v * s;
        const y = p.cy + u * s + v * c;
        if (off(x, y) > 15 && dist(x, y, hole.green.cx, hole.green.cy) > Math.max(hole.green.rx, hole.green.ry) + 6) put(x, y, pick(C.banks));
      }
    }
    // (a tidal marsh: long grass standing in the shallows as far as you can see)
    if (C.shore?.marsh && hole.sea)
      for (let i = 0; i < 9000 && out.length < 5200; i++) {
        const x = -90 + rnd() * (w + 180);
        const y = -40 + rnd() * (h + 90);
        const d = hole.coastDist(x, y);
        if (d > 9 || d < -95 || fbm(x / 22, y / 40, hole.seed + 31, 2) < 0.46) continue;
        put(x, y, ['cord', 1, 1.1, 1.9, 0.5]);
      }
  }
  // flowers: banked up round the back of the green, and a few by the tee
  if (C.flowers) {
    const g = hole.green;
    const back = Math.atan2(g.cy - hole.tee.y, g.cx - hole.tee.x);
    const beds = [];
    if (hole.beds) for (let a = -1.5; a < 1.5; a += 0.035) beds.push([back + a, 11 + 3 * Math.sin(a * 3.1 + hole.seed), 4]);
    for (const [a, room, rows] of beds)
      for (let r = 0; r < rows; r++) {
        const R = (g.rx * g.ry) / Math.hypot(g.ry * Math.cos(a - g.rot), g.rx * Math.sin(a - g.rot)) + room + r * 1.9 + rnd() * 1.3;
        const x = g.cx + Math.cos(a) * R;
        const y = g.cy + Math.sin(a) * R;
        if (rnd() < 0.9 && dry(x, y) && open(x, y, 1.1)) put(x, y, C.flowers[Math.floor((fbm(x / 9, y / 9, hole.seed + 5, 1) * 2.4 + rnd() * 0.3) * C.flowers.length) % C.flowers.length]);
      }
    for (const d of [-1, 1])
      for (let k = 0; k < 9; k++) {
        const x = hole.tee.x + d * (17 + rnd() * 5);
        const y = hole.tee.y - 6 + k * 1.5 + rnd();
        if (dry(x, y) && open(x, y, 1)) put(x, y, C.flowers[(hole.seed + (d > 0 ? 1 : 0)) % C.flowers.length]);
      }
  }
  return out;
}

/** Rocks lying about: { x, z, r, rot, tilt }, off to the sides and out beyond. */
export function boulders(hole, open) {
  const K = LANDS[hole.land]?.rocks || { n: 150, near: 7, big: 3.4 };
  const rnd = mulberry32(hole.seed * 29 + 11);
  const { w, h } = hole.bounds;
  const list = [];
  const M = 150;
  for (let i = 0; i < K.n; i++) {
    const cx = -M + rnd() * (w + M * 2);
    const cy = -M + rnd() * (h + M * 2);
    const d = distToPolyline(cx, cy, hole.centerline);
    if (d < hole.clear + K.near || Math.hypot(Math.max(0, -cx, cx - w), Math.max(0, -cy, cy - h)) > 85) continue;
    const big = rnd() * rnd();
    const n = 1 + Math.floor(rnd() * 5);
    for (let k = 0; k < n; k++) {
      const r = (0.35 + big * K.big) * (k ? 0.25 + rnd() * 0.5 : 1);
      const a = rnd() * 6.283;
      const q = k ? (0.8 + rnd()) * (0.6 + big * 3.6) : 0;
      const x = cx + Math.cos(a) * q;
      const z = cy + Math.sin(a) * q;
      if (hole.world && (hole.coastDist(x, z) < 12 || hole.world(x, z).cliff > 0.05)) continue;
      if (open(x, z, r + 0.5) && distToPolyline(x, z, hole.centerline) > hole.clear + 3) list.push({ x, z, r, rot: rnd() * 6.3, tilt: rnd() });
    }
  }
  return list;
}
