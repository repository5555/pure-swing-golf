// Golf ball physics. Pure module (no DOM) so it can be tested and calibrated in Node.
//
// Internal frame is right-handed SI: E = east (map +x), N = north (map −y), U = up, metres.
// Inputs/outputs use the game's map frame in yards: x right, y down the screen, z height.
//
// Flight: gravity + aerodynamic drag + Magnus lift from spin (spin decays slowly).
// Sidespin is modelled the real way, as a tilted spin axis.
// Ground: each bounce is an impulse with restitution and friction that also
// changes the spin (so backspin can check a ball up or pull it back), then rolling
// resistance per surface plus green slope, and cup capture.

export const YD = 0.9144; // metres per yard
export const GRAV = 9.81;
const R = 0.02134; // ball radius (m)
const MASS = 0.04593; // ball mass (kg)
const RHO = 1.225; // air density
const K = (0.5 * RHO * Math.PI * R * R) / MASS; // aero accel = K · C · v²
const SPIN_DECAY = 1 / 24; // fraction of spin lost per second in flight

export const PHYS = {
  cdBase: 0.24,
  cdSpin: 0.18,
  clCoef: 0.44,
  clExp: 0.4,
  clMax: 0.32,
  sampleDt: 1 / 60,
  cupR: 0.05398, // m — a regulation 4¼ in cup (as drawn)
  cupCaptureSpeed: 1.55, // m/s through the middle of the cup
  slopeScale: 0.22, // hole data slope (yd/s²) → real accel scale (keeps the old break-to-pace ratio)
  // A fast ball along the ground skips and hops through the grass and sheds speed far quicker than a
  // gentle roll: above skidSpeed the rolling resistance climbs with the square of the excess speed.
  skidSpeed: 8, // m/s
  skidDrag: 0.05,
};

/** How each surface treats a landing ball and a rolling ball. */
// e = bounciness, mu = grip on the ball (lets spin bite), damp = speed kept through the grass,
// soft = how much a steep landing digs in (per m/s of vertical speed),
// bite = how much backspin grips (per m/s of spin at the ball's surface), roll = rolling resistance (m/s²).
export const SURF = {
  green: { e: 0.3, mu: 0.45, damp: 1.0, soft: 0.032, bite: 0.036, roll: 0.58 },
  fringe: { e: 0.3, mu: 0.42, damp: 0.95, soft: 0.03, bite: 0.025, roll: 1.2 },
  fairway: { e: 0.34, mu: 0.38, damp: 0.92, soft: 0.022, bite: 0.015, roll: 1.6 },
  tee: { e: 0.34, mu: 0.38, damp: 0.92, soft: 0.022, bite: 0.015, roll: 1.6 },
  rough: { e: 0.2, mu: 0.5, damp: 0.6, soft: 0.03, bite: 0, roll: 5.5 },
  bunker: { e: 0.05, mu: 0.8, damp: 0.25, soft: 0.04, bite: 0, roll: 28 },
};

const mphToMs = (v) => v * 0.44704;

function aero(S) {
  const cd = PHYS.cdBase + PHYS.cdSpin * S;
  const cl = S <= 0 ? 0 : Math.min(PHYS.clMax, PHYS.clCoef * Math.pow(S, PHYS.clExp));
  return { cd, cl };
}

const windFactor = (h) => Math.min(1.25, Math.max(0.5, Math.pow((Math.max(h, 0) + 0.5) / 10, 0.22)));

/**
 * Simulate a full shot from launch to rest.
 * opts: {
 *   x, y (yd, map), h0 (yd, tee height), heading (rad, map), speed (m/s), launchDeg,
 *   spinRpm, axisDeg (+ = curves right), wind: { vx, vy } mph (map),
 *   surface(xYd, yYd) → 'green' | 'fairway' | … | 'water' | 'ob',
 *   tree(xYd, yYd, zYd) → bool, pin: { x, y } yd, slope: { x, y } yd/s² (map),
 *   rand: () → [0, 1)
 * }
 * Returns a timeline: { t[], x[], y[], z[] (yards), events[{ t, type, … }], landT, end, launch }
 */
