// The career's little drawings: each circuit's mark, and a trophy for every tournament. All drawn here, after nobody's.
import { logoSVG } from '../logos.js';
let n = 0;
const shade = (hex, k) => {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${v.map((c) => Math.round(Math.max(0, Math.min(255, k > 0 ? c + (255 - c) * k : c * (1 + k))))).join()})`;
};

/** A circuit's mark: 'meridian', 'foundry' or 'am'. */
export function mark(which, size = 40) {
  const s = {
    meridian: `<circle cx="24" cy="24" r="21" fill="#0d2a3d" stroke="#e8c463" stroke-width="2"/><path d="M24 4v40M24 4c-9 6-13 12-13 20s4 14 13 20M24 4c9 6 13 12 13 20s-4 14-13 20" fill="none" stroke="#e8c463" stroke-width="1.7"/><path d="M4.500 29c6-3.500 12.500-5 19.500-5s13.500 1.500 19.500 5" fill="none" stroke="#e8c463" stroke-width="1.7"/><path d="M24 24V11l8 3.200-8 3.200" fill="#f4f1ea" stroke="#f4f1ea" stroke-width="1.5" stroke-linejoin="round"/>`,
    foundry: `<path d="M24 3 42 13.500v21L24 45 6 34.500v-21z" fill="#2b2f34" stroke="#d8743a" stroke-width="2"/><path d="M12 19h19c3.500 0 5-1 6-3v8c-4 0-6 1-7.500 4H26l2 6H16l2-6c-3 0-5.500-3-6-9z" fill="#d8743a"/><path d="M17 15.500c2-1.500 1-3.500 3-5M23 15.500c2-1.500 1-3.500 3-5" stroke="#f0b27f" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
    am: `<path d="M24 3.500c6 3 12 4.500 17.500 4.500 0 18-4 29-17.500 36.500C10.500 37 6.500 26 6.500 8 12 8 18 6.500 24 3.500z" fill="#1f4a35" stroke="#dfe6d8" stroke-width="2"/><path d="M19 36V13l13 5-13 5" fill="none" stroke="#dfe6d8" stroke-width="2.400" stroke-linejoin="round" stroke-linecap="round"/><path d="M14 36.500h13" stroke="#dfe6d8" stroke-width="2.200" stroke-linecap="round"/>`,
  }[which];
  return `<svg class="mark" viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${s}</svg>`;
}

