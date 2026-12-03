import { describe, expect, it } from 'vitest';
import {
  BOARD_HALF,
  COIN_MASS,
  COIN_RADIUS,
  FIXED_DT,
  POCKETS,
  STRIKER_MASS,
  STRIKER_RADIUS,
} from '../../src/physics/constants';
import { createInitialLayout } from '../../src/physics/layout';
import { World, type DiscSpec } from '../../src/physics/world';

const coin = (x: number, y: number, kind: DiscSpec['kind'] = 'ivory'): DiscSpec => ({
  kind,
  x,
  y,
  radius: COIN_RADIUS,
  mass: COIN_MASS,
});
const striker = (x: number, y: number): DiscSpec => ({
  kind: 'striker',
  x,
  y,
  radius: STRIKER_RADIUS,
  mass: STRIKER_MASS,
});

const simulate = (world: World, seconds: number) => {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps; i++) world.step();
};

describe('fixed timestep', () => {
  it('advance() runs a whole number of fixed steps regardless of frame size', () => {
    const a = new World([coin(0, 0)]);
    const b = new World([coin(0, 0)]);
    a.flick(0, 1, 0.3);
    b.flick(0, 1, 0.3);
    for (let i = 0; i < 60; i++) a.advance(1 / 60);
    for (let i = 0; i < 30; i++) b.advance(1 / 30);
    expect(a.time).toBeCloseTo(b.time, 9);
    expect(a.discs[0].x).toBeCloseTo(b.discs[0].x, 9);
    expect(a.discs[0].y).toBeCloseTo(b.discs[0].y, 9);
  });

  it('clamps huge frame gaps instead of spiralling', () => {
    const world = new World([coin(0, 0)]);
    const steps = world.advance(10);
    expect(steps * FIXED_DT).toBeLessThanOrEqual(0.1 + FIXED_DT);
  });
});

describe('disc collisions', () => {
  it('transfers momentum in an equal-mass head-on collision', () => {
    const world = new World([coin(-0.1, 0), coin(0, 0)]);
    world.setFriction(0.02);
    world.flick(0, 1.5, 0);
    simulate(world, 0.15);
    const [a, b] = world.discs;
    expect(b.vx).toBeGreaterThan(1.0);
    expect(Math.abs(a.vx)).toBeLessThan(0.25);
    expect(Math.abs(a.vy)).toBeLessThan(1e-9);
    expect(Math.abs(b.vy)).toBeLessThan(1e-9);
  });

  it('never gains kinetic energy or momentum from a collision', () => {
    const world = new World([striker(-0.15, 0.005), coin(0, 0)]);
    world.setFriction(0);
    world.flick(0, 2, 0);
    const p0 = STRIKER_MASS * 2;
    const e0 = 0.5 * STRIKER_MASS * 4;
    simulate(world, 0.12);
    const [s, c] = world.discs;
    const px = s.mass * s.vx + c.mass * c.vx;
    const py = s.mass * s.vy + c.mass * c.vy;
    const e = 0.5 * s.mass * (s.vx ** 2 + s.vy ** 2) + 0.5 * c.mass * (c.vx ** 2 + c.vy ** 2);
    expect(c.vx).toBeGreaterThan(2); // light coin leaves faster than the heavy striker arrived
    expect(c.vy).toBeLessThan(0); // off-centre hit deflects
    expect(px).toBeCloseTo(p0, 6);
    expect(py).toBeCloseTo(0, 6);
    expect(e).toBeLessThanOrEqual(e0 + 1e-9);
  });

  it('separates overlapping discs without exploding', () => {
    const world = new World([coin(0, 0), coin(0.005, 0), coin(-0.004, 0.003)]);
    simulate(world, 0.5);
    const d = world.discs;
    for (let i = 0; i < d.length; i++) {
      for (let j = i + 1; j < d.length; j++) {
        const dist = Math.hypot(d[i].x - d[j].x, d[i].y - d[j].y);
        expect(dist).toBeGreaterThanOrEqual(d[i].radius + d[j].radius - 1e-6);
      }
      expect(Math.hypot(d[i].vx, d[i].vy)).toBeLessThan(0.01);
    }
  });

  it('does not tunnel a full-speed striker through a coin', () => {
    const world = new World([striker(-0.2, 0), coin(0, 0)]);
    world.setFriction(0);
    world.flick(0, 6, 0);
    simulate(world, 0.05);
    expect(world.discs[1].vx).toBeGreaterThan(1);
    expect(world.discs[0].x).toBeLessThan(world.discs[1].x);
  });

  it('keeps the opening rack perfectly still', () => {
    const world = new World(createInitialLayout());
    const before = world.discs.map((d) => [d.x, d.y]);
    simulate(world, 1);
    world.discs.forEach((d, i) => {
      expect(d.x).toBe(before[i][0]);
      expect(d.y).toBe(before[i][1]);
    });
    expect(world.isAtRest()).toBe(true);
  });

  it('stays stable when a tilted board piles every piece against the rails', () => {
    const world = new World(createInitialLayout());
    world.setFriction(0.05);
    world.setTilt({ ns: -12, ew: 3 });
    simulate(world, 8);
    for (const d of world.discs) {
      if (d.pocketed) continue;
      expect(Number.isFinite(d.x) && Number.isFinite(d.y)).toBe(true);
      expect(Math.abs(d.x)).toBeLessThanOrEqual(BOARD_HALF - d.radius + 1e-6);
      expect(Math.abs(d.y)).toBeLessThanOrEqual(BOARD_HALF - d.radius + 1e-6);
      expect(Math.hypot(d.vx, d.vy)).toBeLessThan(0.05);
    }
  });
});

