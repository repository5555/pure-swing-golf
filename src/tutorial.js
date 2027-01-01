import { drawGolfBall } from './ballart.js';
import { strikeColor, METER } from './swing.js';
import { softMap, lay, callLine } from './softpad.js';
import { groundArt, headArt } from './closeup.js';
import { CLUBS } from './shot.js';
import { handed, putText } from './hand.js';
// The basics, in a minute:
//  1. The screen: a spotlight on each thing you need, with a short note.
//  2. The swing: a finger swings on a mini swing pad (left) and the ball's flight plays out on a mini fairway (right).
// (There's more in Watch It Played: guide.js.)

const TOUR = [
  {
    target: ['pad'],
    title: 'Swing Here',
    text: 'Take hold of the <b>club</b>, just behind the ball. Pull down <b>slowly</b>, then swing <b>up through the ball</b>. Stop pulling at the <b>yellow line</b>: past it, you’ll likely mishit it.',
  },
  {
    target: ['padFoot'],
    title: 'Your Club',
    text: 'You’re handed a good one for every shot. <b>Tap its name</b> to pick another.',
  },
  {
    target: null,
    title: 'Where It’s Going',
    text: 'The <b>gold ring</b> out on the course is your target. <b>Drag</b> it, or the course, to turn. <b>Tap</b> it to see the hole from up high.',
  },
  {
    target: ['wind', 'tpPin', 'tpUp', 'tpLine'],
    title: 'Wind and Pin',
    text: 'The <b>wind</b>, how far to the <b>pin</b>, and how far <b>up or down</b> that is. The little flag beside the pad is how far back gets you there.',
  },
];

const SWINGS = [
  {
    title: 'The Swing',
    call: 0,
    tag: 'Pure',
    tagClass: 'good',
    text: '<b>Slowly</b> back, then <b>follow the dots</b> up: through the <b>gate</b>, through the <b>ball</b>, and out by the <b>bar</b>. Don’t stop at the ball.',
    top: 0, // finger x offset at the top of the backswing (px, mini pad)
    strike: 0, // where the downswing crosses the ball (− toe, + heel)
    flight: { start: 0, curve: 0, len: 1 },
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
];

const STEPS = [
  ...TOUR.map((s, k) => ({ ...s, kind: 'tour', section: 'The Screen', n: k, of: TOUR.length })),
  ...SWINGS.map((s, k) => ({ ...s, kind: 'swing', section: 'The Swing', n: k, of: SWINGS.length })),
];

// Swing timeline (s). The finger reaches the ball 90% of the way through the accelerating downswing.
const T = { appear: 0.35, back: 1.5, pause: 1.7, through: 2.3, land: 4.0, loop: 5.3 };
T.impact = T.pause + Math.sqrt(1 / 1.22) * (T.through - T.pause);
const ease = (t) => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const $ = (id) => document.getElementById(id);

export class Tutorial {
  /** watch(): on to Watch It Played. */
  constructor(onClose, watch) {
    $('tutTry').addEventListener('click', watch);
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
    root.querySelector('.tut-next').textContent = this.i === STEPS.length - 1 ? 'Let’s Play' : 'Next';
    root.querySelector('.tut-bar i').style.width = `${((this.i + 1) / STEPS.length) * 100}%`;
    if (!tour) {
      $('tutTry').classList.toggle('hidden', this.i < STEPS.length - 1);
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
    const t = ((now - this.t0) / 1000) % T.loop;
    this.drawPad(st, t, 0, 0, padW, H);
    this.drawFlight(st, t, padW + 14, 0, W - padW - 14, H);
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

}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
