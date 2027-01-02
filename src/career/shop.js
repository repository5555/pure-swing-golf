// The store: clubs, balls, clothes and shoes by makers who don't exist, what each adds to your game, and how it looks (the clubs as they're
// drawn on the swing pad and in your hands, see STYLE in clubart.js; the clothes as he wears them, see OUTFIT in golfer.js).
export const BRANDS = {
  plain: { name: 'Pro Shop', logo: 'Flag', says: 'Simple, reliable gear to start with', tint: '#8a949c' },
  brasswick: { name: 'Brasswick', logo: 'Lantern', says: 'Forged by hand since anybody can remember', tint: '#c79a4b' },
  stormhale: { name: 'Stormhale', logo: 'Storm', says: 'Built for speed off the tee', tint: '#d5303a' },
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
// (a glove: its color, where the second one goes and what it is, how big the mark on the back is and whose)
const glove = (glove, gloveCut = 'Plain', glove2 = 'Black', gloveMark = 'None', gloveLogo = '', gloveInk = '') => ({ wear: { glove, gloveCut, glove2, gloveMark, gloveLogo, gloveInk } });
// (a mark on the side of a shoe)
const mark = (o, shoeMark, shoeLogo, shoeInk = '') => ({ wear: { ...o.wear, shoeMark, shoeLogo, shoeInk } });
const polo = (shirt, stripes = 'Plain', stripe = 'White', chest = 'None', chestLogo = '', chestInk = '') => ({ wear: { shirt, top: 'Polo', stripes, stripe, chest, chestLogo, chestInk } });
const zip = (c, under, chest = 'None', chestLogo = '') => ({ wear: { shirt: c, top: 'Quarter Zip', stripes: 'Plain', sleeve: c, chest, chestLogo }, under });
const vest = (shirt, sleeve, stripes = 'Plain', stripe = 'White') => ({ wear: { shirt, top: 'Vest', stripes, stripe, sleeve, chest: 'None' } });
const legs = (slacks, leg = 'Regular') => ({ wear: { slacks, leg } });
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
  I('driver', 'd8', 'brasswick', 'Parlor', 390, { strike: 2, shape: 1 }, driver('d8', '#1c2530', '#10161d', 'fade', 'pear', { mark: 'line', line: '#9aa3ab' })),
  I('driver', 'd9', 'ironwren', 'Sparrowhawk', 9200, { shape: 6, strike: 3 }, driver('d9', '#2a2c2e', '#17191a', 'chevron', 'round', { matte: 1, line: '#9aa3ab' }), 'minor'),
  I('driver', 'd10', 'brasswick', 'Cooper', 88000, { steady: 7, strike: 6 }, driver('d10', '#2b211b', '#14100d', 'stripe', 'pear', { mark: 'line', line: '#8f7a4e', band: '#6f6047' }), 'tour'),
  I('driver', 'd11', 'ironwren', 'Greatwing', 105000, { steady: 9, power: 3, shape: 3 }, driver('d11', '#3b4044', '#22262a', 'back', 'wing', { matte: 1, line: '#c3c7ca', weight: '#8b9196' }), 'tour'),
  I('driver', 'd12', 'brasswick', 'Walnut Burl', 1900000, { strike: 11, steady: 11, shape: 5 }, driver('d12', '#6a4026', '#22130b', 'back', 'pear', { grain: 'burl', line: '#b79a5c', weight: '#b79a5c', band: '#b79a5c', mark: 'line' }), 'w5'),
  I('driver', 'd13', 'corvane', 'Meteorite', 7500000, { power: 17, strike: 10, steady: 9 }, driver('d13', '#5c6268', '#0b0c0e', 'front', 'long', { grain: 'star', line: '#c0a35a', weight: '#c0a35a', mark: 'line' }), 'slam'),
  I('woods', 'f0', 'plain', 'Steel Spoons', 0, {}, { wood: null }),
  I('woods', 'f1', 'brasswick', 'Hickory Lane', 210, { strike: 2 }, wood('f1', '#3a251b', '#170f0b', 'front', 'pear', { mark: 'line', line: '#a98f5e' })),
  I('woods', 'f2', 'stormhale', 'Gust', 230, { power: 2 }, wood('f2', '#22262b', '#14171a', 'stripe', 'square', { line: '#a3333a' })),
  I('woods', 'f3', 'ironwren', 'Kestrel', 5200, { steady: 4, shape: 3 }, wood('f3', '#15231e', '#1f332c', 'back', 'pear', { matte: 1, line: '#8b9c93' }), 'minor'),
  I('woods', 'f4', 'stormhale', 'Updraft', 64000, { power: 6, strike: 3 }, wood('f4', '#e4e6e7', '#1a1d21', 'front', 'wing', { line: '#8d9399' }), 'tour'),
  I('woods', 'f5', 'corvane', 'Obsidian Fairway', 72000, { strike: 5, steady: 4 }, wood('f5', '#08090b', '#9c8549', 'ring', 'round', { weight: '#9c8549' }), 'tour'),
  I('woods', 'f6', 'ironwren', 'Chimney Swift', 240, { shape: 2 }, wood('f6', '#2a2c2e', '#17191a', 'chevron', 'round', { matte: 1, line: '#9aa3ab' })),
  I('woods', 'f7', 'brasswick', 'Hickory Ridge', 5600, { strike: 4, steady: 2 }, wood('f7', '#2b211b', '#14100d', 'stripe', 'pear', { mark: 'line', line: '#8f7a4e' }), 'minor'),
  I('woods', 'f8', 'ironwren', 'Longtail', 68000, { shape: 6, steady: 5 }, wood('f8', '#3b4044', '#22262a', 'back', 'wing', { matte: 1, line: '#c3c7ca' }), 'tour'),
  I('woods', 'f9', 'corvane', 'Obsidian Spoons', 430000, { strike: 7, steady: 6, power: 4 }, wood('f9', '#101725', '#1b2438', 'chevron', 'long', { flake: 1, mark: 'line', line: '#a8966a', weight: '#a8966a' }), 'w3'),
  I('woods', 'f10', 'brasswick', 'Walnut Burl Spoons', 1600000, { strike: 9, steady: 9, shape: 4 }, wood('f10', '#6a4026', '#22130b', 'back', 'pear', { grain: 'burl', line: '#b79a5c', weight: '#b79a5c', mark: 'line' }), 'm1'),
  I('irons', 'i0', 'plain', 'Hand-Me-Downs', 0, {}, { iron: null }),
  I('irons', 'i1', 'brasswick', 'Foreman', 450, { strike: 3 }, iron('i1', '#c6cacd', '#8f7a4e', 'tier', ['#3b3a36', '#c9b98f', 'Lantern', 'FOREMAN'], { tip: '#8f7a4e' })),
  I('irons', 'i2', 'stormhale', 'Squall', 480, { power: 3, strike: 1 }, iron('i2', '#9ba0a5', '#33383d', 'wide', ['#2a2e33', '#c9cdd0', 'Storm', 'SQUALL'], { tip: '#a3333a' })),
  I('irons', 'i3', 'brasswick', 'Foreman Copper', 11000, { strike: 5, spin: 4 }, iron('i3', '#7f5c4a', '#2b1c12', 'blade', ['', '#3f281a', 'Lantern', ''], { tip: '#7d5a45' }), 'minor'),
  I('irons', 'i4', 'ironwren', 'Wren Blade', 12500, { shape: 6, spin: 4, strike: 2 }, iron('i4', '#e3e6e8', '#50575c', 'blade', ['', '#5b6468', 'Bird', ''], { gloss: 1 }), 'minor'),
  I('irons', 'i7', 'stormhale', 'Breaker', 10500, { power: 5, steady: 2 }, iron('i7', '#6d7378', '#a3333a', 'wing', ['#202327', '#d3d6d8', 'Storm', ''], { tip: '#202327', shaft: '#1b1e22' }), 'minor'),
  I('irons', 'i5', 'corvane', 'Nightfall', 110000, { strike: 8, spin: 5, short: 3 }, iron('i5', '#26282b', '#8f7d4c', 'hollow', ['', '#8f8467', 'Raven', 'NIGHTFALL'], { shaft: '#141517' }), 'tour'),
  I('irons', 'i6', 'ironwren', 'Wren One of One', 580000, { strike: 9, shape: 8, spin: 9, short: 5 }, iron('i6', '#a39a8b', '#3f3a33', 'tier', ['#2b2a28', '#c8bda2', 'Bird', 'ONE OF ONE'], { gloss: 1, tip: '#a39a8b' }), 'w3'),
  I('irons', 'i8', 'ironwren', 'Fledgling', 460, { steady: 3, strike: 1 }, iron('i8', '#b9bec2', '#4f5a55', 'hollow', ['', '#4f5a55', 'Bird', ''], {})),
  I('irons', 'i9', 'corvane', 'Gunmetal', 12800, { strike: 4, short: 3, spin: 2 }, iron('i9', '#5b6064', '#2b2e31', 'tier', ['#2b2e31', '#c9cdd0', 'Raven', ''], {}), 'minor'),
  I('irons', 'i10', 'brasswick', 'Foreman Raw', 98000, { spin: 8, short: 4, shape: 4 }, iron('i10', '#8d8a84', '#4a463f', 'blade', ['', '#4a463f', 'Lantern', ''], { tip: '#8f7a4e' }), 'tour'),
  I('irons', 'i11', 'stormhale', 'Breaker Tour', 104000, { power: 7, strike: 6 }, iron('i11', '#d4d8da', '#33383d', 'wide', ['#33383d', '#e3e6e8', 'Storm', 'BREAKER'], { tip: '#33383d' }), 'tour'),
  I('irons', 'i12', 'ironwren', 'Wren Damascus', 2600000, { strike: 11, shape: 10, spin: 11, short: 6 }, iron('i12', '#d2d6d9', '#3a3f43', 'blade', ['', '#2c3236', 'Bird', ''], { grain: 'folded', gloss: 1, tip: '#3a3f43' }), 'w5'),
  I('irons', 'i13', 'brasswick', 'The Foreman’s Own', 4800000, { strike: 14, spin: 9, steady: 8, short: 7 }, iron('i13', '#b9a377', '#2a2115', 'tier', ['#2a2115', '#d8c48e', 'Lantern', 'HIS OWN'], { gloss: 1, tip: '#b9a377' }), 'm1'),
  I('irons', 'i14', 'corvane', 'Meteorite', 9500000, { strike: 14, spin: 12, shape: 11, power: 7, short: 8 }, iron('i14', '#8c9298', '#c0a35a', 'hollow', ['', '#c0a35a', 'Raven', 'METEORITE'], { grain: 'star', shaft: '#0f1012', tip: '#c0a35a' }), 'slam'),
  I('putter', 'p0', 'plain', 'Rental Blade', 0, {}, { putter: 'blade', putt: null }),
  I('putter', 'p1', 'brasswick', 'Lamplighter', 260, { putt: 3 }, putt('p1', 'blade', '#9a8458', '#1a1410')),
  I('putter', 'p2', 'ironwren', 'Halfmoon', 290, { putt: 2, read: 3 }, putt('p2', 'mallet', '#d9dadb', '#33383d')),
  I('putter', 'p3', 'stormhale', 'Anchor', 8200, { putt: 7 }, putt('p3', 'balanced', '#2b2f34', '#b23a41'), 'minor'),
  I('putter', 'p4', 'corvane', 'Quiet Hands', 90000, { putt: 10, nerve: 4 }, putt('p4', 'mallet', '#1b1e22', '#b3a071'), 'tour'),
  I('putter', 'p5', 'brasswick', 'The Old Lamplighter', 420000, { putt: 14, read: 6, nerve: 3 }, putt('p5', 'blade', '#7b5b45', '#cdbf9c'), 'w3'),
  I('putter', 'p6', 'plain', 'Old Faithful', 90, { putt: 1, nerve: 1 }, putt('p6', 'mallet', '#8d9499', '#20242a')),
  I('putter', 'p7', 'hollis', 'Gatepost', 310, { nerve: 3, putt: 1 }, putt('p7', 'balanced', '#c7cbce', '#30353a')),
  I('putter', 'p8', 'ironwren', 'Nightingale', 7600, { putt: 4, read: 4 }, putt('p8', 'blade', '#d9dadb', '#2c5a49'), 'minor'),
  I('putter', 'p9', 'skerry', 'Harbor Wall', 8600, { putt: 5, steady: 3 }, putt('p9', 'mallet', '#4b555d', '#e4e6e7'), 'minor'),
  I('putter', 'p10', 'ironwren', 'Long Meadow', 96000, { read: 9, putt: 7 }, putt('p10', 'balanced', '#b8bcbf', '#1f4a3e'), 'tour'),
  I('putter', 'p11', 'brasswick', 'Candlewick', 86000, { putt: 11, short: 2 }, putt('p11', 'blade', '#3b3733', '#a98f5e'), 'tour'),
  I('putter', 'p12', 'corvane', 'Last Light', 2400000, { putt: 17, read: 8, nerve: 6 }, putt('p12', 'balanced', '#101317', '#c0a35a'), 'm1'),
  I('putter', 'p13', 'ironwren', 'Nightingale Damascus', 5200000, { putt: 20, read: 11, nerve: 8 }, { putter: 'blade', putt: { id: 'p13', main: '#d2d6d9', line: '#2c3236', grain: 'folded' } }, 'no1'),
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
  I('ball', 'b11', 'hollis', 'Supper Club', 70, { putt: 2 }, ball('b11', '#ffffff', '#54466b', 'Pike', 'SUPPER CLUB', '2', 'side')),
  I('ball', 'b12', 'skerry', 'Undertow', 5200, { spin: 5, short: 2 }, ball('b12', '#ffffff', '#2c4a5c', 'Anchor', 'UNDERTOW', '8', 'rail'), 'minor'),
  I('ball', 'b13', 'ironwren', 'Skylark', 52000, { strike: 5, steady: 5 }, ball('b13', '#ffffff', '#33463f', 'Bird', 'SKYLARK', '5', ''), 'tour'),
  I('ball', 'b14', 'tidemark', 'King Tide', 1200000, { power: 10, spin: 11, short: 8, putt: 4 }, ball('b14', '#ffffff', '#1b2c4a', 'Wave', 'KING TIDE', '1', 'rail'), 'w5'),
  I('glove', 'g0', 'plain', 'Last Year’s Glove', 0, {}, glove('#e3e1da')),
  I('glove', 'g1', 'tidemark', 'Second Skin', 40, { short: 1 }, glove('White', 'Plain', 'Black', 'Small', 'Wave', '#4a6577')),
  I('glove', 'g5', 'hollis', 'Saddle Tan', 55, { nerve: 1 }, glove('#c3a27c', 'Cuff', '#8a6a48')),
  I('glove', 'g7', 'tidemark', 'Dry Hands', 60, { steady: 1 }, glove('White', 'Cuff', 'Grey', 'Large', 'Wave', '#7b858c')),
  I('glove', 'g8', 'stormhale', 'Grip', 75, { power: 1 }, glove('White', 'Knuckles', 'Black', 'Large', 'Storm')),
  I('glove', 'g9', 'hollis', 'Plain White', 50, { stamina: 1 }, glove('White')),
  I('glove', 'g2', 'skerry', 'Wetgrip', 1400, { steady: 3 }, glove('#4a5055', 'Panel', '#23272b', 'Small', 'Anchor', '#d6dadd'), 'minor'),
  I('glove', 'g3', 'stormhale', 'Overgrip', 1900, { steady: 2, power: 2 }, glove('White', 'Cuff', '#8e2f35', 'Large', 'Storm', '#8e2f35'), 'minor'),
  I('glove', 'g6', 'ironwren', 'Falconer', 1700, { shape: 3, spin: 1 }, glove('#dfe1de', 'Fingertips', '#8f9692', 'Small', 'Bird', '#3f5a4f'), 'minor'),
  I('glove', 'g10', 'tidemark', 'Slack Water', 1500, { spin: 3 }, glove('White', 'Panel', '#c4c7c9', 'Large', 'Wave'), 'minor'),
  I('glove', 'g11', 'brasswick', 'Bench Glove', 1600, { strike: 3 }, glove('#ebe7dc', 'Knuckles', '#a49a84', 'Small', 'Lantern', '#6b5a38'), 'minor'),
  I('glove', 'g12', 'skerry', 'Cold Morning', 1300, { stamina: 3 }, glove('#2a2d31', 'Cuff', '#8c9096', 'Large', 'Anchor', '#b9bec3'), 'minor'),
  I('glove', 'g4', 'corvane', 'Kidskin Black', 22000, { steady: 4, short: 2 }, glove('#232325', 'Plain', 'Black', 'Small', 'Raven', '#a8966a'), 'tour'),
  I('glove', 'g13', 'corvane', 'Kidskin White', 21000, { short: 4, spin: 2 }, glove('White', 'Plain', 'Black', 'Small', 'Raven', '#a8966a'), 'tour'),
  I('glove', 'g14', 'tidemark', 'High Tide', 19000, { steady: 5 }, glove('White', 'Fingertips', '#c4c7c9', 'Large', 'Wave', '#26324d'), 'tour'),
  I('glove', 'g15', 'stormhale', 'Lockdown', 24000, { power: 5, steady: 1 }, glove('#3a3d41', 'Knuckles', '#17181a', 'Large', 'Storm', '#e3e5e6'), 'tour'),
  I('glove', 'g16', 'ironwren', 'Plumage', 23000, { shape: 5, spin: 2 }, glove('White', 'Panel', '#8f9692', 'Large', 'Bird', '#4a5954'), 'tour'),
  I('glove', 'g17', 'corvane', 'The Last Glove', 140000, { steady: 5, short: 4, spin: 3 }, glove('#f2f0ea', 'Cuff', '#1b1c1e', 'Small', 'Raven', '#a8966a'), 'w3'),
  I('glove', 'g18', 'ironwren', 'Falconer Royal', 620000, { steady: 7, shape: 6, spin: 5, short: 4 }, glove('#f4f2ec', 'Panel', '#c0a35a', 'Small', 'Bird', '#8d7535'), 'm1'),
  I('shoes', 's0', 'plain', 'School Shoes', 0, {}, shoe('Black')),
  I('shoes', 's5', 'hollis', 'Plain Whites', 120, { stamina: 2 }, shoe('White')),
  I('shoes', 's1', 'hollis', 'Saddle Oxford', 190, { steady: 1, stamina: 2 }, shoe('White', 'Saddle', '#1e1d1f', '#8a5a36')),
  I('shoes', 's6', 'stormhale', 'Kicker', 240, { power: 2, stamina: 1 }, mark(shoe('#a3a7ab', 'Band', '#8e2f35', '#ececec'), '', '')),
  I('shoes', 's2', 'skerry', 'Bogwalker', 2600, { stamina: 6 }, shoe('Brown', 'Toe', '#3c2517', '#22190f'), 'minor'),
  I('shoes', 's3', 'stormhale', 'Rooted', 3200, { power: 3, stamina: 2 }, mark(shoe('#1e1f22', 'Heel', '#7d2a30', '#ececec'), 'Large', 'Storm', '#d8dadb'), 'minor'),
  I('shoes', 's7', 'skerry', 'Gale Runner', 3000, { stamina: 4, steady: 2 }, mark(shoe('Navy', 'Stripe', '#a9bccb', '#ececec'), '', ''), 'minor'),
  I('shoes', 's8', 'brasswick', 'Wingtip', 29000, { steady: 6, nerve: 2 }, shoe('#7a4a2a', 'Toe', '#efe7d6', '#2b1c12'), 'tour'),
  I('shoes', 's4', 'corvane', 'Gilt Edge', 34000, { stamina: 8, steady: 3 }, shoe('#141416', 'Saddle', '#c9a24a', '#141416'), 'tour'),
  I('shoes', 's9', 'corvane', 'Sunday Whites', 180000, { stamina: 9, power: 3, steady: 3 }, shoe('White', 'Heel', '#d8b45a', '#ffffff'), 'w3'),
  I('shoes', 's10', 'tidemark', 'Deck Shoe', 130, { stamina: 1, steady: 1 }, mark(shoe('White', 'Sneaker', '#26324d', '#ececec'), '', '')),
  I('shoes', 's11', 'stormhale', 'Trainer', 160, { power: 1, stamina: 1 }, mark(shoe('White', 'Plain', '', '#ececec'), 'Large', 'Storm', '#23272e')),
  I('shoes', 's12', 'hollis', 'Plain Blacks', 120, { stamina: 2 }, mark(shoe('Black', 'Plain', '', '#17181b'), 'Small', 'Pike', '#9aa0a5')),
  I('shoes', 's13', 'hollis', 'Two Stripe', 170, { steady: 2 }, shoe('White', 'Stripe', '#2f4a3c', '#ececec')),
  I('shoes', 's14', 'ironwren', 'Groundling', 2700, { steady: 4, shape: 1 }, mark(shoe('White', 'Toe', '#c9ccce', '#ececec'), 'Large', 'Bird', '#3f5a4f'), 'minor'),
  I('shoes', 's15', 'tidemark', 'Longshore', 2900, { stamina: 5, steady: 1 }, mark(shoe('#dfe1e2', 'Sneaker', '#6f7a83', '#ffffff'), 'Small', 'Wave', '#26324d'), 'minor'),
  I('shoes', 's16', 'stormhale', 'Sidewinder', 3400, { power: 4, stamina: 1 }, shoe('White', 'Band', '#23272e', '#ececec'), 'minor'),
  I('shoes', 's17', 'brasswick', 'Brogue', 3600, { nerve: 3, steady: 2 }, shoe('#1f1e1f', 'Wing', '#3a3836', '#2b1c12'), 'minor'),
  I('shoes', 's18', 'brasswick', 'Spectator', 31000, { nerve: 5, steady: 3 }, shoe('White', 'Wing', '#4a2f1e', '#8a5a36'), 'tour'),
  I('shoes', 's19', 'stormhale', 'Ground Force', 36000, { power: 7, stamina: 2 }, mark(shoe('#1b1c1f', 'Sneaker', '#8e2f35', '#ececec'), 'Large', 'Storm', '#e6e8e9'), 'tour'),
  I('shoes', 's20', 'skerry', 'Headland', 30000, { stamina: 9 }, mark(shoe('#6f767c', 'Toe', '#3f454a', '#22252a'), 'Small', 'Anchor', '#e3e5e6'), 'tour'),
  I('shoes', 's21', 'ironwren', 'Lightfoot', 33000, { steady: 6, shape: 3 }, mark(shoe('White', 'Heel', '#33463f', '#ffffff'), 'Small', 'Bird', '#33463f'), 'tour'),
  I('shoes', 's22', 'corvane', 'Gilt Edge White', 190000, { stamina: 8, nerve: 4, steady: 4 }, mark(shoe('White', 'Saddle', '#e0ddd4', '#ffffff'), 'Small', 'Raven', '#a8966a'), 'w3'),
  I('shoes', 's23', 'brasswick', 'Cordwainer’s Last', 950000, { steady: 10, nerve: 6, stamina: 7 }, shoe('#5b2f1c', 'Wing', '#2a150c', '#a06a3c'), 'w5'),
  I('shoes', 's24', 'corvane', 'Champion’s Walk', 2200000, { stamina: 13, steady: 7, power: 6, nerve: 5 }, mark(shoe('#f5f4f0', 'Wing', '#c0a35a', '#ffffff'), 'Small', 'Raven', '#a8966a'), 'm1'),
  I('top', 't0', 'plain', 'The Same Blue Polo', 0, {}, polo('Blue')),
  I('top', 't1', 'hollis', 'Clubhouse White', 90, { nerve: 1 }, polo('White')),
  I('top', 't2', 'hollis', 'Breton Polo', 110, { nerve: 1 }, polo('White', 'Classic', 'Navy')),
  I('top', 't10', 'plain', 'Navy Polo', 60, {}, polo('Navy')),
  I('top', 't11', 'plain', 'Heather Polo', 60, {}, polo('Heather')),
  I('top', 't12', 'hollis', 'Mint Polo', 95, { stamina: 1 }, polo('Mint', 'Plain', 'White', 'Small', 'Pike')),
  I('top', 't13', 'hollis', 'Coral Polo', 95, { stamina: 1 }, polo('Coral', 'Plain', 'White', 'Small', 'Pike')),
  I('top', 't14', 'tidemark', 'Pinstripe Polo', 120, { spin: 1 }, polo('Ice', 'Pencil', 'Navy', 'Small', 'Wave')),
  I('top', 't15', 'stormhale', 'Gust Polo', 130, { power: 1 }, polo('Charcoal', 'Plain', 'White', 'Large', 'Storm')),
  I('top', 't16', 'skerry', 'Harbor Hoop', 125, { stamina: 1 }, polo('Navy', 'Hoop', 'White', 'None')),
  I('top', 't17', 'hollis', 'Tipped Polo', 140, { nerve: 1 }, polo('White', 'Tipped', 'Navy', 'Small', 'Pike', '#1d2947')),
  I('top', 't18', 'ironwren', 'Forest Polo', 1100, { shape: 2 }, polo('Forest', 'Plain', 'White', 'Small', 'Bird'), 'minor'),
  I('top', 't19', 'tidemark', 'Surf Polo', 1200, { spin: 2 }, polo('Teal', 'Wide', 'Navy'), 'minor'),
  I('top', 't20', 'hollis', 'Windowpane', 1300, { nerve: 2 }, polo('White', 'Windowpane', 'Sky'), 'minor'),
  I('top', 't21', 'stormhale', 'Shoulder Season', 1400, { power: 2 }, polo('Heather', 'Yoke', 'Navy', 'Large', 'Storm'), 'minor'),
  I('top', 't22', 'brasswick', 'Mustard Polo', 1250, { strike: 2 }, polo('Mustard', 'Plain', 'White', 'Small', 'Lantern'), 'minor'),
  I('top', 't23', 'hollis', 'Lilac Stripe', 1350, { nerve: 2 }, polo('White', 'Micro', 'Pink', 'Small', 'Pike', '#54466b'), 'minor'),
  I('top', 't24', 'skerry', 'Rugby Stripe', 1500, { stamina: 2, nerve: 1 }, polo('Forest', 'Bold', 'Navy'), 'minor'),
  I('top', 't25', 'corvane', 'Black Tie', 16000, { nerve: 4 }, polo('Black', 'Tipped', 'Grey', 'Small', 'Raven', '#a8966a'), 'tour'),
  I('top', 't26', 'ironwren', 'Plume', 17000, { shape: 3, nerve: 2 }, polo('White', 'Yoke', 'Green', 'Large', 'Bird', '#2c6a4b'), 'tour'),
  I('top', 't27', 'brasswick', 'Burgundy Polo', 15500, { strike: 3, nerve: 2 }, polo('Burgundy', 'Pencil', 'Pink', 'Small', 'Lantern'), 'tour'),
  I('top', 't28', 'stormhale', 'Thunderhead', 18000, { power: 4 }, polo('White', 'Plain', 'White', 'Large', 'Storm', '#8e2f35'), 'tour'),
  I('top', 't6', 'stormhale', 'Sunday Red', 15000, { nerve: 5 }, polo('Red'), 'w1'),
  I('top', 't3', 'skerry', 'Harbor Quarter Zip', 850, { nerve: 2, stamina: 1 }, zip('Navy', '#8fc0e6', 'Small', 'Anchor')),
  I('top', 't4', 'skerry', 'Heather Quarter Zip', 900, { nerve: 2, stamina: 1 }, zip('#7d8a94', '#4f8fc4')),
  I('top', 't30', 'plain', 'Charcoal Quarter Zip', 600, { stamina: 1 }, zip('#3c4046', '#ececec')),
  I('top', 't31', 'hollis', 'Ivory Quarter Zip', 950, { nerve: 2 }, zip('#e9e6dc', '#222f4f', 'Small', 'Pike')),
  I('top', 't32', 'ironwren', 'Moss Quarter Zip', 2600, { shape: 2, stamina: 1 }, zip('#4c5a43', '#ececec', 'Small', 'Bird'), 'minor'),
  I('top', 't33', 'stormhale', 'Squall Quarter Zip', 2800, { power: 2, stamina: 1 }, zip('#1f2226', '#9aa0a5', 'Large', 'Storm'), 'minor'),
  I('top', 't34', 'skerry', 'Burgundy Quarter Zip', 2700, { nerve: 3 }, zip('#5c2430', '#ececec', 'Small', 'Anchor'), 'minor'),
  I('top', 't8', 'hollis', 'Cashmere Quarter Zip', 52000, { nerve: 6, stamina: 3 }, zip('#d9c7a6', '#f2f2f0'), 'tour'),
  I('top', 't35', 'corvane', 'Midnight Quarter Zip', 48000, { nerve: 5, putt: 3 }, zip('#16181d', '#1d1d20', 'Small', 'Raven'), 'tour'),
  I('top', 't5', 'hollis', 'Bottle Green Vest', 2400, { nerve: 3, short: 1 }, vest('Forest', 'White'), 'minor'),
  I('top', 't36', 'hollis', 'Navy Vest', 2400, { nerve: 3, read: 1 }, vest('Navy', 'Light Blue'), 'minor'),
  I('top', 't37', 'hollis', 'Argyle Vest', 3200, { nerve: 2, putt: 2 }, vest('Heather', 'White', 'Argyle', 'Navy'), 'minor'),
  I('top', 't7', 'corvane', 'Midnight Vest', 38000, { nerve: 5, putt: 2 }, vest('Black', 'White'), 'tour'),
  I('top', 't38', 'brasswick', 'Winter Argyle', 41000, { nerve: 5, read: 3 }, vest('Cream', 'White', 'Argyle', 'Burgundy'), 'tour'),
  I('top', 't39', 'hollis', 'Winter Silk Vest', 460000, { nerve: 7, putt: 4, read: 3 }, vest('#e9e5da', '#1d2230', 'Argyle', '#b79a5c'), 'w3'),
  I('top', 't40', 'corvane', 'Gold Collar', 780000, { nerve: 8, putt: 4, strike: 3 }, polo('#14161b', 'Tipped', '#c0a35a', 'Small', 'Raven', '#c0a35a'), 'w5'),
  I('top', 't41', 'hollis', 'Champion’s Quarter Zip', 1700000, { nerve: 10, putt: 5, stamina: 5 }, zip('#f3f1ea', '#1c3a2c', 'Small', 'Pike'), 'm1'),
  I('top', 't42', 'corvane', 'The Grand Slam', 6000000, { nerve: 14, putt: 7, strike: 5, stamina: 5 }, polo('#f6f5f1', 'Yoke', '#b79a5c', 'Small', 'Raven', '#8d7535'), 'slam'),
  I('top', 't43', 'stormhale', 'Player of the Year', 2500000, { nerve: 9, power: 7, strike: 4 }, polo('#7d1f27', 'Tipped', '#d8c48e', 'Large', 'Storm', '#d8c48e'), 'poy'),
  I('hat', 'h0', 'plain', 'Navy Cap', 0, {}, hat('Flag', 'Fitted', 'Navy')),
  I('hat', 'h1', 'hollis', 'White Cap', 30, {}, hat('Pike', 'Fitted', 'White')),
  I('hat', 'h2', 'skerry', 'Green Visor', 35, {}, hat('Anchor', 'Visor', 'Green')),
  I('hat', 'h3', 'stormhale', 'Red Snapback', 600, { nerve: 1 }, hat('Storm', 'Adjustable', 'Red'), 'minor'),
  I('hat', 'h6', 'ironwren', 'The Wren', 480, { shape: 1 }, hat('Bird', 'Fitted', 'Sky'), 'minor'),
  I('hat', 'h7', 'brasswick', 'Lamplighter Cap', 560, { putt: 1 }, hat('Lantern', 'Adjustable', 'Grey'), 'minor'),
  I('hat', 'h8', 'tidemark', 'High Water', 420, { spin: 1 }, hat('Wave', 'Visor', 'White'), 'minor'),
  I('hat', 'h4', 'corvane', 'Black and Gold', 9000, { nerve: 2 }, hat('Raven', 'Fitted', 'Black'), 'tour'),
  I('hat', 'h5', 'plain', 'No Hat', 0, {}, { wear: { hat: 'None' } }),
  I('hat', 'h9', 'tidemark', 'Grey Wave', 30, {}, hat('Wave', 'Adjustable', 'Grey')),
  I('hat', 'h10', 'plain', 'Black Cap', 25, {}, hat('Flag', 'Fitted', 'Black')),
  I('hat', 'h11', 'hollis', 'Tan Cap', 450, { nerve: 1 }, hat('Pike', 'Adjustable', 'Tan'), 'minor'),
  I('hat', 'h12', 'stormhale', 'Storm White', 520, { power: 1 }, hat('Storm', 'Fitted', 'White'), 'minor'),
  I('hat', 'h13', 'skerry', 'Navy Visor', 440, { stamina: 1 }, hat('Anchor', 'Visor', 'Navy'), 'minor'),
  I('hat', 'h14', 'brasswick', 'Maroon Lamp', 8500, { strike: 2 }, hat('Lantern', 'Fitted', 'Maroon'), 'tour'),
  I('hat', 'h15', 'ironwren', 'Forest Wren', 8800, { shape: 2 }, hat('Bird', 'Adjustable', 'Green'), 'tour'),
  I('hat', 'h16', 'corvane', 'The Gold Raven', 340000, { nerve: 5, putt: 2 }, hat('Raven', 'Fitted', '#8f7637'), 'w3'),
  I('hat', 'h17', 'hollis', 'Champion’s Ivory', 1100000, { nerve: 7, putt: 3, read: 2 }, hat('Pike', 'Fitted', '#efe9d8'), 'm1'),
  I('slacks', 'l0', 'plain', 'Work Trousers', 0, {}, legs('Olive')),
  I('slacks', 'l1', 'hollis', 'Khaki', 80, {}, legs('Khaki')),
  I('slacks', 'l2', 'hollis', 'Navy', 80, {}, legs('Navy')),
  I('slacks', 'l6', 'hollis', 'Stone, Straight', 85, {}, legs('Stone', 'Straight')),
  I('slacks', 'l7', 'stormhale', 'Charcoal Taper', 110, { power: 1 }, legs('Charcoal', 'Tapered')),
  I('slacks', 'l8', 'plain', 'Khaki Shorts', 60, {}, legs('Khaki', 'Shorts')),
  I('slacks', 'l9', 'plain', 'Navy Shorts', 60, {}, legs('Navy', 'Shorts')),
  I('slacks', 'l3', 'hollis', 'Summer White', 700, { stamina: 1 }, legs('White'), 'minor'),
  I('slacks', 'l4', 'skerry', 'Stone Grey', 900, { stamina: 2 }, legs('Grey', 'Tapered'), 'minor'),
  I('slacks', 'l10', 'skerry', 'Steel Blue', 850, { stamina: 2 }, legs('Steel Blue', 'Straight'), 'minor'),
  I('slacks', 'l11', 'ironwren', 'Sage Taper', 950, { shape: 1, stamina: 1 }, legs('Sage', 'Tapered'), 'minor'),
  I('slacks', 'l12', 'tidemark', 'White Shorts', 650, { stamina: 2 }, legs('White', 'Shorts'), 'minor'),
  I('slacks', 'l13', 'skerry', 'Slate Shorts', 650, { stamina: 2 }, legs('Steel Blue', 'Shorts'), 'minor'),
  I('slacks', 'l14', 'brasswick', 'Rust, Straight', 1000, { strike: 1, nerve: 1 }, legs('Rust', 'Straight'), 'minor'),
  I('slacks', 'l5', 'corvane', 'Jet', 12000, { stamina: 2, nerve: 1 }, legs('Black', 'Tapered'), 'tour'),
  I('slacks', 'l15', 'hollis', 'Silver Flannel', 13000, { nerve: 3 }, legs('Silver', 'Straight'), 'tour'),
  I('slacks', 'l16', 'hollis', 'Burgundy', 12500, { nerve: 2, short: 1 }, legs('Burgundy'), 'tour'),
  I('slacks', 'l17', 'stormhale', 'Race Cut', 14000, { power: 3 }, legs('Powder Blue', 'Tapered'), 'tour'),
  I('slacks', 'l18', 'hollis', 'Tailor’s Own', 310000, { nerve: 5, stamina: 4 }, legs('#31363f', 'Tapered'), 'w3'),
  I('slacks', 'l19', 'hollis', 'Champion’s Cream', 900000, { nerve: 6, stamina: 6, short: 3 }, legs('#e8e0cb', 'Tapered'), 'm1'),
];
/** What's worn has its picture in models/store.webp, 8 across, in this order (made by devtest/r12store.js). */
export const ACROSS = 8;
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
/** The best of it isn't only dear: you've to have done something. What, and whether you have. */
const FEAT = {
  m1: ['Win a major', (me) => me.K.mj >= 1],
  m3: ['Win 3 majors', (me) => me.K.mj >= 3],
  slam: ['Win all four majors', (me, C) => !!C.miles.slam],
  no1: ['Be world number one', (me, C) => !!C.miles.w1],
  poy: ['Be Player of the Year', (me) => me.K.poy >= 1],
};
/** Which shelf it's on, above all the rest: '' for most things. */
export const eliteOf = (i) => ({ w3: 'Elite', w5: 'Elite', w10: 'Legend', m1: 'Champion', m3: 'Legend', slam: 'Grand Slam', no1: 'Number One', poy: 'Player of the Year' })[i.need] || '';
/** '' if it's yours to buy, or what you've to do first. */
export function locked(C, i) {
  const me = C.P[0];
  if (!i.need) return '';
  if (FEAT[i.need]) return FEAT[i.need][1](me, C) ? '' : FEAT[i.need][0];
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
