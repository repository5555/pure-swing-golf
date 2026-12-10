// The 3D shot view: a camera behind the golfer looking down the shot,
// built from the same hole data as the overhead map. Units are yards:
// overhead (x, y) → 3D (x, z), and height is 3D y.
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Golfer } from './golfer.js';
import { paintGround } from './render.js';
import { mulberry32 } from './util.js';
import { dimpleBumpCanvas } from './ballart.js';

const UP = new THREE.Vector3(0, 1, 0);
const BALL_R = 0.0234; // a real ball: 1.68 in
export const CUP_R = 0.075; // a touch bigger than a real 4¼ in cup, to match the forgiving capture on a phone
export const CUP_DEPTH = 0.11; // 4 in

// Lets the cup show through the ground: the opening marks the stencil buffer wherever it can be
// seen, and the cup's inside (and a ball lying in it) are drawn only there, on top of the grass.
const holePunchMat = new THREE.MeshBasicMaterial({
  colorWrite: false,
  depthWrite: false,
  // The ground patch around the ball is pulled towards the camera; pull the opening further so it still wins.
  polygonOffset: true,
  polygonOffsetFactor: -8,
  polygonOffsetUnits: -8,
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.AlwaysStencilFunc,
  stencilZPass: THREE.ReplaceStencilOp,
});
const inCup = {
  depthTest: false,
  depthWrite: false,
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.EqualStencilFunc,
  stencilFail: THREE.KeepStencilOp,
  stencilZFail: THREE.KeepStencilOp,
  stencilZPass: THREE.KeepStencilOp,
};

