import {
  BOARD_HALF,
  DEFAULT_FRICTION,
  DISC_RESTITUTION,
  FIXED_DT,
  MAX_FRAME_TIME,
  MAX_SPEED,
  MAX_TILT_DEG,
  POCKET_RADIUS,
  POCKETS,
  REST_CONTACT_SPEED,
  REST_SPEED,
  SOLVER_ITERATIONS,
  WALL_RESTITUTION,
} from './constants';
import { tiltAcceleration, type Tilt } from './tilt';

export type DiscKind = 'black' | 'ivory' | 'red' | 'striker';

export interface DiscSpec {
  kind: DiscKind;
  x: number;
  y: number;
  radius: number;
  mass: number;
}

export interface Disc extends DiscSpec {
  /** Index into `World.discs`. */
  id: number;
  vx: number;
  vy: number;
  pocketed: boolean;
  /** Held by the pointer: immovable by physics, pushes other pieces aside. */
  held: boolean;
}

const MOVE_SOLVER_ITERATIONS = 12;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Deterministic 2D carom physics on the board plane. Knows nothing about rendering:
 * call `advance(frameSeconds)` from a render loop or `step()` directly from tests.
 */
export class World {
  readonly discs: Disc[];
  friction = DEFAULT_FRICTION;
  tilt: Tilt = { ns: 0, ew: 0 };
  time = 0;
  private readonly home: DiscSpec[];
  private accumulator = 0;

  constructor(specs: DiscSpec[]) {
    this.home = specs.map((s) => ({ ...s }));
    this.discs = specs.map((s, id) => ({ ...s, id, vx: 0, vy: 0, pocketed: false, held: false }));
  }

  setFriction(mu: number): void {
    this.friction = clamp(mu, 0, 1);
  }

  setTilt(tilt: Tilt): void {
    this.tilt = {
      ns: clamp(tilt.ns, -MAX_TILT_DEG, MAX_TILT_DEG),
      ew: clamp(tilt.ew, -MAX_TILT_DEG, MAX_TILT_DEG),
    };
  }

  /** Consume real elapsed time in fixed steps. Returns the number of steps run. */
  advance(seconds: number): number {
    this.accumulator += Math.min(Math.max(seconds, 0), MAX_FRAME_TIME);
    let steps = 0;
    // Epsilon keeps frame sizes that are exact multiples of FIXED_DT from losing a step to rounding.
    while (this.accumulator >= FIXED_DT - 1e-12) {
      this.step();
      this.accumulator -= FIXED_DT;
      steps++;
    }
    return steps;
  }

  step(dt = FIXED_DT): void {
    const g = tiltAcceleration(this.tilt);
    const frictionDrop = this.friction * g.normal * dt;
    for (const d of this.discs) {
      if (d.pocketed || d.held) continue;
      this.integrate(d, g.x * dt, g.y * dt, frictionDrop, dt);
    }
    this.capturePocketed();
    for (let i = 0; i < SOLVER_ITERATIONS; i++) {
      this.solveContacts(true);
    }
    this.time += dt;
  }

  flick(id: number, vx: number, vy: number): void {
    const d = this.discs[id];
    if (!d || d.pocketed) return;
    const speed = Math.hypot(vx, vy);
    const scale = speed > MAX_SPEED ? MAX_SPEED / speed : 1;
    d.vx = vx * scale;
    d.vy = vy * scale;
  }

  hold(id: number): void {
    const d = this.discs[id];
    if (!d || d.pocketed) return;
    d.held = true;
    d.vx = 0;
    d.vy = 0;
  }

  release(id: number): void {
    const d = this.discs[id];
    if (d) d.held = false;
  }

  /** Teleport a piece (clamped to the board) and push any overlapped neighbours out of the way. */
  moveDisc(id: number, x: number, y: number): void {
    const d = this.discs[id];
    if (!d || d.pocketed) return;
    const limit = BOARD_HALF - d.radius;
    d.x = clamp(x, -limit, limit);
    d.y = clamp(y, -limit, limit);
    d.vx = 0;
    d.vy = 0;
    const wasHeld = d.held;
    d.held = true;
    for (let i = 0; i < MOVE_SOLVER_ITERATIONS; i++) this.solveContacts(false);
    this.solveContacts(false, d);
    d.held = wasHeld;
  }

  /** Full rerack: every piece back to its opening position. Tilt and friction are kept. */
  reset(): void {
    this.discs.forEach((d, i) => {
      const h = this.home[i];
      Object.assign(d, { x: h.x, y: h.y, vx: 0, vy: 0, pocketed: false, held: false });
    });
    this.time = 0;
    this.accumulator = 0;
  }

  /** Put pocketed pieces back at (or as near as possible to) their opening positions. */
  returnPocketed(): void {
    this.discs.forEach((d, i) => {
      if (!d.pocketed) return;
      const spot = this.findFreeSpot(this.home[i].x, this.home[i].y, d.radius);
      Object.assign(d, { x: spot.x, y: spot.y, vx: 0, vy: 0, pocketed: false });
    });
  }

  pocketedCount(): number {
    return this.discs.filter((d) => d.pocketed).length;
  }