// (each drawn 100 wide, its foot on y = 96)
const plinth = (w = 44, h = 12) => `<path d="M${50 - w / 2} 96l3-${h}h${w - 6}l3 ${h}z" fill="#3a2a1e"/><path d="M${50 - w / 2 + 3} ${96 - h}h${w - 6}v2.500h-${w - 6}z" fill="#6b4c34"/><rect x="${50 - 9}" y="${96 - h + 4}" width="18" height="4.500" rx="1" fill="#e5c77a"/>`;
const SHAPES = {
  cup: (m, e, l) => `<path d="M30 20h40c0 24-6 36-16 39v9l7 6v10H39V74l7-6v-9c-10-3-16-15-16-39z" fill="${m}"/><path d="M31 26c-13-3-16 18 4 21M69 26c13-3 16 18-4 21" fill="none" stroke="${e}" stroke-width="4"/><ellipse cx="50" cy="20" rx="20" ry="4.500" fill="${l}"/><path d="M36 27c1 13 4 21 8 26" stroke="${l}" stroke-width="3" fill="none" opacity=".7" stroke-linecap="round"/>`,
  bowl: (m, e, l) => `<path d="M18 36h64c-1 20-13 31-26 32v8h8v8H36v-8h8v-8C31 67 19 56 18 36z" fill="${m}"/><ellipse cx="50" cy="36" rx="32" ry="6.500" fill="${l}"/><ellipse cx="50" cy="37" rx="27" ry="4.500" fill="${e}"/><path d="M26 46c3 8 8 13 14 16" stroke="${l}" stroke-width="3" fill="none" opacity=".7" stroke-linecap="round"/>`,
  plate: (m, e, l) => `<path d="M38 84l-6-10h36l-6 10z" fill="${e}"/><circle cx="50" cy="46" r="30" fill="${m}"/><circle cx="50" cy="46" r="21" fill="none" stroke="${e}" stroke-width="2"/><path d="M47 58V34l13 5-13 5" fill="none" stroke="${e}" stroke-width="2.600" stroke-linejoin="round"/><path d="M27 36c3-7 9-12 16-14" stroke="${l}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  shield: (m, e, l) => `<path d="M50 12c9 5 18 7 27 7 0 31-7 49-27 62C30 68 23 50 23 19c9 0 18-2 27-7z" fill="${m}"/><path d="M50 20c7 4 13 5 20 5.500-1 23-6 37-20 47-14-10-19-24-20-47C37 25 43 24 50 20z" fill="none" stroke="${e}" stroke-width="2"/><path d="M50 62c-3-9-12-13-17-22 8 4 13 4 17 0 4 4 9 4 17 0-5 9-14 13-17 22z" fill="${e}"/><path d="M29 27c1 9 2 16 4 21" stroke="${l}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M40 84h20v-5H40z" fill="${e}"/>`,
  lamp: (m, e, l) => `<path d="M41 84l5-40h8l5 40z" fill="${m}"/><path d="M42.500 72h15M44 60h12" stroke="${e}" stroke-width="3"/><rect x="40" y="26" width="20" height="18" rx="2" fill="#fff3c4"/><path d="M40 26h20M40 44h20M46.500 26v18M53.500 26v18" stroke="${e}" stroke-width="2"/><path d="M37 26 50 13l13 13z" fill="${m}"/><path d="M62 30l16-5M62 38l16 4M38 30l-16-5M38 38l-16 4" stroke="${l}" stroke-width="2.500" stroke-linecap="round" opacity=".8"/>`,
  tree: (m, e, l) => `<path d="M46 70h8v14h-8z" fill="#8a6a45"/><path d="M50 8 65 32h-7l12 18h-8l13 21H25l13-21h-8l12-18h-7z" fill="${m}"/><path d="M50 8 65 32h-7l12 18h-8l13 21H50z" fill="${e}" opacity=".55"/><path d="M47 18l-6 11M41 36l-7 11M37 55l-6 11" stroke="${l}" stroke-width="2.500" stroke-linecap="round"/>`,
  sun: (m, e, l) => `<path d="M46 62h8v22h-8z" fill="${e}"/>${Array.from({ length: 12 }, (_, i) => `<path d="M50 9l4 13h-8z" fill="${i % 2 ? m : e}" transform="rotate(${i * 30} 50 42)"/>`).join('')}<circle cx="50" cy="42" r="19" fill="${m}"/><path d="M50 42V28M50 42l9 6" stroke="${e}" stroke-width="3" stroke-linecap="round"/><path d="M36 38c1-6 5-10 10-11" stroke="${l}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  flame: (m, e, l) => `<path d="M34 84c-3-5-3-10 0-13h32c3 3 3 8 0 13z" fill="${e}"/><path d="M50 8c4 14 20 21 20 41 0 14-9 22-20 22s-20-8-20-22c0-9 5-14 8-21 2 6 4 9 7 10-1-11 1-21 5-30z" fill="${m}"/><path d="M51 37c2 8 9 11 9 20 0 7-4 11-10 11s-10-4-10-10c0-8 8-11 11-21z" fill="${l}"/>`,
  bell: (m, e, l) => `<path d="M26 20h48v6H26zM28 26v58M72 26v58" stroke="${e}" stroke-width="5" fill="${e}"/><path d="M50 28c12 0 14 12 15 24l5 9H30l5-9c1-12 3-24 15-24z" fill="${m}"/><circle cx="50" cy="65" r="5" fill="${e}"/><path d="M41 38c-2 5-2 10-3 15" stroke="${l}" stroke-width="3" stroke-linecap="round"/>`,
  wing: (m, e, l) => `<path d="M46 50h8v34h-8z" fill="${e}"/><path d="M50 52C38 50 22 40 15 16c13 7 27 6 35 23 8-17 22-16 35-23-7 24-23 34-35 36z" fill="${m}"/><path d="M22 23c9 5 20 7 27 20M78 23c-9 5-20 7-27 20" stroke="${l}" stroke-width="2.500" fill="none" stroke-linecap="round"/><circle cx="50" cy="52" r="6" fill="${e}"/>`,
  obelisk: (m, e, l) => `<path d="M39 84 43 22l7-12 7 12 4 62z" fill="${m}"/><path d="M50 10l7 12 4 62H50z" fill="${e}" opacity=".5"/><path d="M43 40h14M42 58h16" stroke="${e}" stroke-width="2"/><path d="M45 30l-1 24" stroke="${l}" stroke-width="2.500" stroke-linecap="round"/>`,
  stone: (m, e, l) => `<path d="M42 72h16v12H42z" fill="${e}"/><circle cx="50" cy="44" r="29" fill="${m}"/><circle cx="50" cy="44" r="8" fill="${e}"/>${Array.from({ length: 8 }, (_, i) => `<path d="M50 32V18" stroke="${e}" stroke-width="2.500" stroke-linecap="round" transform="rotate(${i * 45 + 10} 50 44)"/>`).join('')}<path d="M27 36c3-8 9-13 16-15" stroke="${l}" stroke-width="3.500" fill="none" stroke-linecap="round"/>`,
  anvil: (m, e, l) => `<path d="M36 84c0-6 6-8 6-15h16c0 7 6 9 6 15z" fill="${e}"/><path d="M12 36h58c8 0 12-2 16-7v17c-9 0-16 3-20 12-3 7-6 11-10 11H42c-6 0-8-4-10-10-8-1-17-8-20-23z" fill="${m}"/><path d="M20 41h46" stroke="${l}" stroke-width="3" stroke-linecap="round"/>`,
  crown: (m, e, l) => `<path d="M20 74 14 30l18 15L50 16l18 29 18-15-6 44z" fill="${m}"/><path d="M20 74h60v9H20z" fill="${e}"/><circle cx="50" cy="14" r="5" fill="${l}"/><circle cx="13" cy="28" r="4" fill="${l}"/><circle cx="87" cy="28" r="4" fill="${l}"/><circle cx="50" cy="58" r="5" fill="#b3262b"/><circle cx="34" cy="62" r="3.500" fill="#2d6f8f"/><circle cx="66" cy="62" r="3.500" fill="#2d6f8f"/>`,
  globe: (m, e, l) => `<path d="M40 84c0-7 6-7 6-14h8c0 7 6 7 6 14z" fill="${e}"/><circle cx="50" cy="41" r="28" fill="#123a52"/><path d="M50 13v56M50 13c-12 8-17 17-17 28s5 20 17 28M50 13c12 8 17 17 17 28s-5 20-17 28M22 41h56M26 27c15 5 33 5 48 0M26 55c15-5 33-5 48 0" fill="none" stroke="${m}" stroke-width="2.400"/><path d="M17 52a34 34 0 0 0 66 0" fill="none" stroke="${m}" stroke-width="4.500"/><path d="M31 29c3-5 7-8 11-10" stroke="${l}" stroke-width="3" stroke-linecap="round" fill="none"/>`,
};
/** Is there a little drawing of this one? (the rest are photographed: see cups.js) */
export const hasDrawing = (e) => !!SHAPES[e.cup];
/** A tournament's trophy. dim: one you haven't won. */
export function trophy(e, size = 90, dim = false) {
  const id = `tg${n++}`;
  const c = e.tint;
  const [m, d, l] = dim ? ['#3b4842', '#2c3732', '#4c5a53'] : [`url(#${id})`, shade(c, -0.45), shade(c, 0.65)];
  return `<svg class="trophy${dim ? ' dim' : ''}" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" x2="1" y2=".4"><stop offset="0" stop-color="${shade(c, -0.1)}"/><stop offset=".3" stop-color="${shade(c, 0.5)}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -0.4)}"/></linearGradient></defs><g transform="translate(0 -2)">${(SHAPES[e.cup] || SHAPES.cup)(m, d, l)}</g>${dim ? '<path d="M28 96l3-12h38l3 12z" fill="#26302b"/>' : plinth(e.big ? 52 : 42)}</svg>`;
}
/** An item from the store that's worn: a simple picture of it in its colours. */
const COL = { 'Light Blue': '#86b9e4', Blue: '#2f7cc0', White: '#ececec', Navy: '#26324d', Red: '#b3262b', Green: '#2c6a4b', Black: '#232326', Olive: '#565b45', Khaki: '#b8a585', Grey: '#8c9096', Brown: '#6b4630', Sky: '#7fb0d6' };
const col = (v, or = '#8a949c') => (v?.[0] === '#' ? v : COL[v] || or);
export function wearPic(i) {
  const w = i.look.wear || {};
  const body = {
    top: () => {
      const c = col(w.shirt);
      const s = w.top && w.top !== 'Polo' ? col(w.sleeve, c) : c;
      const long = w.top && w.top !== 'Polo';
      return `<path d="${long ? 'M31 24 14 74l11 5 12-32zM69 24l17 50-11 5-12-32z' : 'M31 24 15 46l11 8 10-12zM69 24l16 22-11 8-10-12z'}" fill="${s}"/><path d="M34 21c8 6 24 6 32 0l6 8-5 20v34H33V49l-5-20z" fill="${c}"/>${w.stripes === 'Classic' ? `<path d="M31 42h38M33 54h34M33 66h34" stroke="${col(w.stripe)}" stroke-width="4"/>` : ''}<path d="M40 22l10 9 10-9-4-4H44z" fill="${shade(c, -0.25)}"/>${w.top === 'Quarter Zip' ? `<path d="M38 25c2-9 22-9 24 0l-3 7c-5 3-13 3-18 0z" fill="${shade(c, 0.12)}"/><path d="M50 20v32" stroke="#d9dcdf" stroke-width="2.500"/>` : w.top === 'Vest' ? `<path d="M50 30v53M34 24l-1 24M66 24l1 24" stroke="${shade(c, 0.35)}" stroke-width="2"/>` : '<path d="M50 31v11" stroke="rgba(0,0,0,.35)" stroke-width="2"/>'}`;
    },
    hat: () => w.hat === 'None' ? '<circle cx="50" cy="52" r="24" fill="none" stroke="#5c6a63" stroke-width="3"/><path d="M33 69 67 35" stroke="#5c6a63" stroke-width="3"/>' : `${w.hat === 'Visor' ? '' : `<path d="M24 56c0-22 11-32 27-32s26 11 26 32z" fill="${col(w.cap)}"/>`}<path d="M24 50h53v10H24z" fill="${shade(col(w.cap), -0.15)}"/><path d="M60 56c16 0 29 4 32 12-14-2-24-4-40-4z" fill="${shade(col(w.cap), -0.3)}"/><g transform="translate(${w.hat === 'Visor' ? '41 48.500' : '40 30'})">${logoSVG(w.logo || 'Flag', w.hat === 'Visor' ? 13 : 20, ['White', 'Sky', 'Grey'].includes(w.cap) ? '#1f2a44' : '#fff', col(w.cap))}</g>`,
    slacks: () => `<path d="M32 16h36l5 68H56l-6-46-6 46H27z" fill="${col(w.slacks)}"/><path d="M32 16h36l.5 6h-37z" fill="#222"/><path d="M50 22v16" stroke="rgba(0,0,0,.3)" stroke-width="2"/>`,
    shoes: () => `<path d="M14 62c4-3 6-12 7-20l18 2c4 8 14 12 30 14 11 2 17 6 17 13H14z" fill="${col(w.shoes)}"/>${{ Saddle: `<path d="M33 45l16-1c4 4 9 7 14 9l-6 17H30z" fill="${w.shoe2}"/>`, Toe: `<path d="M70 56c11 2 17 6 17 14H66z" fill="${w.shoe2}"/>`, Heel: `<path d="M14 62c4-3 6-12 7-20l9 1-3 27H14z" fill="${w.shoe2}"/>`, Stripe: `<path d="M35 69l8-17M43 69l8-15M51 69l8-13" stroke="${w.shoe2}" stroke-width="4"/>` }[w.cut] || ''}<path d="M12 70h75v6H12z" fill="${w.sole || (w.shoes === 'White' ? '#b9bec2' : '#e6e6e2')}"/><path d="M42 50l7-5M48 54l7-5M54 56l6-4" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`,
    glove: () => `<path d="M34 86V58L22 46c-4-5 2-10 7-6l8 7V22c0-5 7-5 8 0v-5c1-5 8-5 8 0v6c1-5 8-4 8 1v6c1-4 7-3 7 2v32c0 8-4 13-5 22z" fill="${col(w.glove)}" stroke="rgba(0,0,0,.25)" stroke-width="1.500"/><path d="M35 76h27" stroke="rgba(0,0,0,.35)" stroke-width="4"/>`,
    ball: () => `<circle cx="50" cy="50" r="27" fill="#f5f6f6"/><circle cx="42" cy="40" r="12" fill="#fff"/>${[[38, 60], [50, 66], [62, 60], [66, 48], [60, 36], [50, 54], [34, 48]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.300" fill="#d5dadd"/>`).join('')}<path d="M38 50h24" stroke="${{ b0: '#c33', b1: '#3f7f97', b2: '#26324d', b3: '#4b9fd0', b4: '#111' }[i.id]}" stroke-width="3.500"/>`,
  }[i.slot];
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${body ? body() : ''}</svg>`;
}
