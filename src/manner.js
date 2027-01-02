// How each course does things: what its tee markers and hole signs are like, who comes to watch and what they've on, the paddle its marshals
// hold up for quiet, and what its caddies wear. Anything not said is as at HOUSE.
//   crowd   which of CROWDS turns up
//   tee     [shape, colour, second colour] (shapes: see SHAPES in teebits.js)
//   sign    [kind, board, edging, lettering] (kinds: see teebits.js)
//   quiet   which of PADDLES
//   caddie  { kit: 'bib', 'vest' or 'boiler' (overalls), colour, trim, legs: 'shorts' or 'long', low: what colour they are }
const HOUSE = {
  crowd: 'north',
  tee: ['ball', '#1f4f8f', '#f1efe8'],
  sign: ['board', '#173a2a', '#d9c48a', '#f4efe0'],
  quiet: 'green',
  caddie: { kit: 'bib', colour: '#1f5a3c', trim: '#f1efe8', legs: 'shorts', low: '#b9aa88' },
};
const bib = (colour, trim, legs = 'shorts', low = '#b9aa88') => ({ kit: 'bib', colour, trim, legs, low });
const vest = (colour, trim, legs = 'shorts', low = '#2b3140') => ({ kit: 'vest', colour, trim, legs, low });
const boiler = (colour, trim) => ({ kit: 'boiler', colour, trim, legs: 'long', low: colour });

