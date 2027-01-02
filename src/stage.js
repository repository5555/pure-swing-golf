// Getting each frame onto the screen, for as little work as it takes.
//
//  · The world is drawn into a picture of its own, at whatever share of the screen's sharpness the computer can
//    keep up with, then laid on the screen sharpened. Menus and text stay at full sharpness.
//  · While the camera is still (lining up, swinging), the course behind the golfer doesn't change from one
//    frame to the next. It's painted once and kept, with its depth, and only the box round the golfer, the
//    ball and his shadow is drawn anew. The wind in the trees and on the water is kept going a strip at a
//    time, a fresh background being swapped in whenever one's complete.
//  · His shadow falls on that kept picture properly: it's painted twice, once in sun and once in shade, and
//    each frame picks between the two, spot by spot, from the shadow he casts right then.
import * as THREE from 'three';

const MOVES = 1; // layer: what's drawn anew every frame
const KEPT = 2; // layer: the kept picture itself
const quadVert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// How muted the colours are (0 as they come … 1): less of them, the greens and blues most of all, and a touch less contrast in the brights.
// Then how dark, how much contrast, how warm (uTone), and the greens and the blues apart from the rest (uHue: −1 … 1).
const MUTE = `uniform float uMute; uniform vec3 uTone; uniform vec2 uHue;
  vec3 mute(vec3 c) {
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float rich = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    c = mix(vec3(l), c, 1.0 - uMute * (0.38 + 0.5 * rich));
    c = mix(c, c * vec3(1.0, 0.985, 0.955) + vec3(0.012, 0.012, 0.014), max(uMute, 0.0));
    c = clamp(c, 0.0, 1.0);
    if (uHue.x != 0.0) {
      // (greens: older and yellower one way, deeper and bluer the other)
      float g = smoothstep(0.0, 0.16, c.g - max(c.b, c.r * 0.94)) * abs(uHue.x);
      c *= mix(vec3(1.0), uHue.x > 0.0 ? vec3(0.66, 0.9, 0.98) : vec3(1.2, 0.99, 0.72), g);
    }
    if (uHue.y != 0.0) {
      float b = smoothstep(0.0, 0.18, c.b - max(c.r, c.g * 0.96)) * abs(uHue.y);
      c = mix(c, uHue.y > 0.0 ? c * vec3(0.66, 0.84, 1.02) : mix(c, vec3(dot(c, vec3(0.25, 0.5, 0.25)) * 1.06), 0.7), b);
    }
    c = pow(c, vec3(uTone.x));
    c = mix(vec3(0.44), c, uTone.y);
    return c * (1.0 + uTone.z * vec3(0.09, 0.012, -0.12));
  }
`;
export class Stage {
  constructor(renderer, scene, camera, sun) {
    Object.assign(this, { renderer, scene, camera, sun });
    this.moving = 1; // share of the full resolution drawn while the camera moves (still, it's always all of it)
    this.samples = 4; // edge smoothing
    this.keep = false; // keep the background while the camera's still?
    this.strips = 6; // …and freshen it in this many strips
    this.rest = 0; // …waiting this long (s) between
    this.stillFor = 0; // frames since the camera last moved
    this.mode = 'live'; // or 'kept': what the last frame was
    this.w = this.h = 0; // the picture's size, in the last frame
    this.part = new THREE.Vector2(1, 1); // the share of the view being drawn just now (lines keep their thickness by it)
    this.was = new Float64Array(32);
    this.bloom = null;
    this.size = new THREE.Vector2();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.flat = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.flat.add(this.quad);
    this.finish = this.pass(
      `${MUTE}uniform sampler2D tMap; uniform sampler2D tA; uniform sampler2D tB; uniform vec2 uPart; uniform vec2 uPx; uniform float uSharp; uniform float uGlow;
      vec3 at(vec2 p) { return texture2D(tMap, clamp(p, uPx * 0.5, uPart - uPx * 0.5)).rgb; }
      void main() {
        vec2 p = vUv * uPart;
        vec3 c = at(p);
        if (uSharp > 0.0) {
          // sharpened by how much room there is between the darkest and lightest around, so no halos
          vec3 n = at(p + vec2(0.0, uPx.y)), s = at(p - vec2(0.0, uPx.y)), e = at(p + vec2(uPx.x, 0.0)), w = at(p - vec2(uPx.x, 0.0));
          vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
          vec3 k = -sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-3), 0.0, 1.0)) * uSharp;
          c = clamp((c + (n + s + e + w) * k) / (1.0 + 4.0 * k), 0.0, 1.0);
        }
        if (uGlow > 0.0) c += (texture2D(tA, vUv).rgb * 0.6 + texture2D(tB, vUv).rgb * 0.9) * uGlow;
        gl_FragColor = vec4(mute(c), 1.0);
      }`,
      { ...(this.look = { uMute: { value: 0 }, uTone: { value: new THREE.Vector3(1, 1, 0) }, uHue: { value: new THREE.Vector2() } }), tMap: { value: null }, tA: { value: null }, tB: { value: null }, uPart: { value: new THREE.Vector2(1, 1) }, uPx: { value: new THREE.Vector2() }, uSharp: { value: 0 }, uGlow: { value: 0 } }
    );
    // the kept picture, put back with its depth, his shadow falling on it
    this.back = new THREE.Mesh(
      this.quad.geometry,
      new THREE.ShaderMaterial({
        uniforms: { tSun: { value: null }, tShade: { value: null }, tDepth: { value: null }, tCast: { value: null }, uCast: { value: new THREE.Matrix4() }, uWorld: { value: new THREE.Matrix4() }, uBox: { value: new THREE.Vector4() }, uPart: { value: new THREE.Vector4(0, 0, 1, 1) }, uCastSize: { value: new THREE.Vector2() }, uBias: { value: 0 }, uSoft: { value: 1 }, uOut: { value: 0 } },
        depthFunc: THREE.AlwaysDepth,
        toneMapped: false,
        vertexShader: quadVert,
        fragmentShader: `
          #include <common>
          #include <packing>
          #include <shadowmap_pars_fragment>
          uniform sampler2D tSun; uniform sampler2D tShade; uniform highp sampler2D tDepth; uniform sampler2D tCast;
          uniform mat4 uCast; uniform mat4 uWorld; uniform vec4 uBox; uniform vec4 uPart; uniform vec2 uCastSize; uniform float uBias; uniform float uSoft; uniform float uOut;
          varying vec2 vUv;
          void main() {
            vec2 p = uPart.xy + vUv * uPart.zw;
            float z = texture2D(tDepth, p).r;
            vec3 c = texture2D(tSun, p).rgb;
            if (p.x > uBox.x && p.y > uBox.y && p.x < uBox.z && p.y < uBox.w && z < 1.0) {
              vec4 w = uWorld * vec4(vec3(p, z) * 2.0 - 1.0, 1.0);
              vec4 s = uCast * vec4(w.xyz / w.w + vec3(0.0, uOut, 0.0), 1.0);
              #ifdef USE_SHADOWMAP
                // (mixed as light, not as finished colours, or the shadow's soft edge comes out too dark)
                vec3 d = pow(texture2D(tShade, p).rgb, vec3(2.2));
                c = pow(mix(d, pow(c, vec3(2.2)), getShadow(tCast, uCastSize, 1.0, uBias, uSoft, s)), vec3(1.0 / 2.2));
              #endif
            }
            gl_FragColor = vec4(c, 1.0);
            gl_FragDepth = z;
          }`,
      })
    );
    this.back.frustumCulled = false;
    this.back.renderOrder = -1000;
    this.back.layers.set(KEPT);
    this.back.visible = false;
    scene.add(this.back);
    // onto the screen as it is
    this.plain = this.pass(MUTE + 'uniform sampler2D tMap; uniform vec4 uPart; void main() { vec3 c = texture2D(tMap, uPart.xy + vUv * uPart.zw).rgb; gl_FragColor = vec4(mute(c), 1.0); }', { ...this.look, tMap: { value: null }, uPart: { value: new THREE.Vector4(0, 0, 1, 1) } });
    this.P = new THREE.Matrix4();
    this.Pi = new THREE.Matrix4();
  }

