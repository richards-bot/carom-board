import { DEFAULT_FRICTION, MAX_TILT_DEG } from '../physics/constants';
import { slipAngleDeg, tiltNormal, type Tilt } from '../physics/tilt';
import type { DiscKind } from '../physics/world';
import type { AimState, Mode } from '../interaction/controller';

export interface UiCallbacks {
  onMode(mode: Mode): void;
  onPauseToggle(): void;
  onReset(): void;
  onReturnPocketed(): void;
  onFriction(mu: number): void;
  onTilt(tilt: Tilt): void;
}

export interface UiState {
  mode: Mode;
  paused: boolean;
  friction: number;
  tilt: Tilt;
  aim: AimState | null;
  isDragging: boolean;
  hasSelection: boolean;
  pocketed: Record<DiscKind, number>;
}

const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

const FRICTION_NAMES: ReadonlyArray<[limit: number, name: string]> = [
  [0.07, 'very slick'],
  [0.16, 'polished'],
  [0.3, 'grippy'],
  [Infinity, 'sticky'],
];

export function byId<T extends HTMLElement | SVGElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as unknown as T;
}

/** Writes only on change so the per-frame sync never thrashes layout or spams live regions. */
function setText(el: Element, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

function setAttr(el: Element, name: string, value: string): void {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

/** Total lean of the board and the compass bearing (clockwise from north) of its downhill side. */
export function describeLean(tilt: Tilt): { leanDeg: number; bearingDeg: number; compass: string } {
  const n = tiltNormal(tilt);
  const leanDeg = (Math.acos(Math.min(1, n.z)) * 180) / Math.PI;
  const bearingDeg = ((Math.atan2(n.x, n.y) * 180) / Math.PI + 360) % 360;
  return { leanDeg, bearingDeg, compass: COMPASS_POINTS[Math.round(bearingDeg / 45) % 8] };
}

function axisText(value: number, positive: string, negative: string): string {
  if (value === 0) return 'Level';
  return `${Math.abs(value).toFixed(1)}° ${value > 0 ? positive : negative} down`;
}

/** Keep every hint to two lines on a 360px-wide phone so the overlay stays clear of the board. */
function hintFor(state: UiState): string {
  if (state.mode === 'move') {
    if (state.isDragging) return 'Drop the piece where you want it. A pocket will sink it.';
    return state.paused
      ? 'MOVE (paused): drag pieces; they stay where you put them.'
      : 'MOVE: drag any counter or the striker to a new spot.';
  }
  if (state.aim?.armed) return 'Release to shoot. Return to the start point to cancel.';
  if (state.aim) return 'Pull back, away from where you want the piece to go.';
  if (state.paused) return 'Paused. Shots you set up fire when you resume.';
  return state.hasSelection
    ? 'FLICK: tap a piece to select, then pull back like a slingshot and release.'
    : 'FLICK: tap a piece to select it. Return pocketed brings sunk pieces back.';
}

/** Binds the DOM controls to callbacks and mirrors simulator state back into them. */
export class Ui {
  private readonly canvas = byId<HTMLCanvasElement>('board');
  private readonly hint = byId('hint');
  private readonly aimReadout = byId('aim-readout');
  private readonly aimText = byId('aim-text');
  private readonly powerFill = byId<HTMLElement>('power-fill');
  private readonly pausedBadge = byId('paused-badge');
  private readonly tally = byId('tally');
  private readonly modeFlick = byId<HTMLButtonElement>('mode-flick');
  private readonly modeMove = byId<HTMLButtonElement>('mode-move');
  private readonly pause = byId<HTMLButtonElement>('btn-pause');
  private readonly returnButton = byId<HTMLButtonElement>('btn-return');
  private readonly friction = byId<HTMLInputElement>('friction');
  private readonly frictionOut = byId('friction-out');
  private readonly tiltNs = byId<HTMLInputElement>('tilt-ns');
  private readonly tiltEw = byId<HTMLInputElement>('tilt-ew');
  private readonly tiltNsOut = byId('tilt-ns-out');
  private readonly tiltEwOut = byId('tilt-ew-out');
  private readonly slipNote = byId('slip-note');
  private readonly compassArrow = byId<SVGGElement>('compass-arrow');

  constructor(callbacks: UiCallbacks) {
    this.friction.value = String(DEFAULT_FRICTION);
    this.modeFlick.addEventListener('click', () => callbacks.onMode('flick'));
    this.modeMove.addEventListener('click', () => callbacks.onMode('move'));
    this.pause.addEventListener('click', () => callbacks.onPauseToggle());
    byId('btn-reset').addEventListener('click', () => callbacks.onReset());
    this.returnButton.addEventListener('click', () => callbacks.onReturnPocketed());
    this.friction.addEventListener('input', () => callbacks.onFriction(Number(this.friction.value)));
    const emitTilt = () => callbacks.onTilt({ ns: Number(this.tiltNs.value), ew: Number(this.tiltEw.value) });
    this.tiltNs.addEventListener('input', emitTilt);
    this.tiltEw.addEventListener('input', emitTilt);
    byId('btn-level').addEventListener('click', () => callbacks.onTilt({ ns: 0, ew: 0 }));
  }

  showFatal(message: string): void {
    const fatal = byId('fatal');
    fatal.textContent = message;
    fatal.hidden = false;
  }

  sync(state: UiState): void {
    setAttr(this.modeFlick, 'aria-pressed', String(state.mode === 'flick'));
    setAttr(this.modeMove, 'aria-pressed', String(state.mode === 'move'));
    this.canvas.classList.toggle('mode-move', state.mode === 'move');
    this.canvas.classList.toggle('dragging', state.isDragging);
    setAttr(this.pause, 'aria-pressed', String(state.paused));
    setText(this.pause, state.paused ? 'Resume' : 'Pause');
    this.pausedBadge.hidden = !state.paused;
    setText(this.hint, hintFor(state));
    this.syncAim(state.aim);
    this.syncTally(state.pocketed);
    this.syncFriction(state.friction);
    this.syncTilt(state.tilt, state.friction);
  }

  private syncAim(aim: AimState | null): void {
    const show = aim !== null && aim.armed;
    this.aimReadout.hidden = !show;
    if (!aim || !show) return;
    const percent = Math.round(aim.power * 100);
    const heading = Math.round(((Math.atan2(aim.dirX, aim.dirY) * 180) / Math.PI + 360) % 360) % 360;
    setText(this.aimText, `${percent}% · heading ${heading}°`);
    this.powerFill.style.width = `${percent}%`;
    this.powerFill.style.backgroundColor = `hsl(${Math.round(120 * (1 - aim.power))} 85% 50%)`;
  }

  private syncTally(pocketed: Record<DiscKind, number>): void {
    const total = pocketed.black + pocketed.ivory + pocketed.red + pocketed.striker;
    this.returnButton.disabled = total === 0;
    const parts = [`black ${pocketed.black}`, `ivory ${pocketed.ivory}`, `red ${pocketed.red}`];
    if (pocketed.striker > 0) parts.push('striker');
    setText(this.tally, `Pocketed: ${parts.join(' · ')}`);
  }

  private syncFriction(friction: number): void {
    if (Number(this.friction.value) !== friction) this.friction.value = String(friction);
    const name = FRICTION_NAMES.find(([limit]) => friction < limit)?.[1] ?? '';
    setText(this.frictionOut, `${friction.toFixed(2)} · ${name}`);
  }

  private syncTilt(tilt: Tilt, friction: number): void {
    if (Number(this.tiltNs.value) !== tilt.ns) this.tiltNs.value = String(tilt.ns);
    if (Number(this.tiltEw.value) !== tilt.ew) this.tiltEw.value = String(tilt.ew);
    setText(this.tiltNsOut, axisText(tilt.ns, 'north', 'south'));
    setText(this.tiltEwOut, axisText(tilt.ew, 'east', 'west'));

    const slip = slipAngleDeg(friction);
    const lean = describeLean(tilt);
    const isLevel = tilt.ns === 0 && tilt.ew === 0;
    // Arrow points downhill; its length grows with the lean so diagonals read at a glance.
    const maxLean = describeLean({ ns: MAX_TILT_DEG, ew: MAX_TILT_DEG }).leanDeg;
    const scale = isLevel ? 0 : 0.35 + 0.65 * (lean.leanDeg / maxLean);
    setAttr(this.compassArrow, 'transform', `rotate(${lean.bearingDeg.toFixed(1)}) scale(${scale.toFixed(3)})`);
    if (isLevel) {
      setText(this.slipNote, `Level. At this friction, resting pieces start to slide above ${slip.toFixed(1)}° of lean.`);
      return;
    }
    const verdict = lean.leanDeg > slip ? 'resting pieces slide' : 'friction holds resting pieces';
    setText(
      this.slipNote,
      `Leaning ${lean.leanDeg.toFixed(1)}° toward ${lean.compass}: ${verdict} (slip angle ${slip.toFixed(1)}°).`,
    );
  }
}
