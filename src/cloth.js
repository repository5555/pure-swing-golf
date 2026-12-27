// A flag's cloth: a grid of points joined by springs (Verlet), hung by its sleeve on the flagstick,
// pulled down by gravity and pushed by the wind on whichever way each bit of it faces. No wind: it hangs
// down the stick in folds. A breeze lifts it and it rolls in waves; a strong wind flies it straight out,
// snapping at the free end.

const GRAV = 10.72; // yd/s²
const MPH = 0.4889; // yd/s per mph
const STEP = 1 / 120;

export class FlagCloth {
  /**
   * geo: a PlaneGeometry, already placed with its sleeve edge at x ≈ 0 and its top at y = 0, in the
   * flag's own space (which must not be turned: the wind is given in world directions).
   */
  constructor(geo, cols, rows, poleR = 0.011) {
    this.geo = geo;
    this.nx = cols + 1;
    this.ny = rows + 1;
    const n = this.nx * this.ny;
    const a = geo.attributes.position.array;
    this.p = new Float32Array(a);
    this.q = new Float32Array(a); // where each point was a step ago
    this.nrm = new Float32Array(n * 3);
    this.poleR = poleR;
    this.hoist = new Float32Array(this.ny); // the sleeve's points: their heights on the stick
    for (let j = 0; j < this.ny; j++) this.hoist[j] = a[j * this.nx * 3 + 1];
    // springs: along and down the cloth, across its diagonals (shear) and two apart (stiffness to bending)
    const c = [];
    const idx = (i, j) => j * this.nx + i;
    const dist = (u, v) => Math.hypot(a[u * 3] - a[v * 3], a[u * 3 + 1] - a[v * 3 + 1], a[u * 3 + 2] - a[v * 3 + 2]);
    const add = (u, v, k) => c.push(u, v, dist(u, v), k);
    for (let j = 0; j < this.ny; j++)
      for (let i = 0; i < this.nx; i++) {
        if (i + 1 < this.nx) add(idx(i, j), idx(i + 1, j), 1);
        if (j + 1 < this.ny) add(idx(i, j), idx(i, j + 1), 1);
        if (i + 1 < this.nx && j + 1 < this.ny) {
          add(idx(i, j), idx(i + 1, j + 1), 0.5);
          add(idx(i + 1, j), idx(i, j + 1), 0.5);
        }
        if (i + 2 < this.nx) add(idx(i, j), idx(i + 2, j), 0.09);
        if (j + 2 < this.ny) add(idx(i, j), idx(i, j + 2), 0.09);
      }
    this.c = new Float32Array(c);
    this.acc = 0;
    this.t = 0;
    this.warm = false;
  }

  /** The sleeve rides round the stick: each of its points sits on the stick's side facing the cloth. */
  pinSleeve() {
    const { p, nx, ny, poleR } = this;
    for (let j = 0; j < ny; j++) {
      const k = j * nx * 3;
      const k1 = k + 3;
      let dx = p[k1] , dz = p[k1 + 2];
      const l = Math.hypot(dx, dz) || 1;
      dx /= l;
      dz /= l;
      p[k] = dx * poleR;
      p[k + 1] = this.hoist[j];
      p[k + 2] = dz * poleR;
      this.q[k] = p[k];
      this.q[k + 1] = p[k + 1];
      this.q[k + 2] = p[k + 2];
    }
  }

