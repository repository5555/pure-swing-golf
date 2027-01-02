// Where you're aiming: a ring out on the course with how far it is. Tap it (or the map button) and the picture goes up high, so you can
// see all there is down the hole, and drag the ring to where you'd like the ball to come down (or anywhere else, to turn the picture round it). The ring, the line the ball
// should fly and the distances to the sand and the water are painted on a sheet laid over the picture, so the course needn't be drawn again.
import * as THREE from 'three';
import { clamp, dist, fwd, right, headingTo } from './util.js';
import { HAND, acrossOf } from './hand.js';

const $ = (id) => document.getElementById(id);
const V = new THREE.Vector3();

export class Aimer {
  /** api: { flight(): the shot as it should fly (see shapeFlight), most(): the furthest you could hit it, set(heading, yards, done), ready(): is it time to aim? } */
  constructor(view, G, api) {
    Object.assign(this, { view, G, api, on: false, touches: new Map(), seen: '' });
    this.looked = api.hasLooked;
    $('aimTip').classList.toggle('hidden', this.looked);
    this.art = $('aimArt').getContext('2d');
    // (a tap on it goes up high; a drag moves it from where you stand)
    const ring = $('aimRing');
    let hold = null;
    ring.addEventListener('pointerdown', (e) => {
      hold = { id: e.pointerId, x: acrossOf(e), x0: e.clientX, y0: e.clientY, moved: false };
      try {
        ring.setPointerCapture(e.pointerId);
      } catch {
        /* (let go already) */
      }
    });
    ring.addEventListener('pointermove', (e) => {
      if (hold?.id !== e.pointerId) return;
      if (!hold.moved && Math.hypot(e.clientX - hold.x0, e.clientY - hold.y0) < 6) return;
      if (hold.moved) this.api.turn(acrossOf(e) - hold.x, e.timeStamp);
      hold.moved = true;
      hold.x = acrossOf(e);
    });
    const drop = (e) => {
      if (hold?.id !== e.pointerId) return;
      if (hold.moved) this.api.turned();
      this.dragged = hold.moved;
      hold = null;
    };
    ring.addEventListener('pointerup', drop);
    ring.addEventListener('pointercancel', drop);
    ring.addEventListener('click', () => {
      if (this.dragged) return void (this.dragged = false);
      this.open(!this.on);
    });
    $('aimDone').addEventListener('click', () => this.open(false));
    for (const [id, by] of [['aimDraw', 0.5], ['aimFade', -0.5]])
      $(id).addEventListener('click', () => {
        this.api.shape(by);
        this.say();
      });
  }

  open(on) {
    if (on === this.on || (on && !this.api.ready())) return;
    this.on = on;
    this.drag = null;
    this.touches.clear();
    const { G, view } = this;
    view.setPlan(on ? { yaw: G.aim, d: G.aimDist, zoom: 1, turn: 0, tilt: 0 } : null);
    document.body.classList.toggle('planning', on);
    $('mapBtn').classList.toggle('on', on);
    this.spots = on ? this.hazards() : [];
    this.seen = '';
    this.api.opened?.(on);
    if (on) this.say();
  }
  /** Which way it's called to bend, between its two arrows. */
  say() {
    const { G } = this;
    $('aimShape').classList.toggle('hidden', !!G.club?.putter);
    // (and by how much: how far from where it sets off for it comes down)
    const F = G.shape && !G.club?.putter ? this.api.flight() : null;
    const yd = F && Math.abs(Math.sin(Math.atan2(F.x[2] - F.x[0], -(F.y[2] - F.y[0])) + F.lead)) * this.G.aimDist;
    $('aimCall').textContent = F ? `${this.api.called(G.shape)} · ${Math.round(yd)} yd` : 'Straight';
    this.told = [G.shape, G.clubIdx, Math.round(G.aimDist)].join();
    $('aimDraw').disabled = G.shape >= 1;
    $('aimFade').disabled = G.shape <= -1;
  }

