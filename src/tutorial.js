import { drawGolfBall } from './ballart.js';
import { strikeColor, METER, TUNING } from './swing.js';
import { softMap, lay, callLine } from './softpad.js';
import { groundArt, headArt } from './closeup.js';
import { CLUBS } from './shot.js';
import { handed, putText } from './hand.js';
// Quick tutorial in three parts:
//  1. A tour of the screen: a spotlight on each control with a short note.
//  2. Swing examples: a finger swings on a mini swing pad (left) and the
//     ball flight plays out on a mini fairway (right).
//  3. Spin: the spin ball being dragged (left) and the shot from the side (right).

const TOUR = [
  {
    target: ['pad'],
    title: 'Swing Pad',
    text: 'Take hold of the <b>face of the club</b>, just behind the ball. Pull down <b>slowly</b>, then swing <b>up through the ball</b>. Stop at the <b>yellow line</b>: past it, in the red, you’ll likely mishit it.',
  },
  {
    target: ['padFoot'],
    title: 'Club',
    text: '<b>Tap the club</b>, or its name here, and pick another. Under the list you can drag the <b>club face</b> or the <b>feet</b> to change the loft or your stance. Putting, <b>− and +</b> here make the pad’s scale shorter or longer.',
  },
  {
    target: ['pad'],
    title: 'Call Your Shot',
    text: '<b>Tap the ball</b> and it comes up close. Slide <b>left for a draw</b> or <b>right for a fade</b>, <b>down for backspin</b> or <b>up for topspin</b>. Then the grass shows you how to swing for it.',
  },
  {
    target: null,
    title: 'Your Target',
    text: 'The little <b>gold ring</b> out on the course is where you’re aiming. Tap it to see the hole and your shot from <b>high above</b>. Then <b>drag the ring</b> to where you want the ball to land.',
  },
  {
    target: ['wind', 'tpPin', 'tpUp', 'tpLine'],
    title: 'Wind and Pin',
    text: 'Which way the <b>wind</b> blows and how hard, how far it is to the <b>pin</b>, and how far <b>up or down</b> that is. The little flag beside the pad shows how hard a swing gets you there.',
  },
  {
    target: ['menuBtn'],
    title: 'Menu',
    text: '<b>Menu</b> has practice swings, mulligans, replays, the hole preview, pulling the pin, <b>tilting the swing view</b>, how muted the <b>colors</b> are, the gallery, sound and more.',
  },
  {
    target: null,
    title: 'Aim and Results',
    text: 'You can also <b>drag on the course</b> to turn a little before you swing. While the ball’s in the air, <b>tap the screen</b> to speed it up, and again to skip to the end.',
  },
];

const SWINGS = [
  {
    title: 'Flush It',
    call: 0,
    tag: 'Pure',
    tagClass: 'good',
    text: 'Pull down <b>slowly</b>, then <b>follow the dots</b> back up: through the <b>gate</b>, through the <b>ball</b>, and out by the <b>mark</b>. Don’t stop at the ball. Take about three times longer going back than coming down.',
    top: 0, // finger x offset at the top of the backswing (px, mini pad)
    strike: 0, // where the downswing crosses the ball (− toe, + heel)
    flight: { start: 0, curve: 0, len: 1 },
  },
  {
    title: 'Draw',
    call: 0.5,
    tag: 'Curves left',
    tagClass: 'ok',
    text: 'Tap the ball and call a <b>draw</b>. Then <b>follow the dots</b>: down through the <b>gate</b> on the left, through the ball, and out by the <b>mark</b> on the right. Each one turns <b>green</b> when you get it.',
    top: 0,
    strike: 0,
    flight: { start: 34, curve: -44, len: 1 },
  },
  {
    title: 'Fade',
    call: -0.5,
    tag: 'Curves right',
    tagClass: 'ok',
    text: 'Tap the ball and call a <b>fade</b>. It’s the other way round: down through the <b>gate</b> on the right, through the ball, and out by the <b>mark</b> on the left. The bigger the one you call, the further out you swing.',
    top: 0,
    strike: 0,
    flight: { start: -34, curve: 44, len: 1 },
  },
  {
    title: 'Swing Harder',
    tag: 'Risky',
    tagClass: 'ok',
    text: 'Coming down <b>faster</b> adds yards, if you catch it clean. Too fast and it goes <b>left</b>, or you <b>top it</b>. Pull back past the <b>yellow line</b> and you’re in the <b>red</b>: a few more yards if you get away with it, but most times you won’t.',
    top: 0,
    strike: 0,
    flight: { start: 0, curve: 0, len: 1.06 },
  },
  {
    title: 'Fat and Thin',
    tag: 'Avoid!',
    tagClass: 'bad',
    text: '<b>Rush</b> it, or let your line <b>bend at the ball</b>, and you catch it <b>thin</b>: low and short. Come down too <b>slowly</b>, or slow up at the ball, and you hit it <b>fat</b>: the ground first. Go straight through at a steady speed.',
    top: 0,
    strike: 0,
    flight: { start: 0, curve: 0, len: 0.55 },
  },
  {
    title: 'Shank',
    tag: 'Avoid!',
    tagClass: 'bad',
    text: 'Come up past the <b>right edge</b> of the ball and you catch it on the heel of the club: it shoots off weakly to the right. Keep your swing through the middle.',
    top: 6,
    strike: 16,
    strikeOff: 0.95,
    flight: { start: 70, curve: 8, len: 0.34, shank: true },
  },
];

