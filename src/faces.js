// Different faces for different golfers (the moving about of each one's features is in physique.js).
/**
 * Whose face it is: the same one as it comes, with its features moved about. All against what he has (0: as it is).
 * long: how long the face is below the eyes; wide: the whole head's width; jaw, cheek: how wide there; chin: forward and down (m);
 * nose: out (m); noseWide; noseLow: how far its tip hangs (m); brow: out (m); mouth: its width; lips: out (m); ears: out (m); eyes: apart (m).
 */
export const FACES = {
  Square: { long: -0.02, wide: 0.02, jaw: 0.13, cheek: 0.02, chin: 0.005, nose: 0, brow: 0.004, mouth: 0.08 },
  Long: { long: 0.13, wide: -0.045, jaw: -0.05, cheek: -0.03, chin: 0.004, nose: 0.006, noseLow: 0.004, brow: 0.002 },
  Round: { long: -0.07, wide: 0.055, jaw: 0.08, cheek: 0.09, chin: -0.005, nose: -0.006, noseWide: 0.18, brow: -0.002, lips: 0.001 },
  Narrow: { long: 0.05, wide: -0.06, jaw: -0.11, cheek: -0.05, chin: 0.001, nose: 0.004, noseWide: -0.18, mouth: -0.08, ears: 0.003 },
  Hawk: { long: 0.06, wide: -0.02, jaw: 0, cheek: -0.03, chin: -0.002, nose: 0.014, noseWide: -0.1, noseLow: 0.006, brow: 0.005 },
  Broad: { long: 0, wide: 0.04, jaw: 0.06, cheek: 0.07, chin: 0.002, nose: 0, noseWide: 0.4, brow: 0.003, mouth: 0.14, lips: 0.003 },
  Chiseled: { long: 0.03, wide: 0, jaw: 0.08, cheek: 0.04, chin: 0.009, nose: 0.003, noseWide: -0.06, brow: 0.007, mouth: 0.02 },
  Boyish: { long: -0.09, wide: 0.01, jaw: -0.06, cheek: 0.04, chin: -0.004, nose: -0.008, noseLow: -0.005, brow: -0.003, ears: 0.007, eyes: 0.001 },
};
const FEATURES = ['long', 'wide', 'jaw', 'cheek', 'chin', 'nose', 'noseWide', 'noseLow', 'brow', 'mouth', 'lips', 'ears', 'eyes'];
/** A face of his own: mostly one of those, with some of another, and a bit of chance. r(): 0 to 1. */
export function faceOf(r) {
  const kinds = Object.keys(FACES);
  const [a, b] = [0, 0].map(() => FACES[kinds[Math.floor(r() * kinds.length)]]);
  const k = 0.35 * r();
  const size = { long: 0.03, wide: 0.02, jaw: 0.04, cheek: 0.03, chin: 0.003, nose: 0.004, noseWide: 0.1, noseLow: 0.003, brow: 0.002, mouth: 0.06, lips: 0.0015, ears: 0.003, eyes: 0.001 };
  return Object.fromEntries(FEATURES.map((f) => [f, +((a[f] || 0) * (1.1 - k) + (b[f] || 0) * k + (r() - 0.5) * 2 * size[f]).toFixed(4)]));
}
