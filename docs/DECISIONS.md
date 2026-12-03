# Architecture Decision Log

Record significant technical decisions here. AI agents read this to understand why things are the way they are.

## Template

```markdown
## ADR-XXX: [Title]

**Date:** YYYY-MM-DD | **Status:** Proposed | Accepted | Deprecated | Superseded by ADR-XXX

### Context
[Why are we making this decision?]

### Decision
[What did we decide?]

### Options Considered
- **Option A:** [Pros] / [Cons]
- **Option B:** [Pros] / [Cons]

### Consequences
[What becomes easier or harder?]
```

---

## Decisions

## ADR-001: Physics is a standalone fixed-timestep module

**Date:** 2026-12-03 | **Status:** Accepted

### Context
The simulation must be testable without a browser and behave the same at any frame rate.

### Decision
`src/physics/World` is a hand-written 2D disc simulation stepping at a fixed 1/480 s, fed by an accumulator (`advance`) with a 0.1 s frame clamp. It imports nothing from three.js or the DOM.

### Options Considered
- **Hand-written solver:** ~300 lines, deterministic, exactly the behaviour needed (discs, four walls, pockets) / we own the bugs.
- **Physics library (Rapier, Matter, cannon-es):** more features / large dependency for 20 discs, harder to make deterministic and to test tilt and friction in isolation.

### Consequences
Unit tests step the world directly. 480 Hz keeps the worst closing speed under one coin radius per step, so no continuous collision detection is needed. No spin or disc-disc friction.

## ADR-002: Tilt is defined by one surface normal shared by physics and rendering

**Date:** 2026-12-03 | **Status:** Accepted

### Context
Two independent tilt sliders must change what is drawn and how pieces accelerate, and the two must never disagree, including on diagonals.

### Decision
The surface is the plane `z = -x*tan(ew) - y*tan(ns)`. `tiltNormal()` returns its unit normal `n`. Physics uses in-plane gravity `g*(n.x, n.y)` and normal load `g*n.z`; the renderer rotates the board group so its up vector is `n`. Positive `ns` lowers north, positive `ew` lowers east.

### Options Considered
- **Shared normal:** one source of truth, exact for combined tilts / slider degrees are slopes along each axis, so the combined lean is a little larger than either slider value.
- **Two sequential Euler rotations + `g*sin` per axis:** simpler to explain / rotation order makes visuals and physics diverge on diagonals.

### Consequences
A single-axis tilt of `a` degrees gives exactly `g*sin(a)`. The UI reports the combined lean and downhill compass direction.

## ADR-003: Coulomb friction with a slip angle

**Date:** 2026-12-03 | **Status:** Accepted

### Context
The friction slider must visibly change damping, and tilt must drive motion.

### Decision
Friction removes `mu * g * cos(lean) * dt` of speed per step and can stop but never reverse a piece. The same rule holds resting pieces until the lean exceeds `atan(mu)`.

### Options Considered
- **Coulomb:** physically honest, stopping distance `v^2 / (2 mu g)` / small tilts do nothing to resting pieces at higher friction, which can surprise users.
- **Viscous damping (`v *= k`):** any tilt always moves pieces / pieces never truly stop and travel distance feels wrong.

### Consequences
The UI shows the slip angle and whether the current lean exceeds it, so the "nothing moves" case is explained. Default `mu` is 0.12.

## ADR-004: Slingshot flick with a relative anchor

**Date:** 2026-12-03 | **Status:** Accepted

### Context
Coins are about 3 cm on a 74 cm board: tiny on a phone, and a finger on the piece hides the aim line.

### Decision
Pull back to aim; the shot goes opposite the pull, and power scales with pull length (dead zone 12 mm, full power at 160 mm of board travel). The pull is measured from where the pointer went down, not from the piece, so once a piece is selected the gesture can start anywhere on the board.

### Consequences
The finger stays clear of the shot line. A tap selects without shooting. Interaction logic lives in `InteractionController`, in board coordinates, and is unit tested without a DOM.

## ADR-005: Debug API only in dev builds; e2e runs against the dev server

**Date:** 2026-12-03 | **Status:** Accepted

### Decision
`window.__carom` is installed behind `import.meta.env.DEV`. Playwright starts `vite` (dev) so the API exists; `vite build` output does not contain it.

### Consequences
Browser tests can read physics state and convert board points to screen pixels for real gestures. The production bundle itself is not driven by e2e; it is covered by `npm run build` plus the shared source.

## ADR-006: Template bootstrap handling

**Date:** 2026-12-03 | **Status:** Accepted

### Decision
The project started from `claude-code-project-template`. Its git history was moved to `../carom-board-template-history`, `setup.sh` and template-only files were removed, and beads was initialised with `--skip-hooks --skip-agents` so no git hooks or editor integrations were installed. `.claude/hooks.json` is kept as reference but is not active configuration.

## ADR-007: Board-first layout with a non-modal, in-flow settings drawer

**Date:** 2026-12-03 | **Status:** Accepted

### Context
The always-visible control panel took up to half of a phone screen, leaving the board small.

### Decision
A thin toolbar (row in portrait, rail in landscape) keeps Flick, Move, Pause, Return and Settings. Friction, tilt, Level and Reset layout move to a drawer that is `hidden` when closed. When open it is a grid track beside the board, not an overlay, and it is a non-modal `role="dialog"`: focus moves in and is handed back, but is not trapped. Hints and the tally overlay the canvas margin with `pointer-events: none`.

### Options Considered
- **Overlay drawer with backdrop (modal):** board keeps its size / hides the board while you change the tilt that you want to watch, and needs extra guarding so drawer touches never reach the canvas.
- **In-flow, non-modal drawer (chosen):** the whole board stays visible and playable while tuning, nothing is ever behind the drawer / the board resizes on toggle (handled by the existing `ResizeObserver`, plus an immediate redraw to avoid a blank frame).

### Consequences
Closed, the canvas covers over 85% of the viewport in every tested layout. The page is never inert, so there is no focus trap to maintain. Reset layout is one tap further away.

## Quick Reference

| ADR | Title | Status | Date |
|-----|-------|--------|------|
| 001 | Standalone fixed-timestep physics | Accepted | 2026-12-03 |
| 002 | Shared tilt normal | Accepted | 2026-12-03 |
| 003 | Coulomb friction with slip angle | Accepted | 2026-12-03 |
| 004 | Slingshot flick, relative anchor | Accepted | 2026-12-03 |
| 005 | Dev-only debug API | Accepted | 2026-12-03 |
| 006 | Template bootstrap handling | Accepted | 2026-12-03 |
| 007 | Board-first layout, in-flow settings drawer | Accepted | 2026-12-03 |
