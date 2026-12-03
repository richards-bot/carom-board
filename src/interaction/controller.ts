import { MAX_FLICK_SPEED, MAX_PULL, PULL_DEADZONE } from '../physics/constants';
import type { Disc, World } from '../physics/world';

export type Mode = 'move' | 'flick';

export interface Point {
  x: number;
  y: number;
}

/** Live shot preview while the pointer is down in FLICK mode. */
export interface AimState {
  discId: number;
  /** Unit shot direction (opposite to the pull). Zero until the pointer first moves. */
  dirX: number;
  dirY: number;
  /** 0..1 fraction of maximum flick speed. */
  power: number;
  /** Pull length in board metres, capped at MAX_PULL. */
  pull: number;
  /** False while inside the dead zone: releasing only selects. */
  armed: boolean;
}

export type PointerResult =
  | { type: 'none' }
  | { type: 'select'; discId: number }
  | { type: 'move'; discId: number }
  | { type: 'flick'; discId: number; power: number };

/**
 * Turns pointer positions (already converted to board coordinates) into
 * world actions. Free of DOM and rendering so it can be unit tested.
 */
export class InteractionController {
  mode: Mode = 'flick';
  selectedId: number | null;
  aim: AimState | null = null;
  private anchor: Point | null = null;
  private pickedOnDown = false;
  private dragId: number | null = null;
  private grabOffset: Point = { x: 0, y: 0 };

  constructor(private readonly world: World) {
    this.selectedId = world.discs.find((d) => d.kind === 'striker')?.id ?? null;
  }

  setMode(mode: Mode): void {
    this.cancel();
    this.mode = mode;
  }

  /** Returns true when the pointer grabbed something (so the caller should capture it). */
  pointerDown(p: Point, slop = 0): boolean {
    this.cancel();
    const picked = this.pick(p, slop);
    if (this.mode === 'move') {
      if (!picked) return false;
      this.selectedId = picked.id;
      this.dragId = picked.id;
      this.grabOffset = { x: p.x - picked.x, y: p.y - picked.y };
      this.world.hold(picked.id);
      return true;
    }
    if (picked) this.selectedId = picked.id;
    const target = this.selected();
    if (!target) return false;
    this.pickedOnDown = picked !== null;
    this.anchor = { ...p };
    this.aim = { discId: target.id, dirX: 0, dirY: 0, power: 0, pull: 0, armed: false };
    return true;
  }

  pointerMove(p: Point): void {
    if (this.dragId !== null) {
      this.world.moveDisc(this.dragId, p.x - this.grabOffset.x, p.y - this.grabOffset.y);
      return;
    }
    if (!this.aim || !this.anchor) return;
    const dx = p.x - this.anchor.x;
    const dy = p.y - this.anchor.y;
    const len = Math.hypot(dx, dy);
    const armed = len >= PULL_DEADZONE;
    const pull = Math.min(len, MAX_PULL);
    this.aim = {
      discId: this.aim.discId,
      dirX: len > 0 ? -dx / len : 0,
      dirY: len > 0 ? -dy / len : 0,
      pull,
      power: armed ? (pull - PULL_DEADZONE) / (MAX_PULL - PULL_DEADZONE) : 0,
      armed,
    };
  }

  pointerUp(): PointerResult {
    if (this.dragId !== null) {
      const discId = this.dragId;
      this.world.release(discId);
      this.dragId = null;
      return { type: 'move', discId };
    }
    const aim = this.aim;
    const picked = this.pickedOnDown;
    this.aim = null;
    this.anchor = null;
    this.pickedOnDown = false;
    if (!aim) return { type: 'none' };
    if (!aim.armed) return picked ? { type: 'select', discId: aim.discId } : { type: 'none' };
    const speed = aim.power * MAX_FLICK_SPEED;
    this.world.flick(aim.discId, aim.dirX * speed, aim.dirY * speed);
    return { type: 'flick', discId: aim.discId, power: aim.power };
  }

  /** Abandon any drag or aim in progress without moving or shooting. */
  cancel(): void {
    if (this.dragId !== null) this.world.release(this.dragId);
    this.dragId = null;
    this.aim = null;
    this.anchor = null;
    this.pickedOnDown = false;
  }

  get isDragging(): boolean {
    return this.dragId !== null;
  }

  /** The selected piece, or null if nothing is selected or it has been pocketed. */
  selected(): Disc | null {
    if (this.selectedId === null) return null;
    const d = this.world.discs[this.selectedId];
    return d && !d.pocketed ? d : null;
  }

  private pick(p: Point, slop: number): Disc | null {
    let best: Disc | null = null;
    let bestDist = Infinity;
    for (const d of this.world.discs) {
      if (d.pocketed) continue;
      const dist = Math.hypot(p.x - d.x, p.y - d.y);
      if (dist <= d.radius + slop && dist < bestDist) {
        best = d;
        bestDist = dist;
      }
    }
    return best;
  }
}
