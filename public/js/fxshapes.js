// Shared shape geometry for attacks and effects: every bolt, burst, ring and spark is a shape.
// Geometry here is cached and never disposed (dispose is a no-op), so callers can treat it like their own.
import * as THREE from 'three';
import { pieceGeometry, outlinePoints, R } from './shapes.js';

export const FX_SHAPES = ['cube', 'sphere', 'prism', 'star', 'hex', 'gem'];
const keep = (g) => { g.userData.keep = true; g.dispose = () => {}; return g; };
const solid = {}, ring = {};

// a solid shape about one unit across, standing in the XY plane (flat face toward +z)
export function solidGeo(shape) {
  if (!solid[shape]) { const g = pieceGeometry(shape, true); g.scale(1 / (2 * R), 1 / (2 * R), 1 / (2 * R)); solid[shape] = keep(g); }
  return solid[shape];
}

// a flat shape outline (radius 1) in the XY plane; rotate x by -PI/2 to lay it on the ground
export function ringGeo(shape) {
  if (!ring[shape]) {
    const v = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));
    const s = new THREE.Shape(v(outlinePoints(shape, 1)));
    s.holes.push(new THREE.Path(v(outlinePoints(shape, 0.8)).reverse()));
    ring[shape] = keep(new THREE.ShapeGeometry(s, 8));
  }
  return ring[shape];
}

export const randomShape = () => FX_SHAPES[Math.floor(Math.random() * FX_SHAPES.length)];
