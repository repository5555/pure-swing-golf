// What the trophies are made with: turned on a lathe, cut from plate, bent from tube.
import * as THREE from 'three';

const V2 = (x, y) => new THREE.Vector2(x, y);
/** A turned piece: [radius, height] points joined up smoothly (a third number keeps that corner sharp). */
export const turned = (pts, seg = 64) => {
  const out = [];
  let run = [];
  const end = () => {
    if (run.length > 2) out.push(...new THREE.SplineCurve(run).getPoints(run.length * 7));
    else out.push(...run);
    run = [];
  };
  for (const [x, y, sharp] of pts) {
    run.push(V2(Math.max(0.0001, x), y));
    if (sharp) {
      end();
      run.push(V2(Math.max(0.0001, x), y));
    }
  }
  end();
  return new THREE.LatheGeometry(out.filter((p, i) => !i || p.distanceTo(out[i - 1]) > 1e-5), seg);
};
export const cut = (draw, depth, bevel = 0.012) => {
  const s = new THREE.Shape();
  draw(s);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 24 });
  g.translate(0, 0, -depth / 2);
  return g;
};
export const tube = (pts, r, seg = 40) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 12);
export const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
  return g.applyMatrix4(m);
};
export const STEM = [[0.2, 0], [0.2, 0.02, 1], [0.17, 0.05], [0.07, 0.1], [0.04, 0.17]];
