// Studio renders of real-looking club heads (driver, fairway wood, irons, wedges, putter),
// built in 3D and lit like a product shot, then drawn into ordinary 2D canvases for the HUD and
// the shot report. Views: 'face' (straight at the face), 'toe' (side-on, shows loft), 'top' (from above).
//
// Head space (metres): x heel(−) → toe(+), y up (sole on y = 0), z towards the target (face on z = 0).
// Heads are built with an upright face; loft leans it back about the leading edge: heights shrink by
// cos(loft) and slide back by sin(loft), so the face keeps its length and the sole stays on the
// ground. The shaft is kept out of the lean.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { dimpleBumpCanvas } from './ballart.js';

export const BALL_R = 0.02135;
let R = null; // renderer, scene, camera — made on first use

function setup() {
  if (R) return R;
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;
  const key = new THREE.DirectionalLight(0xfff4e6, 1.8);
  key.position.set(0.5, 1, 0.9);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd8ff, 1.1);
  rim.position.set(-0.9, 0.6, -0.7);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, 0.35);
  fill.position.set(0, -0.3, 1);
  scene.add(fill);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.001, 10);
  R = { renderer, scene, camera, heads: new Map(), ball: null };
  return R;
}

// ── Materials ──
function canvasTex(draw, w = 512, h = 256) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Milled face with grooves (irons), score lines (woods) or a fine-milled insert (putter). */
function faceTexture(kind) {
  return canvasTex((ctx, w, h) => {
    const base = { wood: '#3a3f45', wedge: '#aab0b5', iron: '#c3c9ce', putter: '#9aa1a6' }[kind];
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // fine milling: concentric arcs from below the face
    ctx.lineWidth = 1;
    for (let r = 4; r < w * 1.4; r += 2.5) {
      ctx.strokeStyle = `rgba(255,255,255,${kind === 'wood' ? 0.05 : 0.08 + 0.04 * Math.sin(r * 0.21)})`;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 2.1, r, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }
    if (kind === 'wood') {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      for (let i = 0; i < 6; i++) ctx.fillRect(w * 0.32, h * (0.24 + i * 0.095), w * 0.36, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(w * 0.497, h * 0.1, 3, h * 0.1); // centre mark
    } else if (kind === 'putter') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let i = 0; i < 26; i++) ctx.fillRect(0, i * (h / 26), w, 2);
    } else {
      const n = kind === 'wedge' ? 15 : 13;
      for (let i = 0; i < n; i++) {
        const y = h * (0.1 + i * 0.058);
        ctx.fillStyle = 'rgba(15,18,22,0.6)';
        ctx.fillRect(w * 0.15, y, w * 0.68, kind === 'wedge' ? 5 : 4);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(w * 0.15, y + (kind === 'wedge' ? 5 : 4), w * 0.68, 1);
      }
    }
  });
}
/** Carbon fibre twill for the woods' crowns: dark, the weave showing where the light catches it. */
let CARBON = null;
function carbonTex() {
  if (CARBON) return CARBON;
  CARBON = canvasTex((ctx, w, h) => {
    ctx.fillStyle = '#0c0e11';
    ctx.fillRect(0, 0, w, h);
    const n = 16;
    const cw = w / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const on = (i + j) % 4 < 2; // 2×2 twill
        const gr = on ? ctx.createLinearGradient(i * cw, 0, (i + 1) * cw, 0) : ctx.createLinearGradient(0, j * cw, 0, (j + 1) * cw);
        gr.addColorStop(0, 'rgba(255,255,255,0.02)');
        gr.addColorStop(0.5, 'rgba(255,255,255,0.11)');
        gr.addColorStop(1, 'rgba(255,255,255,0.02)');
        ctx.fillStyle = gr;
        ctx.fillRect(i * cw + 0.5, j * cw + 0.5, cw - 1, cw - 1);
      }
  }, 256, 256);
  CARBON.wrapS = CARBON.wrapT = THREE.RepeatWrapping;
  CARBON.repeat.set(10, 4);
  return CARBON;
}
const MAT = {
  chrome: () => new THREE.MeshPhysicalMaterial({ color: 0xdfe4e8, metalness: 1, roughness: 0.12 }),
  satin: () => new THREE.MeshPhysicalMaterial({ color: 0xb4b9bd, metalness: 1, roughness: 0.34 }),
  crown: () => new THREE.MeshPhysicalMaterial({ map: carbonTex(), metalness: 0.05, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.6 }),
  badge: () => new THREE.MeshPhysicalMaterial({ color: 0x1d3e70, metalness: 0.6, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }),
  sole: () => new THREE.MeshPhysicalMaterial({ color: 0x8a9299, metalness: 1, roughness: 0.26 }),
  black: () => new THREE.MeshPhysicalMaterial({ color: 0x14171a, metalness: 0.4, roughness: 0.32 }),
  shaft: () => new THREE.MeshPhysicalMaterial({ color: 0xd3d8dc, metalness: 1, roughness: 0.16 }),
  white: () => new THREE.MeshBasicMaterial({ color: 0xf4f1ea, side: THREE.DoubleSide }),
};
function faceMat(kind, minX, minY, sizeX, sizeY) {
  const t = faceTexture(kind);
  t.repeat.set(1 / sizeX, 1 / sizeY);
  t.offset.set(-minX / sizeX, -minY / sizeY);
  return new THREE.MeshPhysicalMaterial({ map: t, metalness: kind === 'wood' ? 0.75 : 1, roughness: kind === 'wood' ? 0.55 : 0.28 });
}

