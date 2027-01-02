// The shot just hit, for the result card: a short film of the real club head meeting the ball, slowed right down, that ends round at the face
// with the mark the ball left on it (drag it round, tap it to see it again); and the flight, drawn out over the ground a yard at a time.
import * as THREE from 'three';
import { strikeSet, BALL_R } from './clubart.js';
import { strikeColor, TUNING, toneOf, TONES } from './swing.js';
import { LITE } from './lite.js';
import { HAND } from './hand.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);
const RAD = Math.PI / 180;
const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const PATH = '#4fb3ff';
export const FACE = '#ff8a3d';
const K = 2; // (angles shown twice as big as they were, so a couple of degrees can be seen)

/** A little picture to lay on something: draw(x, size). */
function decal(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowMat = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...o });
let kit = null;
function props() {
  if (kit) return kit;
  const scene = new THREE.Scene();
  // the spot it left: a ball's worth of dimples pressed into a soft patch
  const patch = decal(128, (x, s) => {
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    for (const [t, a] of [[0, 0.95], [0.5, 0.8], [0.72, 0.3], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${a})`);
    x.fillStyle = g;
    x.fillRect(0, 0, s, s);
    x.globalCompositeOperation = 'destination-out';
    for (let i = 1; i < 34; i++) {
      const d = s * 0.056 * Math.sqrt(i) * 1.18;
      x.globalAlpha = 0.5;
      x.beginPath();
      x.arc(s / 2 + Math.cos(i * 2.4) * d, s / 2 + Math.sin(i * 2.4) * d, s * 0.026, 0, 7);
      x.fill();
    }
  });
  const sweet = decal(256, (x, s) => {
    x.strokeStyle = '#7ff0a0';
    x.lineWidth = 6;
    x.setLineDash([17, 11.3]);
    x.beginPath();
    x.arc(s / 2, s / 2, s * 0.47, 0, 7);
    x.stroke();
  });
  const halo = decal(128, (x, s) => {
    const g = x.createRadialGradient(s / 2, s / 2, s * 0.2, s / 2, s / 2, s / 2);
    for (const [t, a] of [[0, 0], [0.72, 0.25], [0.86, 1], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${a})`);
    x.fillStyle = g;
    x.fillRect(0, 0, s, s);
  });
  const soft = decal(64, (x, s) => {
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    for (const [t, a] of [[0, 1], [0.45, 0.55], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${a})`);
    x.fillStyle = g;
    x.fillRect(0, 0, s, s);
  });
  const quad = new THREE.PlaneGeometry(1, 1);
  const P = { scene };
  P.mark = new THREE.Mesh(quad, glowMat({ map: patch, depthTest: false }));
  P.ring = new THREE.Mesh(quad, glowMat({ map: sweet, depthTest: false }));
  P.mark.renderOrder = 6;
  P.ring.renderOrder = 5;
  P.burst = new THREE.Mesh(quad, glowMat({ map: halo, blending: THREE.AdditiveBlending }));
  P.flash = new THREE.Mesh(quad, glowMat({ map: soft, blending: THREE.AdditiveBlending }));
  P.shade = new THREE.Mesh(quad, glowMat({ map: soft, color: 0x000000, opacity: 0.55 }));
  P.ballShade = new THREE.Mesh(quad, glowMat({ map: soft, color: 0x000000, opacity: 0.6 }));
  for (const m of [P.shade, P.ballShade]) m.rotation.x = -Math.PI / 2;
  P.floor = new THREE.Mesh(quad, glowMat({ map: soft, color: 0x3f7a4a, opacity: 0.5 }));
  P.floor.rotation.x = -Math.PI / 2;
  P.floor.scale.set(1.7, 1.7, 1);
  P.floor.position.y = -0.0006;
  P.floor.renderOrder = -2;
  // flat on the ground: where the target is, and the way the face was pointing
  const ground = (draw, mat) => {
    const s = new THREE.Shape();
    draw(s);
    const g = new THREE.ShapeGeometry(s);
    g.rotateX(Math.PI / 2); // (x across, y → along)
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = -1;
    return m;
  };
  P.target = new THREE.Group();
  for (let i = -9; i < 20; i++)
    P.target.add(ground((s) => s.moveTo(-0.0008, i * 0.03).lineTo(0.0008, i * 0.03).lineTo(0.0008, i * 0.03 + 0.017).lineTo(-0.0008, i * 0.03 + 0.017), (P.dash ||= glowMat({ color: 0xffffff, opacity: 0.4 }))));
  const arrow = (wide, from, to, tip, color) => ground((s) => s.moveTo(-wide, from).lineTo(-wide, to).lineTo(-tip, to).lineTo(0, to + tip * 2.4).lineTo(tip, to).lineTo(wide, to).lineTo(wide, from), glowMat({ color }));
  P.arrow = arrow(0.0016, 0.03, 0.17, 0.006, FACE);
  P.way = arrow(0.0034, 0.03, 0.15, 0.0095, PATH);
  P.peg = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.0018, 1, 14), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5 }));
  // the way the head came through: a band of light hung in the air
  P.N = 48;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((P.N + 1) * 6), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array((P.N + 1) * 8), 4));
  g.setIndex(Array.from({ length: P.N }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
  P.band = new THREE.Mesh(g, glowMat({ vertexColors: true }));
  P.band.frustumCulled = false;
  P.tail = new THREE.Mesh(new THREE.ConeGeometry(BALL_R * 0.8, 1, 20, 1, true).translate(0, -0.5, 0), glowMat({ blending: THREE.AdditiveBlending, opacity: 0.35 }));
  // what it throws up: turf or sand
  P.BITS = 520; // (that many for a splash out of the sand, and far fewer otherwise)
  P.line = ground((s) => s.moveTo(-0.034, -0.0011).lineTo(0.034, -0.0011).lineTo(0.034, 0.0011).lineTo(-0.034, 0.0011), glowMat({ color: 0xffffff, opacity: 0.85 }));
  P.went = ground((s) => s.moveTo(-0.03, -0.0017).lineTo(0.03, -0.0017).lineTo(0.03, 0.0017).lineTo(-0.03, 0.0017), glowMat({ color: 0xffffff }));
  const b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.BITS * 3), 3));
  b.setAttribute('color', new THREE.BufferAttribute(new Float32Array(P.BITS * 3), 3));
  P.bits = new THREE.Points(b, new THREE.PointsMaterial({ size: 0.03, map: soft, alphaTest: 0.35, vertexColors: true, transparent: true }));
  P.bits.frustumCulled = false;
  P.cam = new THREE.PerspectiveCamera(24, 1, 0.02, 6);
  scene.add(P.line, P.went, P.floor, P.shade, P.ballShade, P.target, P.arrow, P.way, P.peg, P.band, P.tail, P.bits, P.burst, P.flash);
  return (kit = P);
}

/** Have all of it ready to draw before the first shot's done. */
export async function warmStrike() {
  const P = props();
  const { renderer, out, head } = strikeSet({ id: '7I' });
  const { scene } = P;
  const all = [out.lights, ...(head.parent ? [] : [head])];
  scene.add(...all);
  scene.environment = out.env;
  const done = renderer.compileAsync(scene, P.cam);
  scene.remove(...all);
  await done;
}

const BITS = { bunker: ['#e6d5a8', '#c9b483', '#f2e7c8'], waste: ['#c4976a', '#a67b50', '#dbb78e'], grass: ['#6ea043', '#4f7f30', '#5b4226', '#8cbc58', '#453019'] };
/** Seconds into it: it's struck; the head's stopped; the picture's come round to the face. */
const HIT = 0.72;
const AWAY = 1.28;
const ROUND = 2.35;
const END = 5.2;

export class StrikeFilm {
  constructor(canvas) {
    this.el = canvas;
    this.turn = [0, 0];
    this.tick = (now) => {
      this.raf = 0;
      if (!this.shot || !canvas.isConnected) return;
      const gap = LITE.on ? 30 : 12; // (half as often, on a phone)
      if (now - (this.was || 0) >= gap) {
        const dt = Math.min(0.05, (now - (this.was || now)) / 1000);
        this.was = now;
        this.t += dt;
        this.draw();
      }
      if (this.t < END || this.held) this.raf = requestAnimationFrame(this.tick);
    };
    let from = null;
    canvas.addEventListener('pointerdown', (e) => {
      from = [e.clientX, e.clientY, ...this.turn, false];
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!from || !this.shot) return;
      const [dx, dy] = [(e.clientX - from[0]) * (HAND.left ? -1 : 1), e.clientY - from[1]];
      if (!from[4] && Math.hypot(dx, dy) < 6) return;
      from[4] = this.held = true;
      if (this.t < ROUND) this.t = ROUND;
      this.turn = [from[2] + dx * 0.9, clamp(from[3] + dy * 0.45, -14, 62)];
      this.go();
    });
    const up = (e) => {
      if (from && !from[4] && e.type === 'pointerup') this.play();
      from = null;
      this.held = false;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
  }

  /** What to show: r, the swing (see swing.js); the club; its launch; what it was lying on. */
  load(r, club, launch, lie) {
    this.shot = { r, club, launch, lie };
    this.stop();
  }
  play() {
    if (!this.shot) return;
    this.t = calm() ? ROUND : 0;
    this.turn = [0, 0];
    this.was = 0;
    this.seed = [];
    this.go();
  }
  go() {
    this.raf ||= requestAnimationFrame(this.tick);
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** The head's travels: where it is s metres on from the ball, and how it's turned. A flat arc round him, coming down and going up again. */
  along(s, r, putt) {
    const a = r.path * K * RAD;
    const round = putt ? 0.05 : 0.34; // (how much of it goes round him)
    const inside = -s * s * round;
    const [c, n] = [Math.cos(a), Math.sin(a)];
    return [inside * c + s * n, s * s * (putt ? 0.22 : 0.5), s * c - inside * n];
  }

  draw() {
    const P = props();
    const { r, club, launch, lie } = this.shot;
    const { renderer, out, head, ball, pose } = strikeSet(club);
    const t = this.t;
    const putt = !!r.putter;
    const fc = head.userData.face;
    const el = this.el;
    const [w, h] = [el.clientWidth || 300, el.clientHeight || 170];
    const dpr = Math.min(window.devicePixelRatio || 1, LITE.on ? 1.5 : 2);
    const [W, H] = [Math.max(2, Math.round(w * dpr)), Math.max(2, Math.round(h * dpr))];
    if (el.width !== W || el.height !== H) [el.width, el.height] = [W, H];
    const tone = toneOf(r);
    const hue = new THREE.Color(`rgb(${TONES[tone].join()})`);

    // where the head is: in from behind, dead slow through the ball, and it stops just past it
    const from = putt ? -0.2 : -0.62;
    const past = putt ? 0.05 : 0.036;
    const s = t < HIT ? from * (1 - t / HIT) ** (putt ? 1 : 1.35) : past * ease(clamp((t - HIT) / (AWAY - HIT)));
    const [x, y1, z] = this.along(s, r, putt);
    // (a splash: down into the sand where it went in, under the ball, and up out of it beyond)
    const gone = r.splash ? (r.entry ?? 2) * 0.0254 : 0;
    const y = y1 - (r.splash ? 0.017 * ease(clamp((s + gone + 0.03) / 0.04)) * (1 - ease(clamp((s - 0.02) / 0.03))) : 0);
    const loft = clamp(r.loft ?? club?.loft ?? 0, -5, 64);
    const { L } = pose(head, loft, (r.face - s * (putt ? 20 : 62)) * K * 0.5 + r.face * K * 0.5);
    const swing = new THREE.Matrix4().makeRotationX(-s / (putt ? 1.6 : 1.05));
    const zb = (BALL_R - BALL_R * Math.sin(L)) / Math.cos(L) + 0.001;
    const teed = lie === 'tee' && head.userData.kind === 'wood';
    const B = new THREE.Vector3(fc.x, teed ? fc.y + 0.004 : BALL_R, zb);
    P.peg.visible = teed && t < HIT + 0.3;
    P.peg.scale.y = B.y - BALL_R + 0.001;
    P.peg.position.set(B.x, P.peg.scale.y / 2, B.z);
    head.matrix.premultiply(swing).premultiply(new THREE.Matrix4().makeTranslation(x, y, z));
    // (off the middle of it: the head's that much nearer or further from him)
    const reach = r.reach || TUNING.strikeRadius;
    let sx = clamp(-r.strikePx / reach, -1.05, 1.05) * fc.hw;
    let sy = -(({ Thin: 0.5, Topped: 0.85, Heavy: -0.25, Chunked: -0.45 })[r.contactLabel] ?? 0) * fc.hh;
    if (r.shank) [sx, sy] = [-fc.hw * 1.15, fc.hh * 0.1];
    head.matrix.premultiply(new THREE.Matrix4().makeTranslation(-sx, 0, 0));

    // the ball: squashed against it, then gone
    const ta = t - HIT;
    const up = putt ? 0 : clamp(launch?.launchDeg ?? 12, 0, 60) * RAD;
    const off = mix(r.path, r.face, 0.82) * K * RAD;
    const away = ta < 0 ? 0 : 0.14 * ta + (putt ? 0.5 * ta * ta : 9 * Math.max(0, ta - 0.24) ** 2);
    const dir = new THREE.Vector3(Math.sin(off) * Math.cos(up), Math.sin(up), Math.cos(off) * Math.cos(up));
    ball.position.copy(B).addScaledVector(dir, away);
    ball.visible = away < 2.6;
    const hit = ta > 0 && ta < 0.3 ? Math.sin((ta / 0.3) * Math.PI) * (putt ? 0.05 : 0.2) : 0;
    ball.scale.set(1 + hit * 0.45, 1 + hit * 0.45, 1 - hit);
    ball.rotation.set(-Math.max(0, ta) * (putt ? -7 : 9), off, 0);
    P.tail.visible = away > 0.05 && ball.visible;
    P.tail.material.color.copy(hue);
    P.tail.position.copy(ball.position);
    P.tail.scale.set(1, Math.min(away, putt ? 0.16 : 0.5), 1);
    P.tail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    P.ballShade.visible = ball.visible && ball.position.y < 0.3;
    P.ballShade.position.set(ball.position.x, 0.0006, ball.position.z);
    P.ballShade.scale.setScalar(BALL_R * (2.9 + ball.position.y * 12));
    P.ballShade.material.opacity = 0.62 / (1 + ball.position.y * 14);
    P.shade.position.set(fc.x + x - sx, 0.0003, z - 0.012);
    P.shade.scale.set(0.2, head.userData.kind === 'wood' ? 0.2 : 0.11, 1);
    P.shade.material.opacity = 0.7 * clamp(1 - y * 7);

    P.floor.material.color.set(lie === 'bunker' || lie === 'waste' ? 0xcbb07a : 0x3f7a4a);
    P.floor.material.opacity = lie === 'bunker' ? 0.72 : 0.5;

    // light: the band it came down, a ring off the strike, the way the face looked
    const pos = P.band.geometry.attributes.position;
    const col = P.band.geometry.attributes.color;
    const blue = new THREE.Color(PATH);
    for (let i = 0; i <= P.N; i++) {
      const u = i / P.N;
      const q = mix(from, s - 0.03, u);
      const [bx, by, bz] = this.along(q, r, putt);
      const wide = 0.0015 + 0.009 * clamp((q - from) / 0.3);
      const mid = fc.y * 0.9 + by;
      pos.setXYZ(i * 2, fc.x + bx, mid - wide, bz);
      pos.setXYZ(i * 2 + 1, fc.x + bx, mid + wide, bz);
      const a = 0.75 * clamp(u * 1.6) * mix(1, 0.5, clamp((t - AWAY) / 0.6));
      col.setXYZW(i * 2, blue.r, blue.g, blue.b, a);
      col.setXYZW(i * 2 + 1, blue.r, blue.g, blue.b, a);
    }
    pos.needsUpdate = col.needsUpdate = true;
    const k = clamp(ta / 0.55);
    P.burst.visible = P.flash.visible = ta > 0 && k < 1 && !r.splash;
    P.burst.material.color.copy(hue);
    P.flash.material.color.copy(hue).lerp(new THREE.Color('#fff'), 0.5);
    P.burst.position.copy(B);
    P.flash.position.copy(B);
    P.burst.scale.setScalar(mix(0.03, putt ? 0.12 : 0.26, 1 - (1 - k) ** 3));
    P.burst.material.opacity = (1 - k) * 0.9;
    P.flash.scale.setScalar(putt ? 0.09 : 0.2);
    P.flash.material.opacity = (1 - k) ** 3 * (putt ? 0.5 : 1);
    P.target.position.set(fc.x, 0.0008, B.z);
    P.arrow.position.set(fc.x, 0.001, B.z);
    P.arrow.rotation.y = r.face * K * RAD;
    P.arrow.material.opacity = ease(clamp((t - AWAY) / 0.4)) * 0.95;
    P.arrow.visible = P.way.visible = t > AWAY;
    P.way.position.set(fc.x, 0.0007, B.z);
    P.way.rotation.y = r.path * K * RAD;
    P.way.material.opacity = P.arrow.material.opacity;

    // turf, or sand
    const earth = !putt && lie !== 'tee' && head.userData.kind !== 'wood';
    P.bits.visible = earth && ta > 0 && ta < 1.5;
    if (P.bits.visible) {
      if (!this.seed.length) {
        const c = new THREE.Color();
        const hues = BITS[lie] || BITS.grass;
        const n = r.splash ? P.BITS : 46;
        P.bits.geometry.setDrawRange(0, n);
        for (let i = 0; i < n; i++) {
          if (r.splash) {
            const el = (0.5 + Math.random() * 0.95) * (i % 3 ? 1 : 0.7);
            const sp = 0.25 + 0.75 * Math.random();
            this.seed.push([(Math.random() - 0.5) * 0.06, (Math.random() + Math.random() - 1) * 0.22, Math.sin(el) * sp, Math.cos(el) * sp, -gone * Math.random()]);
          } else this.seed.push([(Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.35, 0.25 + Math.random() * 0.75, 0.2 + Math.random() * 1.0]);
          c.set(hues[i % hues.length]);
          P.bits.geometry.attributes.color.setXYZ(i, c.r, c.g, c.b);
        }
        P.bits.geometry.attributes.color.needsUpdate = true;
      }
      const p = P.bits.geometry.attributes.position;
      const q = ta * 0.75;
      this.seed.forEach(([x0, vx, vy, vz, z0 = 0.012], i) => p.setXYZ(i, fc.x + x0 + vx * q, Math.max(0.002, vy * q - (r.splash ? 0.9 : 1.3) * q * q), B.z + z0 + vz * q));
      p.needsUpdate = true;
      P.bits.material.size = r.splash ? 0.021 : 0.03; // (it takes no account of how long the lens is: that's 4 or 6 mm)
      P.bits.material.opacity = clamp((1.5 - ta) * 2);
    }

    // on the face: the sweet spot, and where it was struck
    const show = ease(clamp((t - AWAY - 0.35) / 0.5));
    head.add(P.ring, P.mark);
    const sw = ((r.sweet || TUNING.sweetSpot) / reach) * fc.hw * 2;
    P.ring.position.set(fc.x, fc.y, 0.004);
    P.ring.scale.set(sw, sw * 0.85, 1);
    P.ring.material.opacity = show * 0.95;
    P.mark.position.set(fc.x + sx, fc.y + sy, 0.0045);
    P.mark.scale.setScalar(0.029 * mix(1.7, 1, show));
    P.mark.material.color.set(`rgb(${strikeColor(r.shank ? 1 : r.strikeOff).join()})`);
    P.mark.material.opacity = show;
    P.ring.visible = P.mark.visible = show > 0 && !r.splash;
    P.line.visible = P.went.visible = !!r.splash;
    if (r.splash) {
      P.line.position.set(fc.x, 0.0011, B.z - 2 * 0.0254);
      P.went.position.set(fc.x, 0.0013, B.z - gone);
      P.went.material.color.copy(hue);
      P.went.material.opacity = ease(clamp((t - HIT - 0.3) / 0.3));
    }

    // the camera: looking across at it from in front of him, low; then round to the face as the ball leaves
    const go = ease(clamp((t - HIT - 0.2) / (ROUND - HIT - 0.2))) * (r.splash ? 0.3 : 1); // (the sand's the thing to see, not the face)
    const sway = t > ROUND && !this.held ? Math.sin((t - ROUND) * 1.1) * 7 * (1 - ease(clamp((t - ROUND) / (END - ROUND)))) : 0;
    const az = (mix(mix(128, 96, ease(clamp(t / HIT))), 24, go) - this.turn[0] + sway) * RAD;
    const ev = (mix(11, 15, go) + this.turn[1]) * RAD;
    const thin = Math.min(1, w / h / 1.9);
    const d = mix(0.52, putt || head.userData.kind === 'wood' ? 0.42 : 0.35, go) / Math.max(0.55, thin);
    const at = new THREE.Vector3(mix(fc.x, fc.x * 0.6 - sx * 0.6, go), mix(0.042, fc.y + 0.009, go), mix(-0.012, z, go));
    const cam = P.cam;
    cam.aspect = w / h;
    cam.position.set(at.x + Math.sin(az) * Math.cos(ev) * d, Math.max(0.006, at.y + Math.sin(ev) * d), at.z + Math.cos(az) * Math.cos(ev) * d);
    const shake = ta > 0 && ta < 0.25 && !putt ? (1 - ta / 0.25) * 0.0022 : 0;
    cam.position.y += Math.sin(ta * 190) * shake;
    cam.lookAt(at);
    cam.updateProjectionMatrix();
    P.burst.quaternion.copy(cam.quaternion);
    P.flash.quaternion.copy(cam.quaternion);

    const front = Math.cos(az) > 0.1; // (its marks don't show through from behind)
    if (!front) P.ring.visible = P.mark.visible = false;
    const scene = P.scene;
    scene.add(head, ball, out.lights);
    scene.environment = out.env;
    scene.environmentIntensity = head.userData.kind === 'wood' ? 0.8 : mix(0.8, 0.34, go);
    renderer.toneMappingExposure = head.userData.kind === 'wood' ? 1 : mix(0.95, 0.66, go); // (bare steel, facing the sun)
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    const c = el.getContext('2d');
    const lit = ta > 0 ? (1 - clamp(ta / 0.5)) ** 2 : 0;
    const bg = c.createRadialGradient(W * 0.5, H * 0.52, 0, W * 0.5, H * 0.52, W * 0.72);
    bg.addColorStop(0, `rgb(${[40, 62, 51].map((v, i) => Math.round(mix(v, TONES[tone][i], lit * 0.3))).join()})`);
    bg.addColorStop(0.5, '#14211b');
    bg.addColorStop(1, '#080f0c');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);
    renderer.render(scene, cam);
    c.setTransform(-1, 0, 0, 1, W, 0);
    c.drawImage(renderer.domElement, 0, 0, W, H);
    c.setTransform(1, 0, 0, 1, 0, 0);
    // (everything back as the other pictures of it expect)
    scene.remove(head, ball, out.lights);
    head.remove(P.ring, P.mark);
    ball.scale.set(1, 1, 1);
    ball.rotation.set(0, 0, 0);
    ball.visible = true;
  }
}

/** The flight, over the ground from behind and to one side: it's drawn out as it went, and its numbers with it. */
export class FlightFilm {
  constructor(canvas) {
    this.el = canvas;
    this.tick = (now) => {
      this.raf = 0;
      if (!this.shot || !canvas.isConnected) return;
      this.t0 ||= now;
      const k = calm() ? 1 : clamp((now - this.t0) / 1500);
      this.draw(1 - (1 - k) ** 2);
      if (k < 1) this.raf = requestAnimationFrame(this.tick);
    };
    canvas.addEventListener('click', () => this.play());
  }
  /** shot: as flown; launch: its numbers; pin: { x, y }, if there's one it was after. */
  load(shot, launch, pin, r) {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    const { sim, heading, sx, sy } = shot;
    const [fx, fy] = [Math.sin(heading), -Math.cos(heading)];
    const flat = (x, y) => [(x - sx) * fx + (y - sy) * fy, (x - sx) * -fy + (y - sy) * fx];
    const pts = Array.from(sim.x, (x, i) => [...flat(x, sim.y[i]), Math.max(0, sim.z[i])]);
    let land = pts.findIndex((p, i) => i && p[2] <= 0.001 && pts[i - 1][2] > 0.001);
    if (land < 0) land = pts.length - 1;
    const p = pin && flat(pin.x, pin.y);
    this.shot = { pts, land, launch, tone: TONES[toneOf(r)].join(), pin: p && p[0] > 15 && Math.abs(p[1]) < p[0] * 0.5 ? p : null };
  }
  play() {
    if (!this.shot) return;
    this.t0 = 0;
    this.raf ||= requestAnimationFrame(this.tick);
  }
  draw(k) {
    const { el } = this;
    const { pts, land, launch, tone, pin } = this.shot;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const [w, h] = [el.clientWidth || 300, el.clientHeight || 150];
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) [el.width, el.height] = [Math.round(w * dpr), Math.round(h * dpr)];
    const c = el.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = c.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0b1714');
    bg.addColorStop(0.55, '#14261e');
    bg.addColorStop(1, '#0c1812');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    const far = Math.max(...pts.map((p) => p[0]), pin ? Math.min(pin[0], pts[pts.length - 1][0] * 1.4) : 0, 20);
    const high = Math.max(...pts.map((p) => p[2]), 2);
    const wide = Math.max(far * 0.05, ...pts.map((p) => Math.abs(p[1])), pin && pin[0] <= far * 1.01 ? Math.abs(pin[1]) : 0) * 1.25;
    // seen from behind, off to one side and up: everything then made to fit
    const side = 2.1; // (across, twice as big as it is)
    const tall = Math.min(1.9, (far * 0.33) / high);
    const mir = HAND.left ? -1 : 1;
    const eye = [-far * 0.2, far * 0.85, far * 0.34];
    const yaw = Math.atan2(eye[1], far * 0.5 - eye[0]);
    const pitch = Math.atan2(eye[2], Math.hypot(far * 0.5 - eye[0], eye[1]));
    const see = ([a, s, z]) => {
      const [x, y, q] = [a - eye[0], s * side * mir + eye[1] * -1, z * tall - eye[2]];
      const on = x * Math.cos(yaw) - y * Math.sin(yaw);
      const ac = x * Math.sin(yaw) + y * Math.cos(yaw);
      const dd = on * Math.cos(pitch) - q * Math.sin(pitch);
      const vv = on * Math.sin(pitch) + q * Math.cos(pitch);
      return [ac / dd, -vv / dd];
    };
    const top = pts.reduce((m, p, i) => (p[2] > pts[m][2] ? i : m), 0);
    const hold = [...pts.filter((_, i) => i % 6 === 0), pts[top], pts[pts.length - 1], [0, -wide, 0], [0, wide, 0], [far * 1.05, -wide, 0], [far * 1.05, wide, 0]].map(see);
    const [x0, x1] = [Math.min(...hold.map((p) => p[0])), Math.max(...hold.map((p) => p[0]))];
    const [y0, y1] = [Math.min(...hold.map((p) => p[1])), Math.max(...hold.map((p) => p[1]))];
    const big = Math.min((w - 26) / (x1 - x0), (h - 40) / (y1 - y0));
    const X = (p) => {
      const [x, y] = see(p);
      return [w / 2 + (x - (x0 + x1) / 2) * big, h - 14 + (y - y1) * big];
    };
    const line = (list) => list.forEach((p, i) => (i ? c.lineTo(...X(p)) : c.moveTo(...X(p))));
    const font = getComputedStyle(document.body).getPropertyValue('--cond');
    // the ground: a mown strip, and a line every so many yards
    const step = far > 180 ? 50 : far > 70 ? 25 : 10;
    for (let d = 0; d < far * 1.05; d += step / 2) {
      c.fillStyle = Math.round((d * 2) / step) % 2 ? 'rgba(96,170,92,0.15)' : 'rgba(96,170,92,0.24)';
      const e = Math.min(far * 1.05, d + step / 2);
      c.beginPath();
      line([[d, -wide, 0], [d, wide, 0], [e, wide, 0], [e, -wide, 0]]);
      c.fill();
    }
    c.lineWidth = 1;
    c.font = `600 11px ${font}`;
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    const say = (t, x, y, col) => {
      c.fillStyle = col;
      c.fillText(t, x, y);
    };
    for (let d = step; d < far * 1.05; d += step) {
      c.strokeStyle = 'rgba(255,255,255,0.16)';
      c.beginPath();
      line([[d, -wide, 0], [d, wide, 0]]);
      c.stroke();
      const [tx, ty] = X([d, -wide * mir, 0]);
      const [ux, uy] = X([d, wide * mir, 0]);
      const low = ty > uy ? [tx, ty] : [ux, uy];
      c.textAlign = 'center';
      say(String(d), low[0], low[1] + 8, 'rgba(244,241,234,0.45)');
    }
    c.setLineDash([4, 4]);
    c.strokeStyle = 'rgba(255,255,255,0.3)';
    c.beginPath();
    line([[0, 0, 0], [far * 1.05, 0, 0]]);
    c.stroke();
    c.setLineDash([]);
    if (pin && pin[0] <= far * 1.06) {
      const [px, py] = X([pin[0], pin[1], 0]);
      c.fillStyle = 'rgba(150,232,130,0.4)';
      c.beginPath();
      c.ellipse(px, py, 15, 5, 0, 0, 7);
      c.fill();
      c.strokeStyle = '#f4f1ea';
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(px, py - 17);
      c.stroke();
      c.fillStyle = '#ff5b4d';
      c.beginPath();
      c.moveTo(px, py - 17);
      c.lineTo(px + 9, py - 13.5);
      c.lineTo(px, py - 10);
      c.fill();
    }
    // as far as it's got: a curtain of light down to the ground, and its line
    const n = Math.max(1, Math.round(k * (pts.length - 1)));
    const fly = Math.min(n, land);
    const air = pts.slice(0, fly + 1);
    const g = c.createLinearGradient(0, X(pts[top])[1], 0, h);
    g.addColorStop(0, `rgba(${tone},0.34)`);
    g.addColorStop(1, `rgba(${tone},0.03)`);
    c.fillStyle = g;
    c.beginPath();
    line([...air, ...air.map((p) => [p[0], p[1], 0]).reverse()]);
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.45)';
    c.lineWidth = 2;
    c.beginPath();
    line(air.map((p) => [p[0], p[1], 0]));
    c.stroke();
    c.lineJoin = c.lineCap = 'round';
    c.shadowColor = `rgba(${tone},0.9)`;
    c.shadowBlur = 9;
    c.strokeStyle = `rgb(${tone})`;
    c.lineWidth = 2.8;
    c.beginPath();
    line(air);
    c.stroke();
    c.shadowBlur = 0;
    if (n > land) {
      c.strokeStyle = 'rgba(244,241,234,0.75)';
      c.lineWidth = 1.8;
      c.beginPath();
      line(pts.slice(land, n + 1));
      c.stroke();
    }
    const [bx, by] = X(pts[n]);
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(bx, by, 3.6, 0, 7);
    c.fill();
    c.font = `700 13px ${font}`;
    c.textAlign = 'center';
    c.textBaseline = 'bottom';
    if (n >= top && land > 3) {
      const [ax, ay] = X(pts[top]);
      say(`${Math.round(launch.apexYd)} y up`, clamp(ax, 34, w - 34), Math.max(15, ay - 6), '#f4f1ea');
    }
  }
}
