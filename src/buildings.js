// Real buildings for the landmarks (landmarks.js stands them up): clubhouses in the styles a tour really visits, a French country house,
// barns and a lighthouse. Walls are cut for their windows, so the glass sits back in them; roofs have thickness, eaves and the shade
// under them. A few painted textures, shared by all of them, and one mesh for each that's used. Yards; the front faces +z.
import * as THREE from 'three';
import { mulberry32 } from './util.js';

// ── what they're made of ──
const pic = (w, h, draw, seed = 5) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h, mulberry32(seed));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};
const grey = (v, a = 1, warm = 0) => `rgba(${v + warm},${v},${v - warm},${a})`;
const speckle = (g, w, h, rnd, n, a, big = 3) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = rnd() < 0.5 ? `rgba(60,50,40,${rnd() * a})` : `rgba(255,255,250,${rnd() * a})`;
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * big, 1 + rnd() * big);
  }
};
/** Rows of something laid one over the next, each half a step along from the last. */
const courses = (g, w, h, rnd, rows, across, each) => {
  for (let j = 0; j < rows; j++)
    for (let i = -1; i <= across; i++) {
      const x = ((i + (j % 2) * 0.5) * w) / across;
      // (the one that runs off one edge comes back on at the other, the same)
      const k = mulberry32(j * 97 + ((i + across) % across) * 13 + 3);
      each(x, (j * h) / rows, w / across, h / rows, k);
    }
};
// name: [yards across one repeat, the picture]
const STUFF = {
  stucco: [5, (g, w, h, rnd) => {
    g.fillStyle = grey(238);
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const r = 20 + rnd() * 70;
      const [x, y] = [rnd() * w, rnd() * h];
      for (const [a, b] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
        const q = g.createRadialGradient(x + a, y + b, 0, x + a, y + b, r);
        const c = rnd() < 0.5 ? '120,104,84' : '255,255,255';
        q.addColorStop(0, `rgba(${c},0.07)`);
        q.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = q;
        g.fillRect(0, 0, w, h);
      }
    }
    speckle(g, w, h, rnd, 5000, 0.1, 2);
  }],
  brick: [2.4, (g, w, h) => {
    g.fillStyle = grey(206, 1, 4);
    g.fillRect(0, 0, w, h);
    courses(g, w, h, null, 24, 8, (x, y, a, b, k) => {
      const v = 150 + k() * 78;
      g.fillStyle = `rgb(${v + 14},${v - 4},${v - 12})`;
      g.fillRect(x + 1.4, y + 1.4, a - 2.8, b - 2.8);
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.fillRect(x + 1.4, y + 1.4, a - 2.8, 2);
      g.fillStyle = 'rgba(40,16,8,0.2)';
      g.fillRect(x + 1.4, y + b - 3.6, a - 2.8, 2);
    });
  }],
  ashlar: [4.4, (g, w, h) => {
    g.fillStyle = grey(176, 1, 6);
    g.fillRect(0, 0, w, h);
    courses(g, w, h, null, 8, 4, (x, y, a, b, k) => {
      const v = 212 + k() * 34;
      g.fillStyle = grey(v, 1, 3);
      g.fillRect(x + 1.2, y + 1.2, a - 2.4, b - 2.4);
      for (let i = 0; i < 24; i++) {
        g.fillStyle = `rgba(90,80,64,${k() * 0.09})`;
        g.fillRect(x + 2 + k() * (a - 20), y + 2 + k() * (b - 8), 3 + k() * 16, 1 + k() * 4);
      }
    });
  }],
  rubble: [3.6, (g, w, h, rnd) => {
    g.fillStyle = grey(132, 1, 6);
    g.fillRect(0, 0, w, h);
    // (field stone: laid in rough rows, no two the same length)
    const rows = 13;
    for (let j = 0; j < rows; j++) {
      const k = mulberry32(j * 31 + 9);
      const cut = [0];
      while (cut.at(-1) < w - 70) cut.push(cut.at(-1) + 34 + k() * 50);
      cut.push(w);
      const off = k() * w;
      for (let i = 0; i < cut.length - 1; i++)
        for (const o of [off, off - w]) {
          const q = mulberry32(j * 131 + i * 7);
          const v = 158 + q() * 82;
          const t = (q() - 0.4) * 22;
          g.fillStyle = `rgb(${v + t},${v + t * 0.35},${v - t * 0.5})`;
          const [x, y, a, b] = [cut[i] + o + 2, (j * h) / rows + 2 + q() * 2, cut[i + 1] - cut[i] - 4, h / rows - 4 - q() * 3];
          g.beginPath();
          g.roundRect(x, y, a, b, 5);
          g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.2)';
          g.beginPath();
          g.moveTo(x + 4, y + 1.5);
          g.lineTo(x + a - 4, y + 1.5);
          g.stroke();
          g.fillStyle = 'rgba(30,24,18,0.2)';
          g.fillRect(x + 3, y + b - 3, a - 6, 2.5);
        }
    }
    speckle(g, w, h, rnd, 3500, 0.13, 3);
  }],
  siding: [2.6, (g, w, h, rnd) => {
    const n = 12;
    for (let j = 0; j < n; j++) {
      const v = 236 + rnd() * 12;
      const y = (j * h) / n;
      const q = g.createLinearGradient(0, y, 0, y + h / n);
      q.addColorStop(0, grey(150));
      q.addColorStop(0.16, grey(v - 22));
      q.addColorStop(0.3, grey(v));
      q.addColorStop(1, grey(v + 6));
      g.fillStyle = q;
      g.fillRect(0, y, w, h / n + 1);
      g.fillStyle = 'rgba(60,60,60,0.25)';
      g.fillRect(rnd() * w, y, 1.5, h / n);
    }
    speckle(g, w, h, rnd, 900, 0.05, 3);
  }],
  boards: [3.2, (g, w, h, rnd) => {
    const n = 12;
    for (let i = 0; i < n; i++) {
      const v = 190 + rnd() * 48;
      g.fillStyle = grey(v, 1, 5);
      g.fillRect((i * w) / n, 0, w / n + 1, h);
      for (let q = 0; q < 16; q++) {
        g.fillStyle = `rgba(50,34,20,${rnd() * 0.16})`;
        g.fillRect((i + rnd()) * (w / n), 0, 1 + rnd() * 1.6, h);
      }
      g.fillStyle = 'rgba(26,16,8,0.62)';
      g.fillRect((i * w) / n - 1.5, 0, 3, h);
      g.fillStyle = 'rgba(255,255,255,0.14)';
      g.fillRect((i * w) / n + 2, 0, 1.6, h);
    }
  }],
  logs: [2.8, (g, w, h, rnd) => {
    const n = 8;
    for (let j = 0; j < n; j++) {
      const v = 176 + rnd() * 40;
      const q = g.createLinearGradient(0, (j * h) / n, 0, ((j + 1) * h) / n);
      for (const [s, k] of [[0, 0.34], [0.12, 0.8], [0.38, 1.12], [0.7, 0.9], [1, 0.38]]) q.addColorStop(s, grey(Math.min(250, v * k), 1, 7));
      g.fillStyle = q;
      g.fillRect(0, (j * h) / n, w, h / n + 1);
      for (let i = 0; i < 14; i++) {
        g.fillStyle = `rgba(40,24,12,${rnd() * 0.2})`;
        g.fillRect(rnd() * w, (j + 0.15 + rnd() * 0.7) * (h / n), 30 + rnd() * 120, 1.4);
      }
    }
  }],
  tile: [3, (g, w, h) => {
    // barrel tiles: a round one, then the channel beside it, the end of each row throwing a shadow on the next
    const [rows, n] = [8, 10];
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < n; i++) {
        const k = mulberry32(j * 57 + i * 11 + 2);
        const v = 0.8 + k() * 0.34;
        const t = (k() - 0.5) * 26;
        const [x, y, a, b] = [(i * w) / n, (j * h) / rows, w / n, h / rows];
        const q = g.createLinearGradient(x, 0, x + a, 0);
        for (const [s, m] of [[0, 0.5], [0.18, 0.86], [0.38, 1.1], [0.6, 0.94], [0.74, 0.56], [0.86, 0.4], [1, 0.5]]) q.addColorStop(s, `rgb(${Math.min(255, 224 * v * m + t)},${212 * v * m + t * 0.5},${200 * v * m})`);
        g.fillStyle = q;
        g.fillRect(x, y, a + 1, b + 1);
        const s = g.createLinearGradient(0, y, 0, y + b);
        s.addColorStop(0, 'rgba(20,8,4,0.5)');
        s.addColorStop(0.22, 'rgba(20,8,4,0)');
        s.addColorStop(0.9, 'rgba(255,240,220,0.1)');
        g.fillStyle = s;
        g.fillRect(x, y, a + 1, b);
      }
  }],
  slate: [3.2, (g, w, h) => {
    g.fillStyle = grey(70);
    g.fillRect(0, 0, w, h);
    courses(g, w, h, null, 14, 12, (x, y, a, b, k) => {
      const v = 168 + k() * 70;
      const t = (k() - 0.5) * 16;
      g.fillStyle = `rgb(${v - t},${v},${v + t})`;
      g.fillRect(x + 0.8, y + 0.5, a - 1.6, b - 0.5);
      g.fillStyle = 'rgba(10,12,16,0.42)';
      g.fillRect(x, y, a, 3);
    });
  }],
  shake: [3, (g, w, h) => {
    g.fillStyle = grey(54);
    g.fillRect(0, 0, w, h);
    courses(g, w, h, null, 11, 15, (x, y, a, b, k) => {
      const v = 138 + k() * 96;
      g.fillStyle = grey(v, 1, 7);
      const d = k() * 5;
      g.fillRect(x + 1 + k() * 2, y - d, a - 2, b);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = `rgba(36,24,14,${0.08 + k() * 0.16})`;
        g.fillRect(x + k() * a, y, 1.3, b);
      }
      g.fillStyle = 'rgba(14,9,5,0.5)';
      g.fillRect(x, y + b - d - 2.5, a, 3);
    });
  }],
  seam: [3.6, (g, w, h, rnd) => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      g.fillStyle = grey(222 + rnd() * 14);
      g.fillRect((i * w) / n, 0, w / n + 1, h);
      g.fillStyle = 'rgba(20,24,28,0.5)';
      g.fillRect((i * w) / n + 2, 0, 4, h);
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.fillRect((i * w) / n - 1, 0, 3, h);
    }
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(90,80,70,${rnd() * 0.05})`;
      g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 20, 30 + rnd() * 200);
    }
  }],
  hedge: [2, (g, w, h, rnd) => {
    g.fillStyle = '#2c3f1f';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      const v = rnd();
      g.fillStyle = `rgba(${60 + v * 90},${88 + v * 100},${34 + v * 50},${0.35 + rnd() * 0.5})`;
      g.beginPath();
      g.ellipse(rnd() * w, rnd() * h, 2 + rnd() * 4, 1.5 + rnd() * 2, rnd() * 6, 0, 7);
      g.fill();
    }
  }],
  lamp: [1, () => {}],
  plain: [4, (g, w, h, rnd) => {
    g.fillStyle = grey(246);
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, rnd, 1200, 0.05, 4);
  }],
};
// Windows, four kinds down and four of each across, all with the sky and trees in them: 0 white sash, 1 white French doors, 2 dark casement, 3 a big dark-framed pane
const CELL = 256;
const GLASS = (g, w, h, rnd, lit) => {
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const [X, Y] = [i * CELL, j * CELL];
      g.save();
      g.beginPath();
      g.rect(X, Y, CELL, CELL);
      g.clip();
      g.translate(X, Y);
      // the room behind, then what's reflected
      g.fillStyle = '#1b2023';
      g.fillRect(0, 0, CELL, CELL);
      if (j < 3 && i % 2 === 0) {
        g.fillStyle = 'rgba(214,202,178,0.55)';
        g.fillRect(0, 0, CELL * 0.2, CELL);
        g.fillRect(CELL * 0.8, 0, CELL * 0.2, CELL);
        g.fillStyle = 'rgba(214,202,178,0.4)';
        g.fillRect(0, 0, CELL, CELL * (i ? 0.3 : 0.14));
      }
      if (i === 1 || (j === 3 && i === 2)) {
        const q = g.createRadialGradient(150, 110, 4, 150, 110, 120);
        q.addColorStop(0, 'rgba(255,206,130,0.55)');
        q.addColorStop(1, 'rgba(255,180,90,0)');
        g.fillStyle = q;
        g.fillRect(0, 0, CELL, CELL);
      }
      const q = g.createLinearGradient(0, 0, CELL * 0.35, CELL);
      q.addColorStop(0, 'rgba(178,206,226,0.72)');
      q.addColorStop(0.42, 'rgba(146,172,190,0.44)');
      q.addColorStop(0.6, 'rgba(70,84,80,0.3)');
      q.addColorStop(1, 'rgba(28,36,32,0.25)');
      g.fillStyle = q;
      g.fillRect(0, 0, CELL, CELL);
      g.fillStyle = 'rgba(22,34,24,0.5)';
      g.beginPath();
      g.moveTo(0, CELL);
      for (let x = 0; x <= CELL; x += 12) g.lineTo(x, CELL * (0.56 + 0.12 * Math.sin(x * 0.03 + i * 2 + j) + rnd() * 0.06));
      g.lineTo(CELL, CELL);
      g.fill();
      if (lit) {
        // (the same windows with the lights on inside; some rooms are empty)
        const on = [0.85, 1, 0.3, 0.62][(i + j) % 4];
        const q = g.createRadialGradient(128, 90, 10, 128, 120, 190);
        q.addColorStop(0, `rgb(${255 * on},${206 * on},${134 * on})`);
        q.addColorStop(1, `rgb(${190 * on},${118 * on},${54 * on})`);
        g.fillStyle = q;
        g.fillRect(0, 0, CELL, CELL);
      }
      const bar = (x, y, a, b, c) => {
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(x + 3, y + 3, a, b);
        g.fillStyle = c;
        g.fillRect(x, y, a, b);
      };
      const c = lit ? '#1c130a' : j < 2 ? '#f1eee6' : '#2a2622';
      const F = j === 3 ? 9 : 13;
      const grid = (nx, ny, t, x0 = 0, x1 = CELL, y0 = 0, y1 = CELL) => {
        for (let k = 1; k < nx; k++) bar(x0 + ((x1 - x0) * k) / nx - t / 2, y0, t, y1 - y0, c);
        for (let k = 1; k < ny; k++) bar(x0, y0 + ((y1 - y0) * k) / ny - t / 2, x1 - x0, t, c);
      };
      if (j === 0) {
        grid(3, 4, 6);
        bar(0, CELL / 2 - 7, CELL, 14, c);
      } else if (j === 1) {
        grid(4, 5, 6, 0, CELL, 0, CELL * 0.82);
        bar(CELL / 2 - 12, 0, 24, CELL, c);
        bar(0, CELL * 0.8, CELL, CELL * 0.2, c);
        g.strokeStyle = 'rgba(0,0,0,0.2)';
        g.lineWidth = 3;
        for (const s of [0.06, 0.58]) g.strokeRect(CELL * s + 8, CELL * 0.85, CELL * 0.36 - 16, CELL * 0.1);
      } else if (j === 2) {
        grid(2, 3, 9);
        bar(CELL / 2 - 9, 0, 18, CELL, c);
      } else grid(2, 2, 9);
      bar(0, 0, CELL, F, c);
      bar(0, CELL - F, CELL, F, c);
      bar(0, 0, F, CELL, c);
      bar(CELL - F, 0, F, CELL, c);
      g.restore();
    }
};

// ── the sun on them ──
// One picture of the building from where the sun is, taken when it's put up and again when the time of day changes: what the sun can't see
// is in shadow, on the building itself and on the ground round it.
const SUN = { uSunPic: { value: null }, uSunSee: { value: new THREE.Matrix4() }, uSunDot: { value: 1 / 1536 } };
const SUN_GLSL = `
uniform highp sampler2D uSunPic; uniform mat4 uSunSee; uniform float uSunDot; varying vec3 vAt;
float sunOn() {
  vec3 p = (uSunSee * vec4(vAt, 1.0)).xyz;
  if (p.x <= 0.002 || p.x >= 0.998 || p.y <= 0.002 || p.y >= 0.998) return 1.0;
  float s = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += step(p.z - 0.0011, texture2D(uSunPic, p.xy + vec2(float(i), float(j)) * uSunDot * 1.3).r);
  return s / 9.0;
}`;
const sunny = (m) => {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SUN);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed + objectNormal * 0.09, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SUN_GLSL).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= sunOn();\n// (what comes back up off the grass and the paths)\nreflectedLight.indirectDiffuse *= vec3(1.62, 1.55, 1.42);');
  };
  return m;
};
let PIC = null;
const LOOK = new THREE.OrthographicCamera();
const FLAT = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
/** Take it. groups: what throws the shadow; at: the middle of it; r: how far out it reaches; sun: which way the sun is. */
function photograph(renderer, groups, at, r, sun) {
  PIC ??= new THREE.WebGLRenderTarget(1536, 1536, { depthTexture: new THREE.DepthTexture(1536, 1536, THREE.UnsignedIntType), generateMipmaps: false });
  Object.assign(LOOK, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 241 });
  LOOK.updateProjectionMatrix();
  LOOK.position.copy(at).addScaledVector(sun, 120);
  LOOK.lookAt(at);
  LOOK.updateMatrixWorld();
  const scene = new THREE.Scene();
  scene.overrideMaterial = FLAT;
  for (const g of groups) for (const m of (g.updateWorldMatrix(true, true), g.children)) if (m.userData.solid) {
    const q = new THREE.Mesh(m.geometry);
    q.matrixAutoUpdate = false;
    q.matrix.copy(m.matrixWorld);
    q.frustumCulled = false;
    scene.add(q);
  }
  const was = [renderer.getRenderTarget(), renderer.autoClear, renderer.shadowMap.autoUpdate];
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(PIC);
  renderer.clear();
  renderer.render(scene, LOOK);
  renderer.setRenderTarget(was[0]);
  renderer.shadowMap.autoUpdate = was[2];
  SUN.uSunPic.value = PIC.depthTexture;
  SUN.uSunSee.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(LOOK.projectionMatrix).multiply(LOOK.matrixWorldInverse);
}
let SHADOW = null;
/** The ground round it, where its shadow falls: a sheet laid on the grass, clear but for that. H: how high the ground is. */
function shadowOn(H, x, y, r) {
  SHADOW ??= new THREE.ShaderMaterial({
    uniforms: { ...SUN, uDark: { value: 0.5 } },
    vertexShader: 'varying vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.0)).xyz; vec4 q = viewMatrix * vec4(vAt, 1.0); float d = length(q.xyz); q.xyz *= 1.0 - (0.07 + 0.005 * d) / max(1.0, d); gl_Position = projectionMatrix * q; }',
    fragmentShader: SUN_GLSL + '\nuniform float uDark; void main() { float a = (1.0 - sunOn()) * uDark; if (a < 0.01) discard; gl_FragColor = vec4(0.012, 0.02, 0.03, a); }',
    transparent: true, depthWrite: false,
  });
  const n = Math.round(r * 0.9);
  const g = new THREE.PlaneGeometry(r * 2, r * 2, n, n).rotateX(-Math.PI / 2).translate(x, 0, y);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, H(p.getX(i), p.getZ(i)) + 0.07);
  const m = new THREE.Mesh(g, SHADOW);
  m.renderOrder = 1;
  return m;
}

let POOL = null;
/** The light each lamp throws on the ground, one soft round of it, seen only once it's getting dark. at: [[x, height, y]…]. */
export function pools(at, H) {
  POOL ??= new THREE.MeshBasicMaterial({
    map: pic(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 1, 32, 32, 31); q.addColorStop(0, 'rgba(255,206,130,1)'); q.addColorStop(0.35, 'rgba(255,186,104,0.42)'); q.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
  });
  const P = [];
  const U = [];
  for (const [x, , y] of at) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
    const [u, v] = [(i + a) / 4, (j + b) / 4];
    const [X, Y] = [x + (u - 0.5) * 10, y + (v - 0.5) * 10];
    P.push(X, H(X, Y) + 0.12, Y);
    U.push(u, v);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  const m = new THREE.Mesh(g, POOL);
  m.renderOrder = 3;
  return m;
}

const mats = {};
function material(name) {
  if (mats[name]) return mats[name];
  if (name === 'glass') return (mats.glass = sunny(new THREE.MeshLambertMaterial({ map: pic(1024, 1024, GLASS, 8), emissive: '#ffffff', emissiveIntensity: 0, emissiveMap: pic(1024, 1024, (g, w, h, rnd) => GLASS(g, w, h, rnd, true), 8), vertexColors: true })));
  if (name === 'lamp') return (mats.lamp = new THREE.MeshLambertMaterial({ color: '#f3ead2', emissive: '#ffc878', emissiveIntensity: 0.15 }));
  if (name === 'shade') {
    const map = pic(8, 128, (g, w, h) => {
      const q = g.createLinearGradient(0, 0, 0, h);
      q.addColorStop(0, 'rgba(14,14,22,0.42)');
      q.addColorStop(0.45, 'rgba(14,14,22,0.2)');
      q.addColorStop(1, 'rgba(14,14,22,0)');
      g.fillStyle = q;
      g.fillRect(0, 0, w, h);
    });
    map.wrapT = THREE.ClampToEdgeWrapping;
    return (mats.shade = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  }
  return (mats[name] = sunny(new THREE.MeshLambertMaterial({ map: pic(512, 512, STUFF[name][1], name.length * 7 + 1), vertexColors: true })));
}

// ── building with it ──
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const C = new THREE.Color();
export class Kit {
  g = {};
  M = new THREE.Matrix4();
  /** What fn builds goes here, turned. */
  at(x, y, z, turn, fn) {
    const was = this.M;
    this.M = was.clone().multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
    fn();
    this.M = was;
  }
  tri(mat, P, uv, tint, n) {
    const q = (this.g[mat] ||= { p: [], n: [], u: [], c: [] });
    const m = n.clone().transformDirection(this.M);
    C.set(tint);
    for (let i = 0; i < 3; i++) {
      const v = P[i].clone().applyMatrix4(this.M);
      q.p.push(v.x, v.y, v.z);
      q.n.push(m.x, m.y, m.z);
      q.u.push(uv[i][0], uv[i][1]);
      q.c.push(C.r, C.g, C.b);
    }
  }
  /** A flat face, its corners going round anticlockwise as you look at it; what it's made of runs level along it and straight up it. */
  face(mat, pts, tint = '#ffffff', uv = null) {
    const P = pts.map((p) => (p.isVector3 ? p : V(...p)));
    const n = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).normalize();
    if (!uv) {
      const u = Math.abs(n.y) > 0.995 ? V(1, 0, 0) : UP.clone().cross(n).normalize();
      const v = n.clone().cross(u);
      const s = STUFF[mat][0];
      uv = P.map((p) => [p.dot(u) / s, p.dot(v) / s]);
    }
    for (let i = 1; i < P.length - 1; i++) this.tri(mat, [P[0], P[i], P[i + 1]], [uv[0], uv[i], uv[i + 1]], tint, n);
  }
  box(mat, w, h, d, x, y, z, tint, turn = 0) {
    this.at(x, y, z, turn, () => {
      const [a, b] = [w / 2, d / 2];
      this.face(mat, [[-a, 0, b], [a, 0, b], [a, h, b], [-a, h, b]], tint);
      this.face(mat, [[a, 0, -b], [-a, 0, -b], [-a, h, -b], [a, h, -b]], tint);
      this.face(mat, [[a, 0, b], [a, 0, -b], [a, h, -b], [a, h, b]], tint);
      this.face(mat, [[-a, 0, -b], [-a, 0, b], [-a, h, b], [-a, h, -b]], tint);
      this.face(mat, [[-a, h, b], [a, h, b], [a, h, -b], [-a, h, -b]], tint);
      this.face(mat, [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b]], tint);
    });
  }
  /** A timber from p to q. */
  beam(mat, p, q, t, tint, wide = t) {
    const [a, b] = [V(...p), V(...q)];
    const d = b.clone().sub(a).normalize();
    const s = (Math.abs(d.y) > 0.98 ? V(1, 0, 0) : UP.clone().cross(d)).normalize().multiplyScalar(wide / 2);
    const u = d.clone().cross(s).normalize().multiplyScalar(t / 2);
    const c = (e, i, j) => e.clone().addScaledVector(s, i).addScaledVector(u, j);
    for (const [i, j, k, l] of [[1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1]]) this.face(mat, [c(a, i, j), c(a, k, l), c(b, k, l), c(b, i, j)], tint);
    this.face(mat, [c(a, -1, -1), c(a, -1, 1), c(a, 1, 1), c(a, 1, -1)], tint);
    this.face(mat, [c(b, -1, -1), c(b, 1, -1), c(b, 1, 1), c(b, -1, 1)], tint);
  }
  /** Something round: [radius, height]… up it. */
  turned(mat, rings, x, z, tint, n = 14, turn = 0) {
    for (let j = 0; j < rings.length - 1; j++) {
      const [[r0, y0], [r1, y1]] = [rings[j], rings[j + 1]];
      for (let i = 0; i < n; i++) {
        const [a, b] = [(i / n) * 6.2832 + turn, ((i + 1) / n) * 6.2832 + turn];
        const P = [[x + Math.sin(a) * r0, y0, z + Math.cos(a) * r0], [x + Math.sin(b) * r0, y0, z + Math.cos(b) * r0], [x + Math.sin(b) * r1, y1, z + Math.cos(b) * r1], [x + Math.sin(a) * r1, y1, z + Math.cos(a) * r1]];
        const s = STUFF[mat][0];
        const l = (6.2832 * Math.max(r0, r1)) / s;
        const uv = [[(i / n) * l, y0 / s], [((i + 1) / n) * l, y0 / s], [((i + 1) / n) * l, y1 / s], [(i / n) * l, y1 / s]];
        if (r1 < 0.001) this.face(mat, P.slice(0, 3), tint, uv.slice(0, 3));
        else if (r0 < 0.001) this.face(mat, [P[0], P[2], P[3]], tint, [uv[0], uv[2], uv[3]]);
        else this.face(mat, P, tint, uv);
      }
    }
  }
  /** A roof's slope: what's laid on it, its edge boards, and the dark underside of it. */
  slope(mat, pts, tint, edge, t = 0.26) {
    const P = pts.map((p) => V(...p));
    this.face(mat, P, tint);
    const Q = P.map((p) => p.clone().add(V(0, -t, 0)));
    this.face('plain', Q.slice().reverse(), '#6b655c');
    P.forEach((p, i) => {
      const j = (i + 1) % P.length;
      if (Math.abs(p.y - P[j].y) < 0.01 && p.y > Math.min(...P.map((q) => q.y)) + 0.01) return; // (not along the ridge)
      this.face('plain', [Q[i], Q[j], P[j], p], edge);
    });
  }
  /** A roof over w × d with its ridge along x. hip: how far its ends lean in (0: it has gables). */
  roof(mat, w, d, rise, { tint, edge = '#f0ece2', over = 0.7, hip = 0, cap = true, y = 0 } = {}) {
    const k = rise / (d / 2);
    const low = y - over * k;
    const top = y + rise + 0.26;
    const [a, b] = [w / 2 + (hip ? over : over * 0.8), d / 2 + over];
    const r = hip ? w / 2 - hip : a;
    const e = low + 0.26;
    this.slope(mat, [[-a, e, b], [a, e, b], [r, top, 0], [-r, top, 0]].filter((p, i, L) => i < 3 || r > 0.01), tint, edge);
    this.slope(mat, [[a, e, -b], [-a, e, -b], [-r, top, 0], [r, top, 0]].filter((p, i) => i < 3 || r > 0.01), tint, edge);
    if (hip) for (const s of [1, -1]) this.slope(mat, s > 0 ? [[a, e, b], [a, e, -b], [r, top, 0]] : [[-a, e, -b], [-a, e, b], [-r, top, 0]], tint, edge);
    if (cap && r > 0.2) this.beam(mat, [-r, top + 0.02, 0], [r, top + 0.02, 0], 0.2, tint, 0.42);
    if (cap && hip) for (const [s, q] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) this.beam(mat, [s * a, e + 0.03, q * b], [s * r, top + 0.03, 0], 0.14, tint, 0.34);
  }
  /**
   * A wall w × h standing on y = 0 and facing +z, its middle at x = 0, with openings cut in it. rows: [{ y, n, w, h, … }].
   *   n: how many, evenly · xs: or where · arch: round-topped · cell: which window (0-3) · deep · open: nothing in it (an arcade)
   *   shut: shutters that color · trim: the surround's color (false: none) · poly: the shape itself · peak: the gable over the wall · steps: crow-stepped
   */
  wall(mat, w, h, rows = [], { tint, peak = 0, steps = 0, trim = '#f2eee4', thick = 0, eave = 1.5, inside = '#8c877e' } = {}) {
    const a = w / 2;
    const S = new THREE.Shape();
    S.moveTo(-a, 0);
    S.lineTo(a, 0);
    S.lineTo(a, h);
    if (peak && steps) {
      for (let i = 0; i < steps; i++) {
        const y = h + ((i + 1) / steps) * peak + 0.45;
        S.lineTo(a * (1 - i / steps), y);
        S.lineTo(a * (1 - (i + 1) / steps) + (i === steps - 1 ? 0.5 : 0), y);
      }
      for (let i = steps - 1; i >= 0; i--) {
        const y = h + ((i + 1) / steps) * peak + 0.45;
        S.lineTo(-a * (1 - (i + 1) / steps) - (i === steps - 1 ? 0.5 : 0), y);
        S.lineTo(-a * (1 - i / steps), y);
      }
    } else if (peak) S.lineTo(0, h + peak);
    S.lineTo(-a, h);
    const holes = [];
    let pick = Math.round(w * 7 + h * 3);
    for (const R of rows) {
      const xs = R.xs || (R.poly ? [0] : Array.from({ length: R.n }, (_, i) => (((i + 0.5) / R.n) * 2 - 1) * a * (R.span || 1)));
      for (const x of xs) {
        const H = new THREE.Path();
        if (R.poly) {
          R.poly.forEach((p, i) => (i ? H.lineTo(...p) : H.moveTo(...p)));
        } else {
          const b = R.w / 2;
          H.moveTo(x - b, R.y);
          H.lineTo(x + b, R.y);
          if (R.arch) H.absarc(x, R.y + R.h - b, b, 0, Math.PI, false);
          else {
            H.lineTo(x + b, R.y + R.h);
            H.lineTo(x - b, R.y + R.h);
          }
        }
        H.closePath();
        S.holes.push(H);
        holes.push([R, x, H]);
      }
    }
    const put = (shape, z, m, color, uvOf) => {
      const G = new THREE.ShapeGeometry(shape, 8);
      const [p, ix] = [G.attributes.position, G.index];
      for (let i = 0; i < ix.count; i += 3) {
        const T = [0, 1, 2].map((k) => V(p.getX(ix.getX(i + k)), p.getY(ix.getX(i + k)), z));
        this.tri(m, T, T.map(uvOf), color, V(0, 0, 1));
      }
    };
    const s = STUFF[mat][0];
    put(S, 0, mat, tint, (v) => [v.x / s, v.y / s]);
    for (const [R, x, H] of holes) {
      const deep = R.deep ?? 0.28;
      const P = H.getPoints(8);
      const color = R.trim ?? trim;
      for (let i = 0; i < P.length - 1; i++) {
        const [p, q] = [P[i], P[i + 1]];
        if (p.distanceTo(q) < 1e-4) continue;
        this.face(R.open ? mat : 'plain', [[p.x, p.y, 0], [p.x, p.y, -deep], [q.x, q.y, -deep], [q.x, q.y, 0]], R.open ? inside : color && !R.poly ? color : inside);
      }
      if (!R.open) {
        const xs = P.map((p) => p.x);
        const ys = P.map((p) => p.y);
        const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
        const [i, j] = [(pick = (pick * 5 + 3) % 16) % 4, R.cell ?? 0];
        const [u0, v0] = [(i * CELL + 2) / 1024, 1 - ((j + 1) * CELL - 2) / 1024];
        const k = (CELL - 4) / 1024;
        put(new THREE.Shape(P), -deep, 'glass', R.glow || '#ffffff', (v) => [u0 + ((v.x - x0) / (x1 - x0)) * k, v0 + ((v.y - y0) / (y1 - y0)) * k]);
      }
      if (R.poly) continue;
      if (color) {
        const t = R.wide ?? 0.17;
        const b = R.w / 2;
        const z = 0.05;
        const side = R.arch ? R.h - b : R.h;
        for (const q of [-1, 1]) this.box('plain', t, side, 0.12, x + q * (b + t / 2), R.y, z, color);
        if (R.arch) {
          for (let i = 0; i < 10; i++) {
            const [c, d] = [(i / 10) * Math.PI, ((i + 1) / 10) * Math.PI];
            const at = (r, e) => [x + Math.cos(e) * r, R.y + side + Math.sin(e) * r, 0.11];
            this.face('plain', [at(b, c), at(b + t, c), at(b + t, d), at(b, d)], color);
          }
        } else this.box('plain', R.w + t * 2 + 0.12, t * 1.25, 0.2, x, R.y + R.h, z, color);
        if (!R.open && R.y > 0.3) this.box('plain', R.w + t * 2 + 0.2, 0.13, 0.34, x, R.y - 0.13, 0.1, color);
      }
      if (R.shut) for (const q of [-1, 1]) this.box('siding', R.w * 0.48, R.h + 0.06, 0.09, x + q * (R.w * 0.76 + 0.17), R.y - 0.03, 0.06, R.shut);
    }
    if (h > 1.5) this.face('shade', [[-a, 0, 0.03], [a, 0, 0.03], [a, 0.9, 0.03], [-a, 0.9, 0.03]], '#ffffff', [[0, 0.9], [1, 0.9], [1, 0], [0, 0]]);
    if (eave) this.face('shade', [[-a, h - eave, 0.03], [a, h - eave, 0.03], [a, h, 0.03], [-a, h, 0.03]], '#ffffff', [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  /** Four walls. front, back, side (or left, right): their openings. ends: 'x' / 'z', which way the ridge runs over gables `peak` high. */
  block(mat, w, d, h, { front = [], back = front, side = [], left = side, right = side, ends = null, peak = 0, steps = 0, ...o } = {}) {
    const g = (on) => (ends === on ? { ...o, peak, steps, eave: 0 } : o);
    this.at(0, 0, d / 2, 0, () => this.wall(mat, w, h, front, g('z')));
    this.at(0, 0, -d / 2, Math.PI, () => this.wall(mat, w, h, back, g('z')));
    this.at(w / 2, 0, 0, Math.PI / 2, () => this.wall(mat, d, h, right, g('x')));
    this.at(-w / 2, 0, 0, -Math.PI / 2, () => this.wall(mat, d, h, left, g('x')));
  }
  chimney(mat, x, z, y0, y1, w, d, tint, pots = 0, cap = '#cfc8ba') {
    this.box(mat, w, y1 - y0, d, x, y0, z, tint);
    this.box('plain', w + 0.3, 0.22, d + 0.3, x, y1 - 0.5, z, cap);
    this.box('plain', w + 0.36, 0.2, d + 0.36, x, y1, z, cap);
    for (let i = 0; i < pots; i++) this.turned('plain', [[0.2, y1 + 0.2], [0.16, y1 + 0.9], [0.2, y1 + 0.95], [0.001, y1 + 0.95]], x + ((i + 0.5) / pots - 0.5) * w, z, '#b9744f', 8);
  }
  column(x, z, h, r, tint, n = 12) {
    this.box('plain', r * 2.7, 0.2, r * 2.7, x, 0, z, tint);
    this.turned('plain', [[r * 1.2, 0.2], [r, 0.42], [r, h * 0.4], [r * 0.84, h - 0.34], [r * 1.1, h - 0.24], [r * 1.24, h - 0.18]], x, z, tint, n);
    this.box('plain', r * 2.7, 0.18, r * 2.7, x, h - 0.18, z, tint);
  }
  /** A railing from (x0, z0) to (x1, z1): a rail top and bottom with balusters, or plain timber, or stone. */
  rail(x0, z0, x1, z1, y, tint, { h = 1, gap = 0.3, t = 0.07, mat = 'plain' } = {}) {
    this.beam(mat, [x0, y + h, z0], [x1, y + h, z1], 0.11, tint, 0.16);
    this.beam(mat, [x0, y + 0.16, z0], [x1, y + 0.16, z1], 0.09, tint, 0.1);
    const l = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.round(l / gap);
    const turn = Math.atan2(z0 - z1, x1 - x0);
    for (let i = 1; i < n; i++) this.at(x0 + ((x1 - x0) * i) / n, y + 0.18, z0 + ((z1 - z0) * i) / n, turn, () => { for (const s of [1, -1]) this.face(mat, [[-t / 2 * s, 0, 0], [t / 2 * s, 0, 0], [t / 2 * s, h - 0.18, 0], [-t / 2 * s, h - 0.18, 0]], tint); });
  }
  /** A window standing up out of a roof, its little gable facing you. back: how far its roof runs into the slope. */
  dormer(w, h, back, { mat = 'siding', tint = '#f2eee4', roof = 'slate', top, trim = '#f2eee4', cell = 0, pitch = 0.55, arch = false } = {}) {
    const rise = w * pitch;
    this.wall(mat, w, h, [{ y: h * 0.14, xs: [0], w: w * 0.56, h: h * 0.8, cell, arch, wide: 0.12, deep: 0.14 }], { tint, peak: rise, trim, eave: 0 });
    this.at(w / 2, 0, -back / 2, Math.PI / 2, () => this.face(mat, [[-back / 2, 0, 0], [back / 2, 0, 0], [back / 2, h, 0], [-back / 2, h, 0]], tint));
    this.at(-w / 2, 0, -back / 2, -Math.PI / 2, () => this.face(mat, [[-back / 2, 0, 0], [back / 2, 0, 0], [back / 2, h, 0], [-back / 2, h, 0]], tint));
    this.at(0, h, -back / 2, Math.PI / 2, () => this.roof(roof, back, w, rise, { tint: top, edge: trim, over: 0.25, cap: false }));
  }
  steps(w, x, z, y, tint, n = 4) {
    for (let i = 0; i < n; i++) this.box('ashlar', w, y * (1 - i / n) + 3, 0.5 * (i + 1), x, -3, z + 0.25 * (i + 1), tint);
  }
  hedge(w, x, z, y = 0, h = 0.9, d = 0.9) {
    this.box('hedge', w, h + 3, d, x, y - 3, z, '#ffffff');
  }
  umbrella(x, z, y, tint) {
    this.turned('plain', [[0.05, y], [0.05, y + 2.6]], x, z, '#8a6a48', 5);
    this.turned('plain', [[1.7, y + 2.15], [1.68, y + 2.28], [0.001, y + 2.95]], x, z, tint, 8);
    this.turned('plain', [[0.001, y + 2.8], [1.66, y + 2.16]], x, z, '#8d8676', 8);
    this.turned('plain', [[0.6, y + 0.78], [0.6, y + 0.84], [0.001, y + 0.84]], x, z, '#efe9dc', 10);
    for (let i = 0; i < 4; i++) this.box('plain', 0.45, 0.5, 0.45, x + Math.sin(i * 1.571 + 0.5) * 1.05, y, z + Math.cos(i * 1.571 + 0.5) * 1.05, '#6b5a48', i);
  }
  /** Everything as meshes. */
  done() {
    const out = [];
    for (const name in this.g) {
      const q = this.g[name];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(q.c, 3));
      out.push([g, name]);
    }
    return out;
  }
}

const KINDS = {
  /** An American club: a tall middle with dormers and a cupola, wings out to gabled ends, and one long porch on white columns. */
  club(k, { wall = 'siding', tint = '#f4f1e9', roof = 'slate', top = '#6a7078', trim = '#f6f3ea', shut = '#2f4238', base = 'rubble', foot = '#b3a998', stack = '#a4604a' } = {}) {
    const Y = 1;
    k.box(base, 55, 8, 15, 0, -7, 0, foot);
    k.box(base, 38, 8, 7, 0, -7, 9.5, foot);
    k.box('plain', 38.4, 0.14, 7.4, 0, Y - 0.06, 9.5, '#cbbfa8');
    const o = { tint, trim };
    const W = { w: 1.25, h: 2.1, cell: 0, shut };
    k.at(0, Y, 0, 0, () => {
      // the middle
      k.block(wall, 21, 12, 7.8, { ...o, front: [{ y: 0.1, n: 5, w: 1.9, h: 2.9, cell: 1 }, { ...W, y: 4.7, n: 6 }], side: [{ ...W, y: 1, n: 3 }, { ...W, y: 4.7, n: 3 }], ends: 'x', peak: 4.8 });
      k.at(0, 7.8, 0, 0, () => k.roof(roof, 21, 12, 4.8, { tint: top, edge: trim }));
      k.box('plain', 21.3, 0.35, 12.3, 0, 7.45, 0, trim);
      // (the gable over the middle of it)
      k.at(0, 7.8, 6.1, 0, () => {
        k.wall(wall, 7.6, 0.1, [], { ...o, peak: 2.9, eave: 0 });
        for (let i = 0; i < 16; i++) { const [a, b] = [(i / 16) * 6.2832, ((i + 1) / 16) * 6.2832]; k.face('plain', [[0, 1.15, 0.05], [Math.cos(a) * 0.72, 1.15 + Math.sin(a) * 0.72, 0.05], [Math.cos(b) * 0.72, 1.15 + Math.sin(b) * 0.72, 0.05]], trim); k.face('glass', [[0, 1.15, 0.08], [Math.cos(a) * 0.55, 1.15 + Math.sin(a) * 0.55, 0.08], [Math.cos(b) * 0.55, 1.15 + Math.sin(b) * 0.55, 0.08]], '#ffffff', [[0.62, 0.37], [0.62 + Math.cos(a) * 0.1, 0.37 + Math.sin(a) * 0.1], [0.62 + Math.cos(b) * 0.1, 0.37 + Math.sin(b) * 0.1]]); }
        k.at(0, 0, -2.6, Math.PI / 2, () => k.roof(roof, 6, 7.6, 2.9, { tint: top, edge: trim, over: 0.5 }));
      });
      for (const x of [-7.6, 7.6]) k.at(x, 8.7, 4.6, 0, () => k.dormer(1.9, 1.9, 3.6, { mat: wall === 'brick' ? 'siding' : wall, tint: wall === 'brick' ? trim : tint, roof, top, trim }));
      // the cupola
      k.at(0, 12.1, 0, 0, () => {
        k.box('plain', 2.9, 1.3, 2.9, 0, 0, 0, trim);
        k.at(0, 1.3, 0, 0, () => k.block('siding', 2.2, 2.2, 1.9, { tint: trim, trim, front: [{ y: 0.3, n: 2, w: 0.66, h: 1.35, cell: 0, arch: true, wide: 0.08 }], side: [{ y: 0.3, n: 2, w: 0.66, h: 1.35, cell: 0, arch: true, wide: 0.08 }], eave: 0.5 }));
        k.box('plain', 2.7, 0.18, 2.7, 0, 3.2, 0, trim);
        k.turned('seam', [[1.62, 3.38], [1.35, 3.9], [0.7, 4.5], [0.14, 5.1], [0.05, 5.3]], 0, 0, '#7f9a8c', 8, 0.3927);
        k.turned('plain', [[0.04, 5.2], [0.04, 6.6], [0.001, 6.7]], 0, 0, '#c9a552', 5);
        k.beam('plain', [-0.6, 6.1, 0], [0.7, 6.1, 0], 0.06, '#c9a552');
      });
      for (const x of [-9.3, 9.3]) k.chimney('brick', x, -1.6, 8, 14.4, 1.3, 1.9, stack, 3);
      for (const s of [-1, 1]) {
        k.at(s * 14.6, 0, -0.6, 0, () => {
          k.block(wall, 9, 10, 4.5, { ...o, front: [{ y: 0.1, n: 3, w: 1.7, h: 2.8, cell: 1 }], side: [] });
          k.at(0, 4.5, 0, 0, () => k.roof(roof, 10.4, 10, 3.8, { tint: top, edge: trim }));
          k.at(0, 5.2, 4, 0, () => k.dormer(1.8, 1.7, 3.2, { mat: 'siding', tint: wall === 'brick' ? trim : tint, roof, top, trim }));
        });
        k.at(s * 22.8, 0, 0.6, 0, () => {
          const bay = [{ y: 1, xs: [0], w: 2.3, h: 3.1, cell: 1, arch: true }, { y: 1, xs: [-2.35, 2.35], w: 1, h: 2.1, cell: 0 }];
          k.block(wall, 8, 13.4, 4.9, { ...o, front: bay, side: [{ ...W, y: 1.1, n: 4 }], ends: 'z', peak: 4 });
          k.at(0, 4.9, 0, Math.PI / 2, () => k.roof(roof, 13.4, 8, 4, { tint: top, edge: trim }));
          k.hedge(7.2, 0, 7.5, -0.5);
        });
      }
      // the porch
      k.face('plain', [[-18.6, 3.66, 5.9], [18.6, 3.66, 5.9], [18.6, 3.66, 11.4], [-18.6, 3.66, 11.4]], '#7f8f96');
      k.face('shade', [[-18.6, 0.05, 6.06], [18.6, 0.05, 6.06], [18.6, 3.7, 6.06], [-18.6, 3.7, 6.06]], '#ffffff', [[0, 0.2], [1, 0.2], [1, 1], [0, 1]]);
      k.box('plain', 37.6, 0.62, 0.5, 0, 3.55, 11.3, trim);
      k.slope(roof === 'slate' ? 'seam' : roof, [[-19, 4.25, 11.9], [19, 4.25, 11.9], [19, 5.1, 5.7], [-19, 5.1, 5.7]], roof === 'slate' ? '#8b959b' : top, trim, 0.16);
      const n = 12;
      for (let i = 0; i <= n; i++) {
        const x = -18.3 + (36.6 * i) / n;
        k.column(x, 11.3, 3.55, 0.21, trim);
        if (i < n && Math.abs(i - 5.5) > 0.6) k.rail(x + 0.25, 11.3, x + 36.6 / n - 0.25, 11.3, 0, trim);
      }
      k.steps(5.6, 0, 12.9, Y, '#d8d0c0');
      for (const s of [-1, 1]) k.hedge(15, s * 11, 13.6, -0.6, 0.8);
    });
  },
  /** Spanish and Mediterranean: clay tile, thick plaster or stone walls, an arcade, a square tower, a timber pergola. */
  villa(k, { wall = 'stucco', tint = '#f4ecdc', top = '#c8714c', trim = '#e6dac4', shut = null, wood = '#6a4630', foot = '#b9a88c', cell = 2, tower = true } = {}) {
    const Y = 0.9;
    k.box('rubble', 54, 8, 15, 2, -7.1, 0, foot);
    k.box('rubble', 46, 8, 8, 2, -7.1, 10, foot);
    k.box('ashlar', 46.3, 0.16, 8.3, 2, Y - 0.1, 10, '#d6c6a6');
    const o = { tint, trim: null, inside: trim };
    const win = { w: 1.2, h: 2, cell, shut, deep: 0.42, trim: wall === 'rubble' ? trim : null };
    const tails = (w, d, y) => {
      for (const s of [-1, 1]) for (let i = 0; i <= w / 0.95; i++) k.box('boards', 0.16, 0.2, 0.9, -w / 2 + i * 0.95, y - 0.28, s * (d / 2 + 0.42), wood);
    };
    k.at(0, Y, 0, 0, () => {
      k.at(-4, 0, 0, 0, () => {
        k.block(wall, 18, 11.4, 7.5, { ...o, front: [{ y: 0, n: 4, w: 1.8, h: 2.8, cell: 2, deep: 0.4 }, { ...win, y: 4.7, n: 5 }], side: [{ ...win, y: 1, n: 3 }, { ...win, y: 4.7, n: 3 }] });
        tails(18, 11.4, 7.5);
        k.at(0, 7.5, 0, 0, () => k.roof('tile', 18, 11.4, 2.7, { tint: top, edge: wood, over: 0.95, hip: 5.7 }));
        // the arcade
        k.at(0, 0, 9.6, 0, () => k.wall(wall, 18, 4, [{ y: 0, n: 5, w: 2.5, h: 3.15, arch: true, open: true, deep: 0.6, trim: null }], { ...o, eave: 0.7 }));
        for (const s of [-1, 1]) k.at(s * 9, 0, 7.7, (s * Math.PI) / 2, () => k.wall(wall, 3.9, 4, [{ y: 0, n: 1, w: 2.3, h: 3.05, arch: true, open: true, deep: 0.5, trim: null }], { ...o, eave: 0.7 }));
        k.face('boards', [[-9, 3.96, 5.7], [9, 3.96, 5.7], [9, 3.96, 9.5], [-9, 3.96, 9.5]], '#7a5a40');
        k.face('shade', [[-9, 0.05, 5.78], [9, 0.05, 5.78], [9, 3.9, 5.78], [-9, 3.9, 5.78]], '#ffffff', [[0, 0.1], [1, 0.1], [1, 1], [0, 1]]);
        k.slope('tile', [[-9.5, 4.05, 10.4], [9.5, 4.05, 10.4], [9.5, 5.2, 5.6], [-9.5, 5.2, 5.6]], top, wood, 0.2);
      });
      if (tower) k.at(8.2, 0, 1.2, 0, () => {
        k.block(wall, 6.4, 6.4, 12, { ...o, front: [{ ...win, y: 1, xs: [0] }, { ...win, y: 5, xs: [0], w: 1.3, h: 2.2, arch: true, shut: null }, { y: 9, n: 3, w: 1.1, h: 2, arch: true, cell: 2, deep: 0.5, trim: null }], side: [{ y: 9, n: 3, w: 1.1, h: 2, arch: true, cell: 2, deep: 0.5, trim: null }] });
        for (const y of [8.3, 11.75]) k.box('plain', 6.7, 0.24, 6.7, 0, y, 0, trim);
        k.at(0, 12, 0, 0, () => k.roof('tile', 6.4, 6.4, 1.9, { tint: top, edge: wood, over: 0.8, hip: 3.2 }));
        tails(6.4, 6.4, 12);
        k.turned('plain', [[0.05, 14], [0.04, 16], [0.001, 16]], 0, 0, '#3a3430', 5);
      });
      k.at(tower ? 19.4 : 15, 0, -0.4, 0, () => {
        k.block(wall, tower ? 16 : 20, 10, 4.4, { ...o, front: [{ y: 0.5, n: 4, w: 1.8, h: 2.9, arch: true, cell: 2, deep: 0.45, trim: wall === 'rubble' ? trim : null }], side: [{ ...win, y: 1, n: 3 }] });
        tails(tower ? 16 : 20, 10, 4.4);
        k.at(0, 4.4, 0, 0, () => k.roof('tile', tower ? 16 : 20, 10, 2.5, { tint: top, edge: wood, over: 0.9, hip: 5 }));
        // the pergola
        for (let i = 0; i < 5; i++) for (const z of [6, 9.6]) k.box(wall, 0.62, 3, 0.62, -6.8 + i * 3.4, 0, z, tint);
        for (const z of [6, 9.6]) k.beam('boards', [-7.8, 3.15, z], [7.8, 3.15, z], 0.3, wood, 0.22);
        for (let i = 0; i < 18; i++) k.beam('boards', [-7.4 + i * 0.87, 3.4, 5.2], [-7.4 + i * 0.87, 3.4, 10.6], 0.2, wood, 0.11);
        for (const [x, z] of [[-4.6, 8], [0.6, 7.8], [5, 8.1]]) k.umbrella(x, z - 0.2, -0.2, tint);
      });
      k.at(-18.2, 0, 1, 0, () => {
        k.block(wall, 10.4, 13, 4.7, { ...o, front: [{ y: 0.3, xs: [0], w: 2.6, h: 3.6, arch: true, cell: 2, deep: 0.5, trim: wall === 'rubble' ? trim : null }, { ...win, y: 1, xs: [-3.6, 3.6], w: 1, h: 1.9, shut: null }], side: [{ ...win, y: 1, n: 4 }], ends: 'z', peak: 2.6 });
        k.at(0, 4.7, 0, Math.PI / 2, () => k.roof('tile', 13, 10.4, 2.6, { tint: top, edge: wood, over: 0.8 }));
      });
      for (const [x, z, y] of [[-10.4, -2, 11.6], [-1, -3, 11.4], [24, -2, 8.6]]) {
        k.box(wall, 1.3, y - 4, 1.3, x, 4, z, tint);
        k.box('plain', 1.6, 0.16, 1.6, x, y - 0.3, z, trim);
        k.at(x, y + 0.3, z, 0, () => k.roof('tile', 1.3, 1.3, 0.45, { tint: top, edge: wood, over: 0.2, hip: 0.65, cap: false }));
      }
      // the terrace wall, its steps and planting
      for (const [a, b] of [[-20.6, -6.6], [-1.4, 24.6]]) {
        k.box(wall, b - a, 1.5, 0.4, (a + b) / 2, -0.6, 13.8, tint);
        k.box('plain', b - a + 0.1, 0.13, 0.62, (a + b) / 2, 0.9, 13.8, trim);
        k.hedge(b - a - 1, (a + b) / 2, 14.7, -0.8, 0.9);
      }
      k.steps(5, -4, 13.6, Y, '#d6c6a6');
    });
  },
  /** A mountain lodge: a great hall with a wall of glass under a timbered gable, stone chimneys, long wings with decks. */
  lodge(k, { tint = '#e0ac78', boards = '#c89a6c', roof = 'shake', top = '#aba497', stone = '#d6d1c6', wood = '#9a6c48', trim = '#5a4232', edge = '#7a5840' } = {}) {
    const Y = 1.2;
    k.box('rubble', 52, 9, 13, 0, -7.8, -1, stone);
    k.box('rubble', 50, 9, 6, 0, -7.8, 7.4, stone);
    k.box('rubble', 17, 9, 8, 0, -7.8, 10, stone);
    k.at(0, Y, 0, 0, () => {
      // the hall
      const [W, D, H, R] = [15, 17, 6, 8];
      const s = R / (W / 2);
      const pane = (a, b, y0) => ({ poly: [[a, y0], [b, y0], [b, H + R - Math.abs(b) * s - 0.95], [a, H + R - Math.abs(a) * s - 0.95]], cell: 3, deep: 0.3 });
      const big = [{ y: 0.15, n: 4, w: 2.5, h: 2.8, cell: 3, span: 0.78, trim }, { y: 3.35, n: 4, w: 2.5, h: 2.4, cell: 3, span: 0.78, trim }, pane(-5, -2.65, 6.2), pane(-2.35, -0.15, 6.2), pane(0.15, 2.35, 6.2), pane(2.65, 5, 6.2)];
      k.at(0, 0, 3, 0, () => {
        k.block('logs', W, D, H, { tint, trim, front: big, back: [], side: [{ y: 1.2, n: 4, w: 1.5, h: 2.2, cell: 2 }], ends: 'z', peak: R });
        k.at(0, H, 0, Math.PI / 2, () => k.roof(roof, D + 1.6, W, R, { tint: top, edge, over: 1.3 }));
        // (stone piers up the corners, and the truss out in front under the eaves)
        for (const x of [-1, 1]) k.box('rubble', 1.5, H + 0.2, 1.5, x * (W / 2 - 0.35), 0, D / 2 + 0.1, stone);
        const z = D / 2 + 1.5;
        const y = (x) => H + R - Math.abs(x) * s - 0.35;
        for (const q of [-1, 1]) {
          k.beam('boards', [q * 8.4, y(8.4), z], [0, y(0), z], 0.55, wood, 0.42);
          k.beam('boards', [q * 2.9, y(2.9) - 0.1, z], [0, H + 2.5, z], 0.36, wood, 0.34);
          k.box('boards', 0.6, H + 0.9, 0.6, q * 7.2, 0, z, wood);
          k.beam('boards', [q * 7.2, H - 1.3, z], [q * 5.2, H + 0.75, z], 0.32, wood, 0.3);
        }
        k.beam('boards', [-7.6, H + 0.75, z], [7.6, H + 0.75, z], 0.5, wood, 0.42);
        k.beam('boards', [0, H + 0.9, z], [0, y(0), z], 0.44, wood, 0.4);
      });
      for (const q of [-1, 1]) {
        k.at(q * 16, 0, -0.5, 0, () => {
          k.block('rubble', 17, 11, 3.5, { tint: stone, trim, front: [{ y: 0.1, n: 5, w: 1.9, h: 2.7, cell: 3 }], side: [{ y: 0.9, n: 3, w: 1.4, h: 1.9, cell: 2 }] });
          k.at(0, 3.5, 0, 0, () => k.block('boards', 17, 11, 2.9, { tint: boards, trim, front: [{ y: 0.7, n: 5, w: 1.4, h: 1.7, cell: 2 }], side: [{ y: 0.7, n: 3, w: 1.3, h: 1.7, cell: 2 }], ends: 'x', peak: 5 }));
          k.box('boards', 17.3, 0.34, 11.3, 0, 3.35, 0, wood);
          k.at(0, 6.4, 0, 0, () => k.roof(roof, 17, 11, 5, { tint: top, edge, over: 1.1 }));
          for (const x of [-4.4, 4.4]) k.at(x, 7.4, 4.4, 0, () => k.dormer(2.5, 2, 3.8, { mat: 'boards', tint: boards, roof, top, trim: wood, cell: 2, pitch: 0.62 }));
          // the deck and its roof posts
          k.box('boards', 16.6, 0.2, 5, 0, -0.1, 8, '#9a7a58');
          for (let i = 0; i <= 4; i++) {
            k.box('boards', 0.42, 3.3, 0.42, -8 + i * 4, 0, 10.1, wood);
            if (i < 4) k.rail(-7.8 + i * 4, 10.1, -4.2 + i * 4, 10.1, 0, wood, { mat: 'boards', gap: 0.34 });
          }
          k.beam('boards', [-8.6, 3.4, 10.1], [8.6, 3.4, 10.1], 0.4, wood, 0.34);
          k.slope(roof, [[-8.9, 3.6, 10.8], [8.9, 3.6, 10.8], [8.9, 4.7, 5.3], [-8.9, 4.7, 5.3]], top, edge, 0.2);
          k.face('shade', [[-8.4, 0.05, 5.58], [8.4, 0.05, 5.58], [8.4, 3.4, 5.58], [-8.4, 3.4, 5.58]], '#ffffff', [[0, 0.15], [1, 0.15], [1, 1], [0, 1]]);
        });
        k.chimney('rubble', q * 9.2, -2.4, 0, 15.6, 2.4, 2, stone, 0, '#8d877c');
      }
      k.chimney('rubble', 21.5, -2, 4, 13.2, 1.8, 1.6, stone, 0, '#8d877c');
      k.steps(6, 0, 14.2, Y, '#a8a298');
    });
  },
  /** A Scottish stone house: crow-stepped gables, slates, chimneys with their pots, tall bays. */
  manor(k, { tint = '#ded6c8', top = '#8a919c', trim = '#d8d2c4', foot = '#a39c90' } = {}) {
    const Y = 0.8;
    k.box('rubble', 44, 8, 14, 3, -7.2, 0, foot);
    k.box('rubble', 40, 8, 6, 1, -7.2, 8.6, foot);
    k.box('hedge', 40.2, 0.14, 6.2, 1, Y - 0.06, 8.6, '#c9d8a8');
    const o = { tint, trim };
    const W = { w: 1.15, h: 2.15, cell: 0, wide: 0.2 };
    const caps = (w, h, peak, steps) => {
      for (const q of [-1, 1]) for (let i = 0; i < steps; i++) k.box('plain', w / 2 / steps + 0.2, 0.14, 0.86, q * (w / 2) * (1 - (i + 0.5) / steps), h + ((i + 1) / steps) * peak + 0.45, -0.28, trim);
    };
    k.at(0, Y, 0, 0, () => {
      k.block('rubble', 25, 10.6, 7.5, { ...o, front: [{ ...W, y: 1, xs: [-10.8, -4, 4, 10.8] }, { y: 0.1, xs: [0], w: 1.7, h: 2.9, cell: 1, arch: true, wide: 0.3 }, { ...W, y: 4.6, xs: [-10.8, -3, 0, 3, 10.8], h: 1.9 }], side: [{ ...W, y: 1, n: 3 }, { ...W, y: 4.6, n: 3, h: 1.9 }], ends: 'x', peak: 5.2, steps: 8 });
      for (const q of [-1, 1]) k.at(q * 12.5, 0, 0, (q * Math.PI) / 2, () => caps(10.6, 7.5, 5.2, 8));
      k.at(0, 7.5, 0, 0, () => k.roof('slate', 23.6, 10.6, 5.2, { tint: top, edge: '#7d7870', over: 0.3 }));
      for (const q of [-1, 1]) {
        // the bays, each with its own stepped gable, and a stone window standing out at the foot of it
        k.at(q * 7.4, 0, 6.4, 0, () => {
          k.block('rubble', 5.8, 4, 7.9, { ...o, back: [], front: [{ ...W, y: 4.9, n: 2, span: 0.66, h: 2 }, { y: 8.6, xs: [0], w: 0.7, h: 1.2, cell: 0, wide: 0.16 }], side: [{ ...W, y: 4.9, n: 1, w: 0.9, h: 1.9 }], ends: 'z', peak: 3.9, steps: 6 });
          k.at(0, 0, 2, 0, () => caps(5.8, 7.9, 3.9, 6));
          k.at(0, 7.9, -1.9, Math.PI / 2, () => k.roof('slate', 7.2, 5.8, 3.9, { tint: top, edge: '#7d7870', over: 0.2 }));
          k.at(0, 0, 2, 0, () => {
            const P = [[-2.3, 0], [-1.5, 1.3], [1.5, 1.3], [2.3, 0]];
            for (let i = 0; i < 3; i++) {
              const [[a, b], [c, d]] = [P[i], P[i + 1]];
              const l = Math.hypot(c - a, d - b);
              k.at((a + c) / 2, 0, (b + d) / 2, Math.atan2(-(d - b), c - a), () => k.wall('ashlar', l, 3.7, [{ y: 0.9, n: i === 1 ? 2 : 1, w: i === 1 ? 1.1 : 0.9, h: 2.1, cell: 0, trim: null, deep: 0.16 }], { tint: '#d6cebf', eave: 0.4 }));
            }
            k.face('slate', [[-2.5, 3.7, 0], [-1.6, 3.7, 1.45], [-1, 4.6, 0]], top);
            k.face('slate', [[-1.6, 3.7, 1.45], [1.6, 3.7, 1.45], [1, 4.6, 0], [-1, 4.6, 0]], top);
            k.face('slate', [[1.6, 3.7, 1.45], [2.5, 3.7, 0], [1, 4.6, 0]], top);
          });
        });
        k.chimney('ashlar', q * 12, 0, 11.4, 15.3, 1.3, 3, '#c4bcae', 4, trim);
      }
      for (const x of [-2.2, 2.2]) k.at(x, 8.1, 4.5, 0, () => k.dormer(1.9, 1.7, 3, { mat: 'rubble', tint, roof: 'slate', top, trim }));
      k.chimney('ashlar', 0, -0.4, 12, 15, 1.2, 2.4, '#c4bcae', 3, trim);
      // the lower wing
      k.at(19, 0, -0.6, 0, () => {
        k.block('rubble', 13, 8.6, 4.2, { ...o, front: [{ ...W, y: 1, n: 4, h: 1.9 }], side: [{ ...W, y: 1, n: 2, h: 1.9 }], ends: 'x', peak: 3.9, steps: 6 });
        k.at(6.5, 0, 0, Math.PI / 2, () => caps(8.6, 4.2, 3.9, 6));
        k.at(0, 4.2, 0, 0, () => k.roof('slate', 12.4, 8.6, 3.9, { tint: top, edge: '#7d7870', over: 0.3 }));
        for (const x of [-3, 3]) k.at(x, 4.9, 3.4, 0, () => k.dormer(1.7, 1.5, 2.6, { mat: 'rubble', tint, roof: 'slate', top, trim }));
        k.chimney('ashlar', 6, 0, 7, 10.2, 1.1, 2, '#c4bcae', 3, trim);
      });
      k.box('rubble', 15, 1.4, 0.5, -11, -0.6, 11.3, tint);
      k.box('rubble', 15, 1.4, 0.5, 13, -0.6, 11.3, tint);
      for (const x of [-11, 13]) k.box('plain', 15.2, 0.14, 0.7, x, 0.8, 11.3, trim);
      k.steps(4.6, 1, 11.2, Y, '#c4bcae');
    });
  },
  /** A French country house: long and level, tall windows, a pedimented middle, square pavilions at the ends, steep slates and stone dormers. */
  chateau(k, { tint = '#efe3c8', stone = '#e2d6ba', top = '#64707f', trim = '#f3ead4', foot = '#c4b798' } = {}) {
    const Y = 1.6;
    k.box('ashlar', 66, 9, 20, 0, -7.4, 0, foot);
    k.box('ashlar', 62, 9, 9, 0, -7.4, 13.6, foot);
    k.box('stucco', 62.3, 0.16, 9.3, 0, Y - 0.1, 13.6, '#dccfae');
    const o = { tint, trim };
    const low = { y: 0.2, w: 1.5, h: 3.3, cell: 1, wide: 0.24 };
    const high = { y: 5.1, w: 1.4, h: 2.8, cell: 1, wide: 0.22 };
    const quoins = (w, d, h) => {
      for (const a of [-1, 1]) for (const b of [-1, 1]) for (let i = 0; i < h / 0.62; i++) { const t = i % 2 ? 0.62 : 0.95; k.box('ashlar', t, 0.56, i % 2 ? 0.95 : 0.62, a * (w / 2 - t / 2 + 0.07), i * 0.62, b * (d / 2 - (i % 2 ? 0.475 : 0.31) + 0.07), stone); }
    };
    const bands = (w, d, h) => {
      k.box('plain', w + 0.3, 0.26, d + 0.3, 0, 4.25, 0, trim);
      k.box('plain', w + 0.5, 0.3, d + 0.5, 0, h - 0.55, 0, trim);
      k.box('plain', w + 1, 0.26, d + 1, 0, h - 0.22, 0, trim);
    };
    const stone2 = (x, y, z) => k.at(x, y, z, 0, () => {
      k.wall('ashlar', 1.9, 2.2, [{ y: 0.2, xs: [0], w: 1.1, h: 1.9, arch: true, cell: 0, wide: 0.12, deep: 0.16 }], { tint: stone, trim, eave: 0, peak: 0.62 });
      for (const s of [-1, 1]) k.at(s * 0.95, 0, -1.3, (s * Math.PI) / 2, () => k.face('slate', [[-1.3, 0, 0], [1.3, 0, 0], [1.3, 2.2, 0], [-1.3, 2.2, 0]], top));
      k.at(0, 2.2, -1.25, Math.PI / 2, () => k.roof('slate', 2.7, 1.9, 0.62, { tint: top, edge: trim, over: 0.16, cap: false }));
    });
    k.at(0, Y, 0, 0, () => {
      k.block('stucco', 42, 12, 8.8, { ...o, front: [{ ...low, xs: [-15.6, -12.8, -10, -7.2, 7.2, 10, 12.8, 15.6] }, { ...high, xs: [-15.6, -12.8, -10, -7.2, 7.2, 10, 12.8, 15.6] }] });
      bands(42, 12, 8.8);
      k.at(0, 8.8, 0, 0, () => k.roof('slate', 42, 12, 6.4, { tint: top, edge: '#8b8f92', over: 0.3, hip: 4 }));
      for (const x of [-14.2, -10, 10, 14.2]) stone2(x, 9.3, 5.4);
      // the middle
      k.at(0, 0, 0.9, 0, () => {
        k.block('ashlar', 11, 14.4, 9.6, { ...o, tint: stone, front: [{ y: 0.1, xs: [0], w: 2, h: 3.7, arch: true, cell: 1, wide: 0.3 }, { ...low, xs: [-3.5, 3.5] }, { ...high, y: 5.2, xs: [-3.5, 0, 3.5], h: 3 }] });
        bands(11, 14.4, 9.6);
        for (const x of [-5.1, -1.8, 1.8, 5.1]) { k.box('plain', 0.62, 8.9, 0.22, x, 0, 7.28, trim); k.box('plain', 0.9, 0.3, 0.34, x, 8.5, 7.3, trim); }
        k.at(0, 9.6, 7.3, 0, () => k.wall('ashlar', 11.6, 0.05, [], { tint: stone, peak: 2.3, eave: 0 }));
        for (const s of [-1, 1]) k.beam('plain', [s * 6.1, 9.66, 7.45], [0, 12.1, 7.45], 0.34, trim, 0.5);
        k.box('plain', 12.2, 0.3, 0.55, 0, 9.5, 7.4, trim);
        k.at(0, 9.6, 0, 0, () => k.roof('slate', 11, 14.4, 8.2, { tint: top, edge: '#8b8f92', over: 0.3, hip: 4.4 }));
      });
      for (const s of [-1, 1]) {
        k.at(s * 25.4, 0, 1, 0, () => {
          k.block('stucco', 9.6, 15.4, 9.2, { ...o, front: [{ ...low, n: 2, span: 0.72 }, { ...high, n: 2, span: 0.72 }], side: [{ ...low, n: 4 }, { ...high, n: 4 }] });
          quoins(9.6, 15.4, 8.6);
          bands(9.6, 15.4, 9.2);
          k.at(0, 9.2, 0, 0, () => {
            k.at(0, 0, 0, Math.PI / 2, () => k.roof('slate', 15.4, 9.6, 8.4, { tint: top, edge: '#8b8f92', over: 0.3, hip: 4.2 }));
            k.turned('plain', [[0.1, 8.5], [0.05, 9.6], [0.16, 9.8], [0.001, 10.4]], 0, 3.4, '#9a8a58', 6);
          });
          stone2(0, 9.7, 7);
        });
        k.chimney('ashlar', s * 18.6, -1, 10, 18, 1.4, 2.6, stone, 3, trim);
        k.chimney('ashlar', s * 6.6, -2, 10, 18.4, 1.3, 2.4, stone, 3, trim);
      }
      // the terrace: a stone balustrade, clipped box, and the steps down
      for (const s of [-1, 1]) {
        k.box('ashlar', 25, 0.3, 0.5, s * 17.6, -0.05, 17.7, trim);
        k.box('ashlar', 25, 0.2, 0.6, s * 17.6, 0.95, 17.7, trim);
        for (let i = 0; i < 46; i++) k.turned('plain', [[0.08, 0.25], [0.15, 0.45], [0.07, 0.75], [0.11, 0.95]], s * 17.6 - 12.2 + i * 0.542, 17.7, trim, 5);
        for (const x of [5.2, 13.6, 22, 30]) { k.box('ashlar', 0.8, 1.35, 0.8, s * x, -0.05, 17.7, stone); k.turned('plain', [[0.2, 1.3], [0.42, 1.8], [0.3, 1.95]], s * x, 17.7, trim, 8); k.turned('hedge', [[0.1, 1.9], [0.5, 2.2], [0.5, 2.6], [0.001, 3]], s * x, 17.7, '#ffffff', 8); }
        for (const x of [9, 15, 21, 27]) k.turned('hedge', [[0.95, 0], [0.8, 1.2], [0.001, 3.4]], s * x, 12.6, '#ffffff', 10);
        k.hedge(23, s * 17.6, 15, 0, 0.6, 1);
      }
      k.steps(8, 0, 17.6, Y, trim, 6);
    });
  },
  /** An old working barn: board walls, a two-slope tin roof with cupolas, big braced doors, a stone foot and a silo. */
  barn(k, { tint = '#a5402e', top = '#a9b2b6', trim = '#f1ece0', foot = '#aaa294', silo = true } = {}) {
    const [W, D, H] = [14.5, 26, 6];
    k.at(-3, 0.6, 0, -0.62, () => {
      k.box('rubble', W + 0.5, 8, D + 0.5, 0, -7.6, 0, foot);
      const end = (y0) => {
        // (the gable the two slopes make)
        k.face('boards', [[-W / 2, H, 0], [W / 2, H, 0], [5.3, H + 4.3, 0], [0, H + 6.8, 0], [-5.3, H + 4.3, 0]], tint);
        k.box('plain', 0.22, 4.5, 0.1, 0, 0, 0.1, trim);
        // the big doors: boards, framed and braced in white
        for (const s of [-1, 1]) {
          k.box('boards', 2.5, 4.6, 0.16, s * 1.28, y0, 0.06, tint);
          for (const [a, b] of [[[0.1, 0], [2.48, 0]], [[0.1, 2.25], [2.48, 2.25]], [[0.1, 4.5], [2.48, 4.5]], [[0.1, 0], [0.1, 4.5]], [[2.48, 0], [2.48, 4.5]], [[0.1, 0], [2.48, 2.25]], [[2.48, 2.25], [0.1, 4.5]]]) k.beam('plain', [s * a[0], y0 + 0.1 + a[1] * 0.97, 0.18], [s * b[0], y0 + 0.1 + b[1] * 0.97, 0.18], 0.24, trim, 0.06);
        }
        k.beam('plain', [-3.4, 4.9, 0.22], [3.4, 4.9, 0.22], 0.16, '#4a4642', 0.12);
        k.box('plain', 1.9, 2.3, 0.08, 0, H + 1.2, 0.04, trim);
        k.box('boards', 1.6, 2, 0.1, 0, H + 1.35, 0.06, '#5a2a20');
        for (const s of [-1, 1]) for (const [a, b] of [[[W / 2 + 0.15, H - 0.1], [5.35, H + 4.35]], [[5.35, H + 4.35], [0, H + 6.95]]]) k.beam('plain', [s * a[0], a[1], 0.12], [s * b[0], b[1], 0.12], 0.34, trim, 0.1);
      };
      const win = [{ y: 2, n: 2, span: 1, xs: [-5.1, 5.1], w: 1.05, h: 1.5, cell: 0 }];
      k.block('boards', W, D, H, { tint, trim, front: win, back: win, side: [{ y: 2.4, n: 7, w: 1, h: 1.35, cell: 0 }], eave: 1.3 });
      k.at(0, 0, D / 2, 0, () => end(0));
      k.at(0, 0, -D / 2, Math.PI, () => end(0));
      const a = D / 2 + 0.9;
      for (const s of [1, -1]) {
        const q = (x, y, z) => [x * s, y, z * s];
        k.slope('seam', [q(W / 2 + 0.75, H - 0.75, a), q(W / 2 + 0.75, H - 0.75, -a), q(5.3, H + 4.5, -a), q(5.3, H + 4.5, a)], top, trim, 0.2);
        k.slope('seam', [q(5.45, H + 4.45, a), q(5.45, H + 4.45, -a), q(0, H + 7.05, -a), q(0, H + 7.05, a)], top, trim, 0.2);
        for (const c of [-1, 1]) k.box('plain', 0.34, H, 0.34, s * (W / 2), 0, c * (D / 2), trim);
      }
      k.beam('plain', [0, H + 7.1, -a], [0, H + 7.1, a], 0.14, '#8d969a', 0.5);
      for (const z of [-7, 7]) k.at(0, H + 6.5, z, 0, () => {
        k.block('siding', 1.8, 1.8, 2, { tint: trim, trim, front: [{ y: 0.7, n: 1, w: 1.1, h: 1, cell: 0, wide: 0.08 }], side: [{ y: 0.7, n: 1, w: 1.1, h: 1, cell: 0, wide: 0.08 }], eave: 0.4 });
        k.at(0, 2, 0, 0, () => k.roof('seam', 1.8, 1.8, 1.2, { tint: top, edge: trim, over: 0.3, hip: 0.9, cap: false }));
        k.turned('plain', [[0.04, 3.1], [0.03, 4.5]], 0, 0, '#3a3632', 5);
        k.beam('plain', [-0.5, 4.1, 0], [0.55, 4.1, 0], 0.09, '#3a3632', 0.05);
      });
      // a lean-to down the one side
      k.at(W / 2 + 2.2, 0, 2, 0, () => {
        k.block('boards', 4.4, 15, 3, { tint, trim, side: [{ y: 1.1, n: 4, w: 1.2, h: 1.2, cell: 0 }], eave: 0.8 });
        k.slope('seam', [[2.9, 2.95, 8], [2.9, 2.95, -8], [-2.3, 4.9, -8], [-2.3, 4.9, 8]], top, trim, 0.18);
        for (const z of [7.5, -7.5]) k.face('boards', z > 0 ? [[-2.2, 3, z], [2.2, 3, z], [-2.2, 4.7, z]] : [[2.2, 3, z], [-2.2, 3, z], [-2.2, 4.7, z]], tint);
      });
      if (silo) {
        k.turned('ashlar', [[2.6, -6], [2.6, 14.5]], -W / 2 - 3.6, -5, '#d5d2c9', 20);
        for (let y = 0.4; y < 14; y += 1.5) k.turned('plain', [[2.64, y], [2.67, y + 0.06], [2.64, y + 0.12]], -W / 2 - 3.6, -5, '#8c8a84', 20);
        k.turned('seam', [[2.75, 14.4], [2.55, 15.4], [1.9, 16.4], [0.9, 17.1], [0.001, 17.35]], -W / 2 - 3.6, -5, '#bcc4c8', 20);
      }
    });
  },
  /** A horse barn in the bluegrass: long, white and green, a clerestory of cupolas, stalls with their half doors open. */
  stable(k, { tint = '#f3efe4', top = '#55625a', trim = '#33503f', foot = '#b3aa9a' } = {}) {
    const [W, D, H] = [40, 13, 4.6];
    k.at(0, 0.5, 0, 0.16, () => {
      k.box('rubble', W + 0.6, 8, D + 0.6, 0, -7.6, 0, foot);
      const stalls = Array.from({ length: 10 }, (_, i) => -17.6 + i * 3.1 + (i > 4 ? 7.2 : 0));
      k.block('siding', W, D, H, { tint, trim, front: [{ y: 1.5, xs: stalls, w: 1.4, h: 1.5, cell: 2, wide: 0.14 }, { y: 0.02, xs: [0], w: 4, h: 4, arch: true, open: true, deep: 1.2, wide: 0.3 }], side: [{ y: 1.4, n: 2, w: 1.3, h: 1.6, cell: 2 }, { y: 0.02, xs: [0], w: 3, h: 3.4, cell: 2, span: 0.3 }], ends: 'x', peak: 4.6 });
      k.face('plain', [[-2, 0, D / 2 - 1.2], [2, 0, D / 2 - 1.2], [2, 4, D / 2 - 1.2], [-2, 4, D / 2 - 1.2]], '#2a2420');
      for (const x of stalls) {
        k.box('boards', 1.5, 1.42, 0.12, x, 0.04, D / 2 + 0.05, trim);
        k.box('siding', 0.72, 1.55, 0.1, x - 1.2, 1.48, D / 2 + 0.07, trim);
      }
      k.at(0, H, 0, 0, () => k.roof('slate', W, D, 4.6, { tint: top, edge: trim, over: 0.95 }));
      // the gable over the way through, and the clock in it
      k.at(0, H, D / 2 + 0.5, 0, () => {
        k.wall('siding', 7.4, 0.05, [], { tint, peak: 3.5, eave: 0 });
        for (let i = 0; i < 18; i++) { const [a, b] = [(i / 18) * 6.2832, ((i + 1) / 18) * 6.2832]; k.face('plain', [[0, 1.5, 0.05], [Math.cos(a) * 0.82, 1.5 + Math.sin(a) * 0.82, 0.05], [Math.cos(b) * 0.82, 1.5 + Math.sin(b) * 0.82, 0.05]], trim); k.face('plain', [[0, 1.5, 0.08], [Math.cos(a) * 0.68, 1.5 + Math.sin(a) * 0.68, 0.08], [Math.cos(b) * 0.68, 1.5 + Math.sin(b) * 0.68, 0.08]], '#fbf8ee'); }
        k.beam('plain', [0, 1.5, 0.1], [0, 2.05, 0.1], 0.07, '#22201c', 0.04);
        k.beam('plain', [0, 1.5, 0.1], [0.36, 1.62, 0.1], 0.07, '#22201c', 0.04);
        k.at(0, 0, -3, Math.PI / 2, () => k.roof('slate', 7.2, 7.4, 3.5, { tint: top, edge: trim, over: 0.5 }));
      });
      for (const x of [-13.5, 0, 13.5]) k.at(x, H + 4.1, 0, 0, () => {
        const b = x ? 1 : 1.35;
        k.box('siding', 2 * b, 1, 2 * b, 0, 0, 0, tint);
        k.at(0, 1, 0, 0, () => k.block('siding', 1.7 * b, 1.7 * b, 1.5 * b, { tint: trim, trim: tint, front: [{ y: 0.2, n: 2, w: 0.5 * b, h: 1.1 * b, cell: 2, wide: 0.07 }], side: [{ y: 0.2, n: 2, w: 0.5 * b, h: 1.1 * b, cell: 2, wide: 0.07 }], eave: 0.4 }));
        k.at(0, 1 + 1.5 * b, 0, 0, () => k.roof('seam', 1.7 * b, 1.7 * b, 1.3 * b, { tint: '#6f8a7c', edge: tint, over: 0.3, hip: 0.85 * b, cap: false }));
        k.turned('plain', [[0.04, 2.5 * b + 1], [0.03, 2.5 * b + 2.8]], 0, 0, '#3a3632', 5);
        k.beam('plain', [-0.5, 2.5 * b + 2.2, 0], [0.55, 2.5 * b + 2.2, 0], 0.1, '#3a3632', 0.05);
      });
      for (const s of [-1, 1]) k.hedge(14.5, s * 11.6, D / 2 + 1.1, -0.5, 0.55, 0.8);
    });
  },
  /** A rock station: a tapering whitewashed tower with its gallery and glazed lantern, and the keepers' houses in a walled yard. */
  lighthouse(k, { band = '#c99a3a' } = {}) {
    const white = '#f4f1e8';
    k.at(-3, 0, 0, 0, () => {
      k.turned('rubble', [[4.3, -6], [4.3, 0.6], [3.9, 0.7]], 0, 0, '#a7a298', 20);
      k.turned('stucco', [[3.5, 0.6], [3.05, 6], [2.7, 12], [2.46, 18], [2.4, 21]], 0, 0, white, 26);
      k.turned('plain', [[2.44, 19.2], [2.43, 20.4]], 0, 0, band, 26);
      for (const [y, a] of [[4.5, 0], [9.6, 0.5], [14.6, 0]]) { const r = 3.5 - y * 0.055 - 0.02; k.at(Math.sin(a) * r, y, Math.cos(a) * r, a, () => { k.box('plain', 1, 1.7, 0.3, 0, -0.1, -0.05, '#d9d3c4'); k.face('glass', [[-0.34, 0.06, 0.12], [0.34, 0.06, 0.12], [0.34, 1.44, 0.12], [-0.34, 1.44, 0.12]], '#ffffff', [[0.005, 0.755], [0.245, 0.755], [0.245, 0.995], [0.005, 0.995]]); }); }
      k.at(0, 0.6, 3.4, 0, () => { k.box('plain', 1.9, 3, 0.9, 0, 0, 0, '#e2dccc'); k.box('boards', 1.1, 2.4, 0.1, 0, 0.1, 0.46, '#4c5f52'); });
      // the gallery, corbelled out, with its railing
      k.turned('plain', [[2.4, 20.6], [3.3, 21.5], [3.35, 21.8], [0.001, 21.8]], 0, 0, '#e5e0d2', 26);
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * 6.2832;
        const b = ((i + 1) / 26) * 6.2832;
        k.beam('plain', [Math.sin(a) * 3.2, 21.8, Math.cos(a) * 3.2], [Math.sin(a) * 3.2, 22.9, Math.cos(a) * 3.2], 0.06, '#2c302f');
        for (const y of [22.3, 22.9]) k.beam('plain', [Math.sin(a) * 3.2, y, Math.cos(a) * 3.2], [Math.sin(b) * 3.2, y, Math.cos(b) * 3.2], 0.06, '#2c302f');
      }
      // the lantern: panes in a dark frame, the lamp behind them, a copper dome and the vent on top
      k.turned('plain', [[1.75, 21.8], [1.75, 22.6]], 0, 0, white, 12);
      k.turned('plain', [[0.55, 22.7], [0.8, 23.4], [0.8, 24.1], [0.5, 24.8]], 0, 0, '#ffe7a6', 10);
      for (let i = 0; i < 12; i++) {
        const [a, b] = [(i / 12) * 6.2832, ((i + 1) / 12) * 6.2832];
        const P = (e, y) => [Math.sin(e) * 1.7, y, Math.cos(e) * 1.7];
        k.face('glass', [P(a, 22.6), P(b, 22.6), P(b, 25), P(a, 25)], '#e9f2f4', [[0.505, 0.005], [0.62, 0.005], [0.62, 0.245], [0.505, 0.245]]);
        k.beam('plain', P(a, 22.6), P(a, 25), 0.1, '#2c302f');
      }
      k.turned('seam', [[2, 25], [1.9, 25.25], [1.5, 26], [0.8, 26.6], [0.3, 26.8], [0.3, 27.2], [0.36, 27.35], [0.001, 27.6]], 0, 0, '#4e5b58', 16);
      k.turned('plain', [[0.03, 27.5], [0.02, 29.4]], 0, 0, '#2c302f', 4);
    });
    const house = (x, z, w, turn) => k.at(x, 0.4, z, turn, () => {
      k.box('rubble', w + 0.3, 7, 7.3, 0, -6.8, 0, '#a7a298');
      k.block('stucco', w, 7, 3.7, { tint: white, trim: '#d9d3c4', front: [{ y: 1, xs: [-w * 0.32, w * 0.32], w: 1.1, h: 1.7, cell: 0, wide: 0.2 }, { y: 0.1, xs: [0], w: 1.1, h: 2.5, cell: 1, wide: 0.22 }], side: [{ y: 1, n: 2, w: 1, h: 1.6, cell: 0 }], ends: 'x', peak: 3.2 });
      k.at(0, 3.7, 0, 0, () => k.roof('slate', w, 7, 3.2, { tint: '#6a717a', edge: '#d9d3c4', over: 0.35 }));
      for (const s of [-1, 1]) k.chimney('stucco', s * (w / 2 - 0.5), 0, 6.2, 8.5, 0.9, 1.5, white, 2, '#d9d3c4');
    });
    house(9, 1.5, 11, 0.08);
    house(8, -9, 9, 0.08);
    for (const [x, z, w, t] of [[6.5, 9.4, 25, 0], [19, 0, 19, Math.PI / 2]]) k.at(x, 0, z, t, () => { k.box('rubble', w, 6.6, 0.6, 0, -5.4, 0, '#b3ada2'); k.box('plain', w + 0.1, 0.16, 0.8, 0, 1.2, 0, '#d9d3c4'); });
  },
};

const made = new Map();
/** What's in a Kit, as meshes. */
export function raise(parts) {
  const out = new THREE.Group();
  for (const [g, name] of parts) {
    const m = new THREE.Mesh(g, material(name));
    if (name === 'shade') m.renderOrder = 2;
    else m.userData.solid = true;
    out.add(m);
  }
  return out;
}
/** One of these (the same geometry each time it's asked for). */
export function building(kind, more, key) {
  if (!made.has(key)) {
    const k = new Kit();
    KINDS[kind](k, more);
    made.set(key, k.done());
  }
  return raise(made.get(key));
}
/**
 * The light on what's been put up. groups: everything that throws a shadow; r: how far out they go; night: 0 by day … 1 when the lamps are lit;
 * dark: how dark a shadow is. Call it each frame: it takes its picture again only when the sun has moved.
 */
export function lighting(groups, at, r) {
  const last = new THREE.Vector3();
  return (renderer, sun, dark, night) => {
    if (SHADOW) SHADOW.uniforms.uDark.value = dark;
    if (mats.glass) mats.glass.emissiveIntensity = night * 0.95;
    if (mats.lamp) mats.lamp.emissiveIntensity = 0.12 + night * 2.2;
    if (POOL) (POOL.opacity = night * 0.5), (POOL.visible = night > 0.01);
    if (last.distanceToSquared(sun) < 1e-6) return;
    last.copy(sun);
    photograph(renderer, groups, at, r, sun);
  };
}
export { shadowOn };