/** Hosel plus a length of shaft, rising from (x, y, z) towards the heel at the club's lie angle. */
function hosel(group, x, y, z, lie, r, mat) {
  const tilt = ((90 - lie) * Math.PI) / 180;
  const dir = new THREE.Vector3(-Math.sin(tilt), Math.cos(tilt), 0);
  const shaft = new THREE.Group();
  shaft.userData.base = new THREE.Vector3(x, y, z);
  const add = (len, rad0, rad1, m, from) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(rad1, rad0, len, 28), m);
    c.position.copy(from).addScaledVector(dir, len / 2);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    shaft.add(c);
  };
  add(0.075, r * 1.2, r, mat, dir.clone().multiplyScalar(-0.02)); // runs down into the head
  add(0.012, r * 1.02, r * 1.02, MAT.black(), dir.clone().multiplyScalar(0.05)); // ferrule
  add(0.6, 0.0055, 0.0064, MAT.shaft(), dir.clone().multiplyScalar(0.06));
  group.add(shaft);
  group.userData.shaft = shaft;
}

// ── Heads ──
function woodHead(driver) {
  const g = new THREE.Group();
  const a = driver ? 0.06 : 0.048; // heel-toe radius
  const c = driver ? 0.056 : 0.042; // front-back radius
  const bTop = driver ? 0.036 : 0.025;
  const bBot = driver ? 0.024 : 0.016;
  const cut = c * 0.5; // the face plane sits this far in front of the centre
  const cy = bBot * 0.9;
  const half = (top) => {
    const geo = new THREE.SphereGeometry(1, 112, 56, 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * a;
      const y = p.getY(i) * (top ? bTop : bBot);
      let z = p.getZ(i) * c - cut;
      if (z > 0) z = 0; // flatten the front into the face
      if (x < 0) z *= 1 - 0.14 * (-x / a); // pear: pull the heel in
      p.setXYZ(i, x, y + cy, z);
    }
    geo.computeVertexNormals();
    return geo;
  };
  g.add(new THREE.Mesh(half(true), MAT.crown()));
  g.add(new THREE.Mesh(half(false), MAT.sole()));
  // the face, where the plane cuts the head
  const k = Math.sqrt(1 - (cut / c) ** 2);
  const fw = a * k * 0.97;
  const ft = bTop * k * 0.95;
  const fb = bBot * k * 0.9;
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, fw, ft, 0, Math.PI, false);
  shape.absellipse(0, 0, fw, fb, Math.PI, Math.PI * 2, false);
  const fg = new THREE.ShapeGeometry(shape, 72);
  fg.translate(0, cy, 0.0004);
  g.add(new THREE.Mesh(fg, faceMat('wood', -fw, cy - fb, fw * 2, ft + fb)));
  // alignment mark on the crown, just behind the face
  const tri = new THREE.Shape();
  tri.moveTo(-0.0035, 0);
  tri.lineTo(0.0035, 0);
  tri.lineTo(0, -0.008);
  tri.closePath();
  const mark = new THREE.Mesh(new THREE.ShapeGeometry(tri), MAT.white());
  const zc = -0.006;
  const yc = cy + bTop * Math.sqrt(Math.max(0, 1 - ((zc + cut) / c) ** 2)) + 0.0004;
  mark.rotation.x = -Math.PI / 2;
  mark.position.set(0, yc, zc);
  g.add(mark);
  hosel(g, -a * 0.82, cy + bTop * 0.5, -0.012, driver ? 57 : 58, 0.0075, MAT.black());
  g.userData.face = { x: 0, y: cy + (ft - fb) * 0.15, hw: fw, hh: (ft + fb) / 2 };
  g.userData.kind = 'wood';
  return g;
}

