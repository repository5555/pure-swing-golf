// Flocks of birds, now and then, over the holes by the ocean: gulls wheeling along the shore, a long line of pelicans going by low,
// geese going over in a V. Each flock's one small thing to draw, and there's only ever one of them about. Nothing to do with play.
import * as THREE from 'three';

const MOST = 26;
const GULL = new THREE.Color('#f1f3f4');
const GREY = new THREE.Color('#8d8376');
const DARK = new THREE.Color('#6b655c');

/** One bird, a yard across from the body to each elbow and out to the tips: nose towards +z. aWing: how far out along the wing (- the other side), 0 on the body. */
function shape() {
  const v = [];
  const w = [];
  const ix = [];
  for (const s of [1, -1]) {
    const o = v.length / 3;
    // (root, elbow, wrist, tip: the front edge, then the back)
    for (const [x, z] of [[0.06, 0.15], [0.44, 0.21], [0.78, 0.09], [1.18, -0.24], [0.06, -0.15], [0.42, -0.08], [0.74, -0.13]]) {
      v.push(x * s, 0, z);
      w.push(x * s);
    }
    ix.push(o, o + 1, o + 5, o, o + 5, o + 4, o + 1, o + 2, o + 6, o + 1, o + 6, o + 5, o + 2, o + 3, o + 6);
  }
  const b = v.length / 3;
  for (const [x, y, z] of [[0, 0.01, 0.44], [0.075, 0, 0.16], [-0.075, 0, 0.16], [0, -0.075, 0.1], [0.055, 0, -0.2], [-0.055, 0, -0.2], [0.1, 0, -0.44], [-0.1, 0, -0.44]]) {
    v.push(x, y, z);
    w.push(0);
  }
  ix.push(b, b + 1, b + 3, b, b + 3, b + 2, b, b + 2, b + 1, b + 1, b + 4, b + 3, b + 2, b + 3, b + 5, b + 3, b + 4, b + 5, b + 1, b + 2, b + 4, b + 2, b + 5, b + 4, b + 4, b + 6, b + 7, b + 4, b + 7, b + 5);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(w, 1));
  g.setIndex(ix);
  return g;
}

