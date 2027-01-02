// Everybody in the career: what they're called, where they're from, what they look like and where they came to the game. All made up: the
// names are put together from lists of first and last names, and nobody's after anybody real.
import { mulberry32 } from '../util.js';
import { faceOf } from '../faces.js';
import { LOGOS } from '../logos.js';

const words = (s) => s.split(' ');
const US = [
  words('Cole Mason Tanner Brody Landon Chase Hudson Parker Tucker Emmett Wade Colt Jasper Nolan Griffin Bennett Sawyer Trent Holden Reed Porter Dalton Beckett Marcus Darius Malik Isaiah Terrence Elijah Andre Xavier Quentin Simon Graham Elliot Carter Wesley Harris Boone Micah Levi Ezekiel Tobias Roman Dominic Vincent Leo Abel Jude Silas'),
  words('Ashworthy Bellweather Cordrey Dunmoor Ellsbrook Farrowby Gatlinger Hargreeve Inskeep Jessop Kettleman Larkspar Mayhew Northcutt Oakhurst Pennywell Quarrels Ridgeley Stannard Thackery Underhill Vickery Wainscott Yarborough Abernall Birdsong Calloweather Drummell Eastlake Fairbourne Goodnight Hollowell Ironside Jernigan Kirkbride Lovelady Merriman Nettles Overstreet Pickerel Rainwater Satterly Tidwell Upchurch Vandiver Whitlock Yeager Bramblett Crabtree Dovecote'),
];
const REGIONS = {
  us: { names: US, skins: null, homes: ['Tulsa, Oklahoma', 'Boise, Idaho', 'Duluth, Minnesota', 'Savannah, Georgia', 'Amarillo, Texas', 'Spokane, Washington', 'Dayton, Ohio', 'Mobile, Alabama', 'Fresno, California', 'Albany, New York', 'Lincoln, Nebraska', 'Flagstaff, Arizona', 'Knoxville, Tennessee', 'Eugene, Oregon', 'Baton Rouge, Louisiana', 'Grand Rapids, Michigan', 'Ocala, Florida', 'Wichita, Kansas', 'Newark, New Jersey', 'Durham, North Carolina', 'Omaha, Nebraska', 'Pueblo, Colorado', 'Macon, Georgia', 'Provo, Utah', 'Hilo, Hawaii', 'Bangor, Maine', 'Detroit, Michigan', 'Oakland, California', 'Jackson, Mississippi', 'El Paso, Texas'] },
  isles: { names: [words('Alistair Callum Hamish Rory Declan Niall Ewan Lachlan Fergus Oliver Harry Alfie Rhys Owen Gareth Conor Angus Duncan Toby Freddie'), words('Ackerby Balfrey Corrigall Dunleavy Earnshaw Fothering Garrowby Hathersage Kilbrennan Lochrane MacAskrill Netherby Oughtred Pennarth Rathlin Selkirke Trevanion Uttley Whitcombe Strachlan')], skins: ['Fair', 'Light', 'Natural'], homes: ['Leeds, England', 'Dundee, Scotland', 'Galway, Ireland', 'Swansea, Wales', 'Belfast, Northern Ireland', 'Hull, England', 'Inverness, Scotland', 'Norwich, England', 'Cork, Ireland'] },
  north: { names: [words('Lars Nils Henrik Oskar Emil Mikkel Jonas Aksel Viktor Jesper Matti Elias Stellan Kasper Bjorn'), words('Aspelund Bergstrand Dalgaardsen Ekholmen Fjeldstad Granqvist Hedlunden Isaksrud Kvarnstrom Lindhagen Nyborgsen Ostervik Rosendal Sundelin Vestergren')], skins: ['Fair', 'Light'], homes: ['Gothenburg, Sweden', 'Aarhus, Denmark', 'Bergen, Norway', 'Tampere, Finland', 'Hamburg, Germany', 'Antwerp, Belgium', 'Utrecht, Netherlands'] },
  south: { names: [words('Alvaro Bruno Carlos Emilio Joaquin Rafael Santiago Tomas Gabriel Hector Ignacio Mateus Thiago Lorenzo Matteo Enzo Julien Bastien'), words('Alcarona Benavista Cordovesi Delmarquez Escalvera Fontanilla Gallardino Iturbero Lamontagna Montesilva Navarrosa Olivarte Peralbo Quintanosa Rocamonte Salvaterra Torrealma Valdecasas Zubiarte Marchetto')], skins: ['Olive', 'Tan', 'Light', 'Natural'], homes: ['Malaga, Spain', 'Bilbao, Spain', 'Cordoba, Argentina', 'Guadalajara, Mexico', 'Cali, Colombia', 'Porto, Portugal', 'Lyon, France', 'Turin, Italy', 'Porto Alegre, Brazil', 'Valparaiso, Chile'] },
  east: { names: [words('Haruto Kaito Daiki Sota Riku Takumi Yuto Jiho Seojun Dohyun Taeyang Hyunwoo Wei Jun Hao Anan Krit'), words('Akizuki Fujimaro Hoshizawa Inabuki Kurosaka Minazuki Okazawa Shirahama Tsukigawa Yamabuki Bangseo Chaeun Hwangbo Namgoong Seonwoo Liangyu Zhaowen Suksawat Thanarat')], skins: ['Golden', 'Light', 'Natural'], homes: ['Sendai, Japan', 'Kobe, Japan', 'Busan, South Korea', 'Daegu, South Korea', 'Chengdu, China', 'Taichung, Taiwan', 'Chiang Mai, Thailand', 'Sapporo, Japan'] },
  far: { names: [words('Jarrod Lachie Darcy Flynn Bryce Riley Hendrik Pieter Ruan Dewald Themba Sipho Kwame Tendai Aditya Rohan Vikram Karan'), words('Birrabeck Coolwell Dandridge Gundaroo Jindabell Merrigold Warragul Botharel Duvenhage Esterling Krugersen Mabasela Nkosana Dlaminor Adomako Chikwanda Rathorel Bhandarkar Iyengaran Malhotrin')], skins: ['Natural', 'Tan', 'Brown', 'Deep Brown', 'Light'], homes: ['Perth, Australia', 'Hobart, Australia', 'Dunedin, New Zealand', 'Durban, South Africa', 'Bloemfontein, South Africa', 'Harare, Zimbabwe', 'Accra, Ghana', 'Pune, India', 'Bengaluru, India', 'Suva, Fiji'] },
};