function ironHead(wedge) {
  const g = new THREE.Group();
  const toeTop = wedge ? 0.054 : 0.048;
  const outline = (s) => {
    s.moveTo(-0.034, 0.003);
    s.quadraticCurveTo(0, -0.002, 0.031, 0.003);
    s.bezierCurveTo(0.044, 0.006, 0.046, toeTop - 0.008, 0.035, toeTop);
    s.lineTo(-0.025, 0.03);
    s.quadraticCurveTo(-0.036, 0.027, -0.036, 0.013);
    s.closePath();
    return s;
  };
  const body = wedge ? MAT.satin() : MAT.chrome();
  const plate = new THREE.ExtrudeGeometry(outline(new THREE.Shape()), { depth: 0.005, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 4, curveSegments: 56 });
  plate.translate(0, 0, -0.0062);
  g.add(new THREE.Mesh(plate, [faceMat(wedge ? 'wedge' : 'iron', -0.04, 0, 0.088, toeTop), body]));
  // cavity back: a perimeter ring, heavier at the sole
  const back = outline(new THREE.Shape());
  const hole = new THREE.Path();
  hole.moveTo(-0.026, 0.016);
  hole.quadraticCurveTo(0, 0.013, 0.028, 0.016);
  hole.bezierCurveTo(0.036, 0.02, 0.037, toeTop - 0.012, 0.03, toeTop - 0.006);
  hole.lineTo(-0.022, 0.026);
  hole.closePath();
  back.holes.push(hole);
  const bg = new THREE.ExtrudeGeometry(back, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0012, bevelSegments: 4, curveSegments: 56 });
  bg.translate(0, 0, -0.0062 - 0.004 - 0.001);
  g.add(new THREE.Mesh(bg, body));
  // badge in the cavity
  const badge = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.01, 0.002, 2, 0.0009), MAT.badge());
  badge.position.set(0.004, 0.021, -0.0085);
  g.add(badge);
  // a wider sole
  // a wide sole and muscle low in the back: from the toe the head reads thin at the top, thick below
  const sd = wedge ? 0.034 : 0.026;
  const sole = new THREE.Mesh(new RoundedBoxGeometry(0.068, 0.011, sd, 4, 0.004), body);
  sole.position.set(0, 0.0058, -sd / 2 + 0.0005);
  g.add(sole);
  const muscle = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.008, sd * 0.6, 4, 0.0035), body);
  muscle.position.set(0.002, 0.012, -sd * 0.3 - 0.004);
  g.add(muscle);
  hosel(g, -0.032, 0.022, -0.009, wedge ? 64 : 62, 0.0066, body);
  g.userData.face = { x: 0.003, y: toeTop * 0.4, hw: 0.034, hh: toeTop * 0.36 };
  g.userData.kind = wedge ? 'wedge' : 'iron';
  return g;
}

function putterHead() {
  const g = new THREE.Group();
  const body = MAT.satin();
  const box = (w, h, d, x, y, z, m = body, r = 0.0025) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), m);
    b.position.set(x, y, z);
    g.add(b);
    return b;
  };
  const cx = 0.005; // the middle of the face, heel to toe
  // a heel-and-toe weighted blade: the face, a low flange behind it, and a block at each end
  box(0.096, 0.021, 0.0075, cx, 0.0115, -0.00375);
  box(0.072, 0.0065, 0.027, cx, 0.0034, -0.019, body, 0.002);
  box(0.015, 0.0195, 0.03, cx - 0.0405, 0.0108, -0.0155);
  box(0.015, 0.0195, 0.03, cx + 0.0405, 0.0108, -0.0155);
  // milled face insert, and a sightline down the flange
  const insert = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.0125), faceMat('putter', -0.033, 0.0055, 0.066, 0.0125));
  insert.position.set(cx, 0.0118, 0.0003);
  g.add(insert);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(0.0016, 0.022), MAT.white());
  line.rotation.x = -Math.PI / 2;
  line.position.set(cx, 0.0068, -0.019);
  g.add(line);
  const dot = new THREE.Mesh(new THREE.PlaneGeometry(0.0016, 0.006), MAT.white());
  dot.rotation.x = -Math.PI / 2;
  dot.position.set(cx, 0.0222, -0.0045);
  g.add(dot);
  // plumber's neck: up from the heel, a jog forward and in, then into the shaft
  const rod = (a, b, r) => {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 20), body);
    c.position.copy(A).add(B).multiplyScalar(0.5);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    g.add(c);
    const k = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), body);
    k.position.copy(B);
    g.add(k);
  };
  rod([-0.034, 0.02, -0.004], [-0.034, 0.031, -0.004], 0.0042);
  rod([-0.034, 0.031, -0.004], [-0.029, 0.034, -0.009], 0.0042);
  hosel(g, -0.029, 0.034, -0.009, 72, 0.0048, body);
  g.userData.face = { x: cx, y: 0.0118, hw: 0.04, hh: 0.009 };
  g.userData.kind = 'putter';
  return g;
}