  pass(frag, uniforms) {
    return new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: quadVert, fragmentShader: 'varying vec2 vUv;\n' + frag });
  }

  /** A picture as the screen's own would be: finished colours (so shaders are the same as for the screen), depth and stencil. */
  picture(w, h, samples) {
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type);
    depth.format = THREE.DepthStencilFormat;
    const t = new THREE.WebGLRenderTarget(w, h, { samples, stencilBuffer: true, depthTexture: depth, resolveStencilBuffer: false });
    t.texture.colorSpace = THREE.SRGBColorSpace;
    t.texture.internalFormat = 'RGBA8';
    t.isXRRenderTarget = true; // (three.js's name for "this is what's shown": it puts the finished colours in)
    return t;
  }

  /** The pictures needed at the canvas's size, made afresh when that changes. */
  fit() {
    const s = this.renderer.getDrawingBufferSize(this.size);
    const key = `${s.x}x${s.y}/${this.samples}`;
    if (key !== this.key) {
      this.key = key;
      this.free();
      this.main = this.picture(s.x, s.y, this.samples);
    }
    return s;
  }
  free() {
    for (const k of ['main', 'live', 'sunlit', 'next', 'shaded', 'front', 'band']) {
      this[k]?.depthTexture?.dispose();
      this[k]?.dispose();
      this[k] = null;
    }
    this.forget();
  }

  /** The background's out of date (another hole, time of day, level…). */
  forget() {
    this.have = false;
    this.strip = -1;
  }

  /** Copy a finished picture's bottom-left w × h into another at x, y, depth and all. */
  copy(from, to, x, y, w, h) {
    const r = this.renderer;
    const gl = r.getContext();
    if (!r.properties.get(to).__webglFramebuffer) r.initRenderTarget(to);
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, r.properties.get(from).__webglFramebuffer);
    r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, r.properties.get(to).__webglFramebuffer);
    gl.disable(gl.SCISSOR_TEST);
    gl.blitFramebuffer(0, 0, w, h, x, y, x + w, y + h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    r.state.setScissorTest(false);
  }

  /** Draw what's on the given layers into the bottom-left w × h of a picture. */
  shoot(layers, to, w, h) {
    to.viewport.set(0, 0, w, h);
    to.scissor.set(0, 0, w, h);
    to.scissorTest = true;
    this.camera.layers.mask = layers;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.scene, this.camera);
    this.camera.layers.mask = 1;
  }

  /** The same, but only the part b (px) of the w × h view, filling the picture dot for dot. */
  shootPart(layers, to, w, h, b) {
    const c = this.camera;
    this.P.copy(c.projectionMatrix);
    this.Pi.copy(c.projectionMatrixInverse);
    const sx = w / b.w;
    const sy = h / b.h;
    const m = (this.crop ??= new THREE.Matrix4());
    m.set(sx, 0, 0, sx - 1 - (2 * b.x) / b.w, 0, sy, 0, sy - 1 - (2 * b.y) / b.h, 0, 0, 1, 0, 0, 0, 0, 1);
    c.projectionMatrix.premultiply(m);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.part.set(b.w / w, b.h / h);
    this.shoot(layers, to, b.w, b.h);
    this.part.set(1, 1);
    c.projectionMatrix.copy(this.P);
    c.projectionMatrixInverse.copy(this.Pi);
  }

  /** A picture (kept under name) at least w × h. */
  room(name, w, h, samples) {
    let t = this[name];
    if (t && t.width >= w && t.height >= h && t.samples === samples) return t;
    const q = (v) => Math.ceil(v / 96) * 96;
    const W = q(Math.max(w, t?.samples === samples ? t.width : 0));
    const H = q(Math.max(h, t?.samples === samples ? t.height : 0));
    t?.depthTexture?.dispose();
    t?.dispose();
    t = this[name] = this.picture(W, H, samples);
    return t;
  }

  /** Has the camera stayed put since the last frame? */
  steady() {
    const c = this.camera;
    let same = true;
    for (let i = 0; i < 16; i++) {
      const a = c.matrixWorld.elements[i];
      const b = c.projectionMatrix.elements[i];
      if (Math.abs(a - this.was[i]) > 1e-7 || Math.abs(b - this.was[16 + i]) > 1e-7) same = false;
      this.was[i] = a;
      this.was[16 + i] = b;
    }
    this.stillFor = same ? this.stillFor + 1 : 0;
    if (!same) this.forget();
    return same;
  }

  /** Is the course being kept rather than drawn? (The wind there then goes by its own clock: see time.) */
  get keeping() {
    return this.keep && this.have;
  }

  /**
   * Draw a frame. o: { movers: what's drawn anew each frame (roots), around: points (world) all of that's within,
   * loose: things drawn over the whole background each frame, freshen: may the background be freshened now?, brisk: without a rest in between,
   * keepable: may it be kept at all?, mirror(): draw the water's reflection, now: seconds }
   */
  draw({ movers, around, loose, freshen, brisk, keepable, mirror, now }) {
    const r = this.renderer;
    const full = this.fit();
    this.steady();
    const kept = this.keep && keepable && this.stillFor > 5 && !!this.sun.shadow.map;
    // the lights shine on every layer; what moves is on its own as well as the ordinary one
    for (const o of this.scene.children) if (o.isLight) o.layers.enable(MOVES);
    this.mode = kept ? 'kept' : 'live';
    if (!kept) {
      if (this.have) this.forget();
      const w = (this.w = Math.max(64, Math.round(full.x * this.moving)));
      const h = (this.h = Math.max(64, Math.round(full.y * this.moving)));
      mirror();
      // (a smaller picture gets a canvas its own size: smoothing the edges of a bigger one costs the same however little is used)
      let to = this.main;
      if (w < full.x || h < full.y) {
        to = this.live;
        if (to?.width !== w || to.height !== h) {
          to?.depthTexture?.dispose();
          to?.dispose();
          to = this.live = this.picture(w, h, this.samples);
        }
      }
      to.resolveDepthBuffer = false;
      this.shoot(1, to, w, h);
      this.show(w, h, full, to);
      r.setRenderTarget(null);
      return;
    }
    const w = (this.w = full.x);
    const h = (this.h = full.y);
    for (const o of movers) o?.traverse((c) => c.layers.set(MOVES));
    for (const o of loose) o?.layers.set(MOVES); // (never painted into the background)
    const auto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    if (!this.have) this.paint(w, h, mirror, now);
    else if (freshen) this.freshen(w, h, mirror, now, brisk);
    r.shadowMap.autoUpdate = auto;
    const b = this.box(around, w, h);
    const front = this.room('front', b.w, b.h, this.samples);
    const u = this.back.material.uniforms;
    const sh = this.sun.shadow;
    u.tSun.value = this.sunlit.texture;
    u.tShade.value = this.shaded.texture;
    u.tDepth.value = this.sunlit.depthTexture;
    u.tCast.value = sh.map.texture;
    u.uCast.value = sh.matrix;
    u.uCastSize.value.copy(sh.mapSize);
    u.uBias.value = sh.bias;
    u.uSoft.value = sh.radius;
    u.uOut.value = sh.normalBias;
    u.uPart.value.set(b.x / w, b.y / h, b.w / w, b.h / h);
    u.uWorld.value.copy(this.camera.matrixWorld).multiply(this.camera.projectionMatrixInverse);
    this.back.visible = true;
    front.resolveDepthBuffer = false;
    this.shootPart((1 << MOVES) | (1 << KEPT), front, w, h, b);
    this.back.visible = false;
    for (const o of movers) o?.traverse((c) => c.layers.set(0));
    for (const o of loose) o?.layers.set(0);
    // onto the screen: the course, what's loose over it, then the box with him in it
    const clear = r.autoClear;
    r.autoClear = false;
    const P = this.plain.uniforms;
    P.tMap.value = this.sunlit.texture;
    P.uPart.value.set(0, 0, 1, 1);
    this.over(this.plain, null);
    for (const o of loose) {
      if (!o?.visible) continue;
      o.layers.set(MOVES);
      const D = o.material.uniforms?.tDepth; // (it's not to be drawn over what's in front of it)
      if (D) {
        D.value = this.sunlit.depthTexture;
        o.material.uniforms.uKept.value = 1;
        o.material.uniforms.uPx.value.set(1 / full.x, 1 / full.y);
      }
      this.camera.layers.mask = 1 << MOVES;
      r.shadowMap.autoUpdate = false;
      r.render(o, this.camera);
      r.shadowMap.autoUpdate = auto;
      this.camera.layers.mask = 1;
      o.layers.set(0);
      if (D) o.material.uniforms.uKept.value = 0;
    }
    P.tMap.value = front.texture;
    P.uPart.value.set(0, 0, b.w / front.width, b.h / front.height);
    const pr = r.getPixelRatio();
    const vp = r.getViewport((this.vp ??= new THREE.Vector4()));
    r.setViewport(b.x / pr, b.y / pr, b.w / pr, b.h / pr);
    this.over(this.plain, null);
    r.setViewport(vp);
    r.autoClear = clear;
    r.setRenderTarget(null);
  }

  /** The part of the picture (px) holding all these points (world), each { x, y, z, r: how far round it reaches (yd) }. */
  box(points, w, h) {
    const v = (this.v ??= new THREE.Vector4());
    const f = this.camera.projectionMatrix.elements;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of points) {
      v.set(p.x, p.y, p.z, 1).applyMatrix4(this.camera.matrixWorldInverse).applyMatrix4(this.camera.projectionMatrix);
      if (v.w < 0.1) return { x: 0, y: 0, w, h }; // (right by the camera or behind it)
      const rx = (p.r * f[0]) / v.w;
      const ry = (p.r * f[5]) / v.w;
      x0 = Math.min(x0, v.x / v.w - rx);
      x1 = Math.max(x1, v.x / v.w + rx);
      y0 = Math.min(y0, v.y / v.w - ry);
      y1 = Math.max(y1, v.y / v.w + ry);
    }
    const at = (c, n) => Math.max(0, Math.min(n, (c * 0.5 + 0.5) * n));
    const X = Math.min(w - 16, Math.floor(at(x0, w)));
    const Y = Math.min(h - 16, Math.floor(at(y0, h)));
    return { x: X, y: Y, w: Math.max(16, Math.ceil(at(x1, w)) - X), h: Math.max(16, Math.ceil(at(y1, h)) - Y) };
  }

  /** The whole background: in the sun, and (where his shadow can fall) in the shade. */
  paint(w, h, mirror, now) {
    for (const k of ['sunlit', 'next', 'shaded']) this[k] ??= this.picture(w, h, 0);
    const sun = this.sun;
    this.time = now;
    mirror();
    const cast = sun.shadow.intensity;
    const bright = sun.intensity;
    sun.shadow.intensity = 0;
    this.main.resolveDepthBuffer = true;
    this.shoot(1, this.main, w, h);
    this.copy(this.main, this.sunlit, 0, 0, w, h);
    const b = this.reach(w, h);
    if (b) {
      sun.intensity = 0;
      this.shootPart(1, this.main, w, h, b);
      this.copy(this.main, this.shaded, b.x, b.y, b.w, b.h);
      sun.intensity = bright;
      this.back.material.uniforms.uBox.value.set(b.x / w, b.y / h, (b.x + b.w) / w, (b.y + b.h) / h);
    } else this.back.material.uniforms.uBox.value.set(2, 2, 2, 2);
    sun.shadow.intensity = cast;
    this.have = true;
    this.strip = -1;
    this.doneAt = now;
  }

  /** The next strip of the next background; once it's whole, it takes over. */
  freshen(w, h, mirror, now, brisk) {
    if (this.strip < 0) {
      if (now - this.doneAt < this.rest && (!brisk || this.rest === Infinity)) return;
      this.strip = 0;
      this.time = now;
      this.cut = this.strips;
      mirror();
      return; // (that was this frame's share)
    }
    const y0 = Math.round((this.strip * h) / this.cut);
    const y1 = Math.round(((this.strip + 1) * h) / this.cut);
    const band = this.room('band', w, Math.ceil(h / this.cut) + 1, this.samples);
    band.resolveDepthBuffer = true;
    const cast = this.sun.shadow.intensity;
    this.sun.shadow.intensity = 0;
    this.shootPart(1, band, w, h, { x: 0, y: y0, w, h: y1 - y0 });
    this.sun.shadow.intensity = cast;
    this.copy(band, this.next, 0, y0, w, y1 - y0);
    if (++this.strip < this.cut) return;
    [this.sunlit, this.next] = [this.next, this.sunlit];
    this.strip = -1;
    this.doneAt = now;
  }

  /** The part of the picture his shadow can fall in (px), or null. */
  reach(w, h) {
    const m = (this.m ??= new THREE.Matrix4()).copy(this.sun.shadow.camera.projectionMatrix).multiply(this.sun.shadow.camera.matrixWorldInverse).invert();
    const v = (this.v3 ??= new THREE.Vector3());
    const pts = [];
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1).applyMatrix4(m);
      pts.push({ x: v.x, y: v.y, z: v.z, r: 0 });
    }
    const b = this.box(pts, w, h);
    return b.w > 16 && b.h > 16 ? b : null;
  }

  over(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.flat, this.cam);
  }

  /** The finished picture onto the screen: sharpened if it was drawn small, with a glow round what's bright. */
  show(w, h, full, from) {
    const r = this.renderer;
    const auto = r.autoClear;
    r.autoClear = false;
    const u = this.finish.uniforms;
    const glow = this.bloom ? this.blur(w, h, full, from) : 0;
    u.tMap.value = from.texture;
    u.uPart.value.set(w / from.width, h / from.height);
    u.uPx.value.set(1 / from.width, 1 / from.height);
    u.uSharp.value = w < full.x * 0.985 ? 0.17 : 0;
    u.uGlow.value = glow;
    this.over(this.finish, null);
    r.autoClear = auto;
  }

  /** Computers: a soft glow round the brightest things. Its brightest parts, blurred small, at two sizes. */
  blur(w, h, full, from) {
    const { strength, threshold } = this.bloom;
    const B = (this.glow ??= {
      a: null,
      bright: this.pass(
        `uniform sampler2D tMap; uniform vec2 uPx; uniform vec2 uPart; uniform float uT;
        void main() {
          // (four taps: a quarter-size picture that doesn't miss small glints)
          vec2 p = vUv * uPart;
          vec3 c = texture2D(tMap, p + uPx * vec2(-0.5, -0.5)).rgb + texture2D(tMap, p + uPx * vec2(0.5, -0.5)).rgb
            + texture2D(tMap, p + uPx * vec2(-0.5, 0.5)).rgb + texture2D(tMap, p + uPx * vec2(0.5, 0.5)).rgb;
          c *= 0.25;
          float l = max(c.r, max(c.g, c.b));
          gl_FragColor = vec4(c * smoothstep(uT, uT + 0.12, l), 1.0);
        }`,
        { tMap: { value: null }, uPx: { value: new THREE.Vector2() }, uPart: { value: new THREE.Vector2() }, uT: { value: 1 } }
      ),
      soft: this.pass(
        `uniform sampler2D tMap; uniform vec2 uDir;
        void main() {
          vec3 c = texture2D(tMap, vUv).rgb * 0.227;
          c += (texture2D(tMap, vUv + uDir * 1.385).rgb + texture2D(tMap, vUv - uDir * 1.385).rgb) * 0.316;
          c += (texture2D(tMap, vUv + uDir * 3.231).rgb + texture2D(tMap, vUv - uDir * 3.231).rgb) * 0.07;
          gl_FragColor = vec4(c, 1.0);
        }`,
        { tMap: { value: null }, uDir: { value: new THREE.Vector2() } }
      ),
    });
    const W = Math.max(4, Math.round(full.x / 4));
    const H = Math.max(4, Math.round(full.y / 4));
    if (!B.a || B.a.width !== W || B.a.height !== H) {
      for (const [k, d] of [['a', 1], ['b', 1], ['c', 2], ['d', 2]]) {
        B[k]?.dispose();
        B[k] = new THREE.WebGLRenderTarget(Math.max(4, W / d) | 0, Math.max(4, H / d) | 0, { type: THREE.HalfFloatType, depthBuffer: false });
      }
    }
    const u = B.bright.uniforms;
    u.tMap.value = from.texture;
    u.uPx.value.set(1 / from.width, 1 / from.height);
    u.uPart.value.set(w / from.width, h / from.height);
    u.uT.value = threshold;
    this.over(B.bright, B.a);
    const go = (a, to, dx, dy) => {
      B.soft.uniforms.tMap.value = a.texture;
      B.soft.uniforms.uDir.value.set(dx / a.width, dy / a.height);
      this.over(B.soft, to);
    };
    go(B.a, B.b, 1, 0);
    go(B.b, B.a, 0, 1);
    // (then a wider, softer one at half that size)
    go(B.a, B.c, 1, 0);
    go(B.c, B.d, 0, 1);
    go(B.d, B.c, 1.6, 0);
    go(B.c, B.d, 0, 1.6);
    this.finish.uniforms.tA.value = B.a.texture;
    this.finish.uniforms.tB.value = B.d.texture;
    return strength;
  }

  /**
   * Have the graphics card get everything under root ready to draw, without holding the game up. (Drawn before
   * it's ready, each new material would stop everything while the driver builds it: seconds, all told.)
   */
  ready(root = this.scene, target = null) {
    const go = async () => {
      this.fit();
      const r = this.renderer;
      const was = r.getRenderTarget();
      r.setRenderTarget(target || this.main);
      this.camera.layers.mask = 1;
      const all = r.compileAsync(root, this.camera, this.scene);
      r.setRenderTarget(was);
      await Promise.race([all, new Promise((ok) => setTimeout(ok, 25000))]);
      // (and what each one takes, asked now: asked as it's first drawn, the answer would wait behind whatever's being built by then)
      const made = new Set();
      root.traverse((o) => {
        for (const m of o.material ? [].concat(o.material) : []) for (const p of r.properties.get(m).programs?.values() || []) made.add(p);
      });
      // (something seen from both sides has more than one, and compileAsync only waits for the last)
      for (let i = 0; i < 1500 && [...made].some((p) => !p.isReady()); i++) await new Promise((ok) => setTimeout(ok, 10));
      for (const p of made) if (p.isReady()) p.getUniforms(), p.getAttributes();
    };
    // (one lot at a time)
    return (this.line = (this.line || Promise.resolve()).then(go, go));
  }
}
