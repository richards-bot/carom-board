import { describe, expect, it } from 'vitest';
import { GRAVITY } from '../../src/physics/constants';
import { slipAngleDeg, tiltAcceleration, tiltNormal } from '../../src/physics/tilt';

const rad = (deg: number) => (deg * Math.PI) / 180;

describe('tilt maths', () => {
  it('level board has zero in-plane gravity and a vertical normal', () => {
    const a = tiltAcceleration({ ns: 0, ew: 0 });
    expect(a.x).toBe(0);
    expect(a.y).toBe(0);
    expect(a.normal).toBe(GRAVITY);
    expect(tiltNormal({ ns: 0, ew: 0 })).toEqual({ x: 0, y: 0, z: 1 });
  });

  it('single-axis tilt gives g*sin(angle) along that axis', () => {
    expect(tiltAcceleration({ ns: 10, ew: 0 }).y).toBeCloseTo(GRAVITY * Math.sin(rad(10)), 9);
    expect(tiltAcceleration({ ns: -10, ew: 0 }).y).toBeCloseTo(-GRAVITY * Math.sin(rad(10)), 9);
    expect(tiltAcceleration({ ns: 0, ew: 7 }).x).toBeCloseTo(GRAVITY * Math.sin(rad(7)), 9);
    expect(tiltAcceleration({ ns: 0, ew: -7 }).x).toBeCloseTo(-GRAVITY * Math.sin(rad(7)), 9);
  });

  it('visual normal and physical acceleration agree: gravity pulls toward the side the normal leans to', () => {
    for (const tilt of [
      { ns: 5, ew: 0 },
      { ns: 0, ew: -9 },
      { ns: 12, ew: 6 },
      { ns: -3, ew: 15 },
      { ns: -15, ew: -15 },
    ]) {
      const n = tiltNormal(tilt);
      const a = tiltAcceleration(tilt);
      expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 12);
      // In-plane gravity has magnitude g*sin(theta) and points down the lean of the normal.
      const sinTheta = Math.hypot(n.x, n.y);
      expect(Math.hypot(a.x, a.y)).toBeCloseTo(GRAVITY * sinTheta, 9);
      expect(a.x * n.y - a.y * n.x).toBeCloseTo(0, 9); // parallel
      expect(a.x * n.x + a.y * n.y).toBeGreaterThan(0); // same direction
      expect(a.normal).toBeCloseTo(GRAVITY * n.z, 9);
    }
  });

  it('reports the slip angle for a friction coefficient', () => {
    expect(slipAngleDeg(0)).toBe(0);
    expect(slipAngleDeg(1)).toBeCloseTo(45, 9);
    expect(slipAngleDeg(0.2)).toBeCloseTo(11.31, 2);
  });
});