  /** What there is to keep out of, and how far it is: sand, and the near side of the water. */
  hazards() {
    const { hole, ball } = this.G;
    const out = [];
    const put = (x, y, kind) => {
      const d = dist(ball.x, ball.y, x, y);
      const off = Math.abs(Math.atan2(Math.sin(headingTo(ball.x, ball.y, x, y) - this.G.aim), Math.cos(headingTo(ball.x, ball.y, x, y) - this.G.aim)));
      if (d > 35 && d < this.api.most() * 1.25 && off < 0.6) out.push({ x, y, kind, yd: Math.round(d), off });
    };
    for (const b of hole.bunkers || []) put(b.cx, b.cy, 'sand');
    for (const w of hole.water || []) if (!w.river) put(w.cx, w.cy, 'wet');
    // (where a few are close together one number will do)
    const kept = [];
    for (const s of out.sort((a, b) => a.off - b.off)) if (kept.length < 8 && !kept.some((k) => dist(k.x, k.y, s.x, s.y) < 16)) kept.push(s);
    return kept;
  }

  // ── fingers ──
  down(e) {
    this.touches.set(e.pointerId, [acrossOf(e), e.clientY]);
    if (this.touches.size === 2) {
      this.drag = this.swing = null;
      this.pinch = { d: this.spread(), zoom: this.view.plan.zoom };
      return;
    }
    // (take hold of the ring and it keeps its place under your finger; anywhere else you're turning the picture, or, with just a tap, sending it there)
    const p = this.at;
    const near = p && Math.hypot(p.x - acrossOf(e), p.y - e.clientY) < 52;
    if (near) this.drag = { id: e.pointerId, x: p.x, y: p.y, fx: acrossOf(e), fy: e.clientY };
    else this.swing = { id: e.pointerId, x: acrossOf(e), y: e.clientY, far: 0 };
  }
  spread() {
    const [a, b] = [...this.touches.values()];
    return Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  move(e) {
    if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, [acrossOf(e), e.clientY]);
    if (this.pinch && this.touches.size === 2) return this.zoom((this.pinch.zoom * this.pinch.d) / this.spread());
    const S = this.swing;
    if (S?.id === e.pointerId) {
      const [x, y] = [acrossOf(e), e.clientY];
      S.far = Math.max(S.far, Math.hypot(x - S.x, y - S.y));
      if (S.far < 8 && S.px == null) return;
      const P = this.view.plan;
      P.held = true;
      if (!this.looked) {
        this.looked = true;
        $('aimTip').classList.add('hidden');
        this.api.looked();
      }
      P.turn = (P.turn || 0) - ((x - (S.px ?? S.x)) / Math.min(700, window.innerWidth)) * 2.6;
      P.tilt = clamp((P.tilt || 0) + ((y - (S.py ?? S.y)) / window.innerHeight) * 2, -0.5, 1.15);
      [S.px, S.py] = [x, y];
      return;
    }
    if (this.drag?.id !== e.pointerId) return;
    // (it goes slower than your finger, so you can put it just where you want it)
    const D = this.drag;
    const k = this.G.club?.putter ? 0.3 : 0.5;
    this.put(D.x + (acrossOf(e) - D.fx) * k, D.y + (e.clientY - D.fy) * k);
  }
  /** The ring to a point on the screen. */
  put(x, y) {
    const g = this.view.pick(x, y);
    if (!g) return;
    const b = this.G.ball;
    this.api.set(headingTo(b.x, b.y, g.x, g.y), clamp(dist(b.x, b.y, g.x, g.y), 5, this.api.most()), false);
  }
  up(e) {
    this.touches.delete(e.pointerId);
    if (this.touches.size < 2) this.pinch = null;
    if (this.swing?.id === e.pointerId) {
      const tap = this.swing.far < 8 && e.type === 'pointerup';
      this.swing = null;
      this.view.plan.held = false;
      if (!tap) return;
      this.put(acrossOf(e), e.clientY);
    } else if (this.drag?.id !== e.pointerId) return;
    this.drag = null;
    this.api.set(this.G.aim, this.G.aimDist, true);
    // (the picture comes round to it once you've let go)
    Object.assign(this.view.plan, { yaw: this.G.aim, d: this.G.aimDist });
  }
  zoom(z) {
    this.view.plan.zoom = clamp(z, 0.45, 1.7);
  }

