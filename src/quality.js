// Graphics quality. "Auto" (the default) starts at a level that suits the computer's graphics chip and then
// follows the real frame rate: a little less sharp when frames come too slowly, then down a level; back up
// when there's plenty of room. It remembers what worked, so the next visit starts there. The player can also
// fix High, Medium or Low in the options. A phone starts on Phone: the plainest and by far the quickest.

/**
 * What each level spends its frame time on:
 *  ratio     pixels drawn per screen pixel, at most
 *  least     the smallest share of that the frame-rate keeper may drop to while the camera moves
 *  samples   edge smoothing
 *  keep      keep the course behind the golfer while the camera's still (see stage.js); in how many
 *            strips it's freshened, and how long (s) it rests between
 *  shadow    size of the sun's shadow picture round the golfer
 *  bloom     the soft glow round bright things
 *  refl      the water's mirror picture, as a share of the screen size (0: none)
 *  grass     how many 3D grass blades round the ball (share of full)
 *  trees     yards within which trees are drawn in full 3D (further, as pictures)
 */
export const LEVELS = {
  // (everything there is, for a strong computer. Only ever chosen by hand)
  ultra: { label: 'Ultra', ratio: 2, least: 0.8, samples: 4, keep: false, strips: 6, rest: 0, shadow: 2048, bloom: true, refl: 0.9, grass: 1.5, trees: 95 },
  high: { label: 'High', ratio: 1.75, least: 0.7, samples: 4, keep: false, strips: 6, rest: 0, shadow: 1024, bloom: true, refl: 0.5, grass: 1, trees: 45 },
  medium: { label: 'Medium', ratio: 1.5, least: 0.62, first: 0.9, samples: 4, keep: true, strips: 6, rest: 0, shadow: 1024, bloom: false, refl: 0.33, grass: 0.75, trees: 38 },
  low: { label: 'Low', ratio: 1.1, least: 0.5, first: 0.8, samples: 4, keep: true, strips: 10, rest: 0.1, shadow: 1024, bloom: false, refl: 0.22, grass: 0.45, trees: 26 },
  // (for phones: simpler shaders and fewer things drawn, see lite.js; the course isn't freshened while the camera's still)
  phone: { label: 'Phone', ratio: 1.5, least: 0.45, first: 0.8, samples: 2, keep: true, strips: 6, rest: Infinity, shadow: 512, bloom: false, refl: 0, grass: 0, trees: 9, lite: true },
  basic: { label: 'Basic', ratio: 1, least: 0.3, first: 0.5, samples: 0, keep: true, strips: 16, rest: 4, shadow: 512, bloom: false, refl: 0, grass: 0.2, trees: 14 },
};
export const ORDER = ['basic', 'low', 'medium', 'high'];
/** What Auto goes to when that's too slow: on a phone or tablet it's Phone after Low (and it stays there). */
export const slower = (key) => (key === 'phone' ? null : key === 'low' && window.matchMedia?.('(pointer: coarse)').matches ? 'phone' : ORDER[ORDER.indexOf(key) - 1] || null);
export const SETTINGS = { auto: 'Auto', ultra: 'Ultra (Most Lifelike)', high: 'High', medium: 'Medium', low: 'Low', phone: 'Phone (Fastest)' };
/** Is this a phone (or a small tablet)? A finger for a pointer, and a small screen. */
/** …or an iPad, or anything else that's held and touched and is that big. */
export const onTablet = () => !!window.matchMedia?.('(pointer: coarse)').matches && Math.min(screen.width, screen.height) >= 700;
export const onPhone = () => !!window.matchMedia?.('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700;

/** The graphics chip's name, tidied, and what kind it is: none (the processor's doing it all), basic, mobile or strong. */
export function graphicsChip(gl) {
  let raw = '';
  try {
    const x = gl.getExtension('WEBGL_debug_renderer_info');
    raw = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch {
    /* the browser won't say */
  }
  const name = raw.replace(/^ANGLE \([^,]*,\s*/, '').replace(/\s*\(0x[^)]*\)/g, '').replace(/\s*(Direct3D|D3D|OpenGL|vs_|Vulkan).*$/i, '').replace(/\((R|TM)\)/gi, '').replace(/[,)]+$/, '').trim() || 'Unknown';
  const kind = /swiftshader|basic render|llvmpipe|softpipe|software/i.test(raw) ? 'none' : /nvidia|geforce|quadro|rtx|gtx|radeon (rx|pro)|arc.{0,6}[ab]\d|apple m\d/i.test(raw) ? 'strong' : /intel|uhd|iris|radeon|vega/i.test(raw) ? 'basic' : /adreno|mali|powervr|apple/i.test(raw) ? 'mobile' : 'unknown';
  return { name: kind === 'none' ? 'None (processor only)' : name, kind };
}

/** The level Auto starts at, from what the browser says about the device. */
export function guessLevel(chip = { kind: 'unknown' }) {
  const touch = !!window.matchMedia?.('(pointer: coarse)').matches;
  const mem = navigator.deviceMemory || 8; // GB (Chrome/Android only; others say nothing)
  const cores = navigator.hardwareConcurrency || 8;
  if (chip.kind === 'none') return 'basic';
  if (mem <= 3 || cores <= 2) return touch ? 'phone' : 'low';
  if (chip.kind === 'strong') return 'high';
  if (chip.kind === 'basic') return cores <= 4 ? 'low' : 'medium';
  if (touch || cores <= 4) return 'medium';
  return 'high';
}