describe('boundaries', () => {
  it('bounces off each rail and stays inside the board', () => {
    const cases = [
      { vx: 3, vy: 0 },
      { vx: -3, vy: 0 },
      { vx: 0, vy: 3 },
      { vx: 0, vy: -3 },
    ];
    for (const { vx, vy } of cases) {
      const world = new World([coin(0, 0)]);
      world.setFriction(0.02);
      world.flick(0, vx, vy);
      let reversed = false;
      for (let i = 0; i < 0.4 / FIXED_DT; i++) {
        world.step();
        const d = world.discs[0];
        expect(Math.abs(d.x)).toBeLessThanOrEqual(BOARD_HALF - d.radius + 1e-9);
        expect(Math.abs(d.y)).toBeLessThanOrEqual(BOARD_HALF - d.radius + 1e-9);
        if (d.vx * vx + d.vy * vy < 0) reversed = true;
      }
      expect(reversed).toBe(true);
    }
  });

  it('loses speed on a rail bounce', () => {
    const world = new World([coin(0.3, 0)]);
    world.setFriction(0);
    world.flick(0, 2, 0);
    simulate(world, 0.1);
    expect(world.discs[0].vx).toBeLessThan(0);
    expect(Math.abs(world.discs[0].vx)).toBeLessThan(2);
  });
});

describe('friction', () => {
  const travel = (mu: number) => {
    const world = new World([coin(-0.3, 0)]);
    world.setFriction(mu);
    world.flick(0, 0.8, 0);
    simulate(world, 6);
    expect(world.isAtRest()).toBe(true);
    return world.discs[0].x + 0.3;
  };

  it('higher friction reduces travel distance', () => {
    const low = travel(0.08);
    const mid = travel(0.2);
    const high = travel(0.45);
    expect(low).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(high);
    expect(high).toBeGreaterThan(0);
  });

  it('matches the Coulomb stopping distance v^2 / (2 mu g)', () => {
    expect(travel(0.2)).toBeCloseTo(0.8 ** 2 / (2 * 0.2 * 9.81), 2);
  });

  it('clamps friction to the supported range', () => {
    const world = new World([coin(0, 0)]);
    world.setFriction(-1);
    expect(world.friction).toBe(0);
    world.setFriction(99);
    expect(world.friction).toBe(1);
  });
});