export class Birds {
  constructor(parent) {
    const g = shape();
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
    this.how = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
    g.setAttribute('aAt', this.at); // where, and which way it's going
    g.setAttribute('aHow', this.how); // its place in the beat, how hard it's flapping, how far it's leaning, how big
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uBeat: { value: 9 }, uCol: { value: new THREE.Color() }, uTip: { value: 1 }, tDepth: { value: null }, uKept: { value: 0 }, uPx: { value: new THREE.Vector2(1, 1) } }]),
      vertexShader: `
        attribute float aWing; attribute vec4 aAt; attribute vec4 aHow;
        uniform float uTime; uniform float uBeat; uniform float uTip;
        varying float vShade; varying float vTip;
        #include <fog_pars_vertex>
        void main() {
          float x = abs(aWing);
          // down from the shoulder, and the outer half following a little after
          float ph = uTime * uBeat + aHow.x;
          float in1 = sin(ph) * 0.75 * aHow.y + 0.16;
          float out1 = in1 + sin(ph - 1.1) * 0.8 * aHow.y - 0.3;
          vec3 p = position;
          float a = min(x, 0.44);
          float b = max(0.0, x - 0.44);
          p.x = sign(aWing) * (a * cos(in1) + b * cos(out1)) + (x < 0.001 ? position.x : 0.0);
          p.y += a * sin(in1) + b * sin(out1);
          p.y -= sin(ph) * 0.07 * aHow.y; // (the body goes up as they go down)
          float n = x < 0.001 ? 0.8 : 0.62 + 0.38 * cos(x < 0.45 ? in1 : out1);
          // leaning into the turn
          float cb = cos(aHow.z), sb = sin(aHow.z);
          p.xy = vec2(p.x * cb - p.y * sb, p.x * sb + p.y * cb);
          float c = cos(aAt.w), s = sin(aAt.w);
          p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) * aHow.w;
          vShade = n;
          vTip = smoothstep(0.86, 1.02, x) * uTip;
          vec4 mvPosition = viewMatrix * vec4(p + aAt.xyz, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform vec3 uCol; uniform sampler2D tDepth; uniform float uKept; uniform vec2 uPx;
        varying float vShade; varying float vTip;
        #include <common>
        #include <fog_pars_fragment>
        void main() {
          // (over the kept picture of the course, what's in front of them has to be looked up: see stage.js)
          if (uKept > 0.5 && texture2D(tDepth, gl_FragCoord.xy * uPx).r < gl_FragCoord.z) discard;
          // (from underneath they're in their own shade)
          gl_FragColor = vec4(mix(uCol, vec3(0.04), vTip) * vShade * (gl_FrontFacing ? 0.95 : 0.5), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    parent.add(this.mesh);
    this.flock = null;
    this.next = 6 + Math.random() * 14;
  }

  /** Another hole. */
  reset() {
    this.flock = null;
    this.mesh.visible = false;
    this.next = 5 + Math.random() * 16;
  }

  /** A flock sets off across what you're looking at. water: how high the sea is there. */
  send(cam, look, seaward, water) {
    const l = Math.hypot(look.x, look.z) || 1;
    const f = [look.x / l, look.z / l];
    // (is the sea in front of you? Then they can be low over it)
    const facing = f[0] * seaward[0] + f[1] * seaward[1];
    const r = Math.random();
    const kind = facing > 0.15 && r < 0.45 ? 'pelicans' : r < 0.3 ? 'geese' : 'gulls';
    const side = Math.random() < 0.5 ? -1 : 1;
    // across the view, a bit towards you or away, and over towards the sea
    const slant = (Math.random() - 0.5) * 0.5;
    let dx = -f[1] * side + f[0] * slant;
    let dz = f[0] * side + f[1] * slant;
    const d = Math.hypot(dx, dz);
    dx /= d;
    dz /= d;
    const far = kind === 'pelicans' ? 80 + Math.random() * 45 : kind === 'geese' ? 68 + Math.random() * 40 : 36 + Math.random() * 30;
    const mid = [cam.x + f[0] * far + seaward[0] * 14, cam.z + f[1] * far + seaward[1] * 14];
    const back = far * 0.9 + 25;
    const birds = [];
    const n = kind === 'pelicans' ? 7 + Math.floor(Math.random() * 8) : kind === 'geese' ? 9 + Math.floor(Math.random() * 9) : 6 + Math.floor(Math.random() * 11);
    for (let i = 0; i < n; i++) {
      const q = Math.random();
      if (kind === 'gulls') birds.push({ along: (Math.random() - 0.5) * 20, out: (Math.random() - 0.5) * 15, up: (Math.random() - 0.5) * 7, q, loop: 1.5 + Math.random() * 3.5 });
      else {
        // (each just off the wing of the one in front)
        const k = kind === 'geese' ? Math.ceil(i / 2) : i;
        const s = kind === 'geese' ? (i % 2 ? 1 : -1) * (i === 0 ? 0 : 1) : 1;
        birds.push({ along: -k * (kind === 'geese' ? 1.9 : 2.9) + (Math.random() - 0.5) * 0.5, out: s * k * (kind === 'geese' ? 1.7 : 0.55) + (Math.random() - 0.5) * 0.4, up: (Math.random() - 0.5) * 0.5, q, loop: 0, k });
      }
    }
    const y = kind === 'pelicans' ? Math.max(water + 2.5, cam.y + 4 + Math.random() * 3.5) : cam.y + (kind === 'geese' ? 17 + Math.random() * 8 : 7.5 + Math.random() * 6);
    const speed = kind === 'gulls' ? 8 + Math.random() * 3 : 13 + Math.random() * 2;
    this.flock = { kind, x: mid[0] - dx * back, z: mid[1] - dz * back, y, dx, dz, speed, life: (back * 2 + 50) / speed, birds, turn: kind === 'gulls' ? (Math.random() - 0.5) * 0.05 : 0 };
    const u = this.mat.uniforms;
    u.uCol.value.copy(kind === 'gulls' ? GULL : kind === 'geese' ? GREY : DARK);
    u.uTip.value = kind === 'pelicans' ? 0.5 : 1;
    u.uBeat.value = kind === 'gulls' ? 10 : kind === 'geese' ? 12 : 7;
    this.mesh.geometry.instanceCount = n;
  }

  /** cam: the camera's position, look: its direction, seaward: which way the sea is (x, z), or null if there's none near. */
  update(dt, t, cam, look, seaward, water = 0) {
    const f = this.flock;
    this.mesh.visible = !!f && !!seaward;
    if (!seaward) return;
    if (!f) {
      if ((this.next -= dt) <= 0) {
        this.next = 22 + Math.random() * 34;
        this.send(cam, look, seaward, water);
      }
      return;
    }
    f.life -= dt;
    if (f.life <= 0) {
      this.flock = null;
      this.mesh.visible = false;
      return;
    }
    this.mat.uniforms.uTime.value = t % 1000;
    const a = f.turn * dt;
    [f.dx, f.dz] = [f.dx * Math.cos(a) - f.dz * Math.sin(a), f.dx * Math.sin(a) + f.dz * Math.cos(a)];
    f.x += f.dx * f.speed * dt;
    f.z += f.dz * f.speed * dt;
    const yaw = Math.atan2(f.dx, f.dz);
    f.birds.forEach((b, i) => {
      // (gulls wander about in among each other; the rest keep their places, rising and falling one after another)
      const w = b.q * 50;
      const wx = b.loop * Math.sin(t * 0.55 + w);
      const wz = b.loop * Math.cos(t * 0.42 + w * 1.7);
      const along = b.along + wx;
      const out = b.out + wz;
      const up = b.up + (b.loop ? Math.sin(t * 0.7 + w) * 1.6 : Math.sin(t * 1.1 - b.k * 0.55) * (f.kind === 'pelicans' ? 0.5 : 0.35));
      const drift = b.loop ? Math.atan2(-b.loop * 0.42 * Math.sin(t * 0.42 + w * 1.7), f.speed + b.loop * 0.55 * Math.cos(t * 0.55 + w)) : 0;
      this.at.setXYZW(i, f.x + f.dx * along - f.dz * out, f.y + up, f.z + f.dz * along + f.dx * out, yaw - drift);
      // a few beats, then a glide (pelicans all down the line in turn; geese never stop)
      const beat = f.kind === 'geese' ? 0.75 : f.kind === 'pelicans' ? Math.min(1, Math.max(0, Math.sin(t * 0.9 - b.k * 0.45) * 2.2 + 0.2)) * 0.7 : Math.min(1, Math.max(0.05, Math.sin(t * 0.8 + w * 3) * 1.8 + 0.5)) * 0.85;
      this.how.setXYZW(i, f.kind === 'pelicans' ? -b.k * 0.5 : w, beat, b.loop ? 0.45 * Math.sin(t * 0.42 + w * 1.7 + 0.8) : 0, (f.kind === 'pelicans' ? 1.6 : 1.15) * (0.94 + 0.12 * b.q));
    });
    this.at.needsUpdate = this.how.needsUpdate = true;
  }
}