const MANNERS = {
  coast: { tee: ['ball', '#1f4f8f', '#f1efe8'], sign: ['board', '#17384a', '#d8cfb4', '#f4efe0'], quiet: 'navy', caddie: bib('#1d4466', '#f1efe8', 'long', '#8a8f8c') },
  desert: { crowd: 'desert', tee: ['granite', '#b98a66', '#d8b28c'], sign: ['stone', '#c08a5e', '#7a4a2c', '#3a2012'], quiet: 'wood', caddie: bib('#a9603a', '#fbf3e4') },
  links: { crowd: 'links', tee: ['ball', '#f1efe8', '#1f2b3a'], sign: ['post', '#f3efe2', '#1f2b3a', '#1f2b3a'], quiet: 'white', caddie: bib('#e9e6dc', '#1f2b3a', 'long', '#3b4048') },
  heron: { crowd: 'stadium', tee: ['block', '#f4f4f0', '#1c5a78'], sign: ['steel', '#10405a', '#4fb3c9', '#ffffff'], quiet: 'green', caddie: vest('#1c6b8a', '#ffffff') },
  ever: { crowd: 'grand', tee: ['timber', '#6b4a30', '#b98d5a'], sign: ['arch', '#123f2b', '#e7c35a', '#fbf6e2'], quiet: 'green', caddie: boiler('#f3f1ea', '#1b5a3b') },
  tern: { crowd: 'resort', tee: ['granite', '#5c5d62', '#85878c'], sign: ['stone', '#34353a', '#6b6d74', '#f1ead2'], quiet: 'wood', caddie: bib('#157a7a', '#fdf6e0') },
  conch: { crowd: 'resort', tee: ['dome', '#f3eee2', '#23656a'], sign: ['board', '#23656a', '#efe3cc', '#ffffff'], quiet: 'white', caddie: bib('#23656a', '#f6f0e2') },
  alpine: { crowd: 'north', tee: ['timber', '#6b4a30', '#c09a66'], sign: ['board', '#4a3423', '#c9a878', '#f6ead0'], quiet: 'wood', caddie: vest('#8a3b2c', '#f2e9d8', 'long', '#4b5058') },
  cider: { crowd: 'north', tee: ['timber', '#7a4a2c', '#c08a58'], sign: ['post', '#7c2b22', '#e9dcbc', '#f6ecd2'], quiet: 'red', caddie: bib('#7c2b22', '#f6ecd2', 'long', '#8a7a58') },
  heath: { crowd: 'grand', tee: ['bronze', '#8a6a3a', '#33293f'], sign: ['plaque', '#4a3320', '#b08a4a', '#f0d898'], quiet: 'black', caddie: bib('#3f3358', '#f0e6c8', 'long', '#4a4c52') },
  whistle: { crowd: 'country', tee: ['timber', '#5f4630', '#b58c5c'], sign: ['board', '#2f4a3a', '#c9a878', '#f4ecd6'], quiet: 'wood', caddie: bib('#2f5d4a', '#f2e8cc') },
  prairie: { crowd: 'country', tee: ['block', '#3a2b1e', '#c9a15c'], sign: ['post', '#3a2b1e', '#c9a15c', '#f2dfb4'], quiet: 'wood', caddie: bib('#9a6a34', '#fbf0d6') },
  moss: { crowd: 'country', tee: ['timber', '#5a4632', '#a68a5c'], sign: ['board', '#3b4b3a', '#b9b08c', '#f0ead2'], quiet: 'green', caddie: bib('#4a6b58', '#f0ead2') },
  wex: { crowd: 'grand', tee: ['bronze', '#b08d45', '#1c2434'], sign: ['plaque', '#1c2434', '#c9a552', '#f6ecd0'], quiet: 'black', caddie: boiler('#1f2b44', '#d6b25e') },
  sands: { crowd: 'desert', tee: ['granite', '#b58a60', '#dcbc92'], sign: ['steel', '#4f392b', '#d2a772', '#fbf0dc'], quiet: 'white', caddie: bib('#8a6238', '#fbf0dc') },
  gorge: { crowd: 'resort', tee: ['dome', '#2f5f3c', '#e7dcb8'], sign: ['board', '#22452f', '#cdb884', '#f6efd8'], quiet: 'green', caddie: bib('#2c5f40', '#efe6c4') },
  kitsune: { crowd: 'grand', tee: ['granite', '#8d8f8a', '#b9bbb5'], sign: ['steel', '#2b2d2c', '#b9a074', '#f4efe2'], quiet: 'white', caddie: boiler('#e9ece8', '#a8323a') },
  olivar: { crowd: 'desert', tee: ['dome', '#a85c38', '#f2ecdf'], sign: ['plaque', '#4f2f20', '#d9b48a', '#fbf0dc'], quiet: 'white', caddie: bib('#f4efe2', '#b04a2c') },
  skellan: { crowd: 'links', tee: ['granite', '#7d817c', '#a9ada4'], sign: ['stone', '#7f857f', '#4e534f', '#f1f0e6'], quiet: 'green', caddie: vest('#1e6b46', '#f4f1e2', 'long', '#33373d') },
  loon: { crowd: 'north', tee: ['timber', '#7a6248', '#d2b88c'], sign: ['board', '#24363a', '#cdb48a', '#f4efe0'], quiet: 'red', caddie: bib('#a3322c', '#f4f0e4', 'long', '#3c4450') },
  cormorant: { crowd: 'grand', tee: ['bronze', '#a5803a', '#1f2f3c'], sign: ['plaque', '#22333f', '#b58a3c', '#f6edd2'], quiet: 'navy', caddie: boiler('#f2eee2', '#24506a') },
  thunder: { crowd: 'stadium', tee: ['block', '#1b2440', '#d6a83c'], sign: ['steel', '#1b2440', '#d6a83c', '#ffffff'], quiet: 'navy', caddie: vest('#1f2a4c', '#e6c36a') },
  pecan: { crowd: 'country', tee: ['ball', '#8a3b2c', '#f4efe2'], sign: ['stone', '#cdbf9c', '#7a4a2c', '#4a2c18'], quiet: 'wood', caddie: bib('#7c2f26', '#f4efe2', 'long', '#b9aa88') },
  raven: { crowd: 'north', tee: ['timber', '#6a4028', '#b98a5c'], sign: ['board', '#1d3a44', '#c9b27c', '#f6f1e2'], quiet: 'green', caddie: bib('#1f4a56', '#f4f1e8', 'long', '#2f3a4a') },
  luna: { crowd: 'resort', tee: ['dome', '#1f6570', '#fbf4e4'], sign: ['arch', '#1f5a62', '#dcc898', '#fbf6e6'], quiet: 'white', caddie: bib('#1f7a80', '#fbf4e4') },
  kloof: { crowd: 'country', tee: ['granite', '#8a5a3c', '#b98a62'], sign: ['post', '#5a3520', '#e2a24a', '#fbe9c6'], quiet: 'wood', caddie: bib('#7a5330', '#f3e7cc') },
  valcigale: { crowd: 'grand', tee: ['dome', '#e9e2d0', '#5c5484'], sign: ['arch', '#463f62', '#d6c49a', '#fbf6ea'], quiet: 'white', caddie: bib('#7a69b4', '#fbf6e6') },
  longcloud: { crowd: 'links', tee: ['ball', '#f2efe6', '#1f3a30'], sign: ['post', '#1f3a30', '#d8d2b4', '#f6f2e2'], quiet: 'green', caddie: vest('#23302c', '#dfe6d2', 'long', '#3a4440') },
  limpkin: { crowd: 'stadium', tee: ['ball', '#23435e', '#e9dcc0'], sign: ['board', '#1f3f58', '#d9c48a', '#fbf6e6'], quiet: 'navy', caddie: bib('#24506f', '#f4efe2') },
  bluecut: { crowd: 'country', tee: ['granite', '#cfc8b6', '#e9e4d6'], sign: ['steel', '#ece7d8', '#2a90a8', '#1c5a6c'], quiet: 'white', caddie: vest('#2b4a5a', '#efe8d4', 'long', '#4a5a70') },
  millrace: { crowd: 'grand', tee: ['ball', '#1c4a34', '#f1e6c4'], sign: ['plaque', '#1c4232', '#c9a552', '#f6ecd0'], quiet: 'green', caddie: boiler('#f3f1ea', '#1c4a34') },
  bellecygne: { crowd: 'grand', tee: ['dome', '#23395f', '#c9a552'], sign: ['arch', '#23395f', '#d6b25e', '#fbf4de'], quiet: 'navy', caddie: boiler('#f3efe4', '#23395f') },
  fogmantle: { crowd: 'north', tee: ['timber', '#6e3a26', '#bd8760'], sign: ['board', '#5a3324', '#cf9f78', '#f6e8d2'], quiet: 'wood', caddie: bib('#2f4f3c', '#e6dfc8', 'long', '#4a4238') },
  sombra: { crowd: 'grand', tee: ['ball', '#23304c', '#f4ead0'], sign: ['arch', '#23304c', '#d6b874', '#fbf4de'], quiet: 'navy', caddie: bib('#23304c', '#f4ead0') },
  jade: { crowd: 'stadium', tee: ['ball', '#1f5f4c', '#e7d7a0'], sign: ['plaque', '#1f5a46', '#d8b65a', '#fbf2d2'], quiet: 'green', caddie: boiler('#eef0ea', '#1f6a50') },
  corrie: { crowd: 'links', tee: ['granite', '#70706e', '#9a9a96'], sign: ['stone', '#6d6c6a', '#4b3a58', '#f4f0e4'], quiet: 'black', caddie: vest('#4b3a68', '#e6ddc8', 'long', '#3a4038') },
  fetlock: { crowd: 'grand', tee: ['block', '#1c4a34', '#f2efe4'], sign: ['board', '#1c4a34', '#f2efe4', '#ffffff'], quiet: 'green', caddie: bib('#1f5a40', '#f2efe4', 'long', '#f0ece0') },
  quailvine: { crowd: 'resort', tee: ['timber', '#6a3f26', '#b98a58'], sign: ['plaque', '#5a1f34', '#d2b068', '#f8eccb'], quiet: 'wood', caddie: bib('#6a2440', '#f2e6c8') },
  ironwharf: { crowd: 'stadium', tee: ['bronze', '#2b3036', '#b9773f'], sign: ['steel', '#2b3036', '#b9773f', '#ffffff'], quiet: 'black', caddie: vest('#2b3a4a', '#e9e4d8', 'long', '#33383f') },
  tarn: { crowd: 'north', tee: ['granite', '#8d8f90', '#b9bab8'], sign: ['board', '#2c4250', '#c9b48c', '#f4efe0'], quiet: 'wood', caddie: vest('#35566a', '#f2ead8', 'long', '#4b5058') },
};
export const mannerOf = (land) => ({ ...HOUSE, ...(MANNERS[land || 'coast'] || {}) });

