import { DEFAULT_FRICTION } from './physics/constants';
import { createInitialLayout } from './physics/layout';
import type { Tilt } from './physics/tilt';
import { World, type DiscKind } from './physics/world';
import { InteractionController } from './interaction/controller';
import { BoardView } from './render/board-view';
import { SettingsDrawer } from './ui/settings-drawer';
import { Ui } from './ui/ui';
import type { CaromDebugApi } from './debug-api';

/** Extra grab radius (board metres) so fingers can pick up a 3 cm coin. */
const TOUCH_SLOP = 0.014;
const MOUSE_SLOP = 0.003;

const canvas = document.getElementById('board') as HTMLCanvasElement;
const world = new World(createInitialLayout());
world.setFriction(DEFAULT_FRICTION);
const controller = new InteractionController(world);
let paused = false;
let view: BoardView | null = null;

const setTilt = (tilt: Tilt) => {
  world.setTilt(tilt);
  view?.setTilt(world.tilt);
};

const ui = new Ui({
  onMode: (mode) => controller.setMode(mode),
  onPauseToggle: () => {
    paused = !paused;
  },
  onReset: () => {
    controller.cancel();
    world.reset();
  },
  onReturnPocketed: () => world.returnPocketed(),
  onFriction: (mu) => world.setFriction(mu),
  onTilt: setTilt,
});

new SettingsDrawer();

function countPocketed(): Record<DiscKind, number> {
  const counts: Record<DiscKind, number> = { black: 0, ivory: 0, red: 0, striker: 0 };
  for (const d of world.discs) if (d.pocketed) counts[d.kind]++;
  return counts;
}

function syncUi(): void {
  ui.sync({
    mode: controller.mode,
    paused,
    friction: world.friction,
    tilt: world.tilt,
    aim: controller.aim,
    isDragging: controller.isDragging,
    hasSelection: controller.selected() !== null,
    pocketed: countPocketed(),
  });
}

function bindPointer(boardView: BoardView): void {
  let activePointer: number | null = null;
  const finish = (event: PointerEvent, cancelled: boolean) => {
    if (event.pointerId !== activePointer) return;
    activePointer = null;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (cancelled) controller.cancel();
    else controller.pointerUp();
  };

  canvas.addEventListener('pointerdown', (event) => {
    if (activePointer !== null || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    const point = boardView.clientToBoard(event.clientX, event.clientY);
    if (!point) return;
    const slop = event.pointerType === 'mouse' ? MOUSE_SLOP : TOUCH_SLOP;
    if (!controller.pointerDown(point, slop)) return;
    activePointer = event.pointerId;
    // Capture so a pull-back can continue past the canvas edge and over the toolbar or drawer.
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== activePointer) return;
    const point = boardView.clientToBoard(event.clientX, event.clientY);
    if (point) controller.pointerMove(point);
  });
  canvas.addEventListener('pointerup', (event) => finish(event, false));
  canvas.addEventListener('pointercancel', (event) => finish(event, true));
  // Belt and braces for browsers that ignore touch-action: never scroll or open menus from the board.
  canvas.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') controller.cancel();
  });
}

function installDebugApi(boardView: BoardView): void {
  const api: CaromDebugApi = {
    getState: () => ({
      mode: controller.mode,
      paused,
      friction: world.friction,
      tilt: { ...world.tilt },
      time: world.time,
      selectedId: controller.selectedId,
      atRest: world.isAtRest(),
      discs: world.discs.map(({ id, kind, x, y, vx, vy, radius, pocketed }) => ({
        id,
        kind,
        x,
        y,
        vx,
        vy,
        radius,
        pocketed,
      })),
    }),
    boardToClient: (x, y) => boardView.boardToClient(x, y),
    clientToBoard: (x, y) => boardView.clientToBoard(x, y),
  };
  window.__carom = api;
}

function start(): void {
  try {
    view = new BoardView(canvas, world);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    ui.showFatal(`This browser could not start WebGL, which the board needs to draw. (${reason})`);
    syncUi();
    return;
  }
  const boardView = view;
  bindPointer(boardView);
  new ResizeObserver(() => {
    boardView.resize();
    // Resizing clears the drawing buffer; redraw now so toggling the drawer never flashes an empty frame.
    boardView.render(world, controller, 0);
  }).observe(canvas);
  if (import.meta.env.DEV) installDebugApi(boardView);

  let last = performance.now();
  const frame = (now: number) => {
    const elapsed = Math.min((now - last) / 1000, 0.25);
    last = now;
    if (!paused) world.advance(elapsed);
    syncUi();
    boardView.render(world, controller, elapsed);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

start();
