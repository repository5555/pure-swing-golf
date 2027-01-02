// The marshal by the ropes: one person, in the course's colours, with a tall paddle that says QUIET PLEASE. It goes up as you settle over the ball
// and comes down again once it's away. (Who it is and where they stand: see crowd.js.)
import * as THREE from 'three';
import { PADDLES } from './manner.js';
import { putText } from './hand.js';

const [WIDE, TALL, GRIP] = [0.235, 1.02, 0.42]; // (yd)

function face(kind) {
  const [board, edge, ink, shape] = PADDLES[kind] || PADDLES.green;
  const c = document.createElement('canvas');
  c.width = 150;
  c.height = 650;
  const g = c.getContext('2d');
  const [W, H] = [c.width, c.height];
  g.fillStyle = edge;
  g.fillRect(0, 0, W, H);
  const path = (i) => {
    g.beginPath();
    if (shape === 'arch') {
      g.moveTo(i, H - i);
      g.lineTo(i, W / 2);
      g.arc(W / 2, W / 2, W / 2 - i, Math.PI, 0);
      g.lineTo(W - i, H - i);
      g.closePath();
    } else g.roundRect(i, i, W - i * 2, H - i * 2, shape === 'round' ? 40 - i : 8);
  };
  path(9);
  g.fillStyle = board;
  g.fill();
  if (kind === 'wood') {
    // (its grain)
    g.save();
    g.clip();
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(70,40,18,${0.1 + (i % 4) * 0.06})`;
      g.lineWidth = 1 + (i % 3);
      g.beginPath();
      for (let y = 0; y <= H; y += 24) g.lineTo(i * 5 + Math.sin(y * 0.011 + i * 0.4) * 5, y);
      g.stroke();
    }
    g.restore();
  }
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = "800 78px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  const top = shape === 'arch' ? 60 : 50;
  const step = (H - top - 44) / 10.3;
  [...'QUIET'].forEach((q, i) => putText(g, q, W / 2, top + i * step));
  [...'PLEASE'].forEach((q, i) => putText(g, q, W / 2, top + (i + 5.3) * step));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Paddle {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    const wood = new THREE.MeshLambertMaterial({ color: 0xa88458 });
    this.skin = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: 0x5c5c5c });
    this.rim = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, GRIP, 8), wood);
    grip.position.y = GRIP / 2 - 0.1;
    this.group.add(grip);
    this.kinds = {};
  }
  /** Which of the paddles it is. */
  dress(kind) {
    if (this.kind === kind) return;
    this.kind = kind;
    const shape = (PADDLES[kind] || PADDLES.green)[3];
    const k = (this.kinds[kind] ??= (() => {
      const s = new THREE.Shape();
      const [w, h] = [WIDE / 2, TALL];
      if (shape === 'arch') s.moveTo(-w, 0).lineTo(w, 0).lineTo(w, h - w).absarc(0, h - w, w, 0, Math.PI).lineTo(-w, 0);
      else {
        const r = shape === 'round' ? w * 0.62 : 0.012;
        s.moveTo(-w + r, 0).lineTo(w - r, 0).absarc(w - r, r, r, -Math.PI / 2, 0).lineTo(w, h - r).absarc(w - r, h - r, r, 0, Math.PI / 2);
        s.lineTo(-w + r, h).absarc(-w + r, h - r, r, Math.PI / 2, Math.PI).lineTo(-w, r).absarc(-w + r, r, r, Math.PI, Math.PI * 1.5);
      }
      const body = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false, curveSegments: 10 }).translate(0, GRIP - 0.14, -0.007);
      const flat = (z, back) => {
        const g = new THREE.ShapeGeometry(s, 10);
        const [p, u] = [g.attributes.position, g.attributes.uv];
        for (let i = 0; i < p.count; i++) u.setXY(i, 0.5 + (p.getX(i) / WIDE) * 1, p.getY(i) / TALL);
        if (back) g.rotateY(Math.PI);
        return g.translate(0, GRIP - 0.14, z);
      };
      return { body, front: flat(0.0078), back: flat(-0.0078, true), map: face(kind) };
    })());
    this.boards?.forEach((m) => this.group.remove(m));
    this.skin.map = this.skin.emissiveMap = k.map;
    this.skin.needsUpdate = true;
    this.rim.color.set((PADDLES[kind] || PADDLES.green)[1]);
    this.boards = [new THREE.Mesh(k.body, this.rim), new THREE.Mesh(k.front, this.skin), new THREE.Mesh(k.back, this.skin)];
    this.group.add(...this.boards);
  }
  /** In a hand at (x, y, z), its holder facing that way; up: how far up it's held (1: straight up; 0: hanging down by the leg). */
  hold(x, y, z, facing, up) {
    const { group } = this;
    group.visible = true;
    group.position.set(x, y, z);
    group.rotation.set((1 - up) * 2.75, facing, 0, 'YXZ');
  }
}
