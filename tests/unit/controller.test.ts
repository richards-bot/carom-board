import { describe, expect, it } from 'vitest';
import { COIN_MASS, COIN_RADIUS, FIXED_DT, MAX_FLICK_SPEED, MAX_PULL } from '../../src/physics/constants';
import { createInitialLayout } from '../../src/physics/layout';
import { World } from '../../src/physics/world';
import { InteractionController } from '../../src/interaction/controller';

const setup = () => {
  const world = new World(createInitialLayout());
  const ctl = new InteractionController(world);
  const strikerDisc = world.discs.find((d) => d.kind === 'striker')!;
  const queen = world.discs.find((d) => d.kind === 'red')!;
  return { world, ctl, strikerDisc, queen };
};

describe('flick mode', () => {
  it('starts in flick mode with the striker selected', () => {
    const { ctl, strikerDisc } = setup();
    expect(ctl.mode).toBe('flick');
    expect(ctl.selectedId).toBe(strikerDisc.id);
  });

  it('pulling back from a piece previews, then releases a shot in the opposite direction', () => {
    const { world, ctl, strikerDisc } = setup();
    const { x, y } = strikerDisc;
    ctl.pointerDown({ x, y });
    ctl.pointerMove({ x, y: y - 0.08 });
    const aim = ctl.aim!;
    expect(aim.discId).toBe(strikerDisc.id);
    expect(aim.armed).toBe(true);
    expect(aim.dirX).toBeCloseTo(0, 9);
    expect(aim.dirY).toBeCloseTo(1, 9);
    expect(aim.power).toBeGreaterThan(0.2);
    expect(aim.power).toBeLessThan(1);
    expect(strikerDisc.vy).toBe(0); // preview only
    const result = ctl.pointerUp();
    expect(result.type).toBe('flick');
    expect(strikerDisc.vy).toBeCloseTo(aim.power * MAX_FLICK_SPEED, 9);
    expect(strikerDisc.vx).toBeCloseTo(0, 9);
    expect(ctl.aim).toBeNull();
    for (let i = 0; i < 0.3 / FIXED_DT; i++) world.step();
    expect(strikerDisc.y).toBeGreaterThan(y);
  });

  it('power grows with pull length and saturates at 100%', () => {
    const { ctl, strikerDisc } = setup();
    const { x, y } = strikerDisc;
    ctl.pointerDown({ x, y });
    ctl.pointerMove({ x: x + 0.04, y });
    const small = ctl.aim!.power;
    ctl.pointerMove({ x: x + 0.09, y });
    const bigger = ctl.aim!.power;
    ctl.pointerMove({ x: x + MAX_PULL * 3, y });
    expect(bigger).toBeGreaterThan(small);
    expect(ctl.aim!.power).toBe(1);
    expect(ctl.aim!.dirX).toBeCloseTo(-1, 9);
    ctl.pointerUp();
    expect(strikerDisc.vx).toBeCloseTo(-MAX_FLICK_SPEED, 9);
  });

  it('a tap selects a counter without shooting it', () => {
    const { ctl, queen } = setup();
    ctl.pointerDown({ x: queen.x + 0.003, y: queen.y });
    ctl.pointerMove({ x: queen.x + 0.005, y: queen.y });
    expect(ctl.aim!.armed).toBe(false);
    const result = ctl.pointerUp();
    expect(result.type).toBe('select');
    expect(ctl.selectedId).toBe(queen.id);
    expect(queen.vx).toBe(0);
    expect(queen.vy).toBe(0);
  });

  it('any selected counter can be flicked by dragging on empty board', () => {
    const { ctl, queen, world } = setup();
    ctl.pointerDown({ x: queen.x, y: queen.y });
    ctl.pointerUp();
    const down = ctl.pointerDown({ x: 0.25, y: 0.1 });
    expect(down).toBe(true);
    ctl.pointerMove({ x: 0.25 - 0.1, y: 0.1 });
    expect(ctl.aim!.discId).toBe(queen.id);
    expect(ctl.pointerUp().type).toBe('flick');
    expect(world.discs[queen.id].vx).toBeGreaterThan(0);
  });

  it('cancel() abandons the shot', () => {
    const { ctl, strikerDisc } = setup();
    ctl.pointerDown({ x: strikerDisc.x, y: strikerDisc.y });
    ctl.pointerMove({ x: strikerDisc.x, y: strikerDisc.y - 0.1 });
    ctl.cancel();
    expect(ctl.aim).toBeNull();
    expect(ctl.pointerUp().type).toBe('none');
    expect(strikerDisc.vy).toBe(0);
  });

  it('touch slop makes small pieces easier to grab', () => {
    const world = new World([{ kind: 'red', x: 0, y: 0, radius: COIN_RADIUS, mass: COIN_MASS }]);
    const solo = new InteractionController(world);
    solo.pointerDown({ x: COIN_RADIUS + 0.008, y: 0 }, 0);
    expect(solo.pointerUp().type).toBe('none');
    solo.pointerDown({ x: COIN_RADIUS + 0.008, y: 0 }, 0.012);
    expect(solo.pointerUp().type).toBe('select');
  });
});

