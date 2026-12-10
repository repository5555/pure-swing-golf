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

const UP = new THREE.Vector3(0, 1, 0);
const BALL_R = 0.0234; // a real ball: 1.68 in
const fwd3 = (h) => new THREE.Vector3(Math.sin(h), 0, -Math.cos(h));
const right3 = (h) => new THREE.Vector3(Math.cos(h), 0, Math.sin(h));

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
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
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
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 24, 18),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })
    );
    this.ball.castShadow = true;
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
    // On narrow screens the swing pad covers the right side: centre the picture in the space left of it.
    const pad = document.getElementById('pad');
    if (w < 700 && pad) {
      const visibleCentre = pad.getBoundingClientRect().left / 2;
      this.camera.setViewOffset(w, h, w / 2 - visibleCentre, 0, w, h);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
    this.trailMat.resolution.set(w, h);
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
    const cup = new THREE.Mesh(new THREE.CircleGeometry(0.06, 24), new THREE.MeshBasicMaterial({ color: 0x0b140d }));
    cup.rotation.x = -Math.PI / 2;
    cup.position.set(x, 0.004, y);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.6, 8), new THREE.MeshStandardMaterial({ color: 0xf5f1e6, roughness: 0.4 }));
    pole.position.set(x, 1.3, y);
    const flagGeo = new THREE.PlaneGeometry(0.6, 0.4, 8, 4);
    flagGeo.translate(0.3, 0, 0);
    const flag = new THREE.Mesh(flagGeo, new THREE.MeshLambertMaterial({ color: 0xf2c14e, side: THREE.DoubleSide }));
    flag.position.set(x, 2.38, y);
    this.holeGroup.add(cup, pole, flag);
    if (waving) {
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
    const lift = onTee ? 0.03 : 0;
    const resting = G.state !== 'moving';
    const ballY = resting ? lift + BALL_R : Math.max(BALL_R, b.z + BALL_R);
    this.ball.position.set(b.x, ballY, b.y);
    this.tee.visible = onTee && (this.mode === 'address' || this.flightT < 1.5);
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
    if (this.mode === 'flight') {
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
    const camBack = putt ? (tall ? -3.2 : -2.6) : tall ? -5.6 : -4.6;
    const camSide = putt ? 0.05 : tall ? -0.25 : 0.2;
    const camUp = putt ? 1.05 : tall ? 1.7 : 1.55;
    if (this.mode === 'address') {
      pos = base.clone().addScaledVector(F, camBack).addScaledVector(D, camSide).addScaledVector(UP, camUp);
      const toPin = Math.hypot(this.hole.pin.x - b.x, this.hole.pin.y - b.y);
      look = putt
        ? base.clone().addScaledVector(F, Math.min(toPin, 12)).addScaledVector(UP, -0.3)
        : base.clone().addScaledVector(F, 30).addScaledVector(UP, 0.5);
    } else {
      // Broadcast-style: stay behind the golfer, track the ball up and away.
      pos = base.clone().addScaledVector(F, camBack).addScaledVector(D, camSide).addScaledVector(UP, camUp + (putt ? 0 : 0.15));
      // Track the ball only part-way so the golfer's finish stays in frame.
      const lead = base.clone().addScaledVector(F, putt ? 8 : 30).addScaledVector(UP, 0.5);
      const w = Math.min(1, this.flightT / 0.5) * (putt ? 0.8 : 0.55);
      look = lead.clone().lerp(this.ball.position, w);
    }
    const k = this.snapCamera ? 1 : 1 - Math.exp(-dt * (this.mode === 'flight' ? 9 : 6));
    this.snapCamera = false;
    this.camPos.lerp(pos, k);
    this.camLook.lerp(look, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    // Zoom in a little as the ball flies away.
    const targetFov = this.mode === 'flight' && !putt ? this.baseFov * Math.max(0.55, 1 - this.flightT * 0.25) : this.baseFov;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 3);
    this.camera.updateProjectionMatrix();

    // Keep the ball at least ~3 px on screen so it can be followed.
    const dcam = this.camera.position.distanceTo(this.ball.position);
    const pxPerUnit = this.renderer.domElement.clientHeight / (2 * dcam * Math.tan((this.camera.fov * Math.PI) / 360));
    this.ball.scale.setScalar(Math.max(1, 3 / (2 * BALL_R * pxPerUnit)));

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