function headFor(club) {
  const r = setup();
  const kind = club?.putter ? 'PT' : club?.id === 'DR' ? 'DR' : club?.id === '3W' ? '3W' : club?.id === 'PW' || club?.id === 'SW' ? 'W' : 'I';
  if (!r.heads.has(kind)) {
    const h = kind === 'DR' ? woodHead(true) : kind === '3W' ? woodHead(false) : kind === 'PT' ? putterHead() : ironHead(kind === 'W');
    r.heads.set(kind, h);
  }
  return r.heads.get(kind);
}

/** Make every kind of head, and the graphics programs that draw them, while there's time: not as a club's picked. */
export async function warmClubs(rest) {
  const r = setup();
  const all = new THREE.Group();
  for (const id of ['DR', '3W', '7I', 'SW', 'PT']) {
    const h = headFor({ id, putter: id === 'PT' });
    if (!h.parent) all.add(h);
    await rest();
  }
  all.add(ballMesh());
  await r.renderer.compileAsync(all, r.camera, r.scene);
  all.clear();
}

function ballMesh() {
  const r = setup();
  if (!r.ball) {
    const bump = new THREE.CanvasTexture(dimpleBumpCanvas(1024, 512));
    r.ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 64, 32),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.32, clearcoat: 0.7, bumpMap: bump, bumpScale: 2 })
    );
  }
  return r.ball;
}

const VIEWS = {
  face: { dir: [0.06, 0.2, 1], up: [0, 1, 0], flip: false },
  toe: { dir: [1, 0.1, 0.02], up: [0, 1, 0], flip: true },
  top: { dir: [0, 1, 0], up: [0, 0, 1], flip: true },
};

/**
 * Draw a club head into a 2D canvas (sized from its CSS box).
 *   view: 'face' | 'toe' | 'top'
 *   loft: degrees the face leans back
 *   face: degrees open (+) or closed (−)
 *   ball: show the ball in front of the face
 *   include: extra head-space points [x, y, z] the frame must hold (room for arrows and labels)
 *   pad: margin around the framed parts, as a fraction
 *   under(ctx, project, w, h): draws on the canvas before the club goes on (backdrop, shadow)
 * Returns { ctx, project(x, y, z) → [px, py] in CSS pixels, w, h, face, pxPerM }.
 */
