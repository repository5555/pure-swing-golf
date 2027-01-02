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
  // (fitted to PGA Tour launch monitor averages, driver to wedge: ball speed, launch and spin in; carry,
  // landing angle and peak height out: devtest/aerofit.mjs)
  cdBase: 0.229,
  cdSpin: 0.17,
  // A dimpled ball's drag climbs again as it slows (below the speed where the dimples keep the air
  // clinging to it): what steepens a ball's fall at the end of its flight.
  cdRe: 0.22,
  reHi: 27.5, // m/s: no extra drag above this
  reLo: 23.25, // m/s: all of it below this
  clCoef: 0.407,
  clExp: 0.35,
  clMax: 0.46,
  sampleDt: 1 / 60,
  cupR: 0.05398, // m — a regulation 4¼ in cup (as drawn)
  cupCaptureSpeed: 1.55, // m/s through the middle of the cup
  slopeScale: 0.28, // hole data slope (yd/s²) → real accel scale: how much putts break
  // A fast ball along the ground skips and hops through the grass and sheds speed far quicker than a
  // gentle roll: above skidSpeed the rolling resistance climbs with the square of the excess speed.
  skidSpeed: 8, // m/s
  skidDrag: 0.05,
  // Landing: the first contact is brief and the ball is coming in steep and fast, so the turf only gets
  // part of its grip on the spin and the ball hops on forward; it's the second, gentler contact and the
  // skid after it where the backspin bites, checks it and, with enough left, draws it back.
  firstGrip: 0.22, // share of the turf's grip in the first contact
  firstKeep: 0.15, // the least forward speed (share) the first hop keeps
  skidGrip: 1, // sliding grip in the skid, as a share of the surface's mu
};

/** How each surface treats a landing ball and a rolling ball. */
// e = bounciness, mu = grip on the ball (lets spin bite), damp = speed kept through the grass,
// soft = how much a steep landing digs in (per m/s of vertical speed),
// bite = how much backspin grips (per m/s of spin at the ball's surface), roll = rolling resistance (m/s²).
export const SURF = {
  green: { e: 0.25, mu: 0.45, damp: 1.0, soft: 0.04, bite: 0.05, roll: 0.58 },
  fringe: { e: 0.3, mu: 0.42, damp: 0.95, soft: 0.03, bite: 0.025, roll: 1.2 },
  fairway: { e: 0.34, mu: 0.38, damp: 0.92, soft: 0.022, bite: 0.015, roll: 1.6 },
  tee: { e: 0.34, mu: 0.38, damp: 0.92, soft: 0.022, bite: 0.015, roll: 1.6 },
  rough: { e: 0.2, mu: 0.5, damp: 0.6, soft: 0.03, bite: 0, roll: 5.5 },
  // bare desert: baked hard, with loose grit on top. It skips on, but not far
  waste: { e: 0.32, mu: 0.45, damp: 0.78, soft: 0.02, bite: 0, roll: 3.4 },
  // a links fairway: dry and firm, so it bounds and runs on
  links: { e: 0.4, mu: 0.34, damp: 0.95, soft: 0.014, bite: 0.01, roll: 1.22 },
  bunker: { e: 0.05, mu: 0.8, damp: 0.25, soft: 0.04, bite: 0, roll: 28 },
};

// ground steeper than this (rise over run) is rock: nothing grassed is (see terrain.js)
const ROCK = 0.85;

// Sand: it stops a quick ball almost at once, but a slow one on a raked slope trickles on down it, and settles where it's near
// enough level (a rise of about one in five).
const SAND = { still: 0.9, lazy: 1.35, creep: 0.9, from: 1.2, full: 3 };
const sandDrag = (sp) => {
  const k = clamp01((sp - SAND.from) / (SAND.full - SAND.from));
  return SAND.still + SAND.creep * sp + SURF.bunker.roll * k * k * (3 - 2 * k);
};

const mphToMs = (v) => v * 0.44704;

function aero(S, sp) {
  const re = PHYS.cdRe ? PHYS.cdRe * Math.min(1, Math.max(0, (PHYS.reHi - sp) / (PHYS.reHi - PHYS.reLo))) : 0;
  const cd = PHYS.cdBase + PHYS.cdSpin * S + re;
  const cl = S <= 0 ? 0 : Math.min(PHYS.clMax, PHYS.clCoef * Math.pow(S, PHYS.clExp));
  return { cd, cl };
}