const SPINS = [
  {
    title: 'Backspin',
    tag: 'Stops fast',
    tagClass: 'good',
    text: 'Drag <b>down</b>. The ball flies a little higher and <b>stops quickly</b> when it lands. With a wedge onto the green it can even <b>spin back</b>, great for attacking a flag.',
    spin: -1,
  },
  {
    title: 'Topspin',
    tag: 'Rolls out',
    tagClass: 'ok',
    text: 'Drag <b>up</b>. It flies lower and <b>runs out</b> after landing, handy for extra distance off the tee. Putts ignore spin.',
    spin: 1,
  },
];

const STEPS = [
  ...TOUR.map((s, k) => ({ ...s, kind: 'tour', section: 'The screen', n: k, of: TOUR.length })),
  ...SWINGS.map((s, k) => ({ ...s, kind: 'swing', section: 'How to swing', n: k, of: SWINGS.length })),
  ...SPINS.map((s, k) => ({ ...s, kind: 'spin', section: 'Spin', n: k, of: SPINS.length })),
];

// Swing timeline (s). The finger reaches the ball 90% of the way through the accelerating downswing.
const T = { appear: 0.35, back: 1.5, pause: 1.7, through: 2.3, land: 4.0, loop: 5.3 };
T.impact = T.pause + Math.sqrt(1 / 1.22) * (T.through - T.pause);
// Spin timeline (s).
const S = { drag: 0.35, set: 1.2, launch: 1.5, land: 3.0, rest: 4.5, loop: 5.8 };
const ease = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - (1 - t) * (1 - t);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const $ = (id) => document.getElementById(id);

