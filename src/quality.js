// Graphics quality. "Auto" (the default) starts at a level that suits the device and then follows the
// real frame rate: down a level when frames keep coming too slowly, back up when there's plenty of room.
// The player can also fix High, Medium or Low in the options.

/**
 * What each level spends its frame time on:
 *  ratio / minRatio  pixels drawn per screen pixel (the most and least the frame-rate keeper may use)
 *  shadow            size of the sun's shadow picture round the golfer
 *  bloom             the soft glow round bright things
 *  refl              the water's mirror picture, as a share of the screen size
 *  grass             how many 3D grass blades round the ball (share of full)
 *  trees             yards within which trees are drawn in full 3D (further, as pictures)
 */
export const LEVELS = {
  high: { label: 'High', ratio: 1.75, minRatio: 1.3, shadow: 1024, bloom: true, refl: 0.5, grass: 1, trees: 45 },
  medium: { label: 'Medium', ratio: 1.5, minRatio: 1.1, shadow: 1024, bloom: false, refl: 0.33, grass: 0.75, trees: 38 },
  low: { label: 'Low', ratio: 1.1, minRatio: 0.8, shadow: 512, bloom: false, refl: 0.22, grass: 0.45, trees: 30 },
};
export const ORDER = ['low', 'medium', 'high'];
export const SETTINGS = { auto: 'Auto', high: 'High', medium: 'Medium', low: 'Low' };

/** The level Auto starts at, from what the browser says about the device. */
export function guessLevel() {
  const touch = !!window.matchMedia?.('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 820; // a phone rather than a tablet
  const mem = navigator.deviceMemory || 8; // GB (Chrome/Android only; others say nothing)
  const cores = navigator.hardwareConcurrency || 8;
  if (mem <= 3 || cores <= 4) return 'low';
  if (touch && small) return 'medium';
  if (touch) return 'medium'; // tablets: start in the middle, Auto moves them up if they're quick
  return 'high';
}