const windFactor = (h) => Math.min(1.25, Math.max(0.5, Math.pow((Math.max(h, 0) + 0.5) / 10, 0.22)));

/**
 * A ball meeting the hole, played out as what it is: a solid ball with its own spin, and a round hole with a turf edge, straight walls, a
 * bottom, and the flagstick (when it's in) a thin post in the middle. All in metres, from the middle of the hole, the green's surface at 0.
 * Every touch pushes back square to the surface, and rubs along it: friction that changes the ball's speed and its spin together, never more
 * than the push allows. Gravity leans the way the green does. Nothing is scripted. What comes of it is what real ones do:
 *  - dead weight at the edge tips over the lip and in; a hair short, it hangs there, the turf gives, and it drops late (or it stays out);
 *  - through the middle it's caught up to about 1.6 m/s, and the further off the middle the slower it has to be (Penner's 2002 figures);
 *  - quick and off-centre it runs round inside the rim, leaning on its spin, and comes out on a new line, or runs out of pace and goes down;
 *  - quick through the middle it hits the back edge, pops up, and drops in or goes on over;
 *  - with the pin in it can hit the stick and drop, or come back off it.
 * p, v: the ball (its middle a ball's radius up, unless it's in the air: z, vz) and how fast. lean: the pull of the slope, m/s².
 * Gives { holed, t (the moment it hits the bottom, or gets away), trace: [[t, x, y, z]…] all the way to lying still, p, v, touched (when it first
 * met the edge), round (how far round the rim it rode, radians), low (how far down it got), pin (it hit the stick) }.
 */
