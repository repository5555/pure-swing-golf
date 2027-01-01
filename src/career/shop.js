// The store: clubs, balls, clothes and shoes by makers who don't exist, what each adds to your game, and how it looks (the clubs as they're
// drawn on the swing pad and in your hands, see STYLE in clubart.js; the clothes as he wears them, see OUTFIT in golfer.js).
export const BRANDS = {
  plain: { name: 'Pro Shop', logo: 'Flag', says: 'Whatever was in the bin by the till', tint: '#8a949c' },
  brasswick: { name: 'Brasswick', logo: 'Lantern', says: 'Forged by hand since anybody can remember', tint: '#c79a4b' },
  stormhale: { name: 'Stormhale', logo: 'Storm', says: 'Faster, louder, redder', tint: '#d5303a' },
  ironwren: { name: 'Ironwren', logo: 'Bird', says: 'Small heads for good hands', tint: '#5fa08a' },
  corvane: { name: 'Corvane', logo: 'Raven', says: 'Black and gold, and priced like it', tint: '#d8b45a' },
  tidemark: { name: 'Tidemark', logo: 'Wave', says: 'Balls and gloves, and nothing else', tint: '#4b9fd0' },
  hollis: { name: 'Hollis Pike', logo: 'Pike', says: 'Clothes you could wear to dinner', tint: '#7c5f8f' },
  skerry: { name: 'Skerry', logo: 'Anchor', says: 'Made for wind and rain', tint: '#3f7f97' },
};
export const SLOTS = { driver: 'Driver', woods: 'Fairway Woods', irons: 'Irons', putter: 'Putter', ball: 'Ball', glove: 'Glove', shoes: 'Shoes', top: 'Top', hat: 'Hat', slacks: 'Slacks' };
/** When you can buy it: the circuit you've to have reached, or how many wins. */
const LEVELS = { am: 0, minor: 1, tour: 2 };
const I = (slot, id, brand, name, price, add, look, need = '') => ({ slot, id, brand, name, price, add, look, need });
const wood = (id, crown, accent, design, shape, more) => ({ wood: { id, crown, accent, design, shape, ...more } });
const driver = (...a) => ({ driver: wood(...a).wood });
const iron = (id, finish, line, back, badge, more) => ({ iron: { id, finish, line, back, badge, ...more } });
const ball = (id, color, ink, mark, word, no, lines, more) => ({ ball: { id, color, ink, mark, word, no, lines, ...more } });
const putt = (id, style, main, line) => ({ putter: style, putt: { id, main, line } });
// (shoes: a color, where the second one goes and what it is, and the sole)
const shoe = (shoes, cut = '', shoe2 = '', sole = '') => ({ wear: { shoes, cut, shoe2, sole } });
const hat = (logo, hat, cap) => ({ wear: { hat, cap, logo } });
export const ITEMS = [
  I('driver', 'd0', 'plain', 'Steel No. 1', 0, {}, { driver: null }),
  I('driver', 'd1', 'stormhale', 'Gale', 380, { power: 3 }, driver('d1', '#121417', '#24282d', 'front', 'round', { line: '#a3333a', weight: '#a3333a' })),
  I('driver', 'd2', 'brasswick', 'Heritage', 420, { steady: 3, strike: 1 }, driver('d2', '#3a251b', '#1a110d', 'fade', 'pear', { mark: 'line', line: '#a98f5e', band: '#8f7a4e' })),
  I('driver', 'd3', 'stormhale', 'Gale Force', 9500, { power: 6, strike: 2 }, driver('d3', '#1b1e22', '#0d0f11', 'split', 'square', { matte: 1, line: '#a3333a', weight: '#b9bec3' }), 'minor'),
  I('driver', 'd4', 'ironwren', 'Merlin', 8800, { steady: 6, shape: 4 }, driver('d4', '#15231e', '#1f332c', 'back', 'pear', { matte: 1, line: '#8b9c93' }), 'minor'),
  I('driver', 'd5', 'corvane', 'Obsidian', 95000, { power: 8, strike: 4, steady: 3 }, driver('d5', '#08090b', '#9c8549', 'ring', 'round', { weight: '#9c8549' }), 'tour'),
  I('driver', 'd6', 'stormhale', 'Hurricane', 120000, { power: 12, strike: 2 }, driver('d6', '#e4e6e7', '#1a1d21', 'front', 'wing', { line: '#8d9399', weight: '#1a1d21' }), 'tour'),
  I('driver', 'd7', 'corvane', 'Obsidian Signature', 650000, { power: 12, strike: 7, steady: 6 }, driver('d7', '#101725', '#1b2438', 'chevron', 'long', { flake: 1, mark: 'line', line: '#a8966a', weight: '#a8966a' }), 'w3'),
  I('woods', 'f0', 'plain', 'Steel Spoons', 0, {}, { wood: null }),
  I('woods', 'f1', 'brasswick', 'Hickory Lane', 210, { strike: 2 }, wood('f1', '#3a251b', '#170f0b', 'front', 'pear', { mark: 'line', line: '#a98f5e' })),
  I('woods', 'f2', 'stormhale', 'Gust', 230, { power: 2 }, wood('f2', '#22262b', '#14171a', 'stripe', 'square', { line: '#a3333a' })),
  I('woods', 'f3', 'ironwren', 'Kestrel', 5200, { steady: 4, shape: 3 }, wood('f3', '#15231e', '#1f332c', 'back', 'pear', { matte: 1, line: '#8b9c93' }), 'minor'),
  I('woods', 'f4', 'stormhale', 'Updraft', 64000, { power: 6, strike: 3 }, wood('f4', '#e4e6e7', '#1a1d21', 'front', 'wing', { line: '#8d9399' }), 'tour'),
  I('woods', 'f5', 'corvane', 'Obsidian Fairway', 72000, { strike: 5, steady: 4 }, wood('f5', '#08090b', '#9c8549', 'ring', 'round', { weight: '#9c8549' }), 'tour'),
  I('irons', 'i0', 'plain', 'Hand-Me-Downs', 0, {}, { iron: null }),
  I('irons', 'i1', 'brasswick', 'Foreman', 450, { strike: 3 }, iron('i1', '#c6cacd', '#8f7a4e', 'tier', ['#3b3a36', '#c9b98f', 'Lantern', 'FOREMAN'], { tip: '#8f7a4e' })),
  I('irons', 'i2', 'stormhale', 'Squall', 480, { power: 3, strike: 1 }, iron('i2', '#9ba0a5', '#33383d', 'wide', ['#2a2e33', '#c9cdd0', 'Storm', 'SQUALL'], { tip: '#a3333a' })),
  I('irons', 'i3', 'brasswick', 'Foreman Copper', 11000, { strike: 5, spin: 4 }, iron('i3', '#7f5c4a', '#2b1c12', 'blade', ['', '#3f281a', 'Lantern', ''], { tip: '#7d5a45' }), 'minor'),
  I('irons', 'i4', 'ironwren', 'Wren Blade', 12500, { shape: 6, spin: 4, strike: 2 }, iron('i4', '#e3e6e8', '#50575c', 'blade', ['', '#5b6468', 'Bird', ''], { gloss: 1 }), 'minor'),
  I('irons', 'i7', 'stormhale', 'Breaker', 10500, { power: 5, steady: 2 }, iron('i7', '#6d7378', '#a3333a', 'wing', ['#202327', '#d3d6d8', 'Storm', ''], { tip: '#202327', shaft: '#1b1e22' }), 'minor'),
  I('irons', 'i5', 'corvane', 'Nightfall', 110000, { strike: 8, spin: 5, short: 3 }, iron('i5', '#26282b', '#8f7d4c', 'hollow', ['', '#8f8467', 'Raven', 'NIGHTFALL'], { shaft: '#141517' }), 'tour'),
  I('irons', 'i6', 'ironwren', 'Wren One of One', 580000, { strike: 9, shape: 8, spin: 9, short: 5 }, iron('i6', '#a39a8b', '#3f3a33', 'tier', ['#2b2a28', '#c8bda2', 'Bird', 'ONE OF ONE'], { gloss: 1, tip: '#a39a8b' }), 'w3'),
  I('putter', 'p0', 'plain', 'Rental Blade', 0, {}, { putter: 'blade', putt: null }),
  I('putter', 'p1', 'brasswick', 'Lamplighter', 260, { putt: 3 }, putt('p1', 'blade', '#9a8458', '#1a1410')),
  I('putter', 'p2', 'ironwren', 'Halfmoon', 290, { putt: 2, read: 3 }, putt('p2', 'mallet', '#d9dadb', '#33383d')),
  I('putter', 'p3', 'stormhale', 'Anchor', 8200, { putt: 7 }, putt('p3', 'balanced', '#2b2f34', '#b23a41'), 'minor'),
  I('putter', 'p4', 'corvane', 'Quiet Hands', 90000, { putt: 10, nerve: 4 }, putt('p4', 'mallet', '#1b1e22', '#b3a071'), 'tour'),
  I('putter', 'p5', 'brasswick', 'The Old Lamplighter', 420000, { putt: 14, read: 6, nerve: 3 }, putt('p5', 'blade', '#7b5b45', '#cdbf9c'), 'w3'),
  I('ball', 'b0', 'plain', 'Range Ball', 0, {}, ball('b0', '#f4f3ee', '#b0343a', '', 'RANGE', '', 'bands')),
  I('ball', 'b1', 'tidemark', 'Ebb', 60, { spin: 3 }, ball('b1', '#ffffff', '#2b6f9e', 'Wave', 'EBB', '1', 'side')),
  I('ball', 'b2', 'tidemark', 'Flood', 60, { power: 3 }, ball('b2', '#f4ec4a', '#1c2f52', 'Wave', 'FLOOD', '3', 'side')),
  I('ball', 'b5', 'stormhale', 'Flare', 75, { power: 2, strike: 1 }, ball('b5', '#ff8a3a', '#1a1b1e', 'Storm', 'FLARE', '7', '')),
  I('ball', 'b6', 'skerry', 'Buoy', 3800, { steady: 5 }, ball('b6', '#ffffff', '#1d5d55', 'Anchor', 'BUOY', '4', 'side'), 'minor'),
  I('ball', 'b3', 'tidemark', 'Spring Tide', 6000, { power: 4, spin: 4 }, ball('b3', '#ffffff', '#138a8a', 'Wave', 'SPRING TIDE', '1', 'rail'), 'minor'),
  I('ball', 'b7', 'ironwren', 'Halfpenny', 5600, { putt: 4, read: 3 }, ball('b7', '#ffffff', '#1f4a3e', 'Bird', 'HALFPENNY', '', 'rail'), 'minor'),
  I('ball', 'b8', 'brasswick', 'Old Ivory', 48000, { short: 6, spin: 5 }, ball('b8', '#fbfaf5', '#6b431a', 'Lantern', 'OLD IVORY', '', 'side'), 'tour'),
  I('ball', 'b4', 'corvane', 'Onyx', 60000, { power: 6, spin: 7, short: 4 }, ball('b4', '#ffffff', '#101114', 'Raven', 'ONYX', '1', 'rail'), 'tour'),
  I('ball', 'b9', 'stormhale', 'Hailstone', 55000, { power: 10, steady: 2 }, ball('b9', '#ffffff', '#b3202b', 'Storm', 'HAILSTONE', '9', 'side'), 'tour'),
  I('ball', 'b10', 'corvane', 'Onyx Gold', 290000, { power: 8, spin: 9, short: 6, putt: 2 }, ball('b10', '#ffffff', '#94712a', 'Raven', 'ONYX', '1', 'rail'), 'w3'),
  I('glove', 'g0', 'plain', 'Last Year’s Glove', 0, {}, { wear: { glove: 'White' } }),
  I('glove', 'g1', 'tidemark', 'Second Skin', 40, { steady: 1 }, { wear: { glove: 'Grey' } }),
  I('glove', 'g5', 'hollis', 'Saddle Tan', 55, { short: 1 }, { wear: { glove: '#b98352' } }),
  I('glove', 'g2', 'skerry', 'Wetgrip', 1400, { steady: 3 }, { wear: { glove: 'Navy' } }, 'minor'),
  I('glove', 'g3', 'stormhale', 'Grip Red', 1900, { steady: 2, power: 2 }, { wear: { glove: '#b3262b' } }, 'minor'),
  I('glove', 'g6', 'ironwren', 'Falconer', 1700, { shape: 3, spin: 1 }, { wear: { glove: '#2c6a4b' } }, 'minor'),
  I('glove', 'g4', 'corvane', 'Kidskin Black', 22000, { steady: 4, short: 2 }, { wear: { glove: 'Black' } }, 'tour'),
  I('shoes', 's0', 'plain', 'School Shoes', 0, {}, shoe('Black')),
  I('shoes', 's5', 'hollis', 'Plain Whites', 120, { stamina: 2 }, shoe('White')),
  I('shoes', 's1', 'hollis', 'Saddle Oxford', 190, { steady: 1, stamina: 2 }, shoe('White', 'Saddle', '#1e1d1f', '#8a5a36')),
  I('shoes', 's6', 'stormhale', 'Kicker', 240, { power: 2, stamina: 1 }, shoe('Grey', 'Stripe', '#d5303a', '#ececec')),
  I('shoes', 's2', 'skerry', 'Bogwalker', 2600, { stamina: 6 }, shoe('Brown', 'Toe', '#3c2517', '#22190f'), 'minor'),
  I('shoes', 's3', 'stormhale', 'Rooted', 3200, { power: 3, stamina: 2 }, shoe('#a3242c', 'Heel', '#17181b', '#ececec'), 'minor'),
  I('shoes', 's7', 'skerry', 'Gale Runner', 3000, { stamina: 4, steady: 2 }, shoe('Navy', 'Stripe', '#7fb0d6', '#ececec'), 'minor'),
  I('shoes', 's8', 'brasswick', 'Wingtip', 29000, { steady: 6, nerve: 2 }, shoe('#7a4a2a', 'Toe', '#efe7d6', '#2b1c12'), 'tour'),
  I('shoes', 's4', 'corvane', 'Gilt Edge', 34000, { stamina: 8, steady: 3 }, shoe('#141416', 'Saddle', '#c9a24a', '#141416'), 'tour'),
  I('shoes', 's9', 'corvane', 'Sunday Whites', 180000, { stamina: 9, power: 3, steady: 3 }, shoe('White', 'Heel', '#d8b45a', '#ffffff'), 'w3'),
  I('top', 't0', 'plain', 'The Same Blue Polo', 0, {}, { wear: { shirt: 'Blue', top: 'Polo', stripes: 'Plain' } }),
  I('top', 't1', 'hollis', 'Clubhouse White', 90, { nerve: 1 }, { wear: { shirt: 'White', top: 'Polo', stripes: 'Plain' } }),
  I('top', 't2', 'hollis', 'Breton Polo', 110, { nerve: 1 }, { wear: { shirt: 'White', top: 'Polo', stripes: 'Classic', stripe: 'Navy' } }),
  I('top', 't3', 'skerry', 'Harbor Quarter Zip', 850, { nerve: 2, stamina: 1 }, { wear: { shirt: 'Navy', top: 'Quarter Zip', stripes: 'Plain', sleeve: 'Navy' }, under: '#8fc0e6' }),
  I('top', 't4', 'skerry', 'Heather Quarter Zip', 900, { nerve: 2, stamina: 1 }, { wear: { shirt: '#7d8a94', top: 'Quarter Zip', stripes: 'Plain', sleeve: '#7d8a94' }, under: '#4f8fc4' }),
  I('top', 't5', 'hollis', 'Bottle Green Vest', 2400, { nerve: 3, short: 1 }, { wear: { shirt: 'Green', top: 'Vest', stripes: 'Plain', sleeve: 'White' } }, 'minor'),
  I('top', 't6', 'stormhale', 'Sunday Red', 15000, { nerve: 5 }, { wear: { shirt: 'Red', top: 'Polo', stripes: 'Plain' } }, 'w1'),
  I('top', 't7', 'corvane', 'Midnight Vest', 38000, { nerve: 5, putt: 2 }, { wear: { shirt: 'Black', top: 'Vest', stripes: 'Plain', sleeve: '#c9a24a' } }, 'tour'),
  I('top', 't8', 'hollis', 'Cashmere Quarter Zip', 52000, { nerve: 6, stamina: 3 }, { wear: { shirt: '#d9c7a6', top: 'Quarter Zip', stripes: 'Plain', sleeve: '#d9c7a6' }, under: '#f2f2f0' }, 'tour'),
  I('hat', 'h0', 'plain', 'Navy Cap', 0, {}, hat('Flag', 'Fitted', 'Navy')),
  I('hat', 'h1', 'hollis', 'White Cap', 30, {}, hat('Pike', 'Fitted', 'White')),
  I('hat', 'h2', 'skerry', 'Green Visor', 35, {}, hat('Anchor', 'Visor', 'Green')),
  I('hat', 'h3', 'stormhale', 'Red Snapback', 600, { nerve: 1 }, hat('Storm', 'Adjustable', 'Red'), 'minor'),
  I('hat', 'h6', 'ironwren', 'The Wren', 480, { shape: 1 }, hat('Bird', 'Fitted', 'Sky'), 'minor'),
  I('hat', 'h7', 'brasswick', 'Lamplighter Cap', 560, { putt: 1 }, hat('Lantern', 'Adjustable', 'Grey'), 'minor'),
  I('hat', 'h8', 'tidemark', 'High Water', 420, { spin: 1 }, hat('Wave', 'Visor', 'White'), 'minor'),
  I('hat', 'h4', 'corvane', 'Black and Gold', 9000, { nerve: 2 }, hat('Raven', 'Fitted', 'Black'), 'tour'),
  I('hat', 'h5', 'plain', 'No Hat', 0, {}, { wear: { hat: 'None' } }),
  I('slacks', 'l0', 'plain', 'Work Trousers', 0, {}, { wear: { slacks: 'Olive' } }),
  I('slacks', 'l1', 'hollis', 'Khaki', 80, {}, { wear: { slacks: 'Khaki' } }),
  I('slacks', 'l2', 'hollis', 'Navy', 80, {}, { wear: { slacks: 'Navy' } }),
  I('slacks', 'l3', 'hollis', 'Summer White', 700, { stamina: 1 }, { wear: { slacks: 'White' } }, 'minor'),
  I('slacks', 'l4', 'skerry', 'Stone Grey', 900, { stamina: 2 }, { wear: { slacks: 'Grey' } }, 'minor'),
  I('slacks', 'l5', 'corvane', 'Jet', 12000, { stamina: 2, nerve: 1 }, { wear: { slacks: 'Black' } }, 'tour'),
];
/** What's worn has its picture in models/store.jpg, 6 across, in this order (made by devtest/r12store.js). */
export const WORN = ITEMS.filter((i) => i.look.wear);
const by = new Map(ITEMS.map((i) => [i.id, i]));
export const itemOf = (id) => by.get(id);
export const inBag = (C, slot) => by.get(C.on[slot]) || ITEMS.find((i) => i.slot === slot);
export const owns = (C, i) => !i.price || C.own.includes(i.id);
const isDriver = (c) => c?.id === 'DR';
const WITH = { driver: isDriver, woods: (c) => !!c?.wood && !isDriver(c), irons: (c) => !!c && !c.putter && !c.wood, putter: (c) => !!c?.putter };
/** What everything you've on and in your hands adds, skill by skill. */
export function addsUp(C, club) {
  const b = {};
  for (const slot of Object.keys(SLOTS)) {
    if (WITH[slot] && !WITH[slot](club || {})) continue;
    for (const [k, v] of Object.entries(inBag(C, slot).add)) b[k] = (b[k] || 0) + v;
  }
  return b;
}
/** '' if it's yours to buy, or what you've to do first. */
export function locked(C, i) {
  const me = C.P[0];
  if (!i.need) return '';
  if (i.need[0] === 'w') {
    const n = +i.need.slice(1);
    return me.K.w >= n ? '' : n === 1 ? 'Win on the Meridian Tour' : `Win ${n} times on the Meridian Tour`;
  }
  const got = Math.max(LEVELS[me.t], me.K.yrs ? 1 : 0, me.K.w || C.miles.card ? 2 : 0);
  return got >= LEVELS[i.need] ? '' : i.need === 'tour' ? 'Meridian players only' : 'Professionals only';
}
/** What it costs you: a quarter off, from whoever's name is on your hat. */
export const priceOf = (C, i) => (C.spon?.id === i.brand ? Math.round((i.price * 0.75) / 10) * 10 : i.price);
export function buy(C, i) {
  if (owns(C, i) || locked(C, i) || C.bank < priceOf(C, i)) return false;
  C.bank -= priceOf(C, i);
  C.own.push(i.id);
  C.on[i.slot] = i.id;
  return true;
}
/** How he looks in all of it. logo: whoever's paying for the front of his hat. */
export function dressed(C, logo = '') {
  const w = Object.assign({ ...C.wear }, ...Object.keys(SLOTS).map((s) => inBag(C, s).look.wear || {}));
  if (logo) {
    w.logo = logo;
    if (w.hat === 'None') w.hat = 'Fitted'; // (they're not paying for a bare head)
  }
  // (a quarter zip: done up, or open at the neck over a polo)
  if (w.top === 'Quarter Zip' && C.zip === 'open') Object.assign(w, { top: 'Open Zip', sleeve: inBag(C, 'top').look.under || 'White' });
  return w;
}
/** …and his clubs and ball (for STYLE). */
export const clubLook = (C) => Object.assign({}, ...['driver', 'woods', 'irons', 'putter', 'ball'].map((s) => inBag(C, s).look));
