// "Watch It Played": the game plays itself on a real hole, a finger on the swing pad showing how, and says what's going on. Every stop can be
// seen again, or tried for yourself. Nothing in it counts.
import { HAND, handed } from './hand.js';
import { bestPutt, PUTT_MAX } from './shot.js';
import { openBag } from './bag.js';

const $ = (id) => document.getElementById(id);
const ease = (t) => t * t * (3 - 2 * t);

/**
 * The stops. at: where the ball is ('tee', or [yards from the pin, yards to the side]); club; run(K): what happens; after: what to say once it has;
 * mine: you can have a go at it.
 */
const STOPS = [
  {
    title: 'A Good Swing',
    at: 'tee',
    club: '3W',
    mine: true,
    say: 'Watch the finger. It pulls back <b>slowly</b>, then comes up <b>through the ball</b> along the dots. This is half speed.',
    after: 'Five lights under the ball, all green: far enough <b>Back</b>, through the <b>Gate</b>, along the <b>Line</b>, the right <b>Speed</b>, and out by the bar for the <b>Finish</b>.',
    run: (K) => K.swing({ power: 0.96 }),
  },
  {
    title: 'A Draw',
    at: 'tee',
    club: '3W',
    mine: true,
    say: 'A <b>draw</b> bends left. Tap the ball, slide <b>left</b>, and the dots move to show you the way.',
    after: 'Down on the <b>left</b>, out to the <b>right</b>, and the ball bends back to where you aimed. You have to swing it, too: calling it isn’t enough.',
    run: async (K) => {
      await K.call(0.62, 0);
      await K.swing({ power: 0.96 });
    },
  },
  {
    title: 'A Fade',
    at: 'tee',
    club: '3W',
    mine: true,
    say: 'A <b>fade</b> bends right. It’s the same thing the other way round: slide <b>right</b>.',
    after: 'Down on the <b>right</b>, out to the <b>left</b>. Good for getting round a corner, or holding the ball up against the wind.',
    run: async (K) => {
      await K.call(-0.62, 0);
      await K.swing({ power: 0.96 });
    },
  },
  {
    title: 'Too Hard',
    at: 'tee',
    club: '3W',
    say: 'Now a bad one: back past the <b>yellow line</b> into the red, and a rush at the ball.',
    after: 'The lights tell you what went wrong, and so does the line behind the ball: <b>green</b> for pure, <b>yellow</b> for a bit off, <b>red</b> for a bad one.',
    run: (K) => K.swing({ power: 1, over: 1.1, rush: 2.1, miss: 0.5 }),
  },
  {
    title: 'Pick a Club',
    at: [128, 4],
    club: '7I',
    say: 'Tap the club’s <b>name</b> and the bag opens, with how far each one goes. The game hands you a sensible one to start with.',
    after: 'Don’t need all of it? Pull back <b>less</b>. The little <b>flag</b> beside the pad is how far back gets you to the pin.',
    run: async (K) => {
      await K.touch($('pfClub'));
      openBag(true);
      await K.wait(900);
      await K.touch($('bagList').querySelector('.on')?.nextElementSibling || $('bagList').lastElementChild);
      K.club('9I');
      openBag(false);
      await K.wait(700);
    },
  },
  {
    title: 'Backspin',
    at: [92, -3],
    club: 'PW',
    mine: true,
    say: 'With a wedge, tap the ball and slide <b>down</b> for <b>backspin</b>.',
    after: 'It lands and <b>bites</b>. Slide <b>up</b> instead for topspin, and it runs. You can have spin and a draw or fade at once.',
    run: async (K) => {
      await K.call(0, -0.8);
      await K.swing({ power: Math.min(1, K.need() * 1.08) });
    },
  },
  {
    title: 'Aim',
    at: 'tee',
    club: '3W',
    say: 'The <b>gold ring</b> is where it’s going. Tap it to go up high, then drag it. Or just drag on the course to turn.',
    after: 'From up here you can see the sand and the water, and how far each one is. Move the ring nearer and it picks you a shorter club.',
    run: (K) => K.aim(),
  },
  {
    title: 'Putting',
    at: [5.5, 1.5],
    club: 'PT',
    mine: true,
    say: '<b>Read Green</b> gets you down behind the ball. See which way it slopes, then aim <b>uphill of the hole</b> and let it fall in.',
    after: 'How far back you pull is how far it rolls. Near the hole, <b>− and +</b> under the pad give you a finer scale.',
    run: (K) => K.putt(),
  },
  {
    title: 'Mind and Body',
    at: [7, -2],
    club: 'PT',
    say: 'The <b>brain</b> is how sure of yourself you are. The <b>heart</b> is how hard it’s beating. When it matters, both go, and your hands shake.',
    after: 'That’s the last putt of a tournament. Wait for a quiet moment between heartbeats, then go.',
    run: async (K) => {
      K.spot($('mindBody'));
      await K.wait(1400);
      K.tense(0.9);
      await K.wait(5200);
      K.tense(0);
      K.spot(null);
    },
  },
  ...[
    ['Phone, Tablet or Computer', 'optFeel', 'Say what you’re playing on. If the swing feels slow or jumpy, slide <b>Responsiveness</b> till it feels right.'],
    ['Swing View', 'optTilt', 'Look <b>straight down</b> on the ball, or tip the view back to see it from <b>behind</b>. 45 is a good place to start.'],
    ['The Picture', 'optRich', 'Make it darker, softer or richer, and the grass and sky more or less green and blue. There’s a button to put it all back.'],
    ['The Gallery', 'optGallery', 'How many people come to watch, how real the nearest ones are, and how <b>wild</b> they go. Turn it down if the game runs slowly.'],
    ['Nerves', 'optNerves', 'Turn the shakes <b>off</b>, or slide this to feel how bad they can get.'],
    ['Cameras and Tracer', 'optCam', 'Watch your shots from behind, from the side, even from <b>inside the ball</b>. And pick the color of the line it leaves.'],
  ].map(([title, id, say]) => ({ title, at: 'stay', say, menu: true, run: (K) => K.option(id) })),
  {
    title: 'That’s the Tour',
    at: 'tee',
    club: 'DR',
    say: 'There are <b>40 courses</b>, a tournament on each, and a whole <b>career</b> to play, from unknown kid to number one. The range is a good place to warm up.',
    end: true,
  },
];