  // ── what's laid over the picture ──
  /** Where a spot in the world is on the screen (z: its height), how far off that is, or null if it's behind you. */
  spot(x, y, z) {
    const c = this.view.camera;
    V.set(x, z, y).applyMatrix4(c.matrixWorldInverse);
    const far = -V.z;
    if (far < 0.3) return null;
    V.applyMatrix4(c.projectionMatrix);
    const [w, h] = [window.innerWidth, window.innerHeight];
    const sx = ((V.x + 1) / 2) * w;
    return { x: HAND.left ? w - sx : sx, y: ((1 - V.y) / 2) * h, far };
  }
  /** A circle lying on the ground: r yards round (x, y). */
  hoop(x, y, r) {
    const pts = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
      const p = this.spot(px, py, this.view.groundAt(px, py) + 0.05);
      if (!p) return null;
      pts.push(p);
    }
    return pts;
  }
  clear() {
    if (!this.shown) return;
    this.shown = false;
    this.seen = '';
    this.at = null;
    $('aimRing').classList.add('hidden');
    $('aimArt').style.display = 'none'; // (even with nothing on it, a sheet over the picture costs time)
  }
  /** Each frame, once the camera's where it's going to be. Up high it's alive; down by the ball it's only drawn when something's moved. */
  draw(show, now = performance.now()) {
    const { G, view } = this;
    if (this.on && !show) this.open(false);
    const putt = !!G.club?.putter;
    if (!show) return this.clear();
    const c = view.camera;
    const e = c.matrixWorld.elements;
    const [w, h] = [window.innerWidth, window.innerHeight];
    const key = [G.aim, G.aimDist, G.shape, G.spin, G.loftAdj, G.stance, G.clubIdx, G.ball.x, G.ball.y, c.fov, e[12].toFixed(3), e[13].toFixed(3), e[14].toFixed(3), e[8].toFixed(4), e[9].toFixed(4), view.offNow?.x, w, h, HAND.left].join();
    if (!this.on && key === this.seen) return;
    this.seen = key;
    this.shown = true;
    const cv = $('aimArt');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const ctx = this.art;
    const b = G.ball;
    const f = fwd(G.aim);
    const d = G.aimDist;
    const T = { x: b.x + f.x * d, y: b.y + f.y * d };
    T.z = view.groundAt(T.x, T.y);
    const p = this.spot(T.x, T.y, T.z);
    this.at = p && { x: HAND.left ? w - p.x : p.x, y: p.y };
    const ok = p && p.x > 8 && p.x < w - 8 && p.y > 30 && p.y < h - 12;
    const ring = $('aimRing');
    ring.classList.toggle('hidden', !ok || this.on);
    if (ok) ring.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    // (the whole screen from up high; from behind the ball, no more than the ring needs)
    const [bw, bh] = this.on ? [w, h] : [220, 120];
    const [bx, by] = this.on || !ok ? [0, 0] : [Math.round(p.x - bw / 2), Math.round(p.y - 80)];
    if (this.size?.[0] !== bw || this.size?.[1] !== bh || this.size[2] !== dpr) {
      this.size = [bw, bh, dpr];
      cv.width = Math.round(bw * dpr);
      cv.height = Math.round(bh * dpr);
      cv.style.width = `${bw}px`;
      cv.style.height = `${bh}px`;
    }
    cv.style.display = this.on || ok ? 'block' : 'none';
    cv.style.transform = `translate(${bx}px, ${by}px)`;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr, 0, 0, dpr, -bx * dpr, -by * dpr);
    ctx.lineCap = ctx.lineJoin = 'round';
    if (this.on && this.told !== [G.shape, G.clubIdx, Math.round(G.aimDist)].join()) this.say();
    if (this.on) this.drawPlan(ctx, T, p, putt, now);
    else if (ok) this.drawMark(ctx, T, p, putt);
  }

  /** From behind the ball: a small white and green ring lying where it should land, and how far that is standing over it. */
  drawMark(ctx, T, p, putt) {
    // (far off it'd be too small to see: never less than so many dots across)
    const px = window.innerHeight / (2 * Math.tan((this.view.camera.fov * Math.PI) / 360)) / p.far;
    const r = putt ? Math.max(0.05, 7 / px) : Math.max(Math.min(3, this.G.aimDist * 0.025), 9 / px);
    const pts = this.hoop(T.x, T.y, r);
    if (pts) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 3;
      trace(ctx, pts, true);
      ctx.fillStyle = 'rgba(40,214,112,0.42)';
      ctx.fill();
      ctx.strokeStyle = GREEN;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.7;
      ctx.stroke();
      ctx.restore();
    }
    const top = p.y - 24;
    const l = ctx.createLinearGradient(0, top, 0, p.y);
    l.addColorStop(0, 'rgba(255,255,255,0.95)');
    l.addColorStop(1, 'rgba(255,255,255,0.15)');
    ctx.strokeStyle = l;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.x, top);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    say(ctx, putt ? this.beside() : `${Math.round(this.G.aimDist)}`, p.x, top - 9, putt ? 15 : 17, '#fff');
  }

  /** A putt: how far to one side of the hole you're sending it. */
  beside() {
    const { G } = this;
    const { pin } = G.hole;
    const off = Math.sin(G.aim - headingTo(G.ball.x, G.ball.y, pin.x, pin.y)) * G.aimDist * 36; // (inches, + to the right)
    const n = Math.abs(off);
    const way = off > 0 !== HAND.left ? 'Right' : 'Left';
    if (n < 0.6) return 'Center';
    if (n < 2.2) return `Inside ${way}`;
    if (n < 3.2) return `${way} Edge`;
    return n < 24 ? `${Math.round(n)} in ${way}` : `${(n / 12).toFixed(1)} ft ${way}`;
  }

  /** From up high: the whole shot. Its flight through the air with the light under it, where it comes down, and where it runs on to. */
  drawPlan(ctx, T, p, putt, now) {
    const { G, view } = this;
    const b = G.ball;
    const z0 = view.groundAt(b.x, b.y);
    const d = G.aimDist;
    const air = [];
    const low = [];
    const F = putt ? null : this.api.flight();
    const go = fwd(G.aim + (F?.lead || 0));
    const side = right(G.aim + (F?.lead || 0));
    const N = 44;
    const n = F ? F.x.length - 1 : 0;
    const k = F ? d / F.carry : 0;
    for (let i = 0; i <= N; i++) {
      const j = Math.min(n, (i / N) * n);
      const [j0, u] = [Math.floor(j), j % 1];
      const mid = (A) => A[j0] + ((A[Math.min(n, j0 + 1)] - A[j0]) * u);
      const [x, y] = F ? [mid(F.x) * k, -mid(F.y) * k] : [0, (d * i) / N];
      const [wx, wy] = [b.x + go.x * y + side.x * x, b.y + go.y * y + side.y * x];
      const q = this.spot(wx, wy, z0 + ((T.z - z0) * i) / N + (F ? mid(F.z) * k : 0) + 0.1);
      const g = this.spot(wx, wy, view.groundAt(wx, wy) + 0.05);
      if (q && g) {
        air.push(q);
        low.push(g);
      }
    }
    if (air.length < 2) return;
    ctx.save();
    if (F) {
      // the light hanging from the flight down to the ground: how high it is at each point
      const l = ctx.createLinearGradient(0, Math.min(...air.map((q) => q.y)), 0, low[0].y);
      l.addColorStop(0, 'rgba(120,240,165,0.3)');
      l.addColorStop(1, 'rgba(120,240,165,0.02)');
      ctx.fillStyle = l;
      ctx.beginPath();
      air.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](q.x, q.y));
      for (let i = low.length - 1; i >= 0; i--) ctx.lineTo(low[i].x, low[i].y);
      ctx.fill();
      // its shadow along the ground
      if (G.shape) {
        // a draw or a fade: the way it sets off, and all the ground it comes round over from there
        const off = G.aim + F.lead + Math.atan2(F.x[2] - F.x[0], -(F.y[2] - F.y[0]));
        const way = [];
        for (let i = 0; i <= 20; i++) {
          const [x, y] = [b.x + (Math.sin(off) * d * i) / 20, b.y - (Math.cos(off) * d * i) / 20];
          const q = this.spot(x, y, view.groundAt(x, y) + 0.05);
          if (q) way.push(q);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.beginPath();
        low.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](q.x, q.y));
        for (let i = way.length - 1; i >= 0; i--) ctx.lineTo(way[i].x, way[i].y);
        ctx.fill();
        ctx.setLineDash([5, 6]);
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.6;
        trace(ctx, way);
        ctx.stroke();
      }
      ctx.setLineDash(G.shape ? [] : [2, 7]);
      ctx.strokeStyle = G.shape ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.6)';
      ctx.lineWidth = G.shape ? 2.2 : 1.6;
      trace(ctx, low);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // where it comes down: how close most of them finish, and the spot itself
    const beat = (now / 1700) % 1;
    const spread = putt ? 0.35 : Math.max(2.5, d * 0.05);
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 4;
    const wide = this.hoop(T.x, T.y, spread);
    if (wide) {
      trace(ctx, wide, true);
      ctx.fillStyle = 'rgba(40,214,112,0.26)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    const pulse = this.hoop(T.x, T.y, spread * (0.25 + 1.1 * beat));
    if (pulse) {
      trace(ctx, pulse, true);
      ctx.strokeStyle = `rgba(55,224,126,${0.95 * (1 - beat)})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // and how far it runs on
    if (F) {
      const run = (G.club.roll || 0) * Math.min(1, k) * (1 - 0.6 * Math.max(0, -G.spin)) * (1 + 0.5 * Math.max(0, G.spin));
      const a = fwd(G.aim + F.lead + Math.atan2(F.x[n] - F.x[Math.max(0, n - 3)], -(F.y[n] - F.y[Math.max(0, n - 3)])));
      const [ex, ey] = [T.x + a.x * run, T.y + a.y * run];
      const e = this.spot(ex, ey, view.groundAt(ex, ey) + 0.05);
      if (e && p && run > spread) {
        ctx.setLineDash([1, 5]);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 2;
        trace(ctx, [p, e]);
        ctx.stroke();
        ctx.setLineDash([]);
        dot(ctx, e, 2.6, 'rgba(255,255,255,0.9)');
      }
    }
    // the flight: thin where it's far away, and brightest where it's coming down
    for (const [o, col, more] of [[0.5, '10,26,16', 3], [1, '190,255,212', 0]]) {
      for (let i = 1; i < air.length; i++) {
        const u = i / (air.length - 1);
        ctx.strokeStyle = `rgba(${col},${o * (0.45 + 0.55 * u)})`;
        ctx.lineWidth = Math.min(6, Math.max(2, 460 / air[i].far)) + more;
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(air[i - 1].x, air[i - 1].y);
        ctx.lineTo(air[i].x, air[i].y);
        ctx.stroke();
      }
    }
    // a ball going over it again and again
    const t = ((now / 2100) % 1) * 1.25;
    if (t < 1) {
      const at = t * (air.length - 1);
      for (let i = 7; i >= 0; i--) {
        const q = air[Math.max(0, Math.floor(at - i * 0.5))];
        dot(ctx, q, 4.4 - i * 0.42, `rgba(255,255,255,${1 - i * 0.12})`);
      }
    }
    if (p) {
      dot(ctx, p, 3.2, '#fff');
      // how far; and what that leaves
      const pin = G.hole?.pin;
      const left = pin && G.mode !== 'range' ? dist(T.x, T.y, pin.x, pin.y) : 0;
      const up = Math.min(...(wide || [p]).map((q) => q.y)) - 20;
      say(ctx, putt ? this.beside() : `${Math.round(d)}`, p.x, up, putt ? 24 : 32, '#fff');
      if (!putt && left > 12) say(ctx, `${Math.round(left)} left`, p.x, up - 25, 15, '#a9f5c4');
    }
    for (const s of this.spots) {
      const q = this.spot(s.x, s.y, view.groundAt(s.x, s.y));
      if (!q || (p && Math.hypot(q.x - p.x, q.y - p.y) < 34)) continue;
      say(ctx, `${s.yd}`, q.x, q.y, 14, s.kind === 'sand' ? '#fff3d0' : '#cfeaff');
    }
    ctx.restore();
  }
}

const GREEN = '#37e07e'; // (where it's meant to go: white and green, as good is green everywhere else)
const trace = (ctx, pts, shut) => {
  ctx.beginPath();
  pts.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](q.x, q.y));
  if (shut) ctx.closePath();
};
const dot = (ctx, q, r, c) => {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
  ctx.fill();
};
const say = (ctx, t, x, y, size, c) => {
  ctx.save();
  ctx.font = `700 ${size}px 'Barlow Condensed','Bahnschrift','Arial Narrow',sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(8,22,14,0.55)';
  ctx.lineWidth = Math.max(3, size * 0.16);
  ctx.strokeText(t, x, y);
  ctx.fillStyle = c;
  ctx.fillText(t, x, y);
  ctx.restore();
};
