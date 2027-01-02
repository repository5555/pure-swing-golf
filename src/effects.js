// Short-lived effects in the 3D view: divots, sand blasts and water splashes, plus the marks they
// leave on the ground. World units are yards (y up). Everything comes from small fixed pools that
// are updated on the CPU each frame, so an effect costs almost nothing when nothing is happening.
import * as THREE from 'three';
import { LITE } from './lite.js';

const GRAV = 10.7; // yd/s²
const MAXP = 900; // particles: droplets, sand grains, grass clippings, dirt, dust, mist
const MAXC = 20; // tumbling pieces of turf (they stay where they land for a while)
const MAXR = 12; // ripple rings on the water
const GROOVE = 500; // points along the line a ball leaves in the sand
const MAXD = 40; // marks left on the ground

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const UP = new THREE.Vector3(0, 1, 0);

const P_VERT = `
attribute float size;
attribute float alpha;
attribute float soft;
attribute vec3 tint;
uniform float uScale;
varying vec3 vTint;
varying float vAlpha;
varying float vSoft;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(1.0, size * uScale / -mv.z);
  vTint = tint;
  vAlpha = alpha;
  vSoft = soft;
}`;
const P_FRAG = `
varying vec3 vTint;
varying float vAlpha;
varying float vSoft;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (vSoft > 1.5) {
    // a handful of sand in the air: a couple of hundred grains, thickest in the middle, thinning out as it spreads
    vec2 q = gl_PointCoord * 34.0 + vSoft * 91.7;
    vec2 c = floor(q);
    vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5453);
    float in1 = 1.0 - smoothstep(0.05, 1.0, d);
    float r = length(fract(q) - 0.25 - 0.5 * h.xy);
    float g = step(h.z, in1 * in1 * (0.1 + 0.6 * vAlpha)) * (1.0 - smoothstep(0.3, 0.5, r));
    float a = max(g * min(1.0, vAlpha * 1.5), in1 * in1 * vAlpha * 0.5);
    if (a < 0.02) discard;
    gl_FragColor = vec4(vTint * mix(0.94, 0.66 + 0.4 * h.x, g), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  float a = vAlpha * (1.0 - smoothstep(mix(0.6, 0.0, vSoft), 1.0, d));
  if (a < 0.01) discard;
  gl_FragColor = vec4(vTint, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** A canvas texture for a mark on the ground. */
function markTexture(kind) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const blob = (cx, cy, rx, ry, n, jag) => {
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const k = 1 + rnd(-jag, jag);
      const x = cx + Math.cos(a) * rx * k;
      const y = cy + Math.sin(a) * ry * k;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
  };
  if (kind === 'scar' || kind === 'scrape') {
    // A divot scar, seen from above, running up the texture (the way the club went): a long, round-ended
    // cut with ragged turf at its edges. 'scar': cut clean down into the soil, shadowed along one side
    // wall and deepest in the middle. 'scrape': a long iron's shallow brush, the soil showing through
    // grass that's been torn but not taken.
    const deep = kind === 'scar';
    const W = 128, H = 128;
    const outline = (inset) => {
      g.beginPath();
      const n = 40;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        // a squared-off oval (straight sides, round ends), a little ragged
        const cx = Math.cos(a), cy = Math.sin(a);
        const k = Math.pow(Math.abs(cx) ** 3 + Math.abs(cy) ** 3, -1 / 3);
        const j = 1 + rnd(-0.07, 0.07);
        const x = W / 2 + cx * k * (W / 2 - 6 - inset) * j;
        const y = H / 2 + cy * k * (H / 2 - 4 - inset) * j;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
    };
    if (deep) {
      // the soil: brown, darker deep in the middle and in the shade of the left wall, lighter up the right
      outline(0);
      g.save();
      g.clip();
      const across = g.createLinearGradient(0, 0, W, 0);
      across.addColorStop(0, '#2e2014');
      across.addColorStop(0.22, '#4a3420');
      across.addColorStop(0.7, '#5e4429');
      across.addColorStop(1, '#7a5a37');
      g.fillStyle = across;
      g.fillRect(0, 0, W, H);
      const along = g.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, H * 0.6);
      along.addColorStop(0, 'rgba(20,12,6,0.4)');
      along.addColorStop(1, 'rgba(20,12,6,0)');
      g.fillStyle = along;
      g.fillRect(0, 0, W, H);
      // crumbs, little clods and fine roots in the cut
      for (let i = 0; i < 380; i++) {
        g.fillStyle = pick(['rgba(140,108,70,0.7)', 'rgba(36,24,14,0.7)', 'rgba(110,82,52,0.7)', 'rgba(160,130,90,0.5)']);
        const sz = Math.random() < 0.9 ? rnd(0.8, 2) : rnd(2.5, 4.5);
        g.fillRect(rnd(4, W - 4), rnd(2, H - 2), sz, sz);
      }
      g.strokeStyle = 'rgba(205,185,150,0.55)';
      g.lineWidth = 0.7;
      for (let i = 0; i < 14; i++) {
        const x = rnd(10, W - 10), y = rnd(8, H - 8);
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + rnd(-6, 6), y + rnd(-6, 6), x + rnd(-10, 10), y + rnd(-10, 10));
        g.stroke();
      }
      // the club's track: faint lines along the cut
      g.strokeStyle = 'rgba(25,16,8,0.25)';
      g.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        const x = rnd(20, W - 20);
        g.beginPath();
        g.moveTo(x, rnd(6, 20));
        g.lineTo(x + rnd(-3, 3), rnd(H - 20, H - 6));
        g.stroke();
      }
      g.restore();
    } else {
      outline(8);
      g.fillStyle = 'rgba(96,70,44,0.75)';
      g.fill();
      // torn grass lying along the way the club went, the soil between
      for (let i = 0; i < 160; i++) {
        g.strokeStyle = pick(['rgba(104,150,62,0.85)', 'rgba(78,118,46,0.85)', 'rgba(140,168,90,0.7)']);
        g.lineWidth = rnd(1, 2);
        const x = rnd(14, W - 14), y = rnd(10, H - 10);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + rnd(-2, 2), y + rnd(4, 14)); // (lying forward: the canvas runs back to front, top to bottom)
        g.stroke();
      }
      for (let i = 0; i < 120; i++) {
        g.fillStyle = pick(['rgba(70,50,30,0.7)', 'rgba(120,92,60,0.6)']);
        g.fillRect(rnd(14, W - 14), rnd(10, H - 10), rnd(1, 2.5), rnd(1, 2.5));
      }
    }
    // the turf torn up round the edge: blades hanging in over the cut
    for (let i = 0; i < 140; i++) {
      const a = Math.random() * Math.PI * 2;
      const cx = Math.cos(a), cy = Math.sin(a);
      const k = Math.pow(Math.abs(cx) ** 3 + Math.abs(cy) ** 3, -1 / 3);
      const x = W / 2 + cx * k * (W / 2 - 6) * rnd(0.95, 1.05);
      const y = H / 2 + cy * k * (H / 2 - 4) * rnd(0.95, 1.05);
      g.strokeStyle = pick(['rgba(92,140,56,0.95)', 'rgba(66,104,40,0.95)', 'rgba(124,160,78,0.9)', 'rgba(150,140,90,0.8)']);
      g.lineWidth = rnd(1, 2.2);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - cx * rnd(3, 9) + rnd(-2, 2), y - cy * rnd(3, 9) + rnd(-2, 2));
      g.stroke();
    }
  } else {
    // a crater in the sand: a shaded hollow with a lighter, thrown-up rim
    const rim = g.createRadialGradient(64, 64, 20, 64, 64, 63);
    rim.addColorStop(0, 'rgba(150,125,80,0.55)');
    rim.addColorStop(0.55, 'rgba(170,145,98,0.45)');
    rim.addColorStop(0.8, 'rgba(250,236,196,0.55)');
    rim.addColorStop(1, 'rgba(250,236,196,0)');
    g.fillStyle = rim;
    blob(64, 64, 62, 62, 30, 0.08);
    g.fill();
    for (let i = 0; i < 260; i++) {
      g.fillStyle = pick(['rgba(255,246,215,0.5)', 'rgba(120,98,60,0.35)']);
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 60;
      g.fillRect(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 1.5, 1.5);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Across the line a ball leaves in sand: sand pushed up, the near side of the groove in shadow, its floor, the far side lit, sand pushed up. */
function grooveTexture() {
  const c = document.createElement('canvas');
  [c.width, c.height] = [64, 64];
  const g = c.getContext('2d');
  const l = g.createLinearGradient(0, 0, 64, 0);
  for (const [at, col] of [[0, '250,236,196,0'], [0.14, '255,244,212,0.6'], [0.26, '235,214,168,0.45'], [0.34, '112,88,50,0.72'], [0.5, '140,114,70,0.6'], [0.64, '168,142,94,0.5'], [0.74, '240,222,178,0.5'], [0.86, '255,244,212,0.55'], [1, '250,236,196,0']]) l.addColorStop(at, `rgba(${col})`);
  g.fillStyle = l;
  g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 150; i++) {
    g.fillStyle = pick(['rgba(255,246,215,0.35)', 'rgba(105,84,50,0.3)']);
    g.fillRect(rnd(8, 55), rnd(0, 63), 1.5, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * A piece of turf the club has cut out (unit size: 1 wide, 1 thick, 1 long; scaled per divot): an oval
 * slab with round ends and ragged sides, thick in the middle and thin at its edges, curled up at the ends
 * (as a cut divot does); grass on top, a band of thatch and roots under it, then soil.
 */
function divotGeometry(shape = 0) {
  // shape 0: a long strip, curled up at the ends; 1: a flap, curled over at its front; 2: a ragged clod; 3: thin and twisted
  const geo = new THREE.BoxGeometry(1, 1, 1, 6, 2, 12);
  const at = shape * 5.3;
  const rag = [1, 1.5, 2.6, 1.7][shape];
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const col = [];
  const grass = ['#5f9440', '#6fa24a', '#4f8135', '#7aa955', '#58893a'].map((c) => new THREE.Color(c));
  const thatch = new THREE.Color('#4b4a26');
  const soil = [new THREE.Color('#5c4029'), new THREE.Color('#4a321f'), new THREE.Color('#6b4c31')];
  const wob = (a, b) => Math.sin(a * 7.3 + b * 3.1) * 0.5 + Math.sin(a * 13.7 - b * 5.3) * 0.3;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const top = nrm.getY(i) > 0.5, bottom = nrm.getY(i) < -0.5;
    const zz = Math.min(1, Math.abs(2 * z));
    const w = Math.pow(Math.max(0.02, 1 - zz ** 3), 1 / 3); // round ends
    const z0 = z;
    x *= w * (1 + 0.12 * rag * wob(z + at, 1.7 + at));
    z *= 1 + 0.05 * rag * wob(x + at, 4.1);
    // thick in the middle, thin at the edges; the top a little uneven (tufts)
    const xx = Math.min(1, Math.abs(2 * x));
    const thick = 0.45 + 0.55 * (1 - xx * xx) * (1 - zz ** 4);
    y = y * thick + (top ? 0.08 * wob(x * 3, z * 3) : 0);
    // curled: at both ends, over at the front, hardly at all, or twisted along its length
    const bend = shape === 1 ? 2.6 * Math.max(0, 2 * z0 - 0.1) ** 2 : shape === 2 ? 0.25 * (2 * z) ** 2 : shape === 3 ? 0.9 * (2 * z) ** 2 + 2.4 * x * z0 * 2 : 1.4 * (2 * z) ** 2;
    y += bend;
    pos.setXYZ(i, x, y, z);
    let c;
    if (top) c = grass[Math.floor(Math.random() * grass.length)].clone().multiplyScalar(0.85 + Math.random() * 0.3);
    else if (bottom) c = soil[Math.floor(Math.random() * soil.length)].clone().multiplyScalar(0.8 + Math.random() * 0.3);
    else c = pos.getY(i) - bend > 0.15 ? thatch.clone() : soil[i % 3].clone(); // the side: thatch, then soil
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

export class Effects {
  constructor(scene) {
    this.sandy();
    // particles
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAXP * 3);
    this.tint = new Float32Array(MAXP * 3);
    this.size = new Float32Array(MAXP);
    this.alpha = new Float32Array(MAXP);
    this.soft = new Float32Array(MAXP);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('tint', new THREE.BufferAttribute(this.tint, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('soft', new THREE.BufferAttribute(this.soft, 1).setUsage(THREE.DynamicDrawUsage));
    this.pmat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 } },
      vertexShader: P_VERT,
      fragmentShader: P_FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(geo, this.pmat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.points.visible = false;
    scene.add(this.points);
    this.vel = new Float32Array(MAXP * 3);
    this.age = new Float32Array(MAXP);
    this.life = new Float32Array(MAXP); // 0 = free
    this.s0 = new Float32Array(MAXP);
    this.s1 = new Float32Array(MAXP);
    this.a0 = new Float32Array(MAXP);
    this.drag = new Float32Array(MAXP);
    this.grav = new Float32Array(MAXP);
    this.floor = new Float32Array(MAXP);
    this.onFloor = new Uint8Array(MAXP); // 0 ignore, 1 settle and fade, 2 vanish (water)
    this.puff = new Uint8Array(MAXP); // fades in, then out (dust, mist)
    this.next = 0;
    this.live = 0;

    // tumbling turf: a divot as it comes out of the ground
    const turf = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.chunks = [0, 1, 2, 3].map((k) => {
      const m = new THREE.InstancedMesh(divotGeometry(k), turf, MAXC);
      m.frustumCulled = false;
      m.castShadow = true;
      m.count = 0;
      m.visible = false;
      scene.add(m);
      return m;
    });
    this.cs = Array.from({ length: MAXC }, () => ({
      on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(),
      s: new THREE.Vector3(), age: 0, life: 0, floor: 0, rest: false,
    }));

    // ripple rings
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.86, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAXR; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false;
      m.renderOrder = 2;
      scene.add(m);
      this.rings.push({ m, age: 0, life: 0, r0: 0, r1: 1, a0: 0.5, sx: 1 });
    }

    // marks on the ground
    this.markTex = { scar: markTexture('scar'), scrape: markTexture('scrape'), crater: markTexture('crater'), groove: grooveTexture() };
    this.marks = [];
    this.group = null;
    this.hAt = () => 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
  }

  /** Everything that flies about (as against marks left on the ground, and turf that's come to rest there). */
  get moving() {
    return [this.points, ...(this.cs.some((c) => c.on && !c.rest) ? this.chunks.filter((m) => m.visible) : []), ...this.rings.map((r) => r.m)];
  }

  /** A new hole: clear everything (its marks live in the hole's group, which the view empties). */
  setGround(group, hAt) {
    this.group = group;
    this.hAt = hAt;
    this.marks = [];
    this.life.fill(0);
    this.alpha.fill(0);
    this.live = 0;
    for (const c of this.cs) c.on = false;
    for (const r of this.rings) r.m.visible = false;
  }

  // ── building blocks ──

  /** Add one particle. o: { p, v, life, size, size1, alpha, soft, tint, drag, grav, floor, onFloor, puff } */
  emit(o) {
    const i = this.next;
    this.next = (this.next + 1) % MAXP;
    const i3 = i * 3;
    this.pos[i3] = o.p.x;
    this.pos[i3 + 1] = o.p.y;
    this.pos[i3 + 2] = o.p.z;
    this.vel[i3] = o.v.x;
    this.vel[i3 + 1] = o.v.y;
    this.vel[i3 + 2] = o.v.z;
    const c = o.tint;
    const k = 1 + rnd(-0.08, 0.08);
    this.tint[i3] = c.r * k;
    this.tint[i3 + 1] = c.g * k;
    this.tint[i3 + 2] = c.b * k;
    this.age[i] = -(o.delay || 0);
    this.life[i] = o.life;
    this.s0[i] = o.size;
    this.s1[i] = o.size1 ?? o.size;
    this.a0[i] = o.alpha ?? 1;
    this.soft[i] = o.soft ?? 0;
    this.drag[i] = o.drag ?? 0.3;
    this.grav[i] = o.grav ?? 1;
    this.floor[i] = o.floor ?? -1e9;
    this.onFloor[i] = o.onFloor ?? 0;
    this.puff[i] = o.puff ? 1 : 0;
    this.size[i] = 0;
    this.alpha[i] = 0;
    this.points.visible = true;
  }

  /** A spray of n particles: dirFn() returns a velocity for each. */
  spray(n, base, dirFn, o) {
    for (let i = 0; i < n; i++) {
      const p = base.clone();
      if (o.jitter) p.add(new THREE.Vector3(rnd(-o.jitter, o.jitter), rnd(0, o.jitter * 0.5), rnd(-o.jitter, o.jitter)));
      this.emit({
        ...o,
        p,
        v: dirFn(),
        life: rnd(o.life[0], o.life[1]),
        size: rnd(o.size[0], o.size[1]),
        size1: o.grow ? rnd(o.grow[0], o.grow[1]) : undefined,
        alpha: o.alpha ? rnd(o.alpha[0], o.alpha[1]) : 1,
        tint: pick(o.tints),
        delay: o.delay ? rnd(o.delay[0], o.delay[1]) : 0,
      });
    }
  }

  /** A piece of turf flung out of the ground. */
  chunk(p, v, yaw, s, spin, shape = 0) {
    const c = this.cs.find((x) => !x.on) || this.cs.reduce((a, b) => (b.age > a.age ? b : a));
    c.shape = shape;
    c.on = true;
    c.p.copy(p);
    c.v.copy(v);
    c.q.setFromAxisAngle(UP, yaw);
    c.w.set(spin, rnd(-2, 2), rnd(-3, 3)).applyQuaternion(c.q);
    c.s.copy(s);
    c.age = 0;
    c.life = rnd(5, 7);
    c.floor = p.y;
    c.rest = false;
  }


  ring(p, r1, life, a0 = 0.5, delay = 0, r0 = 0.06) {
    const r = this.rings.find((x) => !x.m.visible) || this.rings[0];
    r.m.position.set(p.x, p.y + 0.004, p.z);
    r.age = -delay;
    r.life = life;
    r.r0 = r0;
    r.r1 = r1;
    r.a0 = a0;
    r.m.visible = true;
    r.m.scale.setScalar(r0);
    r.m.material.opacity = 0;
  }

  /** A mark on the ground (divot scar, sand crater), lying flat along the direction of the shot. */
  mark(kind, p, yaw, len, wid, opacity = 1) {
    if (!this.group || this.noMarks) return; // a replay doesn't dig the ground up twice
    const mat = new THREE.MeshLambertMaterial({
      map: this.markTex[kind], transparent: true, opacity, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
    m.position.set(p.x, this.hAt(p.x, p.z) + 0.012, p.z);
    m.rotation.y = yaw + rnd(-0.08, 0.08);
    m.scale.set(wid, 1, len);
    m.renderOrder = 1;
    this.group.add(m);
    this.marks.push(m);
    if (this.marks.length > MAXD) {
      const old = this.marks.shift();
      old.removeFromParent();
      old.geometry.dispose();
      old.material.dispose();
    }
  }

  /**
   * The line a ball leaves as it rolls through sand: a shallow groove with the sand pushed up either side of it, drawn as far as it's
   * got. sim: the whole shot; t: how far into it we are; inSand(x, y): is that in a bunker? high(x, y): the ground there.
   */
  rolled(sim, t, inSand, high) {
    let T = this.trail;
    if (T?.sim !== sim) T = this.trail = { sim, i: 0, n: 0, quads: 0, at: null, going: false, mesh: null };
    const s = sim;
    let added = false;
    for (; T.i < s.t.length && s.t[T.i] <= t; T.i++) {
      const [x, y] = [s.x[T.i], s.y[T.i]];
      if (T.at && T.going && Math.hypot(x - T.at[0], y - T.at[1]) < 0.05 && T.i < s.t.length - 1) continue;
      const on = s.z[T.i] < 0.012 && T.n < GROOVE && inSand(x, y);
      if (on && T.at && Math.hypot(x - T.at[0], y - T.at[1]) > 1e-4) {
        // (a point at a time, each with its two sides; the first of a run has nothing behind it to join to)
        T.mesh ||= this.groove();
        const g = T.mesh.geometry;
        const [dx, dz] = [x - T.at[0], y - T.at[1]];
        const k = 0.058 / Math.hypot(dx, dz);
        // (where it turns back the way it came there's an end to one line and the start of another)
        if (T.going && T.dir && dx * T.dir[0] + dz * T.dir[1] < 0) T.going = null;
        T.dir = [dx, dz];
        const { position: P, uv, color } = g.attributes;
        for (const q of [-1, 1]) {
          const [px, pz] = [x - dz * k * q, y + dx * k * q];
          const j = T.n * 2 + (q > 0 ? 1 : 0);
          P.setXYZ(j, px, high(px, pz) + 0.011, pz);
          uv.setXY(j, q > 0 ? 1 : 0, T.n * 0.35);
          color.setXYZW(j, 1, 1, 1, T.going === false ? 0 : 1);
        }
        if (T.going) {
          const a = T.n * 2;
          g.index.array.set([a - 2, a - 1, a, a, a - 1, a + 1], T.quads * 6);
          T.quads++;
        }
        T.n++;
        T.going = added = true;
      } else if (!on) T.going = false;
      T.at = [x, y];
    }
    if (!added) return;
    const g = T.mesh.geometry;
    for (const a of [g.attributes.position, g.attributes.uv, g.attributes.color, g.index]) a.needsUpdate = true;
    g.setDrawRange(0, T.quads * 6);
  }

  /** One of everything that's made as it's needed, to be got ready beforehand (and kept: what it's drawn with goes when the last of it does). */
  samples() {
    const all = new THREE.Group();
    const kept = [this.group, this.marks];
    this.group = all;
    this.marks = [];
    const p = new THREE.Vector3();
    for (const k of Object.keys(this.markTex)) if (k !== 'groove') this.mark(k, p, 0, 1, 1, 0.9);
    this.groove();
    [this.group, this.marks] = kept;
    return all;
  }

  /** A bit of turf too small to see, put in the picture for a moment: how its shadow's drawn can't be got ready any other way. */
  async firstShadow(scene) {
    const m = new THREE.InstancedMesh(this.chunks[0].geometry, this.chunks[0].material, 1);
    m.setMatrixAt(0, new THREE.Matrix4().makeScale(1e-6, 1e-6, 1e-6));
    m.castShadow = true;
    m.frustumCulled = false;
    scene.add(m);
    await new Promise((ok) => setTimeout(ok, 700));
    scene.remove(m);
    m.dispose();
  }

  groove() {
    const g = new THREE.BufferGeometry();
    for (const [name, n] of [['position', 3], ['uv', 2], ['color', 4]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(GROOVE * 2 * n), n));
    const up = new Float32Array(GROOVE * 6);
    for (let i = 1; i < up.length; i += 3) up[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(GROOVE * 6), 1));
    const mat = new THREE.MeshLambertMaterial({ map: this.markTex.groove, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.renderOrder = 1;
    this.group.add(m);
    this.marks.push(m);
    return m;
  }

  // ── the effects ──

  /**
   * A divot: the club takes turf after the ball. kind: 'scrape' (a long/mid iron's shallow one),
   * 'strip' (a short iron or wedge's long "bacon strip"), 'chunk' (hit fat: a big clod from behind the ball),
   * 'rough' (through long grass: a burst of torn grass and only a little soil).
   * k: how big (a full swing 1; part swings take less turf); fwd: the way the club went (its path).
   */
  divot(kind, at, fwd, k = 1) {
    const C = {
      scrape: { len: 0.15, wid: 0.055, thick: 0.013, high: [0.3, 1.3], far: [1.6, 5], grass: 30, dirt: 10, dust: 0, at: 0.07, scar: 'scrape' },
      strip: { len: 0.2, wid: 0.062, thick: 0.02, high: [0.5, 1.7], far: [2.5, 7], grass: 34, dirt: 20, dust: 2, at: 0.1, scar: 'scar' },
      chunk: { len: 0.24, wid: 0.085, thick: 0.03, high: [0.4, 1.2], far: [1.2, 3], grass: 30, dirt: 50, dust: 8, at: 0.02, scar: 'scar' },
      rough: { len: 0.12, wid: 0.06, thick: 0.012, high: [0.2, 0.9], far: [1.5, 4], grass: 80, dirt: 6, dust: 0, at: 0.05, scar: 'scrape' },
    }[kind];
    const sz = 0.55 + 0.45 * Math.min(1, k);
    const f = fwd.clone().setY(0).normalize();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    const yaw = Math.atan2(f.x, f.z);
    const g = at.clone();
    const start = g.clone().addScaledVector(f, C.at * sz).add(new THREE.Vector3(0, 0.02, 0));
    // how a piece goes: so many yards up, so many out in front. Most come up no higher than your knee or your chest; now and then
    // one sails (a good wedge's or short iron's: ten or fifteen feet up, and well out ahead)
    const sails = kind === 'strip' && k > 0.75 && Math.random() < 0.2;
    const fly = (h, d, side) => {
      const up = Math.sqrt(2 * GRAV * h * 1.12);
      return f.clone().multiplyScalar((d / ((2 * up) / GRAV)) * 1.2).addScaledVector(UP, up).addScaledVector(r, rnd(-side, side));
    };
    const goes = (part = 1, side = 0.5) => {
      const q = Math.random();
      const big = 0.45 + 0.55 * Math.min(1, k);
      return sails && part === 1 ? fly(rnd(2.8, 4.6), rnd(6, 11), 0.7) : fly((C.high[0] + (C.high[1] - C.high[0]) * q * q) * big * part, rnd(C.far[0], C.far[1]) * big * (0.6 + 0.4 * part), side);
    };
    const vel = (fw, up, side) => f.clone().multiplyScalar(rnd(fw[0], fw[1]) * (0.6 + 0.4 * sz)).addScaledVector(UP, rnd(up[0], up[1]) * (0.7 + 0.3 * sz)).addScaledVector(r, rnd(-side, side));
    // the turf: one piece (a fat one tears in two); a chip only brushes the grass
    if (k > 0.3 && kind !== 'rough') {
      const size = (l, w = 1, t = 1) => new THREE.Vector3(C.wid * sz * w * rnd(0.85, 1.15), C.thick * sz * t * rnd(0.8, 1.2), C.len * sz * l * rnd(0.85, 1.2));
      const spin = () => rnd(6, 17) * (Math.random() < 0.7 ? -1 : 1); // (mostly over backwards)
      const how = Math.random();
      if (kind === 'chunk') {
        this.chunk(start, goes(), yaw, size(1, 1, 1.1), spin(), 2);
        this.chunk(start.clone().addScaledVector(r, 0.03), goes(0.8, 0.9), yaw + 0.5, size(0.45, 0.6, 0.8), spin(), 2);
        if (how < 0.5) this.chunk(start.clone().addScaledVector(r, -0.03), goes(0.5, 1), yaw - 0.7, size(0.3, 0.5, 0.8), spin(), 2);
      } else if (how < 0.5 || sails) this.chunk(start, goes(), yaw, size(1), spin(), pick([0, 1, 3])); // the whole strip
      else if (how < 0.78) {
        // it breaks: a long piece and a short one after it
        this.chunk(start, goes(), yaw, size(0.68), spin(), pick([0, 1]));
        this.chunk(start.clone().addScaledVector(f, -0.05), goes(0.6, 0.7), yaw + rnd(-0.4, 0.4), size(0.36, 0.9), spin(), 2);
      } else {
        // dry and crumbling: three or four bits
        const n = 3 + Math.floor(Math.random() * 2);
        for (let i = 0; i < n; i++) this.chunk(start.clone().addScaledVector(f, rnd(-0.05, 0.05)).addScaledVector(r, rnd(-0.02, 0.02)), goes(rnd(0.5, 0.95), 0.9), yaw + rnd(-0.9, 0.9), size(rnd(0.2, 0.42), rnd(0.5, 0.9)), spin(), pick([2, 2, 3]));
      }
    }
    const greens = [new THREE.Color('#5e9440'), new THREE.Color('#79a64b'), new THREE.Color('#4a7a31'), new THREE.Color('#8fb35e')];
    const soils = [new THREE.Color('#5b4128'), new THREE.Color('#74543a'), new THREE.Color('#3f2c1b')];
    this.spray(Math.round(C.grass * sz), start, () => vel([1, 4.5], [1, 3.5], 1.3), {
      life: [0.9, 1.7], size: [0.016, 0.03], tints: greens, drag: 1.8, grav: 0.5, floor: g.y, onFloor: 1, jitter: 0.03,
    });
    this.spray(Math.round(C.dirt * sz), start, () => vel([1.5, 5], [1.5, 4], 1), {
      life: [0.7, 1.3], size: [0.012, 0.028], tints: soils, drag: 0.5, grav: 1, floor: g.y, onFloor: 1, jitter: 0.03,
    });
    if (C.dust)
      this.spray(C.dust, start, () => vel([0.3, 1.2], [0.3, 0.9], 0.5), {
        life: [1, 1.6], size: [0.12, 0.22], grow: [0.4, 0.6], alpha: [0.25, 0.4], soft: 1, puff: true, tints: [new THREE.Color('#8a6d4c')], drag: 2.5, grav: 0.05,
      });
    // the scar it leaves: just after the ball for a clean strike, starting behind it when hit fat
    const scarAt = g.clone().addScaledVector(f, kind === 'chunk' ? 0.03 : C.len * 0.5 * sz);
    this.mark(C.scar, scarAt, yaw, C.len * rnd(1.15, 1.6) * sz, C.wid * rnd(1.3, 1.75) * sz, kind === 'rough' ? 0.75 : 1);
  }

  /** The color of the sand here (colors: from its dark to its light). */
  sandy(colors) {
    const key = colors ? colors.join() : '';
    if (key === this.sandKey) return;
    this.sandKey = key;
    const of = (c, k) => new THREE.Color(c).multiplyScalar(k);
    this.sands = colors ? [of(colors[0], 0.8), of(colors[0], 0.62), of(colors[1], 0.86), of(colors[0], 0.5)] : ['#c4a467', '#b08f55', '#d3b67c', '#9c7e4a'].map((c) => new THREE.Color(c));
    this.sandDust = colors ? [of(colors[1], 0.97), of(colors[0], 0.97)] : [new THREE.Color('#e6d6ab'), new THREE.Color('#d9c799')];
  }

  /**
   * A splash shot: the club goes in behind the ball (entry: how far, in inches) and throws out the sand it's lying on. The ball rides up on
   * the front of it, in the thick of the plume, with a fan of it lower down hanging in the air behind. ball: { mph, up: degrees }.
   */
  splashOut(at, fwd, entry, ball, label) {
    const k = LITE.on ? 0.5 : 1;
    const f = fwd.clone().setY(0).normalize();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    const S = Math.max(5, ball.mph * 0.489); // (yards a second)
    const back = (entry / 36) * 1.2;
    const clean = entry < 0.9;
    const deep = Math.min(1.5, Math.max(0, entry - 2) / 1.6);
    const grit = { tints: this.sands, floor: at.y, onFloor: 1, grav: 1 };
    const way = (el, side, sp) => f.clone().multiplyScalar(Math.cos(el)).addScaledVector(UP, Math.sin(el)).addScaledVector(r, side).normalize().multiplyScalar(sp);
    const D = Math.PI / 180;
    const from = (q) => at.clone().addScaledVector(f, -back * q + 0.03).add(new THREE.Vector3(0, 0.02, 0));
    const near = (spread) => (Math.random() + Math.random() + Math.random() - 1.5) * spread;
    // what the ball rides on: going its way, nearly as fast, and dropping away behind it
    const up = Math.min(68, Math.max(ball.up, 30) + 4) * D;
    const hand = { tints: this.sandDust, grav: 0.8, floor: at.y, onFloor: 2, drag: 1.7, jitter: 0.04 }; // (handfuls of it: each a couple of hundred grains)
    const some = (n, q, v, o) => {
      for (let i = 0; i < n * k; i++) this.spray(1, from(q), v, { ...hand, soft: 2 + Math.random(), ...o });
    };
    if (!clean) {
      some(40 * (1 + 0.3 * deep), 0.4, () => way(up + near(0.3), near(0.32), S * (0.96 - 0.55 * Math.random() ** 1.2)), { life: [0.5, 1], size: [0.2, 0.36], grow: [0.8, 1.3], alpha: [0.7, 1] });
      for (const q of [0.1, 0.8]) this.spray(Math.round(60 * k * (1 + 0.4 * deep)), from(q), () => way(up + near(0.3), near(0.34), S * (0.98 - 0.5 * Math.random() ** 1.4) * (1 - 0.1 * q)), { ...grit, life: [0.9, 1.7], size: [0.008, 0.017], drag: 1.5, jitter: 0.05 });
    }
    some((clean ? 8 : 30) * (1 + 0.5 * deep), 0.5, () => way((clean ? rnd(10, 30) : rnd(26, 84)) * D, near(0.55), S * rnd(0.08, 0.4) + 0.8), { life: [0.5, 1.05], size: [0.2, 0.38], grow: [0.9, 1.5], alpha: [0.55, 0.9] });
    some(10, 0, () => way(rnd(8, 30) * D, near(1.1), rnd(0.8, 2.2)), { life: [0.35, 0.65], size: [0.16, 0.26], grow: [0.5, 0.8], alpha: [0.45, 0.7] });
    // the fan: wider and lower, hanging where he hit it
    this.spray(Math.round((clean ? 40 : 90) * k * (1 + 0.5 * deep)), from(0.5), () => way((clean ? rnd(10, 34) : rnd(24, 82)) * D, near(1), S * rnd(0.12, 0.52) + 1), { ...grit, life: [0.7, 1.5], size: [0.008, 0.017], drag: 1.9, jitter: 0.07 });
    // a skirt of it pushed out along the ground
    this.spray(Math.round(46 * k), from(0), () => way(rnd(6, 26) * D, near(1.5), rnd(1, 3.4)), { ...grit, life: [0.5, 0.9], size: [0.008, 0.016], drag: 1.6, jitter: 0.06 });
    // lumps
    if (!clean) this.spray(Math.round(16 * k), from(0.5), () => way(up + near(0.5), near(0.6), S * rnd(0.3, 0.75)), { ...grit, life: [0.9, 1.5], size: [0.02, 0.036], drag: 0.8, jitter: 0.05 });
    // and the fine stuff, as smoke: some going with the ball, some left hanging
    const smoke = { soft: 1, puff: true, tints: this.sandDust, grav: 0.05, jitter: 0.06 };
    if (!clean) this.spray(Math.round(13 * k), from(0.4), () => way(up + near(0.25), near(0.3), S * rnd(0.3, 0.72)), { ...smoke, life: [0.6, 1.2], size: [0.1, 0.18], grow: [0.45, 0.85], alpha: [0.3, 0.5], drag: 2.4 });
    this.spray(Math.round((clean ? 5 : 15) * k), from(0.5), () => way(rnd(25, 85) * D, near(0.9), rnd(0.8, 2.8)), { ...smoke, life: [1.1, 2.2], size: [0.14, 0.26], grow: [0.6, 1.1], alpha: [0.26, 0.44], drag: 2.3 });
    // the hole it leaves: long and shallow, from where it went in
    this.mark('crater', at.clone().addScaledVector(f, 0.11 - back * 0.5), Math.atan2(f.x, f.z), (clean ? 0.24 : 0.46) + back, clean ? 0.14 : 0.27, 1);
  }

  /**
   * Out of a bunker. kind: 'blast' (a proper splash shot: a fan of sand and a cloud of dust),
   * 'fat' (too much sand: a big eruption straight up), 'picked' (clipped clean: a low skim of sand).
   */
  sand(kind, at, fwd) {
    const C = {
      blast: { n: 150, el: [35, 75], sp: [3, 7.5], side: 0.55, dust: 16, dsize: [0.16, 0.3], grow: [0.7, 1.1], dalpha: [0.35, 0.55], crater: [0.34, 0.26], cAt: 0.04 },
      fat: { n: 210, el: [58, 88], sp: [3.5, 8.5], side: 0.8, dust: 24, dsize: [0.2, 0.36], grow: [0.9, 1.4], dalpha: [0.45, 0.6], crater: [0.44, 0.32], cAt: -0.02 },
      picked: { n: 60, el: [8, 24], sp: [4, 9], side: 0.3, dust: 6, dsize: [0.1, 0.18], grow: [0.35, 0.55], dalpha: [0.22, 0.32], crater: [0.18, 0.1], cAt: 0.06 },
    }[kind];
    const f = fwd.clone().setY(0).normalize();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    const yaw = Math.atan2(f.x, f.z);
    const g = at.clone();
    const base = g.clone().add(new THREE.Vector3(0, 0.02, 0));
    const sands = this.sands;
    this.spray(C.n, base, () => {
      const el = THREE.MathUtils.degToRad(rnd(C.el[0], C.el[1]));
      const d = f.clone().multiplyScalar(Math.cos(el)).addScaledVector(UP, Math.sin(el)).addScaledVector(r, rnd(-C.side, C.side)).normalize();
      return d.multiplyScalar(rnd(C.sp[0], C.sp[1]));
    }, { life: [0.8, 1.7], size: [0.012, 0.026], tints: sands, drag: 0.7, grav: 1, floor: g.y, onFloor: 1, jitter: 0.06 });
    this.spray(C.dust, base, () => f.clone().multiplyScalar(rnd(0.4, 2)).addScaledVector(UP, rnd(0.6, 2)).addScaledVector(r, rnd(-0.9, 0.9)), {
      life: [1.6, 2.6], size: C.dsize, grow: C.grow, alpha: C.dalpha, soft: 1, puff: true, tints: [new THREE.Color('#e6d6ab'), new THREE.Color('#d9c799')], drag: 2.2, grav: 0.04, jitter: 0.08,
    });
    this.mark('crater', g.clone().addScaledVector(f, C.cAt), yaw, C.crater[0], C.crater[1], kind === 'picked' ? 0.7 : 1);
  }

  /** A ball dropping into sand: a small puff where it lands. */
  sandLand(at, speed) {
    const k = Math.min(1.6, Math.max(0.5, speed / 10));
    const sands = this.sands;
    this.spray(Math.round(22 * k), at.clone().add(new THREE.Vector3(0, 0.02, 0)), () => {
      const a = Math.random() * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(rnd(0.5, 1.6) * k).addScaledVector(UP, rnd(1, 2.6) * k);
    }, { life: [0.6, 1.1], size: [0.012, 0.022], tints: sands, drag: 0.8, grav: 1, floor: at.y, onFloor: 1 });
    this.spray(3, at, () => new THREE.Vector3(rnd(-0.3, 0.3), rnd(0.3, 0.7), rnd(-0.3, 0.3)), {
      life: [1, 1.5], size: [0.08, 0.14], grow: [0.3, 0.45], alpha: [0.25, 0.35], soft: 1, puff: true, tints: [new THREE.Color('#e6d6ab')], drag: 2, grav: 0.03,
    });
    this.mark('crater', at, Math.random() * 6, 0.12, 0.12, 0.8);
  }

  /**
   * Into the water. kind: 'plunge' (dropping in steeply: a tall column and a crown),
   * 'skip' (coming in low and fast: a long spray thrown forwards), 'plop' (rolled in: a small splash).
   * at: the point on the water's surface; v: the ball's velocity (yd/s).
   */
  splash(kind, at, v) {
    const h = new THREE.Vector3(v.x, 0, v.z);
    const speed = h.length();
    if (speed > 0.01) h.divideScalar(speed);
    else h.set(1, 0, 0);
    const r = new THREE.Vector3(-h.z, 0, h.x);
    const drops = [new THREE.Color('#f2f8fa'), new THREE.Color('#d9ecf2'), new THREE.Color('#c4dfe8')];
    const mist = [new THREE.Color('#ffffff'), new THREE.Color('#eaf3f6')];
    const water = { tints: drops, drag: 0.35, grav: 1, floor: at.y, onFloor: 2 };
    const radial = (lo, hi, uLo, uHi) => () => {
      const a = Math.random() * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(rnd(lo, hi)).addScaledVector(UP, rnd(uLo, uHi));
    };
    if (kind === 'plunge') {
      this.spray(75, at, radial(0, 1.1, 4, 9.5), { ...water, life: [0.9, 1.7], size: [0.025, 0.055], jitter: 0.05 });
      this.spray(45, at, radial(1.6, 3.6, 1.4, 3.2), { ...water, life: [0.6, 1.1], size: [0.02, 0.04], jitter: 0.08 });
      this.spray(11, at, () => new THREE.Vector3(rnd(-0.4, 0.4), rnd(0.6, 1.8), rnd(-0.4, 0.4)), {
        tints: mist, life: [1.2, 2], size: [0.2, 0.4], grow: [0.8, 1.2], alpha: [0.3, 0.45], soft: 1, puff: true, drag: 2, grav: 0.05, jitter: 0.1,
      });
      this.ring(at, 1.3, 1.3, 0.6);
      this.ring(at, 2.2, 1.9, 0.45, 0.25);
      this.ring(at, 3.1, 2.5, 0.3, 0.55);
    } else if (kind === 'skip') {
      const fwd = () => {
        const el = THREE.MathUtils.degToRad(rnd(10, 42));
        return h.clone().multiplyScalar(Math.cos(el)).addScaledVector(UP, Math.sin(el)).addScaledVector(r, rnd(-0.45, 0.45)).normalize().multiplyScalar(rnd(4, Math.min(12, 3 + speed * 0.35)));
      };
      this.spray(85, at, fwd, { ...water, life: [0.7, 1.4], size: [0.02, 0.045], jitter: 0.05 });
      this.spray(18, at, radial(0.8, 2, 1, 2.5), { ...water, life: [0.5, 0.9], size: [0.018, 0.035] });
      for (let i = 0; i < 8; i++) {
        const p = at.clone().addScaledVector(h, rnd(0, 1.4));
        this.spray(1, p, () => h.clone().multiplyScalar(rnd(0.6, 1.6)).addScaledVector(UP, rnd(0.4, 1)), {
          tints: mist, life: [1, 1.6], size: [0.18, 0.3], grow: [0.6, 0.9], alpha: [0.25, 0.4], soft: 1, puff: true, drag: 2, grav: 0.04,
        });
      }
      this.ring(at, 1.6, 1.5, 0.55);
      this.ring(at.clone().addScaledVector(h, 0.7), 1.2, 1.4, 0.4, 0.15);
      this.ring(at, 2.6, 2.2, 0.3, 0.35);
    } else {
      this.spray(24, at, radial(0.25, 0.9, 1, 2.6), { ...water, life: [0.5, 0.9], size: [0.018, 0.034] });
      this.ring(at, 0.7, 1.6, 0.5);
      this.ring(at, 1.2, 2.2, 0.35, 0.4);
    }
  }

  // ── per frame ──

  update(dt, camera, heightPx) {
    if (dt <= 0) return;
    dt = Math.min(dt, 0.05);
    // particles
    if (this.points.visible) {
      this.pmat.uniforms.uScale.value = (heightPx * camera.projectionMatrix.elements[5]) / 2;
      let live = 0;
      for (let i = 0; i < MAXP; i++) {
        if (this.life[i] <= 0) continue;
        this.age[i] += dt;
        const age = this.age[i];
        if (age < 0) {
          live++;
          continue;
        }
        const k = age / this.life[i];
        if (k >= 1) {
          this.life[i] = 0;
          this.alpha[i] = 0;
          this.size[i] = 0;
          continue;
        }
        live++;
        const i3 = i * 3;
        const dr = Math.max(0, 1 - this.drag[i] * dt);
        this.vel[i3] *= dr;
        this.vel[i3 + 1] = this.vel[i3 + 1] * dr - GRAV * this.grav[i] * dt;
        this.vel[i3 + 2] *= dr;
        this.pos[i3] += this.vel[i3] * dt;
        this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
        this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
        let fade = this.puff[i] ? Math.min(1, k * 6) * (1 - k) * (1 - k) * 1.4 : 1 - k * k * k;
        if (this.pos[i3 + 1] < this.floor[i]) {
          if (this.onFloor[i] === 2) {
            this.life[i] = 0; // back into the water
            this.alpha[i] = 0;
            this.size[i] = 0;
            continue;
          }
          if (this.onFloor[i] === 1) {
            this.pos[i3 + 1] = this.floor[i] + 0.004;
            this.vel[i3] = this.vel[i3 + 1] = this.vel[i3 + 2] = 0;
            this.grav[i] = 0;
            this.life[i] = Math.min(this.life[i], age + 0.6); // settle, then fade away
          }
        }
        this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * k;
        this.alpha[i] = this.a0[i] * Math.min(1, fade);
      }
      this.live = live;
      const g = this.points.geometry.attributes;
      g.position.needsUpdate = g.size.needsUpdate = g.alpha.needsUpdate = g.tint.needsUpdate = g.soft.needsUpdate = true;
      if (!live) this.points.visible = false;
    }
    // turf
    for (const m of this.chunks) m.count = 0;
    for (const c of this.cs) {
      if (!c.on) continue;
      c.age += dt;
      if (c.age > c.life) {
        c.on = false;
        continue;
      }
      if (!c.rest) {
        c.v.y -= GRAV * dt;
        c.v.multiplyScalar(1 - 0.28 * dt); // (light, and the air holds it back)
        c.p.addScaledVector(c.v, dt);
        this._q.setFromAxisAngle(this._v.copy(c.w).normalize(), c.w.length() * dt);
        c.q.premultiply(this._q);
        const floor = this.hAt(c.p.x, c.p.z) + c.s.y * 0.5;
        if (c.p.y < floor) {
          c.p.y = floor;
          c.v.y = -c.v.y * 0.22;
          c.v.x *= 0.45;
          c.v.z *= 0.45;
          c.w.multiplyScalar(0.4);
          if (Math.abs(c.v.y) < 0.6 && c.v.length() < 0.8) {
            c.rest = true; // lies on the grass, mostly grass side up or down, and stays there a while
            const e = new THREE.Euler().setFromQuaternion(c.q, 'YXZ');
            c.q.setFromEuler(new THREE.Euler(Math.round(e.x / Math.PI) * Math.PI, e.y, 0, 'YXZ'));
            c.life = c.age + 120;
          }
        }
      }
      const shrink = Math.min(1, (c.life - c.age) / 0.6);
      this._m.compose(c.p, c.q, this._v.copy(c.s).multiplyScalar(shrink));
      const m = this.chunks[c.shape];
      m.setMatrixAt(m.count++, this._m);
    }
    for (const m of this.chunks) {
      m.visible = m.count > 0;
      if (m.count) m.instanceMatrix.needsUpdate = true;
    }
    // rings
    for (const r of this.rings) {
      if (!r.m.visible) continue;
      r.age += dt;
      if (r.age < 0) continue;
      const k = r.age / r.life;
      if (k >= 1) {
        r.m.visible = false;
        continue;
      }
      const e = 1 - (1 - k) * (1 - k);
      r.m.scale.setScalar(r.r0 + (r.r1 - r.r0) * e);
      r.m.material.opacity = r.a0 * (1 - k) * Math.min(1, r.age * 10);
    }
  }
}
