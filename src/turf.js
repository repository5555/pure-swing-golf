// The ground the ball's really lying on, close up and alive: every blade of grass stood up off it and stirring in the breeze, the ball
// down in it (or up on its peg), and the club sat behind. Drawn by the graphics chip on a canvas of its own under the swing pad.
// Blades nearer than the ball grow up in front of it; those the club comes through are pushed aside. Whatever the tilt of the view, it
// all stands on the same ground as the swing's judged on (see view() in swing.js, whose sums the shaders below repeat).
import { groundArt, bladesOf } from './closeup.js';
import { SUN } from './clubart.js';
import { ballPhoto, ballId } from './ballart.js';

const HEAD = `#version 300 es
precision highp float;
uniform vec4 V;      // K, c, s0, how much you see things stood up (0 from above … 1 side on)
uniform vec4 P;      // the pad's width and height, and where the ball is on it
uniform vec4 B;      // the spot on the ground under the ball, the ball's radius, how high it's teed (radii)
uniform float T;
vec3 at(vec2 g) {    // a spot on the ground → where it is on the screen, and how big things are there
  float q = max(0.15, 1.0 + V.x * (P.y - g.y) / P.y);
  return vec3(P.z + (g.x - P.z) * V.z / q, P.y - V.y * (P.y - g.y) / q, V.z / q);
}
`;
// what lights the ground: the lanes to swing down, the red past a full swing, and the shadows on it
const LIT = `
uniform sampler2D lanes, shade;
uniform vec3 glow;   // how brightly a draw's lane is lit, a fade's, and the red
uniform vec3 plain;  // the middle lane's colour
uniform vec2 red;    // where a full swing ends, and how far on from there the foot of the pad is
uniform vec4 S;      // the club's shadow: where it is, how far it reaches, how dark
uniform float ballS; // the ball's shadow: how dark
uniform float pale;  // 1: sand
float shadow(vec2 g) {
  vec2 u = (g - S.xy) / S.z * 0.5 + 0.5;
  float a = 0.0;
  if (S.w > 0.01 && u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) a = TAPS * S.w;
  // (the ball's: a long round one, softer the higher it is)
  vec2 off = vec2(${SUN[0].toFixed(3)}, ${SUN[1].toFixed(3)}) * B.z;
  vec2 d = g - (B.xy + off * (1.0 + B.w));
  vec2 n = normalize(off);
  vec2 e = vec2(dot(d, n) / 1.2, dot(d, vec2(-n.y, n.x))) / B.z;
  float b = 1.0 - smoothstep(0.72 - 0.12 * B.w, 1.08 + 0.12 * B.w, length(e));
  // (and pitch dark right where it sits; up on a peg, there's the peg's own thin shadow running out to the ball's)
  if (B.w < 0.3) b = max(b * 0.8, 1.0 - smoothstep(0.35, 0.95, length(g - B.xy) / B.z));
  else {
    vec2 o = g - B.xy;
    float l = dot(o, n), L = length(off) * B.w;
    b = max(b * 0.9, 0.8 * (1.0 - smoothstep(0.1, 0.2, abs(dot(o, vec2(-n.y, n.x))) / B.z)) * step(-0.1 * B.z, l) * step(l, L));
  }
  return 1.0 - (1.0 - a) * (1.0 - b * ballS);
}
vec3 light(vec3 c, vec2 g, float sh) {
  vec4 m = texture(lanes, g / P.xy);
  float a = clamp(m.r * 0.95 + m.g * glow.x + m.b * glow.y, 0.0, 1.0);
  vec3 l = c + (1.0 - c) * a * plain;
  l = mix(l, c * (0.86 + 0.5 * a) + a * plain * 0.2, pale);
  l *= 1.0 - 0.62 * sh;
  float v = dot(c, vec3(0.3, 0.6, 0.1));
  // (past a full swing: orange, then red, then deeper and darker the further back. See tooFar in softpad.js)
  float far = clamp((g.y - red.x) / red.y, 0.0, 1.0);
  vec3 hot = far < 0.45 ? mix(vec3(1.0, 0.5, 0.1), vec3(0.95, 0.15, 0.08), far / 0.45) : mix(vec3(0.95, 0.15, 0.08), vec3(0.42, 0.01, 0.05), (far - 0.45) / 0.55);
  return mix(l, hot * (0.5 + 1.15 * min(v, 0.5)) * (1.0 - 0.5 * sh), m.a * glow.z);
}
`;
const OVAL = `
uniform float top;
float oval(vec2 p) {
  float rx = P.x * 0.5, ry = min(P.y * 0.27, rx * 1.35);
  float x = abs(p.x - rx) / rx;
  float y = max(max(0.0, ry - (p.y - top)), p.y - (P.y - ry)) / ry;
  return smoothstep(0.0, 1.0, (1.0 - length(vec2(x, y))) / 0.24);
}
`;
const once = LIT.replace('TAPS', 'texture(shade, u).a');
const thrice = LIT.replace('TAPS', '(texture(shade, u).a + texture(shade, u + 0.012).a + texture(shade, u - 0.012).a) / 3.0');
const GROUND = [
  `${HEAD}
in vec2 a;
out vec2 p;
void main() { p = a * P.xy; gl_Position = vec4(a.x * 2.0 - 1.0, 1.0 - a.y * 2.0, 0.0, 1.0); }`,
  `${HEAD}${thrice}${OVAL}
in vec2 p;
out vec4 o;
uniform sampler2D ground;
uniform float room;  // how much more ground there is each side than the pad's wide
void main() {
  float s = min(P.y - p.y, P.y * 1.25);
  float v = s / max(0.15, V.y - V.x * s / P.y);
  vec2 g = vec2(P.z + (p.x - P.z) * max(0.15, 1.0 + V.x * v / P.y) / V.z, P.y - v);
  vec3 c = texture(ground, vec2((g.x + room) / (P.x + 2.0 * room), g.y / P.y)).rgb;
  float k = oval(p) * 0.96;
  o = vec4(light(c, g, shadow(g)) * k, k);
}`,
];
const BLADE = [
  `${HEAD}${once}
in vec2 a;           // how far up it, which side
in vec4 b;           // root x, y, how long, how wide
in vec4 q;           // which way it leans, how much, its own number, how stiff
in vec3 c;
uniform vec4 W;      // the breeze (x, y); 1 for the grass drawn over the ball, and how high the ball's middle is
uniform vec4 C;      // the club: where it is, half its width, how deep
uniform vec3 D;      // which way it's pushing, and how hard
uniform vec4 X;      // the strike: which way it went, how hard the grass is still blown about, and its beat
uniform float room;
out vec3 col;
out float e, half_;
out vec2 p;
vec2 lean;
vec3 spot(float t) {
  vec2 l = lean * pow(t, 1.6) * b.z;
  float far = min(0.96, length(lean) * pow(t, 0.6));
  float z = t * b.z * sqrt(1.0 - far * far);
  vec3 s = at(b.xy + l);
  return vec3(s.x, s.y - z * s.z * V.w, z);
}
void main() {
  float t = a.x;
  float slow = T * 0.9 + b.x * 0.013 - b.y * 0.009;
  float gust = 0.5 + 0.5 * sin(slow) * sin(slow * 0.37 + 1.7);
  float sway = 0.6 * sin(T * 1.7 + b.x * 0.021 + b.y * 0.014 + q.z * 2.2) + 0.4 * sin(T * 2.9 - b.x * 0.033 + b.y * 0.026 + q.z * 5.0);
  vec2 w = W.xy * (gust * 0.85 + sway * 0.32) + vec2(-W.y, W.x) * sway * 0.3;
  lean = vec2(sin(q.x), -cos(q.x)) * q.y + w * q.w;
  // the ball holds back what's round it
  vec2 o = b.xy - B.xy;
  float r = length(o) / B.z;
  if (B.w < 0.3) lean += o / max(1.0, length(o)) * (1.0 - smoothstep(0.7, 1.5, r)) * 0.55 * ballS;
  // the club pushes through it
  vec2 u = (b.xy - C.xy - vec2(0.0, C.w * 0.5)) / vec2(C.z, C.w * 0.5 + B.z * 0.5);
  lean += D.xy * D.z * (1.0 - smoothstep(0.7, 1.35, length(u)));
  // and what it's just gone through is still shaking
  float lane = exp(-pow(dot(o, vec2(X.y, -X.x) * vec2(1.0, 1.0)) / (B.z * 2.6), 2.0));
  lean += X.xy * X.z * X.w * lane * exp(-max(0.0, abs(o.y) - B.z * 3.0) / (B.z * 5.0));
  float ll = length(lean);
  if (ll > 0.95) lean *= 0.95 / ll;
  vec3 s = spot(t);
  vec2 d = t > 0.5 ? s.xy - spot(t - 0.1).xy : spot(t + 0.1).xy - s.xy;
  d = d / max(0.001, length(d));
  float k = at(b.xy).z;
  half_ = max(0.35, b.w * 0.5 * k * (1.0 - pow(t, 2.2) * 0.92));
  e = a.y * (half_ + 0.6);
  vec2 q2 = s.xy + vec2(-d.y, d.x) * e;
  p = q2;
  // lit from the front and the left; dark down by the root, and a little light comes through the tips
  float sun = 0.5 + 0.5 * dot(normalize(lean + vec2(0.001)), normalize(vec2(-${SUN[0].toFixed(3)}, -${SUN[1].toFixed(3)})));
  float hi = mix(0.42, 1.12, pow(t, 0.8)) * (0.84 + 0.3 * sun) * (0.96 + 0.1 * gust);
  vec3 cc = c * hi + vec3(0.05, 0.055, 0.012) * t * t * V.w * (0.4 + 0.6 * sun);
  vec2 g = b.xy + lean * b.z * pow(t, 1.6);
  col = light(cc, g, shadow(g - vec2(${SUN[0].toFixed(3)}, ${SUN[1].toFixed(3)}) * s.z) * (1.0 - 0.35 * t));
  gl_Position = vec4(q2.x / P.x * 2.0 - 1.0, 1.0 - q2.y / P.y * 2.0, 0.0, 1.0);
  // (what's rooted behind the ball, out of sight, can't hang over it)
  if (W.z > 0.5 && o.y < 0.0) {
    vec3 m = at(B.xy), n = at(b.xy);
    if (length(n.xy - m.xy + vec2(0.0, W.w * B.z * m.z * V.w)) < B.z * m.z * 1.02) gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
  }
}`,
  `${HEAD}${OVAL}
in vec3 col;
in float e, half_;
in vec2 p;
out vec4 o;
uniform float dpr;
void main() {
  float k = clamp((half_ - abs(e)) * dpr + 0.5, 0.0, 1.0) * min(1.0, half_ * 2.0 * dpr) * oval(p);
  o = vec4(col * k, k);
}`,
];
const SPRITE = [
  `${HEAD}
in vec2 a;
uniform vec4 R;      // where its middle is, half its width, half its height
uniform vec2 turn;
uniform vec2 slide;  // (its middle in the picture, off the picture's own)
out vec2 u, p;
void main() {
  u = a;
  vec2 d = (a * 2.0 - 1.0 - slide) * R.zw;
  p = R.xy + vec2(d.x * turn.x - d.y * turn.y, d.x * turn.y + d.y * turn.x);
  gl_Position = vec4(p.x / P.x * 2.0 - 1.0, 1.0 - p.y / P.y * 2.0, 0.0, 1.0);
}`,
  `${HEAD}
in vec2 u, p;
out vec4 o;
uniform sampler2D pic;
uniform int kind;    // 0 a picture, 1 the ball, 2 a glow
uniform float much, sink;
uniform vec4 tint;
void main() {
  // (gone by the edges of the pad, not cut off at them)
  float k = much * smoothstep(0.0, P.x * 0.05, p.x) * smoothstep(P.x, P.x * 0.95, p.x);
  if (kind == 2) {
    float r = length(u * 2.0 - 1.0);
    float g = (1.0 - smoothstep(tint.w, 1.0, r)) * k;
    o = vec4(tint.rgb * g, g);
    return;
  }
  vec4 c = texture(pic, u);
  if (kind == 1) {
    vec2 v = u * 2.0 - 1.0;
    float w = sqrt(max(0.0, 1.0 - dot(v, v)));
    float up = -v.y * V.w + w * sqrt(1.0 - V.w * V.w); // (how high up the ball that is: − its foot … + its top)
    c *= smoothstep(-1.0 + sink - 0.03, -1.0 + sink + 0.03, up + (tint.w > 0.5 ? 0.05 * sin(v.x * 23.0) * sin(v.x * 9.0 + 1.0) : 0.0));
    // (darker down in the grass, and green light off it)
    float low = 1.0 - smoothstep(-1.0 + sink * 0.5, 0.1, up);
    c.rgb *= mix(vec3(1.0), tint.rgb, low * (1.0 - B.w * 0.5));
  }
  o = c * k;
}`,
];