export function meetCup(p, v, pin, t0, { pinIn = true, lean = null, z: z0 = R, vz: vz0 = 0 } = {}) {
  const Rc = PHYS.cupR;
  const D = 0.128; // down to the bottom of the cup
  const PR = 0.0096; // flagstick radius
  const g = 9.81;
  const dt = 1 / 4000;
  const I = 0.4 * R * R; // (a solid ball's, for each kilo of it)
  // (a slope's pull on a rolling ball is 5/7 of its pull on a sliding one: this is the sliding one, and the rolling's worked out below)
  const gx = lean ? lean[0] * 1.4 : 0;
  const gy = lean ? lean[1] * 1.4 : 0;
  let x = p[0] - pin[0];
  let y = p[1] - pin[1];
  let z = z0;
  let vx = v[0];
  let vy = v[1];
  let vz = vz0;
  // rolling as it comes: spin to match
  let wx = -vy / R;
  let wy = vx / R;
  let wz = 0;
  let t = t0;
  let next = t0;
  let low = R;
  let pinHit = false;
  let touched = 0;
  let round = 0;
  let was = Math.atan2(y, x);
  let still = 0;
  let down = 0; // when it hit the bottom
  let quiet = 0;
  const trace = [];
  const into = (dist, nx, ny, nz, e, mu, kind) => {
    const pen = R - dist;
    if (pen <= 0) return false;
    x += nx * pen;
    y += ny * pen;
    z += nz * pen;
    const vn = vx * nx + vy * ny + vz * nz;
    if (vn < 0) {
      const J = -(1 + (vn < -0.22 ? e : 0)) * vn;
      vx += J * nx;
      vy += J * ny;
      vz += J * nz;
      // how fast the ball's skin is going across it, there where they touch (r = −R·n)
      const sx = vx - R * (wy * nz - wz * ny);
      const sy = vy - R * (wz * nx - wx * nz);
      const sz = vz - R * (wx * ny - wy * nx);
      const sn = sx * nx + sy * ny + sz * nz;
      const tx = sx - sn * nx;
      const ty = sy - sn * ny;
      const tz = sz - sn * nz;
      const slip = Math.hypot(tx, ty, tz);
      if (slip > 1e-7) {
        const F = Math.min(mu * J, slip / 3.5) / slip; // (no more than stops it slipping)
        const [fx, fy, fz] = [-tx * F, -ty * F, -tz * F];
        vx += fx;
        vy += fy;
        vz += fz;
        const q = -R / I;
        wx += q * (ny * fz - nz * fy);
        wy += q * (nz * fx - nx * fz);
        wz += q * (nx * fy - ny * fx);
      }
      if (kind === 2) pinHit = true;
    }
    return true;
  };
  for (let i = 0; i < 4000 * 7; i++) {
    if (t >= next) {
      trace.push([t, x, y, z - R]);
      next += 1 / 120;
    }
    vx += gx * dt;
    vy += gy * dt;
    vz -= g * dt;
    x += vx * dt;
    y += vy * dt;
    z += vz * dt;
    t += dt;
    let d = Math.hypot(x, y) || 1e-9;
    let ux = x / d;
    let uy = y / d;
    let held = 0; // what it's sat on: 1 the green, 2 the edge
    if (d >= Rc && z > -0.3 * R) held = into(z, 0, 0, 1, 0.25, 0.4, 0) ? 1 : 0;
    else if (z >= 0) {
      const er = d - Rc;
      const L = Math.hypot(er, z) || 1e-9;
      if (into(L, (er / L) * ux, (er / L) * uy, z / L, 0.12, 0.35, 1)) {
        held = 2;
        touched ||= t;
        const a = Math.atan2(y, x);
        round += Math.atan2(Math.sin(a - was), Math.cos(a - was));
      }
    } else {
      // (the liner's a shade narrower than the hole it's let into; not with the stick in, or the ball would stick too)
      const wall = Rc - (pinIn ? 0 : 0.0019 * Math.min(1, -z / 0.0254));
      if (into(wall - d, -ux, -uy, 0, 0.35, 0.22, 1)) touched ||= t;
    }
    was = Math.atan2(y, x);
    if (pinIn) {
      d = Math.hypot(x, y) || 1e-9;
      ux = x / d;
      uy = y / d;
      if (into(d - PR, ux, uy, 0, 0.15, 0.25, 2)) touched ||= t;
    }
    if (into(z + D, 0, 0, 1, 0.22, 0.45, 0)) {
      down ||= t;
      // (the cup's floor and the pin's collar soon stop it)
      const k = 1 - 9 * dt;
      vx *= k;
      vy *= k;
      wx *= k;
      wy *= k;
      wz *= k;
    }
    low = Math.min(low, z);
    const sp = Math.hypot(vx, vy, vz);
    if (held) {
      // the turf's drag on it, rolling. At the very edge there's less and less of it the longer the ball leans on it: grass bends over, and that's
      // what lets one go that had stopped
      if (sp < 0.03 && held === 2) still += dt;
      const give = held === 2 ? Math.exp(-still / 0.35) : 1;
      const hs = Math.hypot(vx, vy);
      if (hs > 1e-9) {
        const k = 1 - Math.min(hs, SURF.green.roll * give * dt) / hs;
        vx *= k;
        vy *= k;
        vz = held === 2 ? vz * k : vz;
        wx *= k;
        wy *= k;
      }
      wz *= 1 - 2.5 * dt; // (a ball spinning like a top on grass soon isn't)
    }
    if (down) {
      // lying still down there?
      quiet = sp < 0.03 && z < -D + R * 1.02 ? quiet + dt : 0;
      if (z > R * 0.2 && d > Rc) down = 0; // (…it came back out!)
      else if (quiet > 0.05 || t - down > 1.6) {
        trace.push([t, x, y, z - R]);
        return { holed: true, t: down, trace, touched, round, low, pin: pinHit };
      }
    } else if (d > Rc + 0.0005 && z <= R + 2e-4 && Math.abs(vz) < 0.05 && held === 1) {
      const gone = (x * vx + y * vy) / d;
      // on its way, or stopped on the brink
      if (gone > 0 || sp < 0.004) {
        trace.push([t, x, y, 0]);
        return { holed: false, t, trace, p: [pin[0] + x, pin[1] + y, 0], v: sp < 0.004 ? [0, 0, 0] : [vx, vy, 0], touched, round, low, pin: pinHit };
      }
    }
  }
  // (seven seconds: whatever it's leaning on, it's in)
  trace.push([t, x, y, Math.min(0, z - R)]);
  return { holed: true, t, trace, touched, round, low, pin: pinHit };
}