  normals() {
    const { p, nx, ny, nrm } = this;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const l = (j * nx + Math.max(0, i - 1)) * 3;
        const r = (j * nx + Math.min(nx - 1, i + 1)) * 3;
        const u = (Math.max(0, j - 1) * nx + i) * 3;
        const d = (Math.min(ny - 1, j + 1) * nx + i) * 3;
        const ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2];
        const bx = p[u] - p[d], by = p[u + 1] - p[d + 1], bz = p[u + 2] - p[d + 2];
        let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
        const m = Math.hypot(x, y, z) || 1;
        const k = (j * nx + i) * 3;
        nrm[k] = x / m;
        nrm[k + 1] = y / m;
        nrm[k + 2] = z / m;
      }
  }

  step(wx, wz) {
    const { p, q, nrm, nx } = this;
    const n = p.length / 3;
    this.t += STEP;
    const t = this.t;
    this.normals();
    const W = Math.hypot(wx, wz);
    const dt2 = STEP * STEP;
    for (let k = 0; k < n; k++) {
      if (k % nx === 0) continue; // the sleeve
      const i3 = k * 3;
      const u = (k % nx) / (nx - 1); // 0 at the stick, 1 at the free end
      const v = Math.floor(k / nx) / (this.ny - 1);
      // the wind here: gusting, and swirling a little as it comes off the stick and down the cloth
      // (the eddies shed off the stick run down the flag as waves, quicker the harder it blows)
      const om = 5 + 1.3 * W;
      const g = 1 + 0.2 * Math.sin(t * 1.3 + 0.7) + 0.1 * Math.sin(t * 3.1 - u * 2.5) + 0.06 * Math.sin(t * 7.3 - u * 9 + v * 5);
      const swirl = W * (0.32 * Math.sin(t * om - u * 7 + v * 1.5) + 0.1 * Math.sin(t * om * 1.9 - u * 13 + v * 3));
      const ex = wx * g - (wz / (W || 1)) * swirl;
      const ez = wz * g + (wx / (W || 1)) * swirl;
      const ey = W * 0.1 * Math.sin(t * 4.1 - u * 6 + v * 3);
      const vx = (p[i3] - q[i3]) / STEP, vy = (p[i3 + 1] - q[i3 + 1]) / STEP, vz = (p[i3 + 2] - q[i3 + 2]) / STEP;
      const rx = ex - vx, ry = ey - vy, rz = ez - vz;
      const nn = rx * nrm[i3] + ry * nrm[i3 + 1] + rz * nrm[i3 + 2];
      const pn = 1.5 * nn * Math.abs(nn); // pressure on the face it shows the wind
      const rs = Math.hypot(rx, ry, rz);
      const ax = pn * nrm[i3] + 0.12 * rs * (rx - nn * nrm[i3]);
      const ay = pn * nrm[i3 + 1] + 0.12 * rs * (ry - nn * nrm[i3 + 1]) - GRAV;
      const az = pn * nrm[i3 + 2] + 0.12 * rs * (rz - nn * nrm[i3 + 2]);
      for (let c = 0; c < 3; c++) {
        const cur = p[i3 + c];
        const vel = (cur - q[i3 + c]) * 0.992;
        q[i3 + c] = cur;
        p[i3 + c] = cur + vel + (c === 0 ? ax : c === 1 ? ay : az) * dt2;
      }
    }
    const cs = this.c;
    for (let it = 0; it < 4; it++) {
      for (let s = 0; s < cs.length; s += 4) {
        const a = cs[s], b = cs[s + 1];
        const pa = a % nx === 0, pb = b % nx === 0;
        const a3 = a * 3, b3 = b * 3;
        const dx = p[b3] - p[a3], dy = p[b3 + 1] - p[a3 + 1], dz = p[b3 + 2] - p[a3 + 2];
        const L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        let f = ((L - cs[s + 2]) / L) * cs[s + 3];
        if (cs[s + 3] < 1 && L < cs[s + 2]) f *= 0.5; // (folds more easily than it stretches)
        if (pa && pb) continue;
        const wa = pa ? 0 : pb ? 1 : 0.5;
        const wb = pb ? 0 : pa ? 1 : 0.5;
        p[a3] += dx * f * wa;
        p[a3 + 1] += dy * f * wa;
        p[a3 + 2] += dz * f * wa;
        p[b3] -= dx * f * wb;
        p[b3 + 1] -= dy * f * wb;
        p[b3 + 2] -= dz * f * wb;
      }
      this.pinSleeve();
    }
    // the cloth can't pass through the stick
    const r2 = (this.poleR * 1.4) ** 2;
    for (let k = 0; k < n; k++) {
      if (k % nx === 0) continue;
      const i3 = k * 3;
      const d2 = p[i3] * p[i3] + p[i3 + 2] * p[i3 + 2];
      if (d2 < r2 && p[i3 + 1] < 0.05) {
        const m = Math.sqrt(r2 / Math.max(d2, 1e-10));
        p[i3] *= m;
        p[i3 + 2] *= m;
      }
    }
  }

  /**
   * Run the cloth on by dt seconds in a wind of (vx, vy) mph (map directions: world x and z).
   * far: the flag is only a few pixels on screen: one step a frame, so it costs next to nothing.
   */
  update(dt, windVx, windVy, far = false) {
    let wx = windVx * MPH;
    let wz = windVy * MPH;
    // in a flat calm a faint drift of air still stirs it now and then
    const calm = Math.max(0, 1 - Math.hypot(wx, wz) / 1.2);
    wx += calm * 0.5 * Math.sin(this.t * 0.31);
    wz += calm * 0.5 * Math.cos(this.t * 0.23);
    if (!this.warm) {
      // settle it into the wind before it's first seen
      this.warm = true;
      for (let i = 0; i < 360; i++) this.step(wx, wz);
    }
    // (far off, a step every other frame: it moves at half pace, which nobody can see at that size)
    if (far && (this.skip = !this.skip)) return;
    this.acc = Math.min(this.acc + dt, far ? STEP : STEP * 6);
    let did = false;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.step(wx, wz);
      did = true;
    }
    if (!did) return;
    const attr = this.geo.attributes.position;
    attr.array.set(this.p);
    attr.needsUpdate = true;
    // (its normals are worked out each step already: no need for three.js to do them again)
    this.normals();
    const nAttr = this.geo.attributes.normal;
    nAttr.array.set(this.nrm);
    nAttr.needsUpdate = true;
  }
}

/** Sun shining through the cloth from behind lights it up (as with any thin, light-coloured flag). */
export function addTranslucency(mat, sunView) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSunV = sunView;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSunV;')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          float behind = max(0.0, -dot(normal, uSunV));
          float toward = pow(max(0.0, dot(normalize(-vViewPosition), uSunV)), 2.0);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.93, 0.78) * behind * (0.25 + 0.75 * toward) * 0.9;
        }`
      );
  };
  mat.customProgramCacheKey = () => 'flagCloth';
  return mat;
}