export class Turf {
  constructor(canvas) {
    const gl = (this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }));
    this.canvas = canvas;
    this.ok = !!gl;
    if (!gl) return;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.ok = false;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.start();
      this.ok = true;
    });
    this.start();
  }
  start() {
    const { gl } = this;
    this.tex = new Map();
    this.groundKey = this.laneId = this.grown = null;
    const make = ([v, f]) => {
      const p = gl.createProgram();
      const parts = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(([t, src]) => {
        const s = gl.createShader(t);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
        return s;
      });
      ['a', 'b', 'q', 'c'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
      gl.linkProgram(p);
      return { p, parts, u: null };
    };
    this.prog = { ground: make(GROUND), blade: make(BLADE), sprite: make(SPRITE) };
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    // (a blade: four steps up it, two sides)
    this.strip = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.strip);
    const n = [0, 0.42, 0.76, 1];
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(n.flatMap((t) => [t, -1, t, 1])), gl.STATIC_DRAW);
    this.roots = gl.createBuffer();
    this.ring = gl.createBuffer();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  use(name) {
    const { gl } = this;
    const m = this.prog[name];
    if (!m.u) {
      if (!gl.getProgramParameter(m.p, gl.LINK_STATUS)) console.error('turf', name, gl.getProgramInfoLog(m.p), ...m.parts.map((s) => gl.getShaderInfoLog(s)));
      m.u = {};
      for (let i = gl.getProgramParameter(m.p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
        const { name: n } = gl.getActiveUniform(m.p, i);
        m.u[n] = gl.getUniformLocation(m.p, n);
      }
    }
    gl.useProgram(m.p);
    return m.u;
  }
  /** A picture for the graphics chip, kept as long as it's wanted. */
  picture(key, make, mips = true) {
    const { gl, tex } = this;
    let t = tex.get(key);
    if (t) {
      tex.delete(key);
      tex.set(key, t);
      return t;
    }
    t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, make());
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    tex.set(key, t);
    if (tex.size > 18) {
      const [k, old] = tex.entries().next().value;
      gl.deleteTexture(old);
      tex.delete(k);
    }
    return t;
  }
  resize(w, h, dpr) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  /**
   * f: { V: [K, c, s0], up, top, ball: [x, y] (on the screen), under: [x, y] (the ground beneath it), br, lift, sink, lie, land, few (share of
   * the blades), lanes, glow, plain, breeze: [x, y], club: { x, y, hw, deep, push: [x, y, how hard] } | null, shade: { pic, key, x, y, r, a },
   * hit: [x, y, how hard, beat], ballS, things: [{ y: how near it is, draw(turf) }] }
   */
  draw(f, now) {
    if (!this.ok) return;
    const { gl, w, h } = this;
    const room = Math.round(w * 0.32);
    this.f = f;
    // the ground's picture, and what grows on it
    const gk = [f.lie, f.land, w, h, Math.round(f.br), f.few, ...f.under.map(Math.round)].join();
    if (gk !== this.groundKey) {
      this.groundKey = gk;
      this.groundPic = this.picture('ground' + gk, () => groundArt(f.lie, f.land, { w: w + 2 * room, h, br: f.fine, hole: f.br, x: f.under[0] + room, y: f.under[1] }, Math.min(this.dpr, 1.5)));
      const { rows, ring } = bladesOf(f.lie, f.land, { w, h, room, br: f.br, fine: f.fine, few: f.few, x: f.under[0], y: f.under[1], seen: f.seen });
      gl.bindBuffer(gl.ARRAY_BUFFER, this.roots);
      gl.bufferData(gl.ARRAY_BUFFER, rows.data, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ring);
      gl.bufferData(gl.ARRAY_BUFFER, ring.data, gl.STATIC_DRAW);
      this.rows = rows;
      this.round = ring;
    }
    if (f.lanes.id !== this.laneId) {
      this.laneId = f.lanes.id;
      this.lanePic ||= gl.createTexture();
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.lanePic);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, f.lanes.w, f.lanes.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, f.lanes.data);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    }
    this.picture('ground' + gk); // (still wanted: not to be thrown out)
    const shade = f.shade ? this.picture('shade' + f.shade.key, () => f.shade.pic, false) : null;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.now = (now / 1000) % 1000;
    const same = (u) => {
      gl.uniform4f(u.V, f.V[0], f.V[1], f.V[2], f.up);
      gl.uniform4f(u.P, w, h, f.V[3], 0);
      gl.uniform4f(u.B, f.under[0], f.under[1], f.br, f.lift);
      gl.uniform1f(u.T, this.now);
      gl.uniform1f(u.top, f.top);
      gl.uniform1f(u.room, room);
      gl.uniform1i(u.lanes, 1);
      gl.uniform1i(u.shade, 2);
      gl.uniform3f(u.glow, ...f.glow);
      gl.uniform2f(u.red, ...(f.red || [1e6, 1]));
      gl.uniform3f(u.plain, ...f.plain);
      gl.uniform4f(u.S, f.shade?.x || 0, f.shade?.y || 0, f.shade?.r || 1, shade ? f.shade.a : 0);
      gl.uniform1f(u.ballS, f.ballS);
      gl.uniform1f(u.pale, f.sand ? 1 : 0);
    };
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.lanePic);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, shade || this.lanePic);
    let u = this.use('ground');
    same(u);
    gl.uniform1i(u.ground, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.groundPic);
    this.square();
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    u = this.use('blade');
    same(u);
    gl.uniform4f(u.W, f.breeze[0], f.breeze[1], 0, 0);
    const c = f.club;
    gl.uniform4f(u.C, c?.x || 0, c?.y || 0, c?.hw || 1, c?.deep || 1);
    gl.uniform3f(u.D, ...(c?.push || [0, 0, 0]));
    gl.uniform4f(u.X, ...f.hit);
    gl.uniform1f(u.dpr, this.dpr);
    // from the far end to the near one, with everything that stands on it put in as its turn comes
    let i = 0;
    for (const t of [...f.things].sort((p, q) => p.y - q.y)) {
      i = this.grass(this.roots, this.rows, i, t.y);
      t.draw(this);
    }
    this.grass(this.roots, this.rows, i, Infinity);
  }
  square() {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const k of [1, 2, 3]) gl.disableVertexAttribArray(k);
    gl.vertexAttribDivisor(0, 0);
  }
  /** The blades from number i up to the first one nearer than y. Gives where it got to. */
  grass(buf, { ys, data }, i, y) {
    const { gl } = this;
    let [a, b] = [i, ys.length];
    while (a < b) {
      const m = (a + b) >> 1;
      if (ys[m] < y) a = m + 1;
      else b = m;
    }
    if (a <= i) return i;
    gl.useProgram(this.prog.blade.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.strip);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const step = (data.length / ys.length) * 4;
    [[1, 4, 0], [2, 4, 16], [3, 3, 32]].forEach(([k, n, off]) => {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, n, gl.FLOAT, false, step, i * step + off);
      gl.vertexAttribDivisor(k, 1);
    });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 8, a - i);
    return a;
  }
  /** The long grass right round the ball, that hangs over it: what's nearer than y. */
  around(y) {
    const { ys } = this.round;
    if (!ys.length) return;
    let i = 0;
    while (i < ys.length && ys[i] < y) i++;
    const { gl, f } = this;
    const u = this.use('blade');
    gl.uniform4f(u.W, f.breeze[0], f.breeze[1], 1, 1 - f.sink + f.lift);
    this.grass(this.ring, this.round, i, Infinity);
    gl.uniform4f(u.W, f.breeze[0], f.breeze[1], 0, 0);
  }
  /** A picture at (x, y). o: { r: half its width, ry, turn, much, kind, sink, tint, slide } */
  put(t, x, y, { r, ry = r, turn = 0, much = 1, kind = 0, sink = 0, tint = [1, 1, 1, 0], slide = [0, 0] }) {
    if (much < 0.004) return;
    const { gl, f, w, h } = this;
    const u = this.use('sprite');
    gl.uniform4f(u.V, f.V[0], f.V[1], f.V[2], f.up);
    gl.uniform4f(u.P, w, h, f.V[3], 0);
    gl.uniform4f(u.B, f.under[0], f.under[1], f.br, f.lift);
    gl.uniform4f(u.R, x, y, r, ry);
    gl.uniform2f(u.turn, Math.cos(turn), Math.sin(turn));
    gl.uniform2f(u.slide, ...slide);
    gl.uniform1i(u.kind, kind);
    gl.uniform1f(u.much, much);
    gl.uniform1f(u.sink, sink);
    gl.uniform4f(u.tint, ...tint);
    gl.uniform1i(u.pic, 0);
    gl.activeTexture(gl.TEXTURE0);
    if (t) gl.bindTexture(gl.TEXTURE_2D, t);
    this.square();
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  ball(x, y, r, o = {}) {
    this.put(this.picture('ball' + ballId(), ballPhoto), x, y, { r, kind: 1, ...o });
  }
}