describe('move mode', () => {
  it('drags a piece to a new spot and leaves it at rest', () => {
    const { world, ctl, strikerDisc } = setup();
    ctl.setMode('move');
    ctl.pointerDown({ x: strikerDisc.x + 0.005, y: strikerDisc.y });
    expect(strikerDisc.held).toBe(true);
    ctl.pointerMove({ x: 0.2 + 0.005, y: -0.1 });
    for (let i = 0; i < 20; i++) world.step();
    expect(strikerDisc.x).toBeCloseTo(0.2, 9);
    expect(strikerDisc.y).toBeCloseTo(-0.1, 9);
    expect(ctl.pointerUp().type).toBe('move');
    expect(strikerDisc.held).toBe(false);
    expect(strikerDisc.vx).toBe(0);
    for (let i = 0; i < 100; i++) world.step();
    expect(strikerDisc.x).toBeCloseTo(0.2, 9);
  });

  it('a held piece ignores tilt until released', () => {
    const { world, ctl, strikerDisc } = setup();
    world.setFriction(0.02);
    world.setTilt({ ns: 0, ew: 15 });
    ctl.setMode('move');
    ctl.pointerDown({ x: strikerDisc.x, y: strikerDisc.y });
    const x0 = strikerDisc.x;
    for (let i = 0; i < 200; i++) world.step();
    expect(strikerDisc.x).toBe(x0);
    ctl.pointerUp();
    for (let i = 0; i < 200; i++) world.step();
    expect(strikerDisc.x).toBeGreaterThan(x0);
  });

  it('keeps dragged pieces on the board and pushes neighbours aside instead of overlapping', () => {
    const { world, ctl, strikerDisc, queen } = setup();
    ctl.setMode('move');
    ctl.pointerDown({ x: strikerDisc.x, y: strikerDisc.y });
    ctl.pointerMove({ x: 5, y: 5 });
    expect(strikerDisc.x).toBeLessThanOrEqual(0.37 - strikerDisc.radius);
    expect(strikerDisc.y).toBeLessThanOrEqual(0.37 - strikerDisc.radius);
    ctl.pointerMove({ x: queen.x, y: queen.y });
    for (const other of world.discs) {
      if (other === strikerDisc) continue;
      const dist = Math.hypot(other.x - strikerDisc.x, other.y - strikerDisc.y);
      expect(dist).toBeGreaterThanOrEqual(other.radius + strikerDisc.radius - 1e-4);
    }
    ctl.pointerUp();
  });

  it('works while the simulation is paused (no steps run)', () => {
    const { ctl, queen } = setup();
    ctl.setMode('move');
    ctl.pointerDown({ x: queen.x, y: queen.y });
    ctl.pointerMove({ x: -0.25, y: 0.25 });
    ctl.pointerUp();
    expect(queen.x).toBeCloseTo(-0.25, 9);
    expect(queen.y).toBeCloseTo(0.25, 9);
  });

  it('switching mode mid-drag releases the piece', () => {
    const { ctl, strikerDisc } = setup();
    ctl.setMode('move');
    ctl.pointerDown({ x: strikerDisc.x, y: strikerDisc.y });
    ctl.setMode('flick');
    expect(strikerDisc.held).toBe(false);
    expect(ctl.pointerUp().type).toBe('none');
  });

  it('does not flick in move mode', () => {
    const { ctl, strikerDisc } = setup();
    ctl.setMode('move');
    ctl.pointerDown({ x: 0.3, y: -0.3 });
    ctl.pointerMove({ x: 0.3, y: -0.2 });
    expect(ctl.aim).toBeNull();
    expect(ctl.pointerUp().type).toBe('none');
    expect(strikerDisc.vy).toBe(0);
  });
});