describe('tilt', () => {
  const afterTilt = (ns: number, ew: number, mu = 0.05, seconds = 0.2) => {
    const world = new World([coin(0, 0)]);
    world.setFriction(mu);
    world.setTilt({ ns, ew });
    simulate(world, seconds);
    return world.discs[0];
  };

  it('zero tilt is an equilibrium', () => {
    const d = afterTilt(0, 0, 0, 2);
    expect(d.x).toBe(0);
    expect(d.y).toBe(0);
    expect(d.vx).toBe(0);
    expect(d.vy).toBe(0);
  });

  it('positive north/south tilt accelerates north (+y) only', () => {
    const d = afterTilt(8, 0);
    expect(d.vy).toBeGreaterThan(0.05);
    expect(d.y).toBeGreaterThan(0);
    expect(d.vx).toBe(0);
  });

  it('negative north/south tilt accelerates south (-y) only', () => {
    const d = afterTilt(-8, 0);
    expect(d.vy).toBeLessThan(-0.05);
    expect(d.y).toBeLessThan(0);
    expect(d.vx).toBe(0);
  });

  it('positive east/west tilt accelerates east (+x) only', () => {
    const d = afterTilt(0, 8);
    expect(d.vx).toBeGreaterThan(0.05);
    expect(d.x).toBeGreaterThan(0);
    expect(d.vy).toBe(0);
  });

  it('negative east/west tilt accelerates west (-x) only', () => {
    const d = afterTilt(0, -8);
    expect(d.vx).toBeLessThan(-0.05);
    expect(d.x).toBeLessThan(0);
    expect(d.vy).toBe(0);
  });

  it('diagonal tilt combines both axes with the right signs', () => {
    const ne = afterTilt(8, 8);
    expect(ne.vx).toBeGreaterThan(0.05);
    expect(ne.vy).toBeCloseTo(ne.vx, 9);
    const sw = afterTilt(-8, -8);
    expect(sw.vx).toBeLessThan(-0.05);
    expect(sw.vy).toBeCloseTo(sw.vx, 9);
    const nw = afterTilt(8, -4);
    expect(nw.vy).toBeGreaterThan(0);
    expect(nw.vx).toBeLessThan(0);
    expect(Math.abs(nw.vy)).toBeGreaterThan(Math.abs(nw.vx));
  });

  it('steeper tilt accelerates harder', () => {
    expect(afterTilt(12, 0).vy).toBeGreaterThan(afterTilt(6, 0).vy);
  });

  it('holds pieces still below the slip angle and releases them above it', () => {
    // mu = 0.2 -> slip angle atan(0.2) = 11.3 degrees
    const held = afterTilt(10, 0, 0.2, 1);
    expect(held.y).toBe(0);
    expect(held.vy).toBe(0);
    const sliding = afterTilt(13, 0, 0.2, 1);
    expect(sliding.y).toBeGreaterThan(0);
  });

  it('levelling the board mid-slide lets friction stop the piece', () => {
    const world = new World([coin(0, 0)]);
    world.setTilt({ ns: 0, ew: 10 });
    simulate(world, 0.2);
    expect(world.discs[0].vx).toBeGreaterThan(0);
    world.setTilt({ ns: 0, ew: 0 });
    simulate(world, 3);
    expect(world.isAtRest()).toBe(true);
  });

  it('clamps tilt to the supported range', () => {
    const world = new World([coin(0, 0)]);
    world.setTilt({ ns: 90, ew: -90 });
    expect(world.tilt).toEqual({ ns: 15, ew: -15 });
  });
});