export function simulateShot(o) {
  const rand = o.rand || Math.random;
  const out = { t: [], x: [], y: [], z: [], events: [] };
  const push = (t, p) => {
    out.t.push(t);
    out.x.push(p[0] / YD);
    out.y.push(-p[1] / YD);
    out.z.push(Math.max(0, p[2]) / YD);
  };
  const dirE = Math.sin(o.heading);
  const dirN = Math.cos(o.heading);
  const L = (o.launchDeg * Math.PI) / 180;
  let p = [o.x * YD, -o.y * YD, (o.h0 || 0) * YD];
  let v = [o.speed * Math.cos(L) * dirE, o.speed * Math.cos(L) * dirN, o.speed * Math.sin(L)];
  // Backspin axis = d × up, then tilted about d for sidespin.
  const tilt = ((o.axisDeg || 0) * Math.PI) / 180;
  const ax0 = [dirN, -dirE, 0];
  let axis = [ax0[0] * Math.cos(tilt), ax0[1] * Math.cos(tilt), -Math.sin(tilt)];
  let w = ((o.spinRpm || 0) * 2 * Math.PI) / 60; // rad/s
  const wind = o.wind ? [mphToMs(o.wind.vx), -mphToMs(o.wind.vy), 0] : [0, 0, 0];

  let t = 0;
  let nextSample = 0;
  let apex = 0;
  const dt = 1 / 240;

  const accel = (pp, vv, ww) => {
    const wf = windFactor(pp[2]);
    const rx = vv[0] - wind[0] * wf;
    const ry = vv[1] - wind[1] * wf;
    const rz = vv[2];
    const sp = Math.hypot(rx, ry, rz) || 1e-6;
    const { cd, cl } = aero((R * ww) / sp);
    // lift direction = axis × v̂
    let lx = axis[1] * rz - axis[2] * ry;
    let ly = axis[2] * rx - axis[0] * rz;
    let lz = axis[0] * ry - axis[1] * rx;
    const ll = Math.hypot(lx, ly, lz) || 1;
    lx /= ll;
    ly /= ll;
    lz /= ll;
    const kd = K * cd * sp;
    const kl = K * cl * sp * sp;
    return [-kd * rx + kl * lx, -kd * ry + kl * ly, -kd * rz + kl * lz - GRAV];
  };

  // ── Flight ──
  if (o.speed > 0 && o.launchDeg > 0) {
    push(0, p);
    for (let guard = 0; guard < 240 * 20; guard++) {
      const a1 = accel(p, v, w);
      const p2 = p.map((c, i) => c + v[i] * dt * 0.5);
      const v2 = v.map((c, i) => c + a1[i] * dt * 0.5);
      const a2 = accel(p2, v2, w);
      const p3 = p.map((c, i) => c + v2[i] * dt * 0.5);
      const v3 = v.map((c, i) => c + a2[i] * dt * 0.5);
      const a3 = accel(p3, v3, w);
      const p4 = p.map((c, i) => c + v3[i] * dt);
      const v4 = v.map((c, i) => c + a3[i] * dt);
      const a4 = accel(p4, v4, w);
      const np = p.map((c, i) => c + (dt / 6) * (v[i] + 2 * v2[i] + 2 * v3[i] + v4[i]));
      const nv = v.map((c, i) => c + (dt / 6) * (a1[i] + 2 * a2[i] + 2 * a3[i] + a4[i]));
      w *= Math.exp(-SPIN_DECAY * dt);
      if (np[2] <= 0 && nv[2] < 0) {
        // interpolate to the moment of touchdown
        const f = p[2] / (p[2] - np[2]);
        p = p.map((c, i) => c + (np[i] - c) * f);
        v = v.map((c, i) => c + (nv[i] - c) * f);
        p[2] = 0;
        t += dt * f;
        break;
      }
      p = np;
      v = nv;
      t += dt;
      apex = Math.max(apex, p[2]);
      if (t >= nextSample) {
        push(t, p);
        nextSample += PHYS.sampleDt;
        if (o.tree && o.tree(p[0] / YD, -p[1] / YD, p[2] / YD)) {
          // Clipped a tree: knocked down with most of its speed gone.
          out.events.push({ t, type: 'tree' });
          v = [-v[0] * 0.15 + (rand() - 0.5) * 2, -v[1] * 0.15 + (rand() - 0.5) * 2, -1];
          w = 0;
          out.hitTree = true;
          break;
        }
      }
    }
  } else {
    push(0, p);
  }

  const vh = Math.hypot(v[0], v[1]);
  out.launch = {
    ballMph: o.speed / 0.44704,
    rollMph: (o.rollSpeed || 0) / 0.44704, // a putt's starting speed
    launchDeg: o.launchDeg,
    spinRpm: o.spinRpm || 0,
    axisDeg: o.axisDeg || 0,
    apexYd: apex / YD,
    descentDeg: (Math.atan2(-v[2], vh) * 180) / Math.PI,
  };
  out.landT = t;
  if (!out.hitTree && o.speed > 0 && o.launchDeg > 0) {
    out.landX = p[0] / YD;
    out.landY = -p[1] / YD;
  }

  // ── Ground: bounces then roll ──
  const pin = [o.pin.x * YD, -o.pin.y * YD];
  const slope = o.slope ? [o.slope.x * YD * PHYS.slopeScale, -o.slope.y * YD * PHYS.slopeScale] : [0, 0];
  // Downhill pull on the green where the ball is. greenGrad gives height per yard (the drawn
  // green); its overall tilt of 0.06·slope matches the old flat-tilt pull, so keep that scale.
  const GK = (YD * PHYS.slopeScale) / 0.06;
  const pull = (q) => {
    if (!o.greenGrad) return slope;
    const gr = o.greenGrad(q[0] / YD, -q[1] / YD);
    const m = Math.hypot(gr.x, gr.y);
    const k = m > 0.08 ? 0.08 / m : 1;
    return [-GK * gr.x * k, GK * gr.y * k];
  };
  // Off the green: the real slope of the ground. A rolling ball feels 5/7 of gravity along it.
  const fall = (q) => {
    if (!o.groundGrad) return null;
    const gr = o.groundGrad(q[0] / YD, -q[1] / YD);
    const m = Math.hypot(gr.x, gr.y);
    if (m < 0.004) return null;
    const k = m > 0.5 ? 0.5 / m : 1;
    const a = (5 / 7) * GRAV * k;
    return [-a * gr.x, a * gr.y];
  };
  const EDGE = PHYS.cupR + R * 0.6; // the ball's centre can be this far out and still hang over the hole
  let s = w * (o.launchDeg > 0 ? 1 : 0); // backspin (rad/s) about the horizontal axis
  if (o.rollSpeed != null) {
    // A putt: start rolling directly.
    v = [o.rollSpeed * dirE, o.rollSpeed * dirN, 0];
    s = -o.rollSpeed / R;
  }
  let airborne = p[2] > 0.001 || v[2] < 0;
  let rolling = !airborne && o.rollSpeed != null;
  let landed = false;
  let lipped = false;
  let overCup = false;
  const gdt = 1 / 480;
  for (let guard = 0; guard < 480 * 40; guard++) {
    const surf = o.surface(p[0] / YD, -p[1] / YD);
    if (!airborne && (surf === 'water' || surf === 'ob')) {
      out.events.push({ t, type: surf });
      out.end = t;
      push(t, p);
      return out;
    }
    if (airborne) {
      v[2] -= GRAV * gdt;
      p = p.map((c, i) => c + v[i] * gdt);
      if (p[2] <= 0) {
        p[2] = 0;
        const s2 = o.surface(p[0] / YD, -p[1] / YD);
        if (s2 === 'water' || s2 === 'ob') {
          out.events.push({ t, type: s2 });
          out.end = t;
          push(t, p);
          return out;
        }
        if (!landed) {
          landed = true;
          out.events.push({ t, type: 'land', x: p[0] / YD, y: -p[1] / YD, surface: s2, speed: -v[2] });
          if (Math.hypot(p[0] - pin[0], p[1] - pin[1]) < PHYS.cupR * 0.85 && -v[2] < 12) {
            out.events.push({ t, type: 'holed' });
            out.end = t;
            push(t, [pin[0], pin[1], 0]);
            return out;
          }
        } else if (-v[2] > 1) out.events.push({ t, type: 'bounce', surface: s2, speed: -v[2] });
        const sf = SURF[s2] || SURF.rough;
        const vy = -v[2];
        const e = sf.e * Math.min(1, Math.max(0.55, 1.15 - vy / 35));
        let u = Math.hypot(v[0], v[1]);
        const dx = u > 1e-6 ? v[0] / u : dirE;
        const dy = u > 1e-6 ? v[1] / u : dirN;
        // Friction impulse at the contact patch: slip velocity = u + s·R (backspin adds slip).
        const backspin = Math.max(0, s * R); // m/s of backspin at the ball's surface
        const slip = u + s * R;
        const J = Math.min(sf.mu * (1 + e) * vy, Math.abs(slip) / 3.5);
        const sg = Math.sign(slip);
        u -= J * sg;
        s -= ((2.5 * J) / R) * sg;
        // The turf gives under a steep landing and soaks up forward speed, and backspin
        // bites into it. Enough spin on a soft surface pulls the ball back (k < 0).
        const k = Math.min(1, Math.max(-0.32, 1 - sf.soft * vy - sf.bite * backspin));
        u *= sf.damp * k;
        if (k < 0) out.spunBack = true;
        v = [dx * u, dy * u, vy * e];
        // A slope under the bounce throws the ball off downhill (part of the rebound acts along it).
        if (o.groundGrad && s2 !== 'green') {
          const gr = o.groundGrad(p[0] / YD, -p[1] / YD);
          const m = Math.hypot(gr.x, gr.y);
          const kick = (1 + e) * vy * Math.min(m, 0.5) * 0.45 * sf.damp;
          if (m > 0.01) {
            v[0] += (-gr.x / m) * kick;
            v[1] += (gr.y / m) * kick;
          }
        }
        // Now travelling backwards: the leftover backspin is "forward roll" for the new direction
        // and keeps pulling the ball back until friction matches it up.
        if (u < 0) s = -s;
        if (v[2] < 0.45) {
          v[2] = 0;
          airborne = false;
          rolling = true;
        }
      }
    } else if (rolling) {
      const sf = SURF[surf] || SURF.rough;
      const acc = surf === 'green' ? pull(p) : fall(p);
      if (acc) {
        v[0] += acc[0] * gdt;
        v[1] += acc[1] * gdt;
      }
      // Leftover backspin keeps grabbing for a moment after landing;
      // otherwise the ball is simply rolling (spin matches speed).
      const u0r = Math.hypot(v[0], v[1]);
      if (Math.abs(u0r + s * R) < 0.25) s = -u0r / R; // plain rolling
      else {
        const u0 = u0r;
        const slip = u0 + s * R;
        const fr = sf.mu * GRAV * gdt * 0.6;
        const J = Math.min(fr, Math.abs(slip) / 3.5);
        const sg = Math.sign(slip);
        const dx = u0 > 1e-6 ? v[0] / u0 : dirE;
        const dy = u0 > 1e-6 ? v[1] / u0 : dirN;
        const u1 = u0 - J * sg;
        s -= ((2.5 * J) / R) * sg;
        v[0] = dx * u1;
        v[1] = dy * u1;
      }
      const sp = Math.hypot(v[0], v[1]);
      const fast = Math.max(0, sp - PHYS.skidSpeed);
      // off the green, grass holds a slow ball harder than a moving one, so a ball creeping down a
      // slope settles instead of trickling on for ages
      const hold = surf === 'green' ? 1 : 1 + 0.8 * Math.max(0, 1 - sp / 0.6);
      const dec = (sf.roll * hold + PHYS.skidDrag * fast * fast * (surf === 'green' ? 0.5 : 1)) * gdt;
      if (sp <= dec) {
        const slopeA = acc ? Math.hypot(acc[0], acc[1]) : 0;
        if (Math.hypot(p[0] - pin[0], p[1] - pin[1]) < PHYS.cupR) {
          out.events.push({ t, type: 'holed' }); // died right over the hole
          out.end = t + 0.15;
          push(t, p);
          push(t + 0.15, [pin[0], pin[1], 0]);
          return out;
        }
        if (slopeA < sf.roll * (surf === 'green' ? 0.9 : 1.6)) {
          out.events.push({ t, type: 'rest' });
          out.end = t;
          push(t, p);
          return out;
        }
        v[0] = 0;
        v[1] = 0;
      } else {
        v[0] *= (sp - dec) / sp;
        v[1] *= (sp - dec) / sp;
      }
      p[0] += v[0] * gdt;
      p[1] += v[1] * gdt;
      // Cup
      const dc = Math.hypot(p[0] - pin[0], p[1] - pin[1]);
      const toX = pin[0] - p[0];
      const toY = pin[1] - p[1];
      if (dc >= EDGE) overCup = false;
      // Judge each pass over the hole once, as the ball reaches the lip, by how far off the middle its
      // line runs. It drops if its centre goes over the hole slowly enough; just hanging over the
      // edge, only if it's nearly stopped. Too quick: it catches the lip, rides round the rim and spins out.
      else if (!overCup) {
        overCup = true;
        const cross = sp > 1e-6 ? (v[0] * toY - v[1] * toX) / sp : 0;
        const off = Math.abs(cross) / PHYS.cupR; // 0 = dead centre, 1 = centre over the rim
        const vmax = off < 1 ? PHYS.cupCaptureSpeed * Math.sqrt(1 - off * off) + 0.12 : 0.35 * (1 - (Math.abs(cross) - PHYS.cupR) / (EDGE - PHYS.cupR));
        if (sp < vmax) {
          // (the game drops it in from here: on along its line and down)
          out.events.push({ t, type: 'holed', vx: v[0], vy: v[1] });
          out.end = t;
          push(t, p);
          return out;
        }
        if (!lipped && off > 0.3 && sp < vmax + 1.5) {
          lipped = true;
          out.events.push({ t, type: 'lip' });
          const rx = p[0] - pin[0];
          const ry = p[1] - pin[1];
          const a0 = Math.atan2(ry, rx);
          const turn = Math.sign(rx * v[1] - ry * v[0]) || 1; // which way round it goes
          const rr = PHYS.cupR * 0.97;
          const sweep = (0.6 + rand() * 1.5) * (off < 1 ? 1 : 0.6); // up to a horseshoe
          const w = (sp * 0.8) / rr;
          const T = sweep / w;
          const n = Math.max(3, Math.ceil(T / PHYS.sampleDt));
          let a = a0;
          for (let k = 1; k <= n; k++) {
            a = a0 + (turn * sweep * k) / n;
            const r = dc + (rr - dc) * Math.min(1, k / (n * 0.3));
            push(t + (T * k) / n, [pin[0] + r * Math.cos(a), pin[1] + r * Math.sin(a), 0]);
          }
          t += T;
          nextSample = t + PHYS.sampleDt;
          p[0] = pin[0] + (rr + 0.003) * Math.cos(a);
          p[1] = pin[1] + (rr + 0.003) * Math.sin(a);
          // off it goes along the rim's tangent (a little outwards), much slower
          const out2 = sp * (0.45 + rand() * 0.15);
          const tx = -Math.sin(a) * turn;
          const ty = Math.cos(a) * turn;
          v = [(tx + Math.cos(a) * 0.25) * out2, (ty + Math.sin(a) * 0.25) * out2, 0];
        } else if (off < 1) {
          // straight over the top: it hops the hole and loses some pace
          v = [v[0] * 0.8, v[1] * 0.8, 0];
        }
      }
    }
    t += gdt;
    if (t >= nextSample) {
      push(t, p);
      nextSample += PHYS.sampleDt;
    }
  }
  out.events.push({ t, type: 'rest' });
  out.end = t;
  push(t, p);
  return out;
}

/** Carry (yards) of a shot on flat ground in still air — used to calibrate ball speeds. */
export function carryOf(speed, launchDeg, spinRpm) {
  const r = simulateShot({
    x: 0,
    y: 0,
    heading: 0,
    speed,
    launchDeg,
    spinRpm,
    surface: () => 'fairway',
    pin: { x: 9999, y: 9999 },
  });
  return { carry: Math.hypot(r.landX, r.landY), r };
}
