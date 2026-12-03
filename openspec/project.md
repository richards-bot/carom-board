# Project Context

## Identity

- **Name:** Carom Board
- **Mission:** A browser sandbox for playing with a wooden carom board: flick, move, change friction, tilt.
- **Target Users:** Anyone on a phone or desktop who wants to push carom pieces around and see believable physics.

## Status

- **Phase:** Initial Dev
- **Codebase:** Greenfield
- **Test Coverage:** Comprehensive for physics/interaction (Vitest); critical UI flows in Playwright

## Technical Context

- **Languages:** TypeScript
- **Frameworks:** Three.js, Vite, Vitest, Playwright
- **Data Stores:** None
- **External Services:** None

## Constraints

- No remote textures or assets; everything is generated locally.
- Physics stays independent of rendering and runs on a fixed timestep.
- Visual tilt and physical tilt come from the same normal (see docs/DECISIONS.md ADR-002).

Full requirements: `docs/SPEC.md`.

## Domain Terminology

| Term | Definition |
|------|------------|
| Counter / coin | One of the 19 small discs (9 black, 9 ivory, 1 red queen) |
| Striker | The larger, heavier disc normally flicked at the counters |
| Rail | The raised wooden edge pieces bounce off |
| Lean | Combined angle of the board from level when both tilt axes are set |
| Slip angle | Lean above which resting pieces slide: atan(friction) |
