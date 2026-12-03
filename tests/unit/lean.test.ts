import { describe, expect, it } from 'vitest';
import { tiltAcceleration } from '../../src/physics/tilt';
import { describeLean } from '../../src/ui/ui';

describe('lean readout shown next to the tilt sliders', () => {
  it('names the downhill compass point for every sign combination', () => {
    const cases: Array<[ns: number, ew: number, compass: string]> = [
      [10, 0, 'N'],
      [10, 10, 'NE'],
      [0, 10, 'E'],
      [-10, 10, 'SE'],
      [-10, 0, 'S'],
      [-10, -10, 'SW'],
      [0, -10, 'W'],
      [10, -10, 'NW'],
    ];
    for (const [ns, ew, compass] of cases) expect(describeLean({ ns, ew }).compass).toBe(compass);
  });

  it('points the same way the physics accelerates pieces', () => {
    for (const tilt of [
      { ns: 7, ew: -3 },
      { ns: -12, ew: 5 },
      { ns: 2, ew: 14 },
    ]) {
      const a = tiltAcceleration(tilt);
      const bearing = (describeLean(tilt).bearingDeg * Math.PI) / 180;
      const len = Math.hypot(a.x, a.y);
      expect(Math.sin(bearing)).toBeCloseTo(a.x / len, 9);
      expect(Math.cos(bearing)).toBeCloseTo(a.y / len, 9);
    }
  });

  it('reports the single-axis angle unchanged and a larger combined lean on diagonals', () => {
    expect(describeLean({ ns: 9, ew: 0 }).leanDeg).toBeCloseTo(9, 9);
    expect(describeLean({ ns: 0, ew: -4 }).leanDeg).toBeCloseTo(4, 9);
    expect(describeLean({ ns: 15, ew: 15 }).leanDeg).toBeGreaterThan(15);
    expect(describeLean({ ns: 0, ew: 0 }).leanDeg).toBe(0);
  });
});