export function renderClub(target, { club, view = 'face', loft = 0, face = 0, ball = false, include = [], pad = 0.1, under = null }) {
  const r = setup();
  const V = VIEWS[view];
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = target.clientWidth || 160;
  const h = target.clientHeight || 120;
  const W = Math.max(2, Math.round(w * dpr));
  const H = Math.max(2, Math.round(h * dpr));
  if (target.width !== W || target.height !== H) {
    target.width = W;
    target.height = H;
  }
  r.renderer.setPixelRatio(1);
  r.renderer.setSize(W, H, false);

  // Pose: shear for loft about the leading edge, turn for face angle; the shaft skips the shear.
  const head = headFor(club);
  const L = (Math.max(-20, Math.min(70, loft)) * Math.PI) / 180;
  const S = new THREE.Matrix4().set(1, 0, 0, 0, 0, Math.cos(L), 0, 0, 0, -Math.sin(L), 1, 0, 0, 0, 0, 1);
  const Sinv = S.clone().invert();
  head.matrixAutoUpdate = false;
  head.matrix.makeRotationY((face * Math.PI) / 180).multiply(S);
  const shaft = head.userData.shaft;
  const sb = shaft.userData.base.clone().applyMatrix4(S);
  shaft.matrixAutoUpdate = false;
  shaft.matrix.copy(Sinv).multiply(new THREE.Matrix4().makeTranslation(sb.x, sb.y, sb.z));
  r.scene.add(head);
  let b = null;
  const fc = head.userData.face;
  if (ball) {
    b = ballMesh();
    b.position.set(fc.x, BALL_R, BALL_R + 0.0025);
    r.scene.add(b);
  }
  r.scene.updateMatrixWorld(true);

  // Camera: orthographic, aimed along the view, framed tightly on the head (not the shaft).
  const cam = r.camera;
  const dir = new THREE.Vector3(...V.dir).normalize();
  const look = new THREE.Vector3(fc.x, fc.y, -0.012);
  cam.position.copy(look).addScaledVector(dir, 2);
  cam.up.set(...V.up);
  cam.lookAt(look);
  cam.updateMatrixWorld(true);
  const inv = cam.matrixWorldInverse;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const v = new THREE.Vector3();
  const take = () => {
    v.applyMatrix4(inv);
    x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x);
    y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
  };
  head.traverse((o) => {
    if (!o.isMesh) return;
    for (let p = o.parent; p; p = p.parent) if (p === shaft) return;
    const pos = o.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pos.count / 1500));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      take();
    }
  });
  if (b) for (const s of [-1, 1]) for (const ax of [0, 1, 2]) {
    v.copy(b.position);
    v.setComponent(ax, v.getComponent(ax) + s * BALL_R);
    take();
  }
  for (const p of include) {
    v.set(...p).applyMatrix4(head.matrixWorld);
    take();
  }
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  let hw = ((x1 - x0) / 2) * (1 + pad);
  let hh = ((y1 - y0) / 2) * (1 + pad);
  const aspect = W / H;
  if (hw / hh > aspect) hh = hw / aspect;
  else hw = hh * aspect;
  cam.left = cx - hw;
  cam.right = cx + hw;
  cam.top = cy + hh;
  cam.bottom = cy - hh;
  cam.updateProjectionMatrix();

  r.renderer.render(r.scene, cam);
  r.scene.remove(head);
  if (b) r.scene.remove(b);

  const project = (x, y, z, world = false) => {
    const p = new THREE.Vector3(x, y, z);
    if (!world) p.applyMatrix4(head.matrixWorld);
    p.project(cam);
    const px = ((p.x + 1) / 2) * w;
    return [V.flip ? w - px : px, ((1 - p.y) / 2) * h];
  };
  const ctx = target.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (under) {
    ctx.save();
    under(ctx, project, w, h);
    ctx.restore();
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (V.flip) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(r.renderer.domElement, 0, 0, W, H);
  ctx.restore();
  return { ctx, project, w, h, face: fc, pxPerM: w / (2 * hw) };
}

/** Where on the face (head space) the sweet spot is and how big the hitting area is. */
export function faceInfo(club) {
  return headFor(club).userData.face;
}

/**
 * A club head for the golfer in the 3D view: the same shapes as the studio renders, as its own copy,
 * with the club's loft built in and no shaft. Head space as above (metres; x heel → toe, y up with
 * the sole on y = 0, z towards the target). Returns { group, hosel, sweet }: where the shaft enters
 * the head and the middle of the face, both in that space.
 */
const HEADS = new Map();
export function clubHead3D(club) {
  const kind = club?.putter ? 'PT' : club?.id === 'DR' ? 'DR' : club?.id === '3W' ? '3W' : club?.id === 'PW' || club?.id === 'SW' ? 'W' : 'I';
  // each head made once, then handed out again: building one (its finely shaped surface and milled face
  // picture) every club change took time and left the last one's GPU buffers behind
  const key = kind + ':' + (club?.loft ?? 0);
  if (!HEADS.has(key)) HEADS.set(key, makeHead3D(club, kind));
  return HEADS.get(key);
}

function makeHead3D(club, kind) {
  const g = kind === 'DR' ? woodHead(true) : kind === '3W' ? woodHead(false) : kind === 'PT' ? putterHead() : ironHead(kind === 'W');
  const shaft = g.userData.shaft;
  g.remove(shaft);
  const L = ((club?.loft ?? 0) * Math.PI) / 180;
  const S = new THREE.Matrix4().set(1, 0, 0, 0, 0, Math.cos(L), 0, 0, 0, -Math.sin(L), 1, 0, 0, 0, 0, 1);
  g.matrixAutoUpdate = false;
  g.matrix.copy(S);
  const group = new THREE.Group();
  group.add(g);
  const fc = g.userData.face;
  return {
    group,
    hosel: shaft.userData.base.clone().applyMatrix4(S),
    sweet: new THREE.Vector3(fc.x, BALL_R, 0).applyMatrix4(S),
  };
}
