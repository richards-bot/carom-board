# Carom Board

A wooden carom board you can play with in the browser. Flick the striker or any counter,
drag pieces wherever you like, change how slippery the board is, and tilt it on two axes to
watch everything slide. Built with Three.js, TypeScript and Vite. It works with a mouse or
with touch, in portrait and landscape.

It is a physics sandbox rather than a rules-enforcing game: no turns, scores or fouls.

## Requirements

- Node.js 20 or newer (developed on Node 22) and npm
- A browser with WebGL 2

## Start

```bash
npm install
npm run dev        # http://localhost:5173
```

## Build

```bash
npm run build      # type-checks, then writes a static site to dist/
npm run preview    # serve dist/ locally
```

`dist/` is fully static and uses relative paths, so it can be served from any folder.

## Test

```bash
npm test           # Vitest: physics, tilt maths, interaction logic (no browser needed)
npm run coverage   # same, with coverage thresholds for src/physics and src/interaction
npm run typecheck  # tsc --noEmit

npx playwright install chromium   # once, downloads the test browser
npm run e2e        # Playwright: desktop, mobile portrait and mobile landscape
npm run ci         # build + unit + e2e
```

The browser tests start the dev server themselves on port 5183 and drive the board with real
mouse and touch gestures. They ask headless Chromium to use the machine's GPU; without one it
falls back to CPU rendering, which is slow. If the suite times out on a machine with no GPU,
run `CAROM_E2E_SOFTWARE_GL=1 npm run e2e` to run it serially.

There is no lint script: the project has no ESLint setup. `tsc` runs in strict mode with
unused-code checks as the static gate.

## How to play

| Control | What it does |
|---|---|
| **Flick** (default) | Tap a piece to select it (the striker starts selected). Press and pull back like a slingshot, then release. The arrow shows direction, its length and colour show power, and the dots show the path to the first rail. You can start the pull on the piece or on any empty part of the board. `Esc` cancels. |
| **Move** | Drag any piece to a new spot. It pushes neighbours aside. Drop it on a pocket to sink it. |
| **Pause / Resume** | Freezes the physics. You can still move pieces while paused. |
| **Return** | Puts sunk pieces back near where they started. |
| **Settings** | Opens the drawer with the controls below (bottom sheet in portrait, side drawer in landscape). The board shrinks to stay fully visible beside it. Close it with **Close**, `Esc` or the Settings button and the board takes the whole screen again. |
| **Reset layout** | Re-racks everything. Tilt and friction stay as they are. |
| **Friction** | 0.02 (very slick) to 0.50 (sticky). Default 0.12. |
| **Board tilt** | North/south and east/west, each up to 15 degrees either way, independently, so diagonals work. **Level** zeroes both. |

Tilt signs: "north down" means the far edge drops and pieces slide away from you; "east
down" means the right edge drops and pieces slide right. The compass arrow points downhill.

Pieces at rest do not move on a gentle slope. They start to slide once the lean passes the
slip angle for the current friction (6.8 degrees at the default). The note under the tilt
sliders tells you the slip angle and whether the board is past it. To see small tilts move
resting pieces, lower the friction.

## How it is put together

- `src/physics/`: fixed-timestep (480 Hz) 2D disc physics with no rendering or DOM
  dependencies, so tests step it directly.
- `src/interaction/`: turns board-space pointer positions into select, flick and move actions.
- `src/render/`: Three.js scene. Wood grain, board markings and piece faces are painted onto
  canvases at start-up; nothing is downloaded.
- `src/ui/`: toolbar and settings drawer bindings, and status text.
- `docs/SPEC.md` has the requirements; `docs/DECISIONS.md` records the design choices.

In dev mode only, `window.__carom` exposes `getState()`, `boardToClient(x, y)` and
`clientToBoard(x, y)` for the browser tests. Production builds do not include it.

## Honest limitations

- **Not a game.** No rules, turns, scoring, fouls or opponent.
- **Simplified physics.** Discs are frictionless against each other and the rails (no spin,
  no "english"), pieces cannot tip, jump or stack, and static and sliding friction use the
  same coefficient. Pockets are about 25% wider than regulation to be forgiving on phones.
- **Pocketing is instant.** A piece is captured the moment its centre is over the hole,
  whatever its speed.
- **Visual tilt is exact, the pedestal is not.** The board leans by precisely the angle the
  physics uses, but the stand under it is decorative and mostly hidden.
- **Board play is pointer-only.** Buttons and sliders work from the keyboard and are
  labelled for screen readers, but aiming and dragging on the canvas need a mouse or touch.
- **One pointer at a time.** A second finger is ignored; there is no pinch-zoom or camera
  control, and the camera angle is fixed.
- **Small landscape phones scroll the settings drawer.** On a phone held sideways the drawer
  is taller than the screen, so Level and Reset layout need a short scroll inside it.
- **Hints hide while the drawer is open on small screens.** There is no spare margin for
  them next to the shrunken board; they return when the drawer closes.
- **Slow without a GPU.** With software WebGL the scene renders at roughly 10 fps. The
  physics stays correct but runs slower than real time if frames take longer than 0.1 s.
- **Tested in Chromium only.** The Playwright suite uses desktop Chrome and Pixel 7
  emulation. Firefox, Safari and real iOS/Android devices have not been tested.
- **No sound, no saved state.** Reloading the page resets everything.