/**
 * Simulate a full shot from launch to rest.
 * opts: {
 *   x, y (yd, map), h0 (yd, tee height), heading (rad, map), speed (m/s), launchDeg,
 *   spinRpm, axisDeg (+ = curves right), wind: { vx, vy } mph (map),
 *   surface(xYd, yYd) → 'green' | 'fairway' | … | 'water' | 'ob',
 *   tree(xYd, yYd, zYd) → bool, pin: { x, y } yd, slope: { x, y } yd/s² (map),
 *   rand: () → [0, 1),
 *   ground(xYd, yYd) → yd: the ground's height there relative to where the ball is struck from (optional:
 *     the flight then comes down on the real ground, short going uphill and long going down)
 * }
 * Returns a timeline: { t[], x[], y[], z[] (yards), events[{ t, type, … }], landT, end, launch }
 */
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function simulateShot(o) {
  const rand = o.rand || Math.random;
  const out = { t: [], x: [], y: [], z: [], events: [] };
  const push = (t, p, dip = false) => {
    out.t.push(t);
    out.x.push(p[0] / YD);
    out.y.push(-p[1] / YD);
    out.z.push((dip ? p[2] : Math.max(0, p[2])) / YD);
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
    const { cd, cl } = aero((R * ww) / sp, sp);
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
  // (heights in the flight are measured from the ground the ball is struck from; gz is the ground under it)
  const gz = o.ground ? (q) => o.ground(q[0] / YD, -q[1] / YD) * YD : () => 0;
  // Rock: ground too steep for grass (a cliff, a ridge). A ball doesn't climb it, it comes back off it, and it doesn't
  // stop on it either. Returns the way out of it (a unit vector, z up) and how steep, or null.
  const rock = (q, least = ROCK) => {
    if (!o.groundGrad) return null;
    const gr = o.groundGrad(q[0] / YD, -q[1] / YD);
    const m = Math.hypot(gr.x, gr.y);
    if (m < least) return null;
    const l = Math.hypot(m, 1);
    return { n: [-gr.x / l, gr.y / l, 1 / l], m };
  };
  /** Off rock: most of what it had into the face is lost, and some along it. */
  const carom = (vv, n) => {
    const into = vv[0] * n[0] + vv[1] * n[1] + vv[2] * n[2];
    if (into >= 0) return vv;
    return vv.map((c, i) => (c - into * n[i]) * 0.78 - 0.42 * into * n[i]);
  };
  let knocks = 0;
  let tumbled = 0; // (how long it has been on its way down a cliff, s)
  const flightFrom = out.t.length;
  if (o.speed > 0 && o.launchDeg > 0) {
    push(0, p, true);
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
      const above = np[2] - gz(np);
      const face = above <= 0 && knocks < 12 ? rock(np) : null;
      if (face && o.surface(np[0] / YD, -np[1] / YD) !== 'water') {
        // off the rock, and on from where it was just before it
        const hit = Math.hypot(...nv);
        v = carom(nv, face.n);
        w *= 0.25;
        knocks++;
        t += dt;
        if (hit > 1) out.events.push({ t, type: 'rock', speed: hit });
        push(t, p, true);
        nextSample = t + PHYS.sampleDt;
        continue;
      }
      if (above <= 0 && nv[2] < 0) {
        // interpolate to the moment of touchdown
        const was = p[2] - gz(p);
        const f = was > above ? clamp01(was / (was - above)) : 1;
        p = p.map((c, i) => c + (np[i] - c) * f);
        v = v.map((c, i) => c + (nv[i] - c) * f);
        p[2] = gz(p);
        t += dt * f;
        break;
      }
      p = np;
      v = nv;
      t += dt;
      apex = Math.max(apex, p[2]);
      if (t >= nextSample) {
        push(t, p, true);
        nextSample += PHYS.sampleDt;
        if (o.tree && o.tree(p[0] / YD, -p[1] / YD, (p[2] - gz(p)) / YD)) {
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
  // The flight's heights are drawn over a straight line from the ground it left to the ground it comes
  // down on (so it doesn't hop over every bump), so give them from that line; from here on, heights are
  // from the ground where it came down (or the ground under the tree it hit).
  if (o.ground && out.t.length > flightFrom) {
    const gEnd = gz(p) / YD;
    const x0 = out.x[flightFrom], y0 = out.y[flightFrom];
    const ex = p[0] / YD - x0, ey = -p[1] / YD - y0;
    const L2 = ex * ex + ey * ey;
    for (let i = flightFrom; i < out.t.length; i++) {
      const k = L2 > 1e-6 ? clamp01(((out.x[i] - x0) * ex + (out.y[i] - y0) * ey) / L2) : 1;
      out.z[i] = Math.max(0, out.z[i] - gEnd * k);
    }
    p[2] = Math.max(0, p[2] - gz(p));
  } else for (let i = flightFrom; i < out.t.length; i++) out.z[i] = Math.max(0, out.z[i]);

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
    const k = m > 0.05 ? 0.05 / m : 1;
    return [-GK * gr.x * k, GK * gr.y * k];
  };
  // Off the green: the real slope of the ground. A rolling ball feels 5/7 of gravity along it.
  const fall = (q) => {
    if (!o.groundGrad) return null;
    const gr = o.groundGrad(q[0] / YD, -q[1] / YD);
    const m = Math.hypot(gr.x, gr.y);
    if (m < 0.004) return null;
    const a = ((5 / 7) * GRAV) / Math.hypot(1, m);
    return [-a * gr.x, a * gr.y];
  };
  let s = w * (o.launchDeg > 0 ? 1 : 0); // backspin (rad/s) about the horizontal axis
  if (o.rollSpeed != null) {
    // A putt: start rolling directly.
    v = [o.rollSpeed * dirE, o.rollSpeed * dirN, 0];
    s = -o.rollSpeed / R;
  }
  // (up or down: just off a rock face it can be on its way up. It's always one or the other, never left hanging)
  let airborne = p[2] > 0.001 || v[2] !== 0;
  let rolling = !airborne;
  let landed = false;
  let impacts = 0;
  const gdt = 1 / 480;
  /** It's at the hole: play out what happens there, right to the bottom of it or away again. */
  const atHole = (air = {}) => {
    const r = meetCup(p, v, pin, t, { pinIn: o.pinIn !== false, lean: pull(p), ...air });
    for (const [tt, x, y, z] of r.trace) push(tt, [pin[0] + x, pin[1] + y, z], true);
    const clipped = r.low < R - 0.0012 || r.pin;
    out.rim = { t: r.touched || t, end: r.t, round: Math.abs(r.round), holed: r.holed, pin: r.pin };
    // (it's heard as it touches; what comes of it isn't said till it's come)
    if (r.holed ? Math.abs(r.round) > 0.9 || r.pin : clipped) out.events.push({ t: r.touched || t, type: 'rim', round: Math.abs(r.round), pin: r.pin });
    if (r.holed) {
      out.events.push({ t: r.t, type: 'holed' });
      out.end = r.t;
      return r;
    }
    if (clipped) out.events.push({ t: r.t, type: 'lip', pin: r.pin, round: Math.abs(r.round) });
    t = r.t;
    nextSample = t + PHYS.sampleDt;
    p = r.p;
    v = r.v;
    s = -Math.hypot(v[0], v[1]) / R; // rolling again
    return r;
  };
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
      const was = p;
      p = p.map((c, i) => c + v[i] * gdt);
      // (heights here are from the ground under it: on rock, that's no longer near enough level to do)
      const face = rock(p);
      if (face) {
        p[2] -= gz(p) - gz(was);
        if (p[2] <= 0 && knocks < 40 && o.surface(p[0] / YD, -p[1] / YD) !== 'water') {
          const hit = Math.hypot(...v);
          v = carom(v, face.n);
          p = [was[0], was[1], Math.max(was[2], 0.002)];
          s = 0;
          knocks++;
          if (hit > 1) out.events.push({ t, type: 'rock', speed: hit });
        }
      }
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
          out.events.push({ t, type: 'land', x: p[0] / YD, y: -p[1] / YD, surface: s2, speed: -v[2], vx: v[0], vy: -v[1], back: Math.max(0, s * R) });
          // (slam-dunked: straight down the hole. Whether it stays there is the hole's business)
          if (Math.hypot(p[0] - pin[0], p[1] - pin[1]) < PHYS.cupR && -v[2] < 12) {
            const r = atHole({ z: R, vz: v[2] * 0.6 });
            if (r.holed) return out;
            airborne = false;
            rolling = true;
            continue;
          }
        } else if (-v[2] > 1) out.events.push({ t, type: 'bounce', surface: s2, speed: -v[2] });
        const sf = (o.firm && s2 === 'fairway' && SURF.links) || SURF[s2] || SURF.rough;
        const vy = -v[2];
        const e = sf.e * Math.min(1, Math.max(0.55, 1.15 - vy / 35));
        let u = Math.hypot(v[0], v[1]);
        const dx = u > 1e-6 ? v[0] / u : dirE;
        const dy = u > 1e-6 ? v[1] / u : dirN;
        // Friction impulse at the contact patch: slip velocity = u + s·R (backspin adds slip).
        const backspin = Math.max(0, s * R); // m/s of backspin at the ball's surface
        const slip = u + s * R;
        const first = impacts++ === 0;
        const J = Math.min(sf.mu * (first ? PHYS.firstGrip : 1) * (1 + e) * vy, Math.abs(slip) / 3.5);
        const sg = Math.sign(slip);
        u -= J * sg;
        s -= ((2.5 * J) / R) * sg;
        // The turf gives under a steep landing and soaks up forward speed, and backspin
        // bites into it. Enough spin on a soft surface pulls the ball back (k < 0).
        const k = first ? Math.min(1, Math.max(PHYS.firstKeep, 1 - sf.soft * vy)) : Math.min(1, Math.max(-0.32, 1 - sf.soft * vy - sf.bite * backspin));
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
      const sf = (o.firm && surf === 'fairway' && SURF.links) || SURF[surf] || SURF.rough;
      const acc = surf === 'green' ? pull(p) : fall(p);
      const off = o.tumble && surf === 'rough' ? o.tumble(p[0] / YD, -p[1] / YD) : null;
      if (off) {
        v[0] += off.x * 5 * gdt;
        v[1] -= off.y * 5 * gdt;
        // (caught in a cleft: it works loose and goes on down)
        if ((tumbled += gdt) > 2.5) v = [off.x * 7, -off.y * 7, v[2]];
      }
      // rolling into a rock face: back off it
      const face = surf === 'green' || (off && tumbled > 2.5) ? null : rock(p, ROCK * 0.7);
      if (face && face.m > ROCK) {
        const l = Math.hypot(face.n[0], face.n[1]);
        const [nx, ny] = [face.n[0] / l, face.n[1] / l];
        const into = v[0] * nx + v[1] * ny;
        if (into < 0) {
          v[0] -= 1.42 * into * nx;
          v[1] -= 1.42 * into * ny;
          s = -Math.hypot(v[0], v[1]) / R;
          if (into < -1 && knocks++ < 40) out.events.push({ t, type: 'rock', speed: -into });
        }
      }
      if (acc && !(off && tumbled > 2.5)) {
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
        const fr = sf.mu * GRAV * gdt * PHYS.skidGrip;
        const J = Math.min(fr, Math.abs(slip) / 3.5);
        const sg = Math.sign(slip);
        const dx = u0 > 1e-6 ? v[0] / u0 : dirE;
        const dy = u0 > 1e-6 ? v[1] / u0 : dirN;
        const u1 = u0 - J * sg;
        s -= ((2.5 * J) / R) * sg;
        v[0] = dx * u1;
        v[1] = dy * u1;
        // Checked and drawn back: going the other way now, the backspin it still has is forward roll for
        // the new direction (spin is measured against the way it's going), so it rolls back.
        if (u1 < 0) {
          s = -s;
          out.spunBack = true;
        }
      }
      const sp = Math.hypot(v[0], v[1]);
      const fast = Math.max(0, sp - PHYS.skidSpeed);
      // off the green, grass holds a slow ball harder than a moving one, so a ball creeping down a
      // slope settles instead of trickling on for ages
      const hold = surf === 'green' ? 1 : 1 + 0.8 * Math.max(0, 1 - sp / 0.6);
      const sand = surf === 'bunker' && !face && !off;
      const drag = face || off ? Math.min(1.4, sf.roll) : sand ? sandDrag(sp) : sf.roll * hold; // (bare rock hardly slows it)
      const dec = (drag + PHYS.skidDrag * fast * fast * (surf === 'green' ? 0.5 : 1)) * gdt;
      const lazy = sand && sp < 0.4; // (hardly moving, and on ground that would hardly keep it so)
      if (sp <= dec || (lazy && (!acc || Math.hypot(acc[0], acc[1]) < SAND.lazy))) {
        const slopeA = acc ? Math.hypot(acc[0], acc[1]) : 0;
        if (!off && !(face && slopeA > drag) && slopeA < (sand ? SAND.lazy : sf.roll * (surf === 'green' ? 0.9 : 1.6))) {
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
      // The hole: the moment its middle would be over the edge, what the hole does to it is played out.
      if (Math.hypot(p[0] + v[0] * gdt - pin[0], p[1] + v[1] * gdt - pin[1]) < PHYS.cupR) {
        if (atHole().holed) return out;
        continue;
      }
      p[0] += v[0] * gdt;
      p[1] += v[1] * gdt;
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