/**
 * Who turns up. hats: how likely next to one another a cap, a brimmed hat, a visor and a bare head are; house: what the staff wear; caps: the caps
 * about (the first is the staff's); tops, lows: [colour, how common] (men and women), loud: how bright it all is (1 as it comes).
 */
export const CROWDS = {
  // (T-shirts, team colours, everybody in a cap)
  stadium: { hats: [1.5, 0.12, 0.5, 0.8], caps: ['#1c4a66', '#f0eee8', '#1f2a44', '#b3382f', '#2a2c31', '#4f8f9c'], tops: [['#f0eee8', 11], ['#1f2a44', 9], ['#2f7f94', 8], ['#b3382f', 6], ['#8fc1cf', 6], ['#2a2c31', 6], ['#e0803a', 4], ['#8d9298', 5], ['#4a7f4f', 3]], lows: [['#c2ae88', 8], ['#2a3347', 9], ['#47566e', 9], ['#8b8f93', 6], ['#2f3033', 7]] },
  // (linen, pastels, a proper hat)
  grand: { hats: [0.42, 2.6, 0.5, 0.5], caps: ['#174a33', '#ece7da', '#1f2a40', '#d9d0b6', '#6f7f72', '#efe9dc'], tops: [['#f1eee6', 16], ['#cfe0ea', 7], ['#f0d9cf', 5], ['#dfe8cf', 5], ['#22304c', 8], ['#1f5a40', 6], ['#f2e3b0', 4], ['#b9a7c9', 2], ['#8fa9b8', 3]], lows: [['#d9cba8', 12], ['#f0ece0', 8], ['#26304a', 8], ['#a79d86', 5], ['#8c9196', 4]] },
  // (coats: there's weather about)
  links: { hats: [1.1, 0.35, 0.05, 1.1], caps: ['#1f2b3a', '#4a4f4a', '#7a2f2a', '#d8d2c2', '#2f4f42', '#6f6a58'], tops: [['#24344a', 11], ['#3b4b44', 8], ['#6b2f33', 6], ['#8a8f88', 7], ['#33353a', 9], ['#c0a262', 4], ['#3f6f86', 6], ['#d8d4c8', 5], ['#a3492c', 3]], lows: [['#33373f', 10], ['#4a5464', 8], ['#6b6656', 7], ['#2a3347', 8], ['#8b877a', 4]] },
  desert: { hats: [1, 1.1, 0.5, 0.5], caps: ['#8a3f22', '#efe6d4', '#c9a06a', '#2f4a4f', '#f3efe6', '#a3563a'], tops: [['#f2ece0', 14], ['#e0c39a', 7], ['#c9744a', 5], ['#8fb3ac', 5], ['#3f6a70', 5], ['#d99a86', 4], ['#b9c4b0', 4], ['#7f4a5a', 3], ['#e9d27a', 2]], lows: [['#d2bf98', 12], ['#efe8d8', 7], ['#8f7d62', 6], ['#5f6a78', 5], ['#3b4150', 4]] },
  // (holidays)
  resort: { hats: [0.8, 0.9, 1.3, 0.9], caps: ['#187a78', '#f7f3ea', '#f08f7a', '#2f8fc0', '#f2d27a', '#ffffff'], tops: [['#f7f3ea', 11], ['#f2a08c', 6], ['#57bdb6', 7], ['#f2d27a', 5], ['#6fb6e0', 6], ['#e46f8a', 4], ['#9fd6a0', 4], ['#2f6f9c', 5], ['#c98fd0', 2]], lows: [['#f0ebdd', 10], ['#d9c49a', 8], ['#7fb0c0', 4], ['#3c5068', 5], ['#e9a894', 2]] },
  north: { hats: [1.2, 0.3, 0.15, 0.9], caps: ['#1f4a3a', '#e9e4d6', '#8a3b2c', '#22304a', '#b98a4a', '#4a5058'], tops: [['#e4dfd2', 9], ['#2f4f42', 8], ['#8a3b2c', 7], ['#26344f', 8], ['#b9803a', 5], ['#5b6b74', 6], ['#6f8fa6', 5], ['#3a3c40', 7], ['#a8a48c', 4]], lows: [['#8a7a58', 8], ['#2f3a4c', 10], ['#4f5a66', 8], ['#a89a78', 6], ['#3a3b3e', 6]] },
  country: { hats: [1.3, 0.75, 0.2, 0.6], caps: ['#2f5d4a', '#e9e2cc', '#9a6a34', '#7a2f2a', '#26344f', '#c9b48a'], tops: [['#ece6d4', 10], ['#5f86a6', 8], ['#a34a38', 6], ['#7f8f5a', 6], ['#d9b06a', 5], ['#2f4468', 7], ['#c9d3d6', 5], ['#8a5f48', 4]], lows: [['#47566e', 12], ['#3a4a66', 8], ['#b8a27a', 8], ['#7d7656', 4], ['#3a3b3e', 3]] },
};

/** The paddles held up for quiet: [board, edge, letters, shape]. */
export const PADDLES = {
  green: ['#17563a', '#f3efe0', '#f8f5ea', 'round'],
  white: ['#f5f3ec', '#1d3a63', '#1d3a63', 'square'],
  navy: ['#1b3150', '#d9b866', '#f6f1e2', 'arch'],
  black: ['#1b1d21', '#c9a552', '#ecd08a', 'arch'],
  wood: ['#a87748', '#5a3a20', '#fbf1da', 'round'],
  red: ['#a12c28', '#f6efe0', '#ffffff', 'square'],
};
