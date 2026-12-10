// A real-looking golf ball for the 2D canvases (swing pad, spin ball, tutorial)
// and a dimple bump map for the 3D ball.

/** Points spread evenly over a sphere (golden spiral). */
function spherePoints(n) {
  const pts = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * ga;
    pts.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  return pts;
}
const DIMPLES = spherePoints(360);

const cache = new Map();

/** The ball, front-on, lit from the upper left, as an offscreen canvas (cached per pixel size). */
function ballSprite(px) {
  px = Math.max(8, Math.round(px));
  if (cache.has(px)) return cache.get(px);
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const ctx = c.getContext('2d');
  const R = px / 2 - 0.5;
  const cx = px / 2;
  const cy = px / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#f6f7f2';
  ctx.fillRect(0, 0, px, px);

  // Dimples: little hollows, shadowed on the side towards the light, lit on the far side.
  const rd = R * 0.105;
  const tilt = 0.35; // turn the ball a little so the pattern isn't symmetric
  for (const [x0, y0, z0] of DIMPLES) {
    const x = x0 * Math.cos(tilt) + z0 * Math.sin(tilt);
    const z = -x0 * Math.sin(tilt) + z0 * Math.cos(tilt);
    const y = y0;
    if (z <= 0.08) continue; // back of the ball
    const px2 = cx + x * R;
    const py2 = cy - y * R;
    const rr = Math.hypot(x, y);
    const ang = Math.atan2(-y, x);
    ctx.save();
    ctx.translate(px2, py2);
    ctx.rotate(ang);
    ctx.scale(z, 1); // squashed towards the rim
    const g = ctx.createRadialGradient(rd * 0.25, rd * 0.25, 0, 0, 0, rd);
    g.addColorStop(0, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.55, 'rgba(120,128,118,0.10)');
    g.addColorStop(1, `rgba(90,98,88,${0.28 + 0.1 * rr})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rd, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Shading: bright upper left, darker towards the lower-right rim.
  const sh = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R * 1.02);
  sh.addColorStop(0, 'rgba(255,255,255,0.35)');
  sh.addColorStop(0.55, 'rgba(255,255,255,0)');
  sh.addColorStop(0.85, 'rgba(70,80,70,0.18)');
  sh.addColorStop(1, 'rgba(40,48,40,0.45)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, 0, px, px);
  // Specular glint
  const sp = ctx.createRadialGradient(cx - R * 0.38, cy - R * 0.42, 0, cx - R * 0.38, cy - R * 0.42, R * 0.32);
  sp.addColorStop(0, 'rgba(255,255,255,0.9)');
  sp.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sp;
  ctx.fillRect(0, 0, px, px);
  ctx.restore();
  cache.set(px, c);
  return c;
}

/** Draw a dimpled golf ball centred at (x, y) with radius r (CSS px). */
export function drawGolfBall(ctx, x, y, r, { shadow = true } = {}) {
  const dpr = ctx.getTransform().a || 1;
  if (shadow) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.15, y + r * 0.22, r, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.drawImage(ballSprite(2 * r * dpr), x - r, y - r, 2 * r, 2 * r);
}

/** A data URL of the ball, for CSS backgrounds. */
export function golfBallURL(px) {
  return ballSprite(px).toDataURL();
}

/** Equirectangular dimple height map for the 3D ball (white = surface, dark = hollow). */
export function dimpleBumpCanvas(w = 1024, h = 512) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  const ang = 0.1; // dimple angular radius (rad)
  for (const [x, y, z] of DIMPLES) {
    const lat = Math.asin(y);
    const lon = Math.atan2(z, x);
    const u = ((lon / (2 * Math.PI)) + 1) % 1;
    const v = 0.5 - lat / Math.PI;
    const ry = (ang / Math.PI) * h;
    const rx = Math.min(w / 2, (ang / (2 * Math.PI)) * w / Math.max(0.08, Math.cos(lat)));
    for (const du of [-1, 0, 1]) {
      const px = (u + du) * w;
      if (px + rx < 0 || px - rx > w) continue;
      ctx.save();
      ctx.translate(px, v * h);
      ctx.scale(rx / ry, 1);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
      g.addColorStop(0, '#5a5a5a');
      g.addColorStop(0.6, '#8a8a8a');
      g.addColorStop(0.92, '#f2f2f2');
      g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, ry, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  return c;
}

/**
 * The ball in its lie, for the spin ball: `back` is drawn behind the ball, `front` over it.
 * Both canvases share one frame where the ball is centred at (cx, cy) with radius r (CSS px).
 */
export function drawLie(back, front, lie, { cx, cy, r }) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const prep = (c) => {
    const w = c.clientWidth;
    const h = c.clientHeight;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  };
  const B = prep(back);
  const F = prep(front);
  const bottom = cy + r; // where the ball sits on a mown surface
  let seed = { tee: 1, fairway: 2, firstcut: 3, rough: 4, deep: 5, bunker: 6, green: 7, fringe: 8 }[lie] || 9;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const greens = ['#4f8a34', '#5c9a3c', '#3f7629', '#6aa846', '#467f2f'];
  const darkGreens = ['#2f5a1f', '#376626', '#28501b'];

  // A soft ground strip with a contact shadow under the ball.
  const ground = (ctx, top, col1, col2) => {
    const g = ctx.createLinearGradient(0, top, 0, F.h);
    g.addColorStop(0, col1);
    g.addColorStop(1, col2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, top + 10, r * 1.25, 12, 0, Math.PI, 0);
    ctx.lineTo(cx + r * 1.25, F.h);
    ctx.lineTo(cx - r * 1.25, F.h);
    ctx.closePath();
    ctx.fill();
  };
  // One tapered, slightly curved blade of grass.
  const blade = (ctx, x, base, height, lean, width, color) => {
    const tipX = x + lean;
    const tipY = base - height;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - width / 2, base);
    ctx.quadraticCurveTo(x - width / 2 + lean * 0.2, base - height * 0.6, tipX, tipY);
    ctx.quadraticCurveTo(x + width / 2 + lean * 0.35, base - height * 0.55, x + width / 2, base);
    ctx.closePath();
    ctx.fill();
  };
  const field = (ctx, n, base, hMin, hMax, spread, palette, width = 2.2) => {
    for (let i = 0; i < n; i++) {
      const x = cx + (rnd() * 2 - 1) * spread;
      const h = hMin + rnd() * (hMax - hMin);
      const edge = Math.abs(x - cx) / spread; // shorter towards the ends so it trails off
      blade(ctx, x, base + rnd() * 3, h * (1 - 0.45 * edge * edge), (rnd() - 0.5) * h * 0.55, width * (0.8 + rnd() * 0.5), palette[Math.floor(rnd() * palette.length)]);
    }
  };
  const shadow = (ctx, y, a = 0.35) => {
    ctx.fillStyle = `rgba(0,0,0,${a})`;
    ctx.beginPath();
    ctx.ellipse(cx + 3, y, r * 0.7, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  switch (lie) {
    case 'tee': {
      ground(B.ctx, F.h - 4, '#5c9a3c', '#3f7629');
      shadow(B.ctx, F.h - 2, 0.25);
      // the peg under the ball
      const ctx = F.ctx;
      const g = ctx.createLinearGradient(cx - 5, 0, cx + 5, 0);
      g.addColorStop(0, '#d8b27a');
      g.addColorStop(0.5, '#f6dfb4');
      g.addColorStop(1, '#b98d55');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - 7, bottom - 2);
      ctx.lineTo(cx + 7, bottom - 2);
      ctx.lineTo(cx + 2.2, bottom + 3);
      ctx.lineTo(cx + 2, F.h);
      ctx.lineTo(cx - 2, F.h);
      ctx.lineTo(cx - 2.2, bottom + 3);
      ctx.closePath();
      ctx.fill();
      field(F.ctx, 18, F.h + 1, 2, 4, r * 1.2, greens, 1.6);
      break;
    }
    case 'fairway':
    case 'green':
    case 'fringe': {
      const g1 = lie === 'fairway' ? '#5fa041' : lie === 'green' ? '#6cb24c' : '#5a9a3e';
      ground(B.ctx, bottom - 6, g1, '#3f7629');
      shadow(B.ctx, bottom - 1);
      // mown stripes just at the base of the ball
      const ctx = F.ctx;
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.ellipse(cx, bottom + 2, r * 1.25, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - r * 1.25, bottom + 2, r * 2.5, F.h);
      if (lie !== 'green') field(ctx, lie === 'fringe' ? 34 : 26, bottom + 3, 2, lie === 'fringe' ? 6 : 4, r * 1.2, greens, 1.6);
      break;
    }
    case 'firstcut':
    case 'rough':
    case 'deep': {
      // how far the grass comes up the ball, as a share of its height
      const cover = lie === 'firstcut' ? 0.16 : lie === 'rough' ? 0.36 : 0.62;
      const base = bottom + 6;
      const hMax = cover * 2 * r + 6;
      ground(B.ctx, bottom - 8, '#3f7629', '#28501b');
      field(B.ctx, lie === 'deep' ? 46 : 28, base - 6, hMax * 0.7, hMax * 1.35, r * 1.3, darkGreens, 2.4);
      field(F.ctx, lie === 'firstcut' ? 30 : lie === 'rough' ? 46 : 70, base, hMax * 0.45, hMax, r * 1.25, greens, lie === 'deep' ? 2.8 : 2.3);
      // a couple of strands lying across the ball
      if (lie !== 'firstcut')
        for (let i = 0; i < (lie === 'deep' ? 6 : 3); i++) {
          const x = cx - r * 0.7 + rnd() * r * 1.4;
          blade(F.ctx, x, base, hMax * (1.05 + rnd() * 0.3), (rnd() < 0.5 ? -1 : 1) * hMax * 0.5, 2.6, greens[i % greens.length]);
        }
      break;
    }
    case 'bunker': {
      const top = bottom - r * 0.42;
      const sand = (ctx, y, a = 1) => {
        const g = ctx.createLinearGradient(0, y - 8, 0, F.h);
        g.addColorStop(0, `rgba(240,222,176,${a})`);
        g.addColorStop(1, `rgba(196,166,112,${a})`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx - r * 1.3, y + 4);
        ctx.quadraticCurveTo(cx - r * 0.6, y - 4, cx, y);
        ctx.quadraticCurveTo(cx + r * 0.7, y + 3, cx + r * 1.3, y - 2);
        ctx.lineTo(cx + r * 1.3, F.h);
        ctx.lineTo(cx - r * 1.3, F.h);
        ctx.closePath();
        ctx.fill();
      };
      sand(B.ctx, top - 10);
      sand(F.ctx, top);
      // grains
      for (let i = 0; i < 90; i++) {
        const x = cx + (rnd() * 2 - 1) * r * 1.25;
        const y = top + 2 + rnd() * (F.h - top);
        F.ctx.fillStyle = rnd() < 0.5 ? 'rgba(150,120,70,0.5)' : 'rgba(255,248,225,0.7)';
        F.ctx.fillRect(x, y, 1.2, 1.2);
      }
      break;
    }
  }
}
