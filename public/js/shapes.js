import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SHAPES } from './stages.js';

export { SHAPES };
export { ACTIVE_SHAPES } from './stages.js';

export const R = 0.6;          // half-size of every player piece
export const HOLE_SCALE = 1.55; // holes are this much bigger than the piece

export const SHAPE_INFO = {
  cube:   { label: 'Cube',  color: '#ff5a5f' },
  sphere: { label: 'Ball',  color: '#1fb5a8' },
  prism:  { label: 'Prism', color: '#ffb703' },
  star:   { label: 'Star',  color: '#ff4fa3' },
  hex:    { label: 'Penta',   color: '#3a86ff' },
  gem:    { label: 'Gem',   color: '#8ac926' },
};

// Front silhouette of each shape, centred on 0,0, counter-clockwise.
// The same outline is used for the piece, the hole in the wall and the UI icon.
export function outlinePoints(shape, r) {
  const poly = (n, rad, start, dy = 0) =>
    Array.from({ length: n }, (_, i) => {
      const a = start + (i / n) * Math.PI * 2;
      return [Math.cos(a) * rad, Math.sin(a) * rad + dy];
    });
  switch (shape) {
    case 'cube': return [[-r, -r], [r, -r], [r, r], [-r, r]];
    case 'sphere': return poly(48, r, 0);
    case 'prism': return poly(3, r * 1.3, Math.PI / 2, -r * 0.325);
    case 'hex': return poly(5, r * 1.12, Math.PI / 2, -r * 0.1); // the Penta: a pentagon (id stays 'hex' for saves)
    case 'gem': return [[0, -r * 1.25], [r * 0.8, 0], [0, r * 1.25], [-r * 0.8, 0]];
    case 'star': {
      return Array.from({ length: 10 }, (_, i) => {
        const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
        const rad = i % 2 ? r * 0.52 : r * 1.2;
        return [Math.cos(a) * rad, Math.sin(a) * rad - r * 0.115];
      });
    }
  }
  return [];
}

const v2 = (pts, dy = 0) => pts.map(([x, y]) => new THREE.Vector2(x, y + dy));

// low: a lighter version for scenery that repeats hundreds of times (town trees, wall caps)
export function pieceGeometry(shape, low = false) {
  if (shape === 'cube') return new RoundedBoxGeometry(R * 2, R * 2, R * 2, low ? 1 : 4, 0.1);
  if (shape === 'sphere') return low ? new THREE.IcosahedronGeometry(R, 2) : new THREE.SphereGeometry(R, 40, 24);
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(v2(outlinePoints(shape, R - 0.06))), {
    depth: 0.7, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: low ? 1 : 3, curveSegments: 12,
  });
  g.center();
  return g;
}

// A wall (w wide, h tall, bottom at y=0) with a shape-cut hole centred at (0, holeY).
export function wallShape(shape, w, h, holeY) {
  const s = new THREE.Shape([
    new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0),
    new THREE.Vector2(w / 2, h), new THREE.Vector2(-w / 2, h),
  ]);
  s.holes.push(new THREE.Path(v2(outlinePoints(shape, R * HOLE_SCALE), holeY)));
  return s;
}

export function frameShape(shape, holeY) {
  const s = new THREE.Shape(v2(outlinePoints(shape, R * (HOLE_SCALE + 0.24)), holeY));
  s.holes.push(new THREE.Path(v2(outlinePoints(shape, R * HOLE_SCALE), holeY)));
  return s;
}

// SVG icon string for the UI (y flipped for SVG).
export function iconSVG(shape, color = SHAPE_INFO[shape].color) {
  const d = outlinePoints(shape, 0.72)
    .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(3)} ${(-y).toFixed(3)}`).join('') + 'Z';
  return `<svg viewBox="-1 -1 2 2" aria-hidden="true"><path d="${d}" fill="${color}" stroke="rgba(0,0,0,.18)" stroke-width=".06" stroke-linejoin="round"/></svg>`;
}