  isAtRest(): boolean {
    return this.discs.every((d) => d.pocketed || Math.hypot(d.vx, d.vy) < REST_SPEED);
  }

  /**
   * Semi-implicit Euler with Coulomb friction. Friction can only remove speed, never
   * reverse it, so a piece whose speed falls inside one step's friction budget simply
   * stops; that same rule is what holds resting pieces below the slip angle.
   */
  private integrate(d: Disc, gvx: number, gvy: number, frictionDrop: number, dt: number): void {
    d.vx += gvx;
    d.vy += gvy;
    const speed = Math.hypot(d.vx, d.vy);
    if (speed <= frictionDrop) {
      d.vx = 0;
      d.vy = 0;
      return;
    }
    const scale = (Math.min(speed - frictionDrop, MAX_SPEED)) / speed;
    d.vx *= scale;
    d.vy *= scale;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
  }

  private capturePocketed(): void {
    for (const d of this.discs) {
      if (d.pocketed || d.held) continue;
      for (const p of POCKETS) {
        if (Math.hypot(d.x - p.x, d.y - p.y) < POCKET_RADIUS) {
          d.pocketed = true;
          d.vx = 0;
          d.vy = 0;
          break;
        }
      }
    }
  }

  /** One Gauss-Seidel pass over rail and disc-disc contacts. `only` restricts disc pairs to those touching it. */
  private solveContacts(applyImpulses: boolean, only?: Disc): void {
    const discs = this.discs;
    for (let i = 0; i < discs.length; i++) {
      const a = discs[i];
      if (a.pocketed) continue;
      if (!only && !a.held) this.solveRails(a, applyImpulses);
      for (let j = i + 1; j < discs.length; j++) {
        const b = discs[j];
        if (b.pocketed || (only && a !== only && b !== only)) continue;
        this.solvePair(a, b, applyImpulses);
      }
    }
  }

  private solveRails(d: Disc, applyImpulses: boolean): void {
    const limit = BOARD_HALF - d.radius;
    if (d.x > limit) {
      d.x = limit;
      if (applyImpulses && d.vx > 0) d.vx = bounce(d.vx);
    } else if (d.x < -limit) {
      d.x = -limit;
      if (applyImpulses && d.vx < 0) d.vx = bounce(d.vx);
    }
    if (d.y > limit) {
      d.y = limit;
      if (applyImpulses && d.vy > 0) d.vy = bounce(d.vy);
    } else if (d.y < -limit) {
      d.y = -limit;
      if (applyImpulses && d.vy < 0) d.vy = bounce(d.vy);
    }
  }

  private solvePair(a: Disc, b: Disc, applyImpulses: boolean): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const minDist = a.radius + b.radius;
    const distSq = dx * dx + dy * dy;
    if (distSq >= minDist * minDist) return;
    const invA = a.held ? 0 : 1 / a.mass;
    const invB = b.held ? 0 : 1 / b.mass;
    const invSum = invA + invB;
    if (invSum === 0) return;
    const dist = Math.sqrt(distSq);
    // Coincident centres have no defined normal; pick a fixed one so the pair still separates.
    const nx = dist > 1e-9 ? dx / dist : 1;
    const ny = dist > 1e-9 ? dy / dist : 0;
    const overlap = minDist - dist;
    a.x -= nx * overlap * (invA / invSum);
    a.y -= ny * overlap * (invA / invSum);
    b.x += nx * overlap * (invB / invSum);
    b.y += ny * overlap * (invB / invSum);
    if (!applyImpulses) return;
    const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (closing >= 0) return;
    const restitution = -closing < REST_CONTACT_SPEED ? 0 : DISC_RESTITUTION;
    const impulse = (-(1 + restitution) * closing) / invSum;
    a.vx -= impulse * invA * nx;
    a.vy -= impulse * invA * ny;
    b.vx += impulse * invB * nx;
    b.vy += impulse * invB * ny;
  }

  private findFreeSpot(x: number, y: number, radius: number): { x: number; y: number } {
    const limit = BOARD_HALF - radius;
    const isFree = (cx: number, cy: number) =>
      Math.abs(cx) <= limit &&
      Math.abs(cy) <= limit &&
      POCKETS.every((p) => Math.hypot(cx - p.x, cy - p.y) >= POCKET_RADIUS) &&
      this.discs.every((o) => o.pocketed || Math.hypot(cx - o.x, cy - o.y) >= radius + o.radius + 1e-6);
    if (isFree(x, y)) return { x, y };
    const ANGLES = 16;
    for (let ring = 1; ring <= 60; ring++) {
      for (let k = 0; k < ANGLES; k++) {
        const a = (k / ANGLES) * Math.PI * 2;
        const cx = x + Math.cos(a) * ring * radius * 0.5;
        const cy = y + Math.sin(a) * ring * radius * 0.5;
        if (isFree(cx, cy)) return { x: cx, y: cy };
      }
    }
    return { x, y };
  }
}

function bounce(v: number): number {
  return Math.abs(v) < REST_CONTACT_SPEED ? 0 : -v * WALL_RESTITUTION;
}
