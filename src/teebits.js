// What stands on the tee: a pair of markers either side of where the ball's played from, and a small wooden sign
// with the hole's number, par and length. Made once and moved from tee to tee (so its shaders are only ever built
// once); it's part of the still background, so it costs next to nothing.
import * as THREE from 'three';
import { putText } from './hand.js';

const APART = 2.9; // each marker from the ball, across the line (yd)

/** A soft round shadow to sit things on the grass. */
function softSpot() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(16, 16, 1, 16, 16, 16);
  r.addColorStop(0, 'rgba(0,0,0,0.62)');
  r.addColorStop(0.45, 'rgba(0,0,0,0.42)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export class TeeBits {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    const paint = new THREE.MeshLambertMaterial({ color: 0x1f4f8f });
    const white = new THREE.MeshLambertMaterial({ color: 0xf1efe8 });
    const wood = new THREE.MeshLambertMaterial({ color: 0x5b3f28 });
    const shade = new THREE.MeshBasicMaterial({ map: softSpot(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 });
    const spot = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const dome = new THREE.SphereGeometry(0.085, 22, 14);
    const band = new THREE.CylinderGeometry(0.0862, 0.0862, 0.022, 22, 1, true);
    this.markers = [-1, 1].map((side) => {
      const m = new THREE.Group();
      const ball = new THREE.Mesh(dome, paint);
      ball.position.y = 0.072;
      const ring = new THREE.Mesh(band, white);
      ring.position.y = 0.072;
      m.add(ball, ring);
      m.userData = { side, shade: new THREE.Mesh(spot, shade) };
      this.group.add(m, m.userData.shade);
      return m;
    });
    // the sign
    this.canvas = document.createElement('canvas');
    this.canvas.width = 320;
    this.canvas.height = 232;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    this.sign = new THREE.Group();
    const post = new THREE.BoxGeometry(0.075, 1.0, 0.075);
    for (const x of [-0.36, 0.36]) {
      const p = new THREE.Mesh(post, wood);
      p.position.set(x, 0.42, -0.045);
      this.sign.add(p);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.62, 0.05), wood);
    back.position.y = 0.66;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.58), new THREE.MeshLambertMaterial({ map: this.tex }));
    face.position.set(0, 0.66, 0.027);
    this.sign.add(back, face);
    this.signShade = new THREE.Mesh(spot, shade);
    this.group.add(this.sign, this.signShade);
    this.key = '';
  }

  letter(...words) {
    const [no, par, yards, name] = (this.words = words);
    const g = this.canvas.getContext('2d');
    const { width: W, height: H } = this.canvas;
    g.fillStyle = '#173a2a';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#d9c48a';
    g.lineWidth = 4;
    g.strokeRect(9, 9, W - 18, H - 18);
    g.textAlign = 'center';
    g.fillStyle = '#f4efe0';
    const font = "'Barlow Condensed', 'Arial Narrow', sans-serif";
    g.font = `800 112px ${font}`;
    putText(g, no, W / 2, 112);
    g.fillStyle = '#d9c48a';
    g.font = `700 32px ${font}`;
    putText(g, name.toUpperCase(), W / 2, 156, W - 40);
    g.fillStyle = '#f4efe0';
    g.font = `600 36px ${font}`;
    putText(g, `PAR ${par}  ·  ${yards} YDS`, W / 2, 202, W - 40);
    this.tex.needsUpdate = true;
  }

  /**
   * Set them out for a hole: ball: where it's teed (x, y in yards), aim: the line from there, hAt: the ground's height,
   * sun: towards the sun, hole: { number, par, length, name }, or null for no sign.
   */
  place(ball, aim, hAt, sun, hole) {
    const F = [Math.sin(aim), -Math.cos(aim)]; // down the line
    const R = [-F[1], F[0]]; // to its right
    const at = (f, r) => {
      const x = ball.x + F[0] * f + R[0] * r;
      const z = ball.y + F[1] * f + R[1] * r;
      return [x, hAt(x, z), z];
    };
    // a shadow lies away from the sun, longer the lower it is
    const lay = (s, x, z, wide, tall) => {
      const long = (tall * Math.hypot(sun.x, sun.z)) / sun.y;
      const d = Math.hypot(sun.x, sun.z) || 1;
      const X = x - (sun.x / d) * long * 0.45;
      const Z = z - (sun.z / d) * long * 0.45;
      s.position.set(X, hAt(X, Z) + 0.012, Z);
      s.scale.set(wide * 1.5, 1, wide * 1.5 + long);
      s.rotation.y = Math.atan2(sun.x, sun.z);
    };
    for (const m of this.markers) {
      const [x, y, z] = at(0.35, m.userData.side * APART);
      m.position.set(x, y, z);
      m.rotation.y = -aim;
      lay(m.userData.shade, x, z, 0.17, 0.15);
    }
    this.sign.visible = this.signShade.visible = !!hole;
    if (hole) {
      const key = `${hole.number}/${hole.name}/${hole.length}`;
      if (key !== this.key) this.letter(hole.number, hole.par, hole.length, hole.name || '');
      this.key = key;
      const [x, y, z] = at(4.6, -4.4);
      this.sign.position.set(x, y - 0.04, z);
      this.sign.rotation.y = -aim + 0.42; // turned towards the tee
      lay(this.signShade, x, z, 0.62, 0.55);
    }
    this.group.visible = true;
  }
}