// ── Looks: a good many of them, each with a picture in models/faces.jpg (made by devtest/r11sheet.js) ──
export const LOOKS = 320;
export const ACROSS = 16;
const SHIRTS = ['Light Blue', 'Blue', 'White', 'Navy', 'Red', 'Green', 'Pink', 'Black', 'White', 'Sand', 'Plum', 'Orange', 'Teal'];
const KICKS = [['White', '', '', ''], ['White', '', '', ''], ['Black', '', '', ''], ['Grey', '', '', ''], ['Brown', '', '', ''], ['White', 'Saddle', '#1e1d1f', '#8a5a36'], ['White', 'Saddle', '#26324d', ''], ['Grey', 'Stripe', '#ececec', '#ececec'], ['White', 'Heel', '#b3262b', ''], ['Brown', 'Toe', '#3c2517', ''], ['Navy', 'Stripe', '#ececec', '#ececec'], ['Black', 'Heel', '#8c9096', '#ececec']];
const from = (r, a) => a[Math.floor(r() * a.length)];
const looks = [];
/** One of them: { wear, build, face }, always the same for the same number. */
export function lookOf(i) {
  if (looks[i]) return looks[i];
  const r = mulberry32(i * 7919 + 5);
  for (let k = 0; k < 3; k++) r();
  const skin = from(r, ['Natural', 'Fair', 'Light', 'Light', 'Golden', 'Olive', 'Tan', 'Brown', 'Deep Brown', 'Natural']);
  const dark = ['Golden', 'Olive', 'Tan', 'Brown', 'Deep Brown'].includes(skin);
  const hairColor = dark ? from(r, ['Black', 'Black', 'Dark Brown', 'Black', 'Grey']) : from(r, ['Brown', 'Dark Brown', 'Blond', 'Red', 'Brown', 'Dark Brown', 'Grey']);
  const top = from(r, ['Polo', 'Polo', 'Polo', 'Polo', 'Polo', 'Quarter Zip', 'Open Zip', 'Vest']);
  const [shoes, cut, shoe2, sole] = from(r, KICKS);
  // (his eyes go by something else, or everybody's picture would have to be taken again)
  const eyes = from(mulberry32(i * 31 + 9), dark ? ['Dark Brown', 'Dark Brown', 'Brown', 'Brown', 'Hazel'] : ['Blue', 'Blue', 'Brown', 'Brown', 'Green', 'Hazel', 'Grey', 'Light Blue', 'Slate']);
  return (looks[i] = {
    build: from(r, ['Slim', 'Athletic', 'Athletic', 'Muscular', 'Heavier']),
    face: faceOf(r),
    wear: {
      skin, hairColor, eyes, top, hair: from(r, ['Short', 'Short', 'Medium', 'Buzz', 'Long', 'Bald', 'Short']), beard: from(r, ['None', 'None', 'None', 'Stubble', 'Short', 'Goatee', 'Full']),
      hat: from(r, ['Fitted', 'Fitted', 'Adjustable', 'Visor', 'None']), cap: from(r, ['White', 'White', 'Navy', 'Black', 'Red', 'Green', 'Sky', 'Grey']),
      shirt: from(r, SHIRTS), stripes: top === 'Polo' ? from(r, ['Plain', 'Plain', 'Plain', 'Pencil', 'Classic', 'Bold', 'Chest']) : 'Plain', stripe: from(r, ['White', 'Navy', 'Red', 'Sky', 'Green']), sleeve: from(r, ['White', 'Black', 'Navy', 'Grey']),
      slacks: from(r, ['Navy', 'Grey', 'Khaki', 'White', 'Black', 'Olive']), belt: from(r, ['Black', 'Brown', 'White']), shoes, cut, shoe2, sole, logo: from(r, Object.keys(LOGOS)), glove: 'White',
    },
  });
}
/** Where his picture is on the sheet. */
export const facePos = (i) => `${((i % ACROSS) / (ACROSS - 1)) * 100}% ${(Math.floor(i / ACROSS) / (LOOKS / ACROSS - 1)) * 100}%`;