describe('pockets', () => {
  it('has a pocket in each corner', () => {
    expect(POCKETS).toHaveLength(4);
    const signs = POCKETS.map((p) => `${Math.sign(p.x)},${Math.sign(p.y)}`).sort();
    expect(signs).toEqual(['-1,-1', '-1,1', '1,-1', '1,1']);
  });

  it('captures a disc driven into a corner pocket', () => {
    const world = new World([coin(0.2, 0.2), coin(-0.1, 0)]);
    world.flick(0, 1.5, 1.5);
    simulate(world, 1);
    expect(world.discs[0].pocketed).toBe(true);
    expect(world.discs[0].vx).toBe(0);
    expect(world.discs[1].pocketed).toBe(false);
    expect(world.pocketedCount()).toBe(1);
  });

  it('pocketed discs no longer collide', () => {
    const world = new World([coin(0.2, 0.2), coin(-0.2, -0.2)]);
    world.flick(0, 1.5, 1.5);
    simulate(world, 1);
    const sunk = world.discs[0];
    world.moveDisc(1, sunk.x, sunk.y);
    expect(world.discs[1].x).toBeCloseTo(sunk.x, 9);
  });

  it('does not capture a disc sliding along the middle of a rail', () => {
    const world = new World([coin(0, 0.3)]);
    world.flick(0, 0, 2);
    simulate(world, 2);
    expect(world.discs[0].pocketed).toBe(false);
  });

  it('a diagonal tilt eventually drains pieces into the low corner', () => {
    const world = new World([coin(0.05, 0.02), striker(-0.1, -0.2)]);
    world.setFriction(0.03);
    world.setTilt({ ns: 12, ew: 12 });
    simulate(world, 6);
    expect(world.discs.every((d) => d.pocketed)).toBe(true);
  });

  it('returnPocketed() puts sunk pieces back without overlaps and leaves others alone', () => {
    const world = new World(createInitialLayout());
    const queen = world.discs.find((d) => d.kind === 'red')!;
    const s = world.discs.find((d) => d.kind === 'striker')!;
    world.moveDisc(s.id, 0.3, 0.3);
    world.moveDisc(queen.id, POCKETS[0].x, POCKETS[0].y);
    world.step();
    expect(queen.pocketed).toBe(true);
    world.moveDisc(s.id, 0, 0); // occupy the queen's home spot, shoving the inner ring outward
    simulate(world, 0.5);
    const parked = { x: world.discs[1].x, y: world.discs[1].y };
    world.returnPocketed();
    expect(queen.pocketed).toBe(false);
    expect(world.pocketedCount()).toBe(0);
    expect(world.discs[1].x).toBeCloseTo(parked.x, 6);
    for (const a of world.discs) {
      for (const b of world.discs) {
        if (a.id >= b.id) continue;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.radius + b.radius - 1e-6);
      }
    }
  });

  it('reset() restores the full rack, keeps settings', () => {
    const world = new World(createInitialLayout());
    const home = world.discs.map((d) => [d.x, d.y]);
    world.setFriction(0.3);
    world.setTilt({ ns: 14, ew: -14 });
    simulate(world, 3);
    world.reset();
    world.discs.forEach((d, i) => {
      expect([d.x, d.y]).toEqual(home[i]);
      expect(d.pocketed).toBe(false);
      expect(d.vx).toBe(0);
    });
    expect(world.friction).toBe(0.3);
    expect(world.tilt).toEqual({ ns: 14, ew: -14 });
  });
});

describe('layout', () => {
  it('racks 9 black, 9 ivory, 1 red and a striker with no overlaps, inside the board', () => {
    const layout = createInitialLayout();
    const count = (k: string) => layout.filter((d) => d.kind === k).length;
    expect(count('black')).toBe(9);
    expect(count('ivory')).toBe(9);
    expect(count('red')).toBe(1);
    expect(count('striker')).toBe(1);
    for (let i = 0; i < layout.length; i++) {
      expect(Math.abs(layout[i].x) + layout[i].radius).toBeLessThan(BOARD_HALF);
      expect(Math.abs(layout[i].y) + layout[i].radius).toBeLessThan(BOARD_HALF);
      for (let j = i + 1; j < layout.length; j++) {
        const dist = Math.hypot(layout[i].x - layout[j].x, layout[i].y - layout[j].y);
        expect(dist).toBeGreaterThan(layout[i].radius + layout[j].radius);
      }
    }
  });
});
