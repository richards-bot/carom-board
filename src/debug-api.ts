import type { Tilt } from './physics/tilt';
import type { DiscKind } from './physics/world';
import type { Mode, Point } from './interaction/controller';

export interface DebugDisc {
  id: number;
  kind: DiscKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  pocketed: boolean;
}

export interface DebugState {
  mode: Mode;
  paused: boolean;
  friction: number;
  tilt: Tilt;
  time: number;
  selectedId: number | null;
  atRest: boolean;
  discs: DebugDisc[];
}

/**
 * Read-mostly hooks for browser tests. Installed on `window.__carom` only in
 * Vite dev mode (`import.meta.env.DEV`), so production builds do not contain it.
 */
export interface CaromDebugApi {
  getState(): DebugState;
  /** CSS-pixel screen position of a board point, for driving real pointer input. */
  boardToClient(x: number, y: number): Point;
  clientToBoard(x: number, y: number): Point | null;
}

declare global {
  interface Window {
    __carom?: CaromDebugApi;
  }
}