export class Guide {
  /** api: what it needs of the game: see main.js. */
  constructor(api) {
    Object.assign(this, { api, on: false, i: 0, run: 0, mine: false });
    $('gdNext').addEventListener('click', () => (this.i < STOPS.length - 1 ? this.go(this.i + 1) : this.close()));
    $('gdBack').addEventListener('click', () => this.go(Math.max(0, this.i - 1)));
    $('gdAgain').addEventListener('click', () => this.go(this.i));
    $('gdMine').addEventListener('click', () => this.yours());
    $('gdShut').addEventListener('click', () => this.close());
    // (while it's showing you, the game's own buttons are out of reach. A tap hurries the ball along)
    $('gdBlock').addEventListener('click', () => this.api.hurry());
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.on) return;
        if (e.key === 'Escape') this.close();
        else if (e.key === 'ArrowRight' || e.key === 'Enter') $('gdNext').click();
        else if (e.key === 'ArrowLeft') $('gdBack').click();
        e.stopImmediatePropagation();
        e.preventDefault();
      },
      true
    );
  }

  open() {
    this.on = true;
    document.body.classList.add('guided');
    $('guide').classList.remove('hidden');
    this.api.begin();
    this.go(0);
  }
  close(to) {
    this.clear();
    this.on = false;
    document.body.classList.remove('guided', 'gd-mine', 'gd-low');
    $('guide').classList.add('hidden');
    this.api.end(to);
  }
  /** Puts away whatever the last stop had out. */
  clear() {
    this.run++;
    this.mine = false;
    this.api.tidy();
    openBag(false);
    this.spot(null);
    $('gdFinger').className = '';
    document.body.classList.remove('gd-mine');
  }

  say(html, good = false) {
    $('gdText').innerHTML = handed(html);
    $('guide').classList.toggle('good', good);
  }
  async go(i) {
    this.clear();
    const me = this.run;
    const S = STOPS[(this.i = i)];
    document.body.classList.toggle('gd-low', !!S.menu);
    $('gdStep').textContent = `${i + 1} of ${STOPS.length}`;
    $('gdTitle').textContent = S.title;
    $('gdBar').style.width = `${((i + 1) / STOPS.length) * 100}%`;
    $('gdBack').classList.toggle('hidden', !i);
    $('gdNext').textContent = S.end ? 'Done' : 'Next';
    $('gdMine').classList.add('hidden');
    $('gdAgain').classList.add('hidden');
    this.say(S.say);
    if (S.at !== 'stay') this.api.place(S.at, S.club);
    if (!S.run) return;
    const K = this.kit(me);
    try {
      await K.wait(S.menu ? 250 : 2300);
      await S.run(K);
      await K.wait(S.menu ? 0 : 500);
    } catch (e) {
      if (e !== OVER) throw e;
      return;
    }
    if (S.after) this.say(S.after, true);
    $('gdAgain').classList.toggle('hidden', !!S.menu);
    $('gdMine').classList.toggle('hidden', !S.mine);
  }
  /** Your go: the same ball, the same club, and the shot already called. */
  async yours() {
    const { shape, spin } = this.api.called();
    this.clear();
    const me = this.run;
    const S = STOPS[this.i];
    this.mine = true;
    document.body.classList.add('gd-mine');
    this.api.place(S.at, S.club);
    if (S.club !== 'PT') this.api.call(shape, spin);
    this.say(`Your turn. ${S.club === 'PT' ? 'Aim, then a smooth stroke.' : 'Slowly back, then up through the ball along the dots.'}`);
    $('gdMine').classList.add('hidden');
    $('gdAgain').classList.remove('hidden');
    const K = this.kit(me);
    try {
      const r = await K.struck();
      if (r) await K.stopped();
      this.say(r ? this.api.verdict(r) : 'Past the ball! Have another go: come up through the middle of it.', !!r && r.contact > 0.85);
    } catch (e) {
      if (e !== OVER) throw e;
      return;
    }
    document.body.classList.remove('gd-mine');
    $('gdMine').classList.remove('hidden');
  }

  spot(el) {
    const s = $('gdSpot');
    s.classList.toggle('on', !!el);
    if (!el) return;
    const r = el.getBoundingClientRect();
    Object.assign(s.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
  }

  /** What a stop can do. Anything it's waiting for is called off if you've moved on. */
  kit(me) {
    const { api } = this;
    const { G, pad, aimer } = api;
    const F = $('gdFinger');
    const ok = () => {
      if (this.run !== me || !this.on) throw OVER;
    };
    const frame = () => new Promise((go) => requestAnimationFrame(go));
    const wait = async (ms) => {
      const t = performance.now() + ms;
      do {
        await frame();
        ok();
      } while (performance.now() < t);
    };
    const till = async (is, most = 30000) => {
      const t = performance.now() + most;
      while (!is() && performance.now() < t) {
        await frame();
        ok();
      }
      ok();
    };
    let at = null;
    const finger = (x, y, down = true) => {
      at = [x, y];
      F.className = down ? 'on down' : 'on';
      F.style.transform = `translate(${x}px, ${y}px)`;
    };
    const lift = () => (F.className = '');
    /** The finger goes from where it is to there. */
    const slide = async (x, y, ms, down, each) => {
      const [x0, y0] = at || [x + 40, y + 60];
      const t0 = performance.now();
      for (let k = 0; k < 1; ) {
        k = Math.min(1, (performance.now() - t0) / ms);
        const e = ease(k);
        finger(x0 + (x - x0) * e, y0 + (y - y0) * e, down);
        each?.(e);
        await frame();
        ok();
      }
    };
    const onPad = (x, y) => {
      const r = pad.el.getBoundingClientRect();
      return [HAND.left ? r.right - x : r.left + x, r.top + y];
    };
    const mid = (el) => {
      const r = el.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    };
    const ready = () => till(() => G.state === 'aim' && pad.enabled && pad.phase === 'idle');
    const K = {
      wait,
      spot: (el) => this.spot(el),
      club: api.club,
      tense: api.tense,
      need: () => G.aimPower || 1,
      async touch(el) {
        await slide(...mid(el), 500, false);
        finger(...at, true);
        await wait(220);
        lift();
      },
      /** Tap the ball, and slide to call the shot. */
      async call(shape, spin) {
        await ready();
        const g = pad.geo;
        const b = pad.view(g).at(g.ballX, g.ballY);
        await slide(...onPad(b.x, b.y), 500, false);
        finger(...at, true);
        await wait(200);
        pad.openSpin(true);
        const o = pad.spinBox();
        await slide(...onPad(o.x, o.y), 350, true);
        await wait(350);
        const to = [o.x - shape * o.r * 0.62, o.y - spin * o.r * 0.62];
        await slide(...onPad(...to), 900, true, (k) => pad.setSpinAt({ x: o.x + (to[0] - o.x) * k, y: o.y + (to[1] - o.y) * k }));
        await wait(1100);
        lift();
        pad.openSpin(false);
        await wait(1300);
      },
      async swing({ power, ...how }) {
        await ready();
        if (!pad.auto(power ?? G.aimPower ?? 1, 0, { rate: 0.5, ...how })) return;
        for (const s = G.strokes; pad.ghost && this.run === me; ) {
          const t = pad.ghostAt();
          if (t) finger(...onPad(t.x, t.y), true);
          if (G.strokes !== s && pad.phase === 'idle') break;
          await frame();
          ok();
        }
        lift();
        await K.stopped();
      },
      struck: () => api.struck(till),
      async stopped() {
        await till(() => G.state !== 'moving' && G.state !== 'aim', 25000);
        await wait(G.state === 'holed' ? 1500 : 700);
      },
      async aim() {
        await till(() => aimer.api.ready(), 4000);
        await K.touch($('aimRing'));
        aimer.open(true);
        await wait(1600);
        const a0 = G.aim;
        const d0 = G.aimDist;
        const ring = () => mid($('aimRing'));
        await slide(...ring(), 400, false);
        const go = async (da, dd, ms) => {
          const [a, d] = [G.aim, G.aimDist];
          const t0 = performance.now();
          for (let k = 0; k < 1; ) {
            k = Math.min(1, (performance.now() - t0) / ms);
            aimer.api.set(a + (a0 + da - a) * ease(k), d + (d0 + dd - d) * ease(k), false);
            finger(...ring(), true);
            await frame();
            ok();
          }
          await wait(500);
        };
        await go(-0.1, 0, 1200);
        await go(0.07, -45, 1500);
        await go(0, 0, 1200);
        lift();
        await wait(400);
        aimer.open(false);
        await wait(600);
      },
      async putt() {
        await ready();
        await K.touch($('readBtn'));
        api.read(true);
        await wait(4200);
        api.read(false);
        await wait(900);
        const best = bestPutt(G.hole, { ...G.ball });
        if (best) {
          const a0 = G.aim;
          const turn = Math.atan2(Math.sin(best.heading - a0), Math.cos(best.heading - a0));
          const [x, y] = [innerWidth * (HAND.left ? 0.66 : 0.34), innerHeight * 0.6];
          await slide(x, y, 400, false);
          await slide(x + (HAND.left ? -1 : 1) * Math.sign(turn) * 60, y, 1100, true, (k) => api.turn(a0 + turn * k));
          lift();
          await wait(900);
        }
        const far = (best?.d ?? api.toPin() + 0.4) / (api.puttFull() || PUTT_MAX);
        await K.swing({ power: Math.pow(Math.min(1, Math.max(0.02, far)), 1 / 1.4), rate: 0.7 });
      },
      /** A setting, shown in the menu. */
      async option(id) {
        api.menu(true);
        const el = $(id).closest('.opt-group') || $(id);
        el.scrollIntoView({ block: 'center' });
        await wait(120);
        this.spot(el);
      },
    };
    return K;
  }
}
const OVER = new Error('moved on');
