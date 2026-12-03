import { GRAVITY } from './constants';

/**
 * Board tilt in degrees.
 * `ns` > 0 lowers the north edge (pieces slide toward +y); `ns` < 0 lowers the south edge.
 * `ew` > 0 lowers the east edge (pieces slide toward +x); `ew` < 0 lowers the west edge.
 */
export interface Tilt {
  ns: number;
  ew: number;
}

const toRad = (deg: number) => (deg * Math.PI) / 180;

/**
 * Unit normal of the tilted playing surface in board axes (x east, y north, z up).
 * The surface is the plane z = -x*tan(ew) - y*tan(ns). The renderer orients the
 * board mesh with this same vector, which is what keeps visuals and physics in sync.
 */
export function tiltNormal(tilt: Tilt): { x: number; y: number; z: number } {
  const tx = Math.tan(toRad(tilt.ew));
  const ty = Math.tan(toRad(tilt.ns));
  const len = Math.sqrt(tx * tx + ty * ty + 1);
  return { x: tx / len, y: ty / len, z: 1 / len };
}

/**
 * Gravity resolved in the board's own (tilted) frame: `x`/`y` are the in-plane
 * downhill acceleration along the board axes, with magnitude g*sin(theta) for a
 * total lean of theta; `normal` = g*cos(theta) presses pieces onto the board and
 * scales sliding friction.
 */
export function tiltAcceleration(tilt: Tilt, gravity = GRAVITY): { x: number; y: number; normal: number } {
  const n = tiltNormal(tilt);
  return { x: gravity * n.x, y: gravity * n.y, normal: gravity * n.z };
}

/** Smallest tilt at which a resting piece starts to slide for friction coefficient `mu`. */
export function slipAngleDeg(mu: number): number {
  return (Math.atan(mu) * 180) / Math.PI;
}