// Chevrons drifting downhill across the green, so you can read the slope in 3D.
const slopeMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  // The ground patch around the ball is pulled towards the camera with a polygon offset; pull these further.
  polygonOffset: true,
  polygonOffsetFactor: -6,
  polygonOffsetUnits: -6,
  uniforms: {
    uMask: { value: null },
    uBox: { value: new THREE.Vector4() },
    uDir: { value: new THREE.Vector2(1, 0) },
    uCup: { value: new THREE.Vector2() },
    uTime: { value: 0 },
    uAlpha: { value: 0 },
  },
  vertexShader: `
    varying vec2 vW;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `
    uniform sampler2D uMask;
    uniform vec4 uBox;
    uniform vec2 uDir;
    uniform vec2 uCup;
    uniform float uTime;
    uniform float uAlpha;
    varying vec2 vW;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      float m = texture2D(uMask, (vW - uBox.xy) / uBox.zw).r;
      if (m < 0.01) discard;
      vec2 perpD = vec2(-uDir.y, uDir.x);
      float sp = 1.8; // yards between arrows
      float along = dot(vW, uDir);
      float across = dot(vW, perpD);
      vec2 cell = floor(vec2(along, across) / sp);
      float h = hash(cell);
      // each arrow glides ~0.8 yd downhill, fading in and out, on its own clock
      float life = fract(uTime + h);
      vec2 c = (cell + 0.5) * sp + vec2((life - 0.5) * 0.8, (hash(cell + 7.0) - 0.5) * 0.6);
      vec2 q = vec2(along, across) - c; // x = downhill
      // arrowhead: two strokes meeting at the tip
      float arm = 0.22;
      vec2 a1 = vec2(-0.7071, 0.7071) * arm;
      vec2 a2 = vec2(-0.7071, -0.7071) * arm;
      float d1 = length(q - a1 * clamp(dot(q, a1) / dot(a1, a1), 0.0, 1.0));
      float d2 = length(q - a2 * clamp(dot(q, a2) / dot(a2, a2), 0.0, 1.0));
      float d = min(d1, d2);
      float lw = max(0.022, fwidth(along) * 0.9);
      float shape = 1.0 - smoothstep(lw, lw * 1.8, d);
      float fadeLife = sin(3.14159 * life);
      float camD = distance(vW, cameraPosition.xz);
      float fadeCam = smoothstep(1.2, 2.6, camD) * (1.0 - smoothstep(16.0, 26.0, camD));
      float cupFade = smoothstep(0.3, 0.7, distance(vW, uCup));
      gl_FragColor = vec4(1.0, 1.0, 1.0, shape * fadeLife * fadeCam * cupFade * m * uAlpha * 0.55);
    }`,
});
const fwd3 = (h) => new THREE.Vector3(Math.sin(h), 0, -Math.cos(h));
const right3 = (h) => new THREE.Vector3(Math.cos(h), 0, Math.sin(h));

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#4f86c6');
  gr.addColorStop(0.45, '#8fb8df');
  gr.addColorStop(0.62, '#d6e4ea');
  gr.addColorStop(1, '#e8eee6');
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class ShotView {
  constructor(canvas) {
    this.canvas = canvas;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = r;

    this.scene = new THREE.Scene();
    this.scene.background = skyTexture();
    this.scene.fog = new THREE.Fog(0xdde7e6, 140, 650);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 2500);

    this.scene.add(new THREE.HemisphereLight(0xdfeaff, 0x3d5a2c, 1.25));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = -3.5;
    sc.right = 3.5;
    sc.top = 3.5;
    sc.bottom = -3.5;
    sc.near = 1;
    sc.far = 80;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.sun = sun;
    this.scene.add(sun, sun.target);

    // Far ground so the world doesn't end at the course edge.
    const far = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshLambertMaterial({ color: 0x2b4a2a }));
    far.rotation.x = -Math.PI / 2;
    far.position.y = -0.05;
    this.scene.add(far);

    this.holeGroup = new THREE.Group();
    this.scene.add(this.holeGroup);

    // Ball + tee
    // Dimpled ball: a bump map of ~360 dimples, slightly glossy cover.
    const bump = new THREE.CanvasTexture(dimpleBumpCanvas());
    bump.anisotropy = 4;
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 48, 32),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, bumpMap: bump, bumpScale: 3 })
    );
    this.ball.castShadow = true;
    this.ball.renderOrder = 5;
    this.scene.add(this.ball);
    this.tee = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.003, 0.03, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    this.scene.add(this.tee);

    // Shot tracer
    this.trailGeo = new LineGeometry();
    this.trailMat = new LineMaterial({ color: 0xffffff, linewidth: 3, transparent: true, opacity: 0.9, worldUnits: false });
    this.trail = new Line2(this.trailGeo, this.trailMat);
    this.trail.visible = false;
    this.trail.frustumCulled = false;
    this.scene.add(this.trail);
    this.trailPts = [];

    this.golfer = new Golfer();
    this.scene.add(this.golfer.root);

    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.mode = 'address';
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.portrait = w / h < 1;
    this.baseFov = this.portrait ? 64 : 46;
    this.camera.fov = this.baseFov;
    this.applyOffset();
    this.trailMat.resolution.set(w, h);
  }

  /** Title screen on/off: the camera drifts round the golfer and the picture shifts clear of the menu. */
  get titleCam() {
    return !!this._title;
  }
  set titleCam(v) {
    if (!!v === !!this._title) return;
    this._title = !!v;
    this.applyOffset();
  }

  applyOffset() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // On narrow screens the swing pad covers the right side: centre the picture in the space left of it.
    const pad = document.getElementById('pad');
    if (this._title) {
      // Portrait: lift the golfer above the title. Wide: push the golfer right of the menu.
      if (h > w) this.camera.setViewOffset(w, h, 0, h * 0.16, w, h);
      else this.camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
    } else if (w < 700 && pad) {
      const visibleCentre = pad.getBoundingClientRect().left / 2;
      this.camera.setViewOffset(w, h, w / 2 - visibleCentre, 0, w, h);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  setHole(hole, ground, noise) {
    this.hole = hole;
    this.noise = noise;
    this.holeGroup.clear();

    // Ground: the painted course image as a texture.
    const tex = new THREE.CanvasTexture(ground.img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(ground.w, ground.h), new THREE.MeshLambertMaterial({ map: tex }));
    gm.rotation.x = -Math.PI / 2;
    gm.position.set(ground.x + ground.w / 2, 0, ground.y + ground.h / 2);
    gm.receiveShadow = true;
    this.holeGroup.add(gm);

    // High-detail patch around the ball (repainted each shot).
    this.patchCanvas = null;
    this.patch = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    );
    this.patch.rotation.x = -Math.PI / 2;
    this.patch.receiveShadow = true;
    this.patch.visible = false;
    this.holeGroup.add(this.patch);

    this.buildTrees(hole);
    this.buildFlag(hole);
    this.buildSlope(hole);
  }

  /** The green's slope as drifting chevrons (only shown when putting). */
  buildSlope(hole) {
    this.slope = null;
    const sl = hole.slope;
    const mag = Math.hypot(sl?.x || 0, sl?.y || 0);
    if (!mag || !hole.green) return;
    const g = hole.green;
    const half = Math.max(g.rx, g.ry) + 3;
    const x0 = g.cx - half;
    const y0 = g.cy - half;
    const size = half * 2;
    const N = 256;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const ctx = c.getContext('2d');
    ctx.scale(N / size, N / size);
    ctx.translate(-x0, -y0);
    ctx.fillStyle = '#fff';
    ctx.fill(hole.greenPath);
    const mask = new THREE.CanvasTexture(c);
    mask.flipY = false;
    const mat = slopeMat.clone();
    mat.uniforms.uMask.value = mask;
    mat.uniforms.uBox.value.set(x0, y0, size, size);
    mat.uniforms.uDir.value.set(sl.x / mag, sl.y / mag);
    mat.uniforms.uCup.value.set(hole.pin.x, hole.pin.y);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(g.cx, 0.006, g.cy);
    mesh.renderOrder = 1;
    this.holeGroup.add(mesh);
    this.slope = { mesh, mat, speed: 0.25 + mag * 1.1, alpha: 0 };
  }

  buildTrees(hole) {
    const n = hole.trees.length;
    // Indexed (shared-vertex) sphere so the crowns shade smoothly instead of faceted.
    const canopyGeo = mergeVertices(new THREE.IcosahedronGeometry(1, 2));
    const rnd = mulberry32(hole.seed * 17 + 3);
    const pos = canopyGeo.attributes.position;
    // Lumpy crown: push each vertex in/out by layered waves so it reads as foliage.
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const k = 1 + 0.09 * Math.sin(x * 5.1 + y * 2.3) + 0.07 * Math.sin(z * 6.7 - x * 3.1) + 0.05 * Math.sin(y * 9.3 + z * 4.2) + (rnd() - 0.5) * 0.04;
      pos.setXYZ(i, x * k, y * k, z * k);
    }
    canopyGeo.computeVertexNormals();
    const trunkGeo = new THREE.CylinderGeometry(0.5, 0.75, 1, 7);
    trunkGeo.translate(0, 0.5, 0);
    const canopy = new THREE.InstancedMesh(canopyGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), n * 2);
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x5a4632 }), n);
    const greens = [0x3f7a35, 0x4f8a3a, 0x356b2e, 0x5b9442, 0x2f5f2c].map((c) => new THREE.Color(c));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    let ci = 0;
    hole.trees.forEach((t, i) => {
      const crown = t.r * 1.05;
      p.set(t.x, 0, t.y);
      s.set(t.r * 0.16, Math.max(1, t.h - crown * 1.4), t.r * 0.16);
      m.compose(p, q.identity(), s);
      trunks.setMatrixAt(i, m);
      // two overlapping blobs per tree for a fuller, less geometric crown
      for (let k = 0; k < 2; k++) {
        const off = k === 0 ? 0 : 0.45;
        p.set(t.x + Math.cos(t.rot) * crown * off, t.h - crown * (0.95 + off * 0.6), t.y + Math.sin(t.rot) * crown * off);
        q.setFromAxisAngle(UP, t.rot + k);
        s.set(crown * (1 - off * 0.3), crown * 1.15 * (1 - off * 0.25), crown * (1 - off * 0.3));
        m.compose(p, q, s);
        canopy.setMatrixAt(ci, m);
        canopy.setColorAt(ci, greens[(t.v + k) % greens.length]);
        ci++;
      }
    });
    canopy.count = ci;
    canopy.instanceMatrix.needsUpdate = true;
    canopy.instanceColor.needsUpdate = true;
    trunks.instanceMatrix.needsUpdate = true;
    this.holeGroup.add(trunks, canopy);
  }

  buildFlag(hole) {
    // Extra flags (range targets) are static; the main one waves.
    for (const t of hole.targets || []) this.buildFlagAt(t.pin, false);
    this.buildFlagAt(hole.pin, true);
  }

  buildFlagAt({ x, y }, waving) {
    const cup = new THREE.Group();
    cup.position.set(x, 0, y);
    const punch = new THREE.Mesh(new THREE.CircleGeometry(CUP_R, 40), holePunchMat);
    punch.rotation.x = -Math.PI / 2;
    punch.position.y = 0.004;
    punch.renderOrder = 2;
    // Inside of the cup: a white liner ring at the top, then dark soil, then the bottom.
    const liner = new THREE.Mesh(
      new THREE.CylinderGeometry(CUP_R, CUP_R, 0.03, 40, 1, true),
      new THREE.MeshLambertMaterial({ color: 0xf4f2ea, side: THREE.BackSide, ...inCup })
    );
    liner.position.y = -0.015;
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(CUP_R, CUP_R * 0.97, CUP_DEPTH - 0.03, 40, 1, true),
      new THREE.MeshLambertMaterial({ color: 0x3a2e22, side: THREE.BackSide, ...inCup })
    );
    wall.position.y = -0.03 - (CUP_DEPTH - 0.03) / 2;
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(CUP_R, 40), new THREE.MeshLambertMaterial({ color: 0x1c1610, ...inCup }));
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = -CUP_DEPTH;
    bottom.renderOrder = 3;
    wall.renderOrder = 3.1;
    liner.renderOrder = 3.2;
    // The top edge of the white liner (what makes a cup pop from a distance) and the darker cut edge of the turf.
    const flat = (r0, r1, color, opacity, y) => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(r0, r1, 48),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = y;
      m.renderOrder = 6;
      return m;
    };
    const rim = flat(CUP_R * 0.9, CUP_R, 0xffffff, 0.95, 0.006);
    const edge = flat(CUP_R, CUP_R + 0.014, 0x2f4a22, 0.55, 0.005);
    cup.add(punch, liner, wall, bottom, rim, edge);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.6 + CUP_DEPTH, 8), new THREE.MeshStandardMaterial({ color: 0xf5f1e6, roughness: 0.4 }));
    pole.position.set(x, 1.3 - CUP_DEPTH / 2, y);
    pole.renderOrder = 4;
    const flagGeo = new THREE.PlaneGeometry(0.6, 0.4, 8, 4);
    flagGeo.translate(0.3, 0, 0);
    const flag = new THREE.Mesh(flagGeo, new THREE.MeshLambertMaterial({ color: 0xf2c14e, side: THREE.DoubleSide }));
    flag.position.set(x, 2.38, y);
    this.holeGroup.add(cup, pole, flag);
    if (waving) {
      this.cup = cup;
      this.flag = flag;
      this.flagBase = flagGeo.attributes.position.array.slice();
    }
  }

  /** Repaint the high-detail ground patch around the ball. */
  paintPatch(bx, by) {
    const size = 34;
    const S = 28;
    const ox = bx - size / 2;
    const oy = by - size / 2;
    const img = paintGround(this.hole, S, ox, oy, size, size, this.noise);
    const tex = new THREE.CanvasTexture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.patch.material.map?.dispose();
    this.patch.material.map = tex;
    this.patch.material.needsUpdate = true;
    this.patch.scale.set(size, size, 1);
    this.patch.position.set(bx, 0.002, by);
    this.patch.visible = true;
  }

  setClub(club) {
    this.club = club;
    this.golfer.setClub(club);
  }

  /** Ball at rest: place golfer, ball and camera for the next shot. */
  placeBall(G) {
    this.mode = 'address';
    this.trail.visible = false;
    this.trailPts = [];
    this.paintPatch(G.ball.x, G.ball.y);
    this.snapCamera = true;
  }

  /**
   * Cut to a camera down by where the ball will land, looking back up the shot so the ball
   * (and its tracer) drops in towards us. Drag to swivel it round; it follows the ball's roll.
   */
  startLanding(G) {
    const s = G.shot;
    const lx = s.landX ?? s.sim.x[s.sim.x.length - 1];
    const ly = s.landY ?? s.sim.y[s.sim.y.length - 1];
    const land = new THREE.Vector3(lx, 0, ly);
    const dir = land.clone().sub(new THREE.Vector3(s.sx, 0, s.sy));
    const carry = dir.length();
    dir.normalize();
    const dist = Math.min(20, Math.max(9, carry * 0.11));
    // Beyond the landing spot and off to one side, looking back up the shot: try angles until
    // the camera isn't inside a tree and can see both the landing spot and the way the ball comes in.
    const trees = this.hole.trees || [];
    const blocked = (ax, ay, bx, by, pad) =>
      trees.some((t) => {
        const dx = bx - ax;
        const dy = by - ay;
        const u = Math.max(0, Math.min(1, ((t.x - ax) * dx + (t.y - ay) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(ax + dx * u - t.x, ay + dy * u - t.y) < t.r * 0.85 + pad;
      });
    let yaw = 0.6;
    for (const y of [0.6, -0.6, 0.95, -0.95, 0.3, -0.3, 1.3, -1.3, 0]) {
      const ax = Math.cos(y) * dir.x - Math.sin(y) * dir.z;
      const az = Math.sin(y) * dir.x + Math.cos(y) * dir.z;
      const cx = lx + ax * dist;
      const cy = ly + az * dist;
      const back = { x: lx - dir.x * 25, y: ly - dir.z * 25 }; // where the ball comes in from
      if (!blocked(cx, cy, cx, cy, 2.5) && !blocked(cx, cy, lx, ly, 0.5) && !blocked(cx, cy, back.x, back.y, 0)) {
        yaw = y;
        break;
      }
    }
    this.orbit = { target: land.clone(), land, dir, yaw, pitch: 0.24, dist };
    this.mode = 'land';
    this.landT = 0;
    this.paintPatch(lx, ly);
    this.snapCamera = true;
  }

  /** Swivel the landing camera (pixels dragged). */
  swivel(dx, dy) {
    if (this.mode !== 'land' || !this.orbit) return;
    this.orbit.yaw -= dx * 0.008;
    this.orbit.pitch = Math.max(0.04, Math.min(1.2, this.orbit.pitch + dy * 0.005));
  }

  startShot() {
    this.mode = 'flight';
    this.flightT = 0;
    this.trailPts = [];
    this.trail.visible = true;
    this.trailMat.opacity = 0.9;
  }

  update(dt, now, G, swing) {
    if (!this.hole) return;
    const b = G.ball;
    const onTee = G.lie === 'tee' && !G.club.putter;
    // Teed up, sitting on the turf, or settled down into the grass.
    const lift = onTee ? 0.03 : G.lie === 'deep' ? -BALL_R * 0.5 : G.lie === 'rough' ? -BALL_R * 0.25 : G.lie === 'bunker' ? -BALL_R * 0.25 : 0;
    const resting = G.state !== 'moving';
    let ballY = resting ? lift + BALL_R : Math.max(BALL_R, b.z + BALL_R);
    if (G.state === 'holed' || G.state === 'done') ballY = BALL_R + (G.cupDrop || 0);
    const sunk = ballY < -BALL_R * 0.2;
    const bm = this.ball.material;
    if (bm.stencilWrite !== sunk) {
      Object.assign(bm, sunk ? inCup : { depthTest: true, depthWrite: true, stencilWrite: false });
      bm.needsUpdate = true;
    }
    this.ball.position.set(b.x, ballY, b.y);
    this.tee.visible = onTee && (this.mode === 'address' || (this.mode === 'flight' && this.flightT < 1.5));
    if (this.mode === 'address') this.tee.position.set(b.x, 0.015, b.y);

    // Golfer stands beside the ball, facing it, side-on to the aim line.
    const aim = this.mode === 'address' ? G.aim : this.shotAim ?? G.aim;
    if (this.mode === 'address') {
      this.shotAim = G.aim;
      this.addressBall = new THREE.Vector3(b.x, 0, b.y);
    }
    const F = fwd3(aim);
    const D = right3(aim); // golfer's facing direction
    const base = this.addressBall;
    const gp = base.clone().addScaledVector(D, -this.golfer.standOff);
    this.golfer.root.position.copy(gp);
    this.golfer.root.rotation.y = Math.atan2(D.x, D.z);
    this.golfer.pose(swing);
    this.golfer.update(dt);

    // Sun + shadow follow the golfer.
    this.sun.target.position.copy(gp);
    this.sun.position.copy(gp).add(new THREE.Vector3(-18, 30, -12));

    // Tracer
    if (this.mode !== 'address') {
      this.flightT += dt;
      const last = this.trailPts[this.trailPts.length - 1];
      if (G.state === 'moving' && (!last || last.distanceTo(this.ball.position) > 0.3)) {
        this.trailPts.push(this.ball.position.clone());
        if (this.trailPts.length > 1) {
          const arr = [];
          for (const v of this.trailPts) arr.push(v.x, v.y, v.z);
          this.trailGeo = new LineGeometry();
          this.trailGeo.setPositions(arr);
          this.trail.geometry.dispose();
          this.trail.geometry = this.trailGeo;
          this.trail.computeLineDistances();
        }
      }
      this.trail.visible = this.trailPts.length > 1;
    }

    // Camera
    const putt = G.club.putter;
    let pos;
    let look;
    // Camera sits on the ball's line (golfer off to the left), like a TV down-the-line shot.
    const tall = this.portrait;
    const camBack = putt ? (tall ? -2.9 : -2.4) : tall ? -5.6 : -4.6;
    // Putts: sit a little to the right of the line (away from the golfer) so his body never hides the hole.
    const camSide = putt ? (tall ? 0.5 : 0.6) : tall ? -0.25 : 0.2;
    const camUp = putt ? (tall ? 2.0 : 1.85) : tall ? 1.7 : 1.55;
    const pin3 = new THREE.Vector3(this.hole.pin.x, 0, this.hole.pin.y);
    if (this.mode === 'land') {
      const o = this.orbit;
      this.landT += dt;
      const ballGround = new THREE.Vector3(b.x, 0, b.y);
      const airborne = G.state === 'moving' && G.shot?.phase === 'flight';
      // Once it's down, drift along with the ball as it bounces and rolls.
      if (!airborne) {
        o.target.lerp(ballGround, Math.min(1, dt * 2.5));
        // and push in close so you can see how it's sitting
        o.dist += (3 - o.dist) * Math.min(1, dt * 0.7);
      }
      const c = Math.cos(o.yaw);
      const sn = Math.sin(o.yaw);
      const away = new THREE.Vector3(o.dir.x * c - o.dir.z * sn, 0, o.dir.x * sn + o.dir.z * c);
      pos = o.target
        .clone()
        .addScaledVector(away, o.dist * Math.cos(o.pitch))
        .addScaledVector(UP, Math.max(0.8, o.dist * Math.sin(o.pitch)));
      // In the air: frame the landing spot with the ball coming in; on the ground: watch the ball.
      look = airborne ? o.target.clone().addScaledVector(UP, 1).lerp(this.ball.position, 0.5) : this.ball.position.clone();
    } else if (this.mode === 'flight' && putt && this.flightT > 0.3) {
      // Ride along behind the putt, low to the green, then settle by the cup.
      const bp = new THREE.Vector3(b.x, 0, b.y);
      if (!this.puttDir) this.puttDir = F.clone();
      if (this.lastBall) {
        const vel = bp.clone().sub(this.lastBall);
        if (vel.lengthSq() > 1e-8) this.puttDir.lerp(vel.normalize(), Math.min(1, dt * 2.5)).normalize();
      }
      this.lastBall = bp.clone();
      const toCup = pin3.distanceTo(bp);
      const near = clamp01(1 - (toCup - 0.6) / 3.5); // 0 far … 1 at the cup
      if (G.state === 'holed' || G.state === 'done') {
        // Look down into the cup.
        pos = pin3.clone().addScaledVector(this.puttDir, -0.75).addScaledVector(UP, 0.55);
        look = pin3.clone().addScaledVector(UP, -0.06);
      } else {
        const back = 2.3 - 1.1 * near;
        const up = 0.65 - 0.35 * near;
        pos = bp.clone().addScaledVector(this.puttDir, -back).addScaledVector(UP, up);
        const ahead = bp.clone().addScaledVector(this.puttDir, 2.2).addScaledVector(UP, 0.05);
        look = ahead.lerp(pin3, near * 0.85);
      }
    } else if (this.mode === 'address') {
      this.puttDir = null;
      this.lastBall = null;
      pos = base.clone().addScaledVector(F, camBack).addScaledVector(D, camSide).addScaledVector(UP, camUp);
      const toPin = Math.hypot(this.hole.pin.x - b.x, this.hole.pin.y - b.y);
      look = putt
        ? base.clone().addScaledVector(F, Math.min(toPin * 0.75, 9)).addScaledVector(UP, -0.2)
        : base.clone().addScaledVector(F, 30).addScaledVector(UP, 0.5);
    } else {
      // Broadcast-style: stay behind the golfer, track the ball up and away.
      pos = base.clone().addScaledVector(F, camBack).addScaledVector(D, camSide).addScaledVector(UP, camUp + (putt ? 0 : 0.15));
      // Track the ball only part-way so the golfer's finish stays in frame.
      const lead = base.clone().addScaledVector(F, putt ? 8 : 30).addScaledVector(UP, 0.5);
      const w = Math.min(1, this.flightT / 0.5) * (putt ? 0.8 : 0.55);
      look = lead.clone().lerp(this.ball.position, w);
    }
    if (this.titleCam && this.mode === 'address') {
      // Title screen: a slow drift round the golfer, from face-on towards down the line.
      this.titleT = (this.titleT || 0) + dt;
      // Low, behind and to the ball side, looking past the golfer down the hole; swings slowly to and fro.
      const a = -1.15 + Math.sin(this.titleT * 0.09) * 0.35;
      const ctr = base.clone().addScaledVector(D, -this.golfer.standOff).addScaledVector(UP, 0.95);
      pos = ctr.clone().addScaledVector(D, Math.cos(a) * 4.6).addScaledVector(F, Math.sin(a) * 4.6).addScaledVector(UP, -0.4);
      look = ctr.clone().addScaledVector(F, 2.5).addScaledVector(UP, -0.05);
    }
    const k = this.snapCamera ? 1 : 1 - Math.exp(-dt * (this.titleCam ? 1.5 : this.mode === 'land' ? 5 : this.mode === 'flight' ? (putt ? 3.2 : 9) : 6));
    this.snapCamera = false;
    this.camPos.lerp(pos, k);
    this.camLook.lerp(look, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    // Zoom in a little as the ball flies away.
    let targetFov = this.mode === 'flight' && !putt ? this.baseFov * Math.max(0.55, 1 - this.flightT * 0.25) : this.baseFov;
    // Landing camera: wide while the ball drops in, then zoom in on it once it's down.
    if (this.mode === 'land') targetFov = G.state === 'moving' && G.shot?.phase === 'flight' ? this.baseFov : this.baseFov * 0.6;
    if (this.snapCamera === false && this.mode === 'land' && this.landT < 0.05) this.camera.fov = targetFov;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 3);
    this.camera.updateProjectionMatrix();

    // Keep the ball at least ~3 px on screen so it can be followed.
    const dcam = this.camera.position.distanceTo(this.ball.position);
    const pxPerUnit = this.renderer.domElement.clientHeight / (2 * dcam * Math.tan((this.camera.fov * Math.PI) / 360));
    this.ball.scale.setScalar(Math.max(1, (this.mode === 'land' ? 4 : 3) / (2 * BALL_R * pxPerUnit)));

    if (this.cup) {
      const dc = this.camera.position.distanceTo(this.cup.position);
      const ppu = this.renderer.domElement.clientHeight / (2 * dc * Math.tan((this.camera.fov * Math.PI) / 360));
      // From a low camera a far cup is a sliver: size it by how tall it looks, so it's always a clear target
      // (up to 3×; it shrinks back to its true size as the camera closes in on it).
      const sinE = Math.max(0.05, (this.camera.position.y - this.cup.position.y) / dc);
      const sc = Math.min(3, Math.max(1, 2.6 / (CUP_R * ppu * sinE), 5 / (CUP_R * ppu)));
      this.cup.scale.set(sc, 1, sc);
    }

    // Slope arrows: shown while lining up and rolling a putt.
    if (this.slope) {
      const want = G.club.putter && (G.state === 'aim' || G.state === 'moving') ? 1 : 0;
      const sl = this.slope;
      sl.alpha += (want - sl.alpha) * Math.min(1, dt * 4);
      sl.mesh.visible = sl.alpha > 0.01;
      sl.mat.uniforms.uAlpha.value = sl.alpha;
      sl.mat.uniforms.uTime.value = (now / 1000) * sl.speed;
    }

    // Flag ripples in the wind.
    if (this.flag) {
      const a = this.flag.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) {
        const x0 = this.flagBase[i * 3];
        a.setZ(i, Math.sin(now / 180 - x0 * 9) * 0.04 * x0 * 2);
      }
      a.needsUpdate = true;
      this.flag.rotation.y = -G.wind.angle + Math.PI / 2;
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
