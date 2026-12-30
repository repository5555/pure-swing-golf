// The Phone graphics setting: everything drawn a simpler way, for speed. Shaders have a second, short version of their
// costly parts (between #ifdef LITE and #else), and what's built (rocks, shadows, painted ground) is made smaller.
export const LITE = { on: false };
const has = new WeakSet();

/** A material whose shader has a LITE version: built the way that's wanted whenever it's (re)made. */
export function lite(mat) {
  if (has.has(mat)) return mat;
  has.add(mat);
  const make = mat.onBeforeCompile;
  // (three.js's own key is the text of onBeforeCompile, which from here on is the same for all of these)
  const key = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : () => String(make);
  mat.onBeforeCompile = function (sh, r) {
    make.call(this, sh, r);
    if (!LITE.on) return;
    sh.vertexShader = '#define LITE\n' + sh.vertexShader;
    sh.fragmentShader = '#define LITE\n' + sh.fragmentShader;
  };
  mat.customProgramCacheKey = function () {
    return key.call(this) + (LITE.on ? '|lite' : '');
  };
  return mat;
}

/** Go over to the simple versions, or back. root: where the materials are. Returns whether anything changed. */
export function setLite(on, root) {
  if (LITE.on === !!on) return false;
  LITE.on = !!on;
  root?.traverse((o) => {
    for (const m of o.material ? [].concat(o.material) : []) if (has.has(m)) m.needsUpdate = true;
  });
  return true;
}