/** Somebody new: { n: name, h: home, look }. taken: { names: Set, looks: Set } */
export function somebody(r, taken, age = 30) {
  const reg = REGIONS[from(r, ['us', 'us', 'us', 'us', 'us', 'isles', 'isles', 'north', 'south', 'south', 'east', 'east', 'far', 'far'])];
  let n = '';
  for (let k = 0; k < 40; k++) {
    n = `${from(r, reg.names[0])} ${from(r, reg.names[1])}`;
    if (!taken.names.has(n)) break;
  }
  taken.names.add(n);
  // (nobody's grey or bald at nineteen)
  const ok = (i) => (!reg.skins || reg.skins.includes(lookOf(i).wear.skin)) && (age >= 28 || (lookOf(i).wear.hairColor !== 'Grey' && lookOf(i).wear.hair !== 'Bald'));
  let look = 0;
  for (let k = 0; k < 400; k++) {
    look = Math.floor(r() * LOOKS);
    if (ok(look) && (k > 250 || !taken.looks.has(look))) break;
  }
  taken.looks.add(look);
  return { n, h: from(r, reg.homes), look };
}

// ── What they're like: the kind of golfer, what each skill's moved by, and how you'd tell it ──
export const TYPES = {
  bomber: { name: 'Bomber', says: 'Longest off the tee, and not afraid of it', s: { power: 15, strike: 3, steady: -7, craft: 2, short: -3, putt: -4, read: -4 } },
  striker: { name: 'Ball Striker', says: 'Flag after flag with his irons', s: { strike: 11, steady: 7, shape: 5, power: 1, putt: -8, read: -5, short: -3 } },
  wizard: { name: 'Short Game Specialist', says: 'Gets it up and down from anywhere', s: { short: 15, craft: 9, spin: 8, power: -10, strike: -4, putt: 2 } },
  putter: { name: 'Putting Ace', says: 'Nobody you’d rather have over a ten-footer', s: { putt: 13, read: 14, nerve: 4, power: -8, strike: -4, spin: -2 } },
  shaper: { name: 'Shot Maker', says: 'Sees a curve where others see a tree', s: { shape: 15, craft: 11, spin: 6, steady: -6, putt: -3, power: -2 } },
  grinder: { name: 'Grinder', says: 'Never pretty, never beaten', s: { steady: 11, nerve: 13, stamina: 8, power: -7, shape: -6, spin: -5 } },
  allround: { name: 'All-Rounder', says: 'No weakness to speak of', s: {} },
};
const START = ['Learned on a nine-hole town course with a borrowed seven iron.', 'His father kept the greens; he practiced on them after dark.', 'Took the game up at thirteen, after a knee ended his soccer.', 'Caddied every summer, and paid attention.', 'Hit balls off a farm field until the windows started to go.', 'Won his school’s title three years running.', 'Taught himself from library books and a garage net.', 'Third in a family of golfers, and tired of hearing about it.', 'Stocked shelves at night to pay his entry fees.', 'Grew up next door to a driving range and was never home.', 'A hockey player first. You can see it in the swing.', 'Studied engineering, and still charts every putt.', 'His grandmother bought his first set, and still calls after every round.', 'Slept in his van the first summer he played for money.'];
const HABIT = ['Quiet, and hard to rattle.', 'Loves a crowd.', 'Plays fast and talks faster.', 'Runs hot: brilliant one week, gone the next.', 'First on the range, last off it.', 'Hates losing more than he likes winning.', 'Hums to himself over putts.', 'Never looks at a leaderboard.', 'Signs every hat he’s handed.', 'Better the worse the weather gets.', 'Keeps the same ball marker he had at ten.', 'Makes friends with everybody, then beats them.'];
export const story = (p) => `${START[(p.id * 7) % START.length]} ${HABIT[(p.id * 5 + 3) % HABIT.length]}`;