export class Tutorial {
  /** tryIt(side): have a go at one on the range (+ a draw). */
  constructor(onClose, tryIt) {
    $('tutTry').addEventListener('click', () => {
      const { call } = STEPS[this.i];
      this.close();
      tryIt(Math.sign(call));
    });
    this.el = $('tutorial');
    this.canvas = $('tutCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.spot = $('tutSpot');
    this.bubble = $('tutBubble');
    this.onClose = onClose;
    this.i = 0;
    this.open = false;
    this.hidTitle = false;
    const next = () => (this.i < STEPS.length - 1 ? this.go(this.i + 1) : this.close());
    this.el.querySelectorAll('.tut-next').forEach((b) => b.addEventListener('click', next));
    this.el.querySelectorAll('.tut-back').forEach((b) => b.addEventListener('click', () => this.go(this.i - 1)));
    this.el.querySelectorAll('.tut-skip').forEach((b) => b.addEventListener('click', () => this.close()));
    this.el.addEventListener('click', (e) => {
      const d = e.target.closest('[data-step]');
      if (d) this.go(+d.dataset.step);
    });
    window.addEventListener('keydown', (e) => {
      if (!this.open) return;
      if (e.key === 'ArrowRight' || e.key === 'Enter') next();
      else if (e.key === 'ArrowLeft') this.go(this.i - 1);
      else if (e.key === 'Escape') this.close();
      else return;
      e.preventDefault();
    });
  }

  show() {
    this.open = true;
    this.el.classList.remove('hidden');
    this.go(0);
    const tick = (now) => {
      if (!this.open) return;
      const st = STEPS[this.i];
      if (st.kind === 'tour') this.placeTour(st);
      else this.draw(now, st);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  close() {
    this.open = false;
    this.el.classList.add('hidden');
    this.setTitleHidden(false);
    this.onClose?.();
  }

  /** The title sheet would cover the controls during the tour, so tuck it away. */
  setTitleHidden(h) {
    const title = $('title');
    if (h && !title.classList.contains('hidden')) {
      title.classList.add('hidden');
      this.hidTitle = true;
    } else if (!h && this.hidTitle) {
      title.classList.remove('hidden');
      this.hidTitle = false;
    }
  }

  go(i) {
    this.i = clamp(i, 0, STEPS.length - 1);
    this.t0 = performance.now();
    const st = STEPS[this.i];
    const tour = st.kind === 'tour';
    this.el.classList.toggle('tour', tour);
    this.setTitleHidden(tour);
    const root = tour ? this.bubble : this.el.querySelector('.sheet');
    root.querySelector('.tut-step').textContent = `${st.section} · ${st.n + 1} of ${st.of}`;
    root.querySelector('.tut-title').textContent = st.title;
    root.querySelector('.tut-text').innerHTML = handed(st.text);
    root.querySelector('.tut-back').style.visibility = this.i === 0 ? 'hidden' : 'visible';
    root.querySelector('.tut-next').textContent = this.i === STEPS.length - 1 ? 'Let’s play' : 'Next';
    root.querySelector('.tut-bar i').style.width = `${((this.i + 1) / STEPS.length) * 100}%`;
    if (!tour) {
      $('tutTry').classList.toggle('hidden', !st.call);
      const tag = $('tutTag');
      tag.textContent = handed(st.tag);
      tag.className = `pill ${st.tagClass}`;
      const first = this.i - st.n;
      $('tutDots').innerHTML = Array.from({ length: st.of }, (_, k) =>
        `<button data-step="${first + k}" class="${k === st.n ? 'on' : ''}" aria-label="${st.section} ${k + 1}"></button>`).join('');
    } else {
      this.bubble.classList.add('moving');
      this.placeTour(st);
    }
  }

  /** Move the spotlight onto the step's controls and park the note beside them. */
  placeTour(st) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let r;
    if (st.target) {
      // the step's controls, or its stand-ins when they're hidden (the phone layout folds some away)
      const shown = (ids) => (ids || []).map((id) => $(id)).filter((e) => e && e.getBoundingClientRect().width > 0);
      const els = shown(st.target).length ? shown(st.target) : shown(st.alt);
      const rects = (els.length ? els : st.target.map((id) => $(id))).map((e) => e.getBoundingClientRect());
      r = {
        left: Math.min(...rects.map((q) => q.left)) - 6,
        top: Math.min(...rects.map((q) => q.top)) - 6,
        right: Math.max(...rects.map((q) => q.right)) + 6,
        bottom: Math.max(...rects.map((q) => q.bottom)) + 6,
      };
    } else {
      r = { left: vw / 2, right: vw / 2, top: vh * 0.4, bottom: vh * 0.4 };
    }
    const sp = this.spot.style;
    sp.left = `${r.left}px`;
    sp.top = `${r.top}px`;
    sp.width = `${r.right - r.left}px`;
    sp.height = `${r.bottom - r.top}px`;
    this.spot.classList.toggle('none', !st.target);

    const b = this.bubble;
    const gap = 14;
    b.style.width = '';
    // (the pad's as tall as a phone: the note's made narrow enough to stand beside it, not over the ball)
    const onLeft = (r.left + r.right) / 2 < vw / 2;
    const beside = (onLeft ? vw - r.right : r.left) - gap - 10;
    const tall = !!st.target && r.bottom - r.top > vh * 0.5;
    if (tall && beside >= 170 && beside < b.offsetWidth) b.style.width = `${Math.floor(beside)}px`;
    const bw = b.offsetWidth;
    const bh = b.offsetHeight;
    let x;
    let y;
    if (!st.target) {
      x = (vw - bw) / 2;
      y = (vh - bh) / 2;
    } else {
      const above = r.top - gap - bh;
      const below = r.bottom + gap;
      const side = onLeft && tall ? r.right + gap : r.left - gap - bw;
      if (below + bh <= vh - 10) y = below;
      else if (above >= 10) y = above;
      else y = null;
      if (y === null && side >= 10) {
        // No room above or below: sit to the left, level with the control.
        x = side;
        y = clamp((r.top + r.bottom) / 2 - bh / 2, 10, vh - bh - 10);
      } else {
        if (y === null) y = clamp(r.top - bh / 2, 10, vh - bh - 10);
        x = clamp((r.left + r.right) / 2 - bw / 2, 12, vw - bw - 12);
      }
    }
    b.style.left = `${Math.round(x)}px`;
    b.style.top = `${Math.round(y)}px`;
  }

  draw(now, st) {
    const { canvas, ctx } = this;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const padW = Math.min(118, W * 0.34);
    if (st.kind === 'swing') {
      const t = ((now - this.t0) / 1000) % T.loop;
      this.drawPad(st, t, 0, 0, padW, H);
      this.drawFlight(st, t, padW + 14, 0, W - padW - 14, H);
    } else {
      const t = ((now - this.t0) / 1000) % S.loop;
      this.drawSpinBall(st, t, 0, 0, padW, H);
      this.drawSide(st, t, padW + 14, 0, W - padW - 14, H);
    }
  }

  /** Mini swing pad with an animated finger and its trace. */
  drawPad(ex, t, x0, y0, w, h) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x0, y0);
    rr(ctx, 0, 0, w, h, 18);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, 'rgba(11,28,19,0.75)');
    bg.addColorStop(1, 'rgba(11,28,19,0.95)');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(226,180,86,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const bx = w * (METER.straight ? 0.5 : 0.56);
    const by = h * 0.24;
    const L = h * 0.56;
    const br = 12;
    // The swing arc (a right-hander stands on the left): inside going back, square at the ball, inside after.
    const depth = METER.straight ? 1e-3 : 0.21 * w; // (as good as straight)
    const R = (L * L + depth * depth) / (2 * depth);
    const arcX = (y) => {
      const d = Math.min(Math.abs(y - by), R);
      return bx - (R - Math.sqrt(R * R - d * d));
    };
    ctx.lineCap = 'round';
    // (the same ground and lanes as the real one)
    const g = { ballX: bx, ballY: by, lmax: L, arcX, br, half: Math.min(bx, w - bx) };
    ctx.drawImage(groundArt('tee', '', { w, h, br: 14, x: bx, y: by }, 1.5), 0, 0, w, h);
    const path = callLine(g, ex.call || 0);
    const map = softMap(g, w, h, { call: ex.call || 0, fan: [20, 46], room: g.half * 0.3, reach: Math.min(by - 6, br * 3.5), end: L * 1.12, warn: L * 0.8, red: L, strain: 0, zone: false });
    lay(ctx, map.base, w, h, 1);

    // Finger path: back along the arc (slow), then down (fast). A draw comes down from inside the
    // arc and goes out past the ball; a fade comes from outside and cuts across to the inside.
    const topY = by + L;
    const lean = (y) => path.x(y) - arcX(Math.max(by, y)) + ex.top * Math.tanh((y - by) / 34) + ex.strike;
    const backAt = (k) => {
      const y = by + L * ease(k);
      return { x: path.x(y) + ex.top * ease(k) * 0.8, y };
    };
    const top = backAt(1);
    const yThr = by - 0.24 * L;
    const downAt = (k) => {
      const kk = k * k; // accelerating
      const y = topY + (yThr - topY) * kk;
      const blend = Math.min(1, kk * 3); // ease from the top position onto the downswing line
      const x = arcX(y) + lean(y);
      return { x: top.x + (x - top.x) * blend, y };
    };
    const hit = { x: bx + ex.strike, y: by };
    if (ex.call != null) {
      // the way to swing for it, as it is on the real one: dots, a gate on the way down and a mark past the ball
      const green = 'rgb(70,240,130)';
      const k = t < T.pause ? 0 : clamp((t - T.pause) / (T.through - T.pause), 0, 1);
      const gy = by + L * 0.54;
      const line = (y) => arcX(y) + lean(y);
      const out = Math.atan2(line(by - br * 3) - bx, br * 3);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = 3;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let y = topY; y > by - br * 2.6; y -= 8) {
        if (Math.abs(y - by) < br * 1.3) continue;
        ctx.beginPath();
        ctx.arc(line(y), y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.lineWidth = 3;
      ctx.strokeStyle = k && downAt(k).y < gy ? green : '#fff';
      ctx.beginPath();
      for (const q of [-11, 11]) {
        ctx.moveTo(line(gy) + q, gy - 6);
        ctx.lineTo(line(gy) + q, gy + 6);
      }
      ctx.stroke();
      ctx.strokeStyle = k >= 1 ? green : '#fff';
      ctx.beginPath();
      ctx.arc(bx, by, br * 3, -Math.PI / 2 + out - 0.3, -Math.PI / 2 + out + 0.3);
      ctx.stroke();
      ctx.restore();
    }
    const sc = strikeColor(ex.strikeOff ?? 0).join(',');
    let finger = { x: bx, y: by };
    let alpha = 1;
    let label = '';
    const trace = [];
    if (t < T.appear) alpha = t / T.appear;
    else if (t < T.back) {
      const k = (t - T.appear) / (T.back - T.appear);
      finger = backAt(k);
      for (let i = 0; i <= 20; i++) trace.push(backAt((k * i) / 20));
      label = 'slow back';
    } else {
      for (let i = 0; i <= 20; i++) trace.push(backAt(i / 20));
      if (t < T.pause) {
        finger = top;
        label = 'slow back';
      } else {
        const k = clamp((t - T.pause) / (T.through - T.pause), 0, 1);
        finger = downAt(k);
        label = 'fast through';
        if (t > T.through + 0.6) alpha = Math.max(0, 1 - (t - T.through - 0.6) / 0.4);
      }
    }
    // trace
    ctx.lineJoin = 'round';
    if (trace.length > 1) {
      ctx.strokeStyle = 'rgba(243,236,219,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      trace.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    if (t >= T.pause) {
      const k = clamp((t - T.pause) / (T.through - T.pause), 0, 1);
      ctx.save();
      const hitDone = t >= T.impact;
      if (hitDone && !ex.strikeOff) {
        ctx.shadowColor = `rgba(${sc},0.9)`;
        ctx.shadowBlur = 12;
      }
      ctx.strokeStyle = hitDone ? `rgba(${sc},0.98)` : 'rgba(242,193,78,0.95)';
      ctx.lineWidth = hitDone ? 5 : 4;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      for (let i = 1; i <= 24; i++) {
        const p = downAt((k * i) / 24);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.restore();
    }
    // the club, under the finger
    if (alpha > 0) {
      const art = headArt(CLUBS[0], CLUBS[0].loft);
      ctx.save();
      ctx.globalAlpha = alpha;
      for (const [pic, o] of [[art.dark, 4], [art.pic, 0]]) ctx.drawImage(pic, finger.x - art.x * br + o, finger.y + br - art.y * br + o * 1.4, art.w * br, art.h * br);
      ctx.restore();
    }
    // ball
    drawGolfBall(ctx, bx, by, br);
    // strike marker + burst
    if (t >= T.impact) {
      ctx.strokeStyle = `rgba(${sc},0.95)`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(hit.x, by - br - 3);
      ctx.lineTo(hit.x, by + br + 3);
      ctx.stroke();
      const kb = clamp((t - T.impact) / 0.55, 0, 1);
      if (kb < 1) {
        ctx.strokeStyle = `rgba(${sc},${1 - kb})`;
        ctx.lineWidth = 4 * (1 - kb) + 1;
        ctx.beginPath();
        ctx.arc(bx, by, br + 3 + kb * (ex.strikeOff ? 18 : 34), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // finger
    if (alpha > 0) {
      ctx.fillStyle = `rgba(255,255,255,${0.3 * alpha})`;
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * alpha})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(finger.x, finger.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (label) {
      ctx.font = '600 10px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      putText(ctx, label.toUpperCase(), w / 2, h - 12);
    }
    ctx.restore();
  }

  /** Mini fairway seen from above, ball flying from the tee towards the flag. */
  drawFlight(ex, t, x0, y0, w, h) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x0, y0);
    rr(ctx, 0, 0, w, h, 18);
    ctx.fillStyle = '#4f7f3a';
    ctx.fill();
    ctx.save();
    ctx.clip();
    // fairway
    const cx = w / 2;
    ctx.fillStyle = '#7fb24f';
    rr(ctx, cx - w * 0.22, 18, w * 0.44, h - 30, w * 0.2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 18; y < h; y += 16) ctx.fillRect(cx - w * 0.22, y, w * 0.44, 8);
    // green + flag
    const gy = 40;
    ctx.fillStyle = '#9fd067';
    ctx.beginPath();
    ctx.ellipse(cx, gy, 22, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f5f1e6';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, gy);
    ctx.lineTo(cx, gy - 22);
    ctx.stroke();
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.moveTo(cx, gy - 22);
    ctx.lineTo(cx + 12, gy - 18);
    ctx.lineTo(cx, gy - 14);
    ctx.fill();
    ctx.restore();

    // flight path
    const tee = { x: cx, y: h - 24 };
    const Lf = (tee.y - gy - 6) * ex.flight.len;
    const f = ex.flight;
    const pos = (u) => {
      if (f.shank) {
        const a = (38 * Math.PI) / 180;
        const d = Lf * 1.6 * u;
        return { x: tee.x + Math.sin(a) * d + f.curve * u * u, y: tee.y - Math.cos(a) * d };
      }
      return { x: tee.x + f.start * u + f.curve * u * u, y: tee.y - Lf * u };
    };
    const u = clamp((t - T.impact) / (T.land - T.impact), 0, 1);
    const ue = 1 - (1 - u) * (1 - u) * 0.5 - 0.5 * (1 - u); // ease out
    if (t >= T.impact) {
      // dashed "ideal line" for reference on the curve examples
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tee.x, tee.y);
      ctx.lineTo(cx, gy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 30; i++) {
        const p = pos((ue * i) / 30);
        if (i) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      }
      ctx.stroke();
    }
    // ball
    const b = pos(t >= T.impact ? ue : 0);
    const lift = t >= T.impact && u < 1 ? Math.sin(Math.PI * u) * (f.shank ? 3 : 7) : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.arc(b.x + lift * 0.6, b.y + lift * 0.4, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(b.x, b.y - lift, 4 + lift * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** The spin ball, with a finger dragging where the club meets it. */
  drawSpinBall(st, t, x0, y0, w, h) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x0, y0);
    panel(ctx, w, h, 'rgba(11,28,19,0.75)', 'rgba(11,28,19,0.95)');
    const cx = w / 2;
    const cy = h * 0.44;
    const R = Math.min(w * 0.36, 40);
    const k = ease(clamp((t - S.drag) / (S.set - S.drag), 0, 1));
    const dotY = cy - st.spin * k * R * 0.7;
    // up / down hints
    ctx.font = '600 10px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = st.spin > 0 ? 'rgba(242,193,78,0.95)' : 'rgba(243,236,219,0.35)';
    putText(ctx, '▲ TOP', cx, cy - R - 14);
    ctx.fillStyle = st.spin < 0 ? 'rgba(242,193,78,0.95)' : 'rgba(243,236,219,0.35)';
    putText(ctx, 'BACK ▼', cx, cy + R + 22);
    // ball
    drawGolfBall(ctx, cx, cy, R);
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - R + 6, cy);
    ctx.lineTo(cx + R - 6, cy);
    ctx.stroke();
    ctx.setLineDash([]);
    // dot
    ctx.fillStyle = '#4a535b';
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, dotY, R * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // finger
    let a = 0;
    if (t < S.drag) a = t / S.drag;
    else if (t < S.set + 0.3) a = 1;
    else a = Math.max(0, 1 - (t - S.set - 0.3) / 0.3);
    if (a > 0) {
      ctx.fillStyle = `rgba(255,255,255,${0.3 * a})`;
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * a})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, dotY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // readout, like the real control
    const pct = Math.round(k * 100);
    ctx.font = '650 12px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(243,236,219,0.9)';
    putText(ctx, pct < 8 ? 'Normal' : `${st.spin < 0 ? 'Back' : 'Top'} ${pct}%`, cx, h - 14);
    ctx.restore();
  }

  /** The shot from the side: a wedge onto the green, then what the spin does after landing. */
  drawSide(st, t, x0, y0, w, h) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x0, y0);
    rr(ctx, 0, 0, w, h, 18);
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#8fb9d8');
    sky.addColorStop(1, '#cfe3d0');
    ctx.fillStyle = sky;
    ctx.fill();
    ctx.save();
    ctx.clip();
    const gy = h * 0.78; // ground
    ctx.fillStyle = '#6e9f44';
    ctx.fillRect(0, gy, w, h - gy);
    ctx.fillStyle = '#9fd067';
    ctx.fillRect(w * 0.48, gy, w * 0.52, 5); // green
    // flag
    const fx = w * 0.74;
    ctx.strokeStyle = '#f5f1e6';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(fx, gy);
    ctx.lineTo(fx, gy - 40);
    ctx.stroke();
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.moveTo(fx, gy - 40);
    ctx.lineTo(fx + 14, gy - 35);
    ctx.lineTo(fx, gy - 30);
    ctx.fill();
    ctx.fillStyle = '#20301c';
    ctx.fillRect(fx - 4, gy, 8, 2.5); // cup
    ctx.restore();

    const back = st.spin < 0;
    const x0b = w * 0.08;
    const landX = back ? w * 0.7 : w * 0.56;
    const apex = back ? h * 0.52 : h * 0.34;
    const flightAt = (u) => ({ x: x0b + (landX - x0b) * u, y: gy - 4 * apex * u * (1 - u) * (back ? 1 - 0.25 * u * u : 1) });
    // After landing: a short hop, then check and spin back, or release and run.
    const hopX = landX + w * (back ? 0.035 : 0.07);
    const restX = back ? w * 0.6 : w * 0.93;
    const groundAt = (t2) => {
      const hop = back ? 0.3 : 0.4;
      if (t2 < hop) {
        const u = t2 / hop;
        return { x: landX + (hopX - landX) * u, y: gy - 4 * (back ? 5 : 9) * u * (1 - u) };
      }
      const pause = back ? 0.25 : 0;
      const run = S.rest - S.land - hop - pause;
      const u = easeOut(clamp((t2 - hop - pause) / run, 0, 1));
      return { x: hopX + (restX - hopX) * u, y: gy };
    };
    let ball = { x: x0b, y: gy };
    ctx.lineCap = 'round';
    if (t >= S.launch) {
      const u = clamp((t - S.launch) / (S.land - S.launch), 0, 1);
      ctx.setLineDash([2, 5]);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 30; i++) {
        const p = flightAt((u * i) / 30);
        if (i) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ball = flightAt(u);
      if (t >= S.land) {
        const t2 = t - S.land;
        ctx.strokeStyle = back ? 'rgba(226,90,70,0.9)' : 'rgba(242,193,78,0.95)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i <= 30; i++) {
          const p = groundAt((t2 * i) / 30);
          if (i) ctx.lineTo(p.x, p.y - 1);
          else ctx.moveTo(p.x, p.y - 1);
        }
        ctx.stroke();
        ball = groundAt(t2);
      }
    }
    // ball + spin arrow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(ball.x, gy + 1, 4, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - 4, 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (t >= S.launch && t < S.rest) {
      // little arc arrow showing which way the ball spins
      const a0 = (t * (back ? -9 : 9)) % (Math.PI * 2);
      ctx.strokeStyle = back ? 'rgba(226,90,70,0.95)' : 'rgba(242,193,78,0.95)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y - 4, 8.5, a0, a0 + Math.PI * 1.2, back);
      ctx.stroke();
    }
    if (t >= S.rest - 0.3) {
      ctx.font = '650 11px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(16,34,22,0.85)';
      const label = back ? 'checks & spins back' : 'releases & runs';
      putText(ctx, label, clamp(ball.x, 60, w - 60), gy + (h - gy) / 2 + 4);
    }
    ctx.restore();
  }

}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function panel(ctx, w, h, c1, c2) {
  rr(ctx, 0, 0, w, h, 18);
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, c1);
  bg.addColorStop(1, c2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(226,180,86,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();
}
