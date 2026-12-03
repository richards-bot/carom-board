# Carom Board Simulator: Specification

> Status: Implemented (v0.1.0) | Updated: 2026-12-03

## Summary

A single-page, mobile-friendly simulator of a wooden carom board, rendered with Three.js.
The user flicks or freely repositions the counters and striker, and can change the board's
friction and tilt to see how the pieces respond. It is a physics sandbox, not a rules engine:
there are no turns, scores or fouls.

## Scope

**In:** board rendering, disc physics, pockets, flick and move interaction (mouse and touch),
friction and two-axis tilt controls, pause, reset, responsive layout, automated tests.

**Out:** game rules and scoring, multiplayer, AI opponents, sound, persistence, disc spin,
keyboard-driven play on the board itself, any network access or remote assets.

## Conventions

| Thing | Convention |
|---|---|
| Units | metres, kilograms, seconds |
| Board axes | origin at board centre; **+x = east**, **+y = north**. On screen, north is the far side. |
| North/south tilt | degrees; **positive lowers the north edge** (pieces slide toward +y), negative lowers the south edge |
| East/west tilt | degrees; **positive lowers the east edge** (pieces slide toward +x), negative lowers the west edge |
| Friction | Coulomb coefficient `mu` between piece and board |

## Functional Requirements

### FR1: Board and pieces
- [x] Square wooden playing surface (0.74 m) with raised rails, four corner pockets and traditional markings.
- [x] 9 black, 9 ivory and 1 red counter in the standard opening rack, plus a larger, heavier striker on the south baseline.
- [x] All wood grain, markings and piece faces are generated procedurally in the browser; no remote or bundled image assets.

### FR2: Physics
- [x] 2D rigid-disc simulation on a **fixed 1/480 s timestep**, independent of rendering (`src/physics/`), driven by an accumulator with a 0.1 s frame clamp.
- [x] Mass-weighted disc-disc impulses with restitution; overlapping discs are separated; resting contacts do not bounce so piles settle.
- [x] Rails reflect pieces with energy loss; pieces never leave the board.
- [x] Coulomb sliding friction: deceleration `mu * g * cos(lean)`; friction never reverses motion.
- [x] A piece whose centre enters a pocket circle is captured and removed from play.

### FR3: Tilt
- [x] Independent north/south and east/west tilt, each -15 to +15 degrees in 0.5 degree steps; any combination (diagonals) is allowed.
- [x] In-plane gravity is `g * (n.x, n.y)` and the normal load is `g * n.z`, where `n` is the unit normal of the plane `z = -x*tan(ew) - y*tan(ns)`.
- [x] The rendered board is rotated to that **same normal**, so what the user sees leaning is what the physics uses.
- [x] At zero tilt the in-plane acceleration is exactly zero (equilibrium).
- [x] Resting pieces hold below the slip angle `atan(mu)` and slide above it; the UI states the slip angle and whether the current lean exceeds it.
- [x] A **Level** button returns both axes to zero. The board starts level.

### FR4: Friction control
- [x] Slider from 0.02 to 0.50, default **0.12** (slip angle 6.8 degrees; a full-power shot crosses the board several times).
- [x] Changes take effect immediately on moving and resting pieces.

### FR5: Interaction
- [x] **FLICK mode** (default): tap any counter or the striker to select it (the striker starts selected). Press and pull back, slingshot style; a live preview shows shot direction (arrow plus dotted guide to the first rail), power (arrow length and colour, percentage bar) and the pull band. Release to shoot; releasing inside the dead zone only selects. `Esc` cancels.
- [x] With a piece selected, the pull may start on the piece or on any empty part of the board, so small pieces do not need to be hit precisely.
- [x] **MOVE mode**: drag any piece anywhere on the board. A held piece ignores physics, is clamped to the rails, and pushes neighbours aside rather than overlapping them. Dropping a piece on a pocket sinks it.
- [x] Mouse and touch both work through Pointer Events; touch gets a larger grab radius. The gesture continues outside the canvas via pointer capture.
- [x] Interacting with the canvas never scrolls, zooms or selects the page.

### FR6: Session controls
- [x] Pause / Resume freezes and continues the simulation. MOVE still works while paused.
- [x] **Reset layout** re-racks every piece (tilt and friction are kept).
- [x] **Return pocketed** puts sunk pieces back at, or as near as possible to, their opening positions.
- [x] A tally shows how many pieces of each colour are pocketed.

### FR7: Responsive, accessible UI
- [x] The board takes all the space the toolbar leaves. Portrait: a one-row toolbar above the board. Landscape: a narrow toolbar rail left of it. The whole board is always visible and centred.
- [x] The toolbar holds Flick, Move, Pause, Return and Settings. Friction, tilt, Level and Reset layout live in the Settings drawer: a bottom sheet in portrait, a side drawer in landscape.
- [x] The closed drawer is `hidden` and reserves no space. The open drawer sits beside the board (which shrinks to stay fully visible) and never covers it, so touches in the drawer cannot reach pieces.
- [x] The drawer is a labelled non-modal `dialog`: opening moves focus to its Close button; Close, `Esc` or the Settings button close it and return focus to Settings (`aria-expanded` tracks state).
- [x] Every control is a native button or range input with a label; toggle state uses `aria-pressed`; hints and tilt status use polite live regions; buttons are at least 44 px tall.
- [x] Short instructions overlay the margin around the board and change with the current mode and gesture. On small screens they are hidden while the drawer is open.

## Non-Functional

- **Determinism:** identical inputs produce identical physics results regardless of frame rate.
- **Performance:** 20 discs at 480 Hz is trivial; rendering is one draw of a small scene with a single 1024 px shadow map.
- **Security/privacy:** static client-side app; no network requests after load, no storage, no user data.
- **Debug API:** `window.__carom` (state snapshot and coordinate conversion) exists only in Vite dev mode and is absent from production bundles.

## Architecture

```
src/
  physics/       constants, tilt maths, opening layout, World (fixed-step simulation); no DOM, no three.js
  interaction/   InteractionController: board-space pointer input -> world actions; no DOM
  render/        procedural textures, board/disc meshes, aim overlay, BoardView (camera, tilt, picking)
  ui/            DOM control bindings and status text
  main.ts        wiring, pointer events, render loop, dev-only debug API
tests/unit/      Vitest: physics, tilt maths, controller, lean readout
tests/e2e/       Playwright: desktop, mobile portrait, mobile landscape
```

## Verification

| Requirement | Unit (`npm test`) | Browser (`npm run e2e`) |
|---|---|---|
| Disc collisions, no tunnelling, stable piles | `world.test.ts` | |
| Rail bounce, stays in bounds | `world.test.ts` | layout test checks board on screen |
| Higher friction reduces travel | `world.test.ts` | friction slider test |
| Signed tilt on both axes, diagonals, zero-tilt equilibrium | `world.test.ts`, `tilt.test.ts`, `lean.test.ts` | tilt test, startup test |
| Visual tilt matches physics | `tilt.test.ts` (shared normal) | tilt test (canvas pixels change) |
| Pockets, return, reset | `world.test.ts` | pockets test |
| Flick and move | `controller.test.ts` | flick, select-then-flick and move tests (mouse and touch) |
| Pause / resume | | pause test |
| No page scroll, large labelled controls, both orientations | | board-fills-viewport test, scroll checks |
| Board grows with drawer closed; drawer accessibility | | drawer layout test, drawer dialog test |
| Input stays accurate after drawer toggles and resizes; drawer drags never touch pieces | | resize/toggle test, drawer drag test |

## Known Limitations

See the README's "Honest limitations" section.
