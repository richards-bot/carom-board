# CLAUDE.md

## Project Overview

**What:** Mobile-friendly Three.js simulator of a wooden carom board (flick/move pieces, adjustable friction and two-axis tilt). Physics sandbox, not a rules engine.
**Stack:** TypeScript, Three.js, Vite, Vitest, Playwright (npm). Static client-side app, no backend.
**Status:** Active development

## Commands

```
npm run dev          # Dev server (http://localhost:5173)
npm run build        # Type-check + production build to dist/
npm test             # Vitest unit tests (physics, tilt, interaction)
npm run coverage     # Unit tests with coverage thresholds
npm run typecheck    # tsc --noEmit
npm run e2e          # Playwright desktop + mobile (needs: npx playwright install chromium)
npm run ci           # build + test + e2e
```

There is no `lint` script (no ESLint configured); strict `tsc` is the static gate.

## Structure

```
src/
  physics/        # Fixed-timestep 2D simulation: no DOM, no three.js
  interaction/    # Pointer -> world actions (select/flick/move): no DOM
  render/         # Three.js scene, procedural textures, aim overlay
  ui/             # DOM control bindings and status text
  main.ts         # Wiring, pointer events, render loop, DEV-only debug API
tests/unit/       # Vitest
tests/e2e/        # Playwright (desktop, mobile-portrait, mobile-landscape)
docs/             # SPEC.md, DECISIONS.md
docs/templates/   # Task / review / scenario templates
plans/current/    # Active execution briefs
openspec/specs/   # Feature specifications
```

## Project conventions

- Board axes: +x east, +y north, metres. Tilt: positive `ns` lowers north, positive `ew` lowers east.
- Physics must stay free of rendering/DOM imports so tests can step it directly.
- The renderer and the physics must both derive tilt from `tiltNormal()` in `src/physics/tilt.ts`.
- No remote assets: textures are generated procedurally in `src/render/textures.ts`.
- `window.__carom` is DEV-only; never reference it from production code paths.
- This repo has no git remote yet and bd git hooks are intentionally not installed; "push" steps below apply once a remote exists.

## Naming

- **Files:** kebab-case (`user-service.ts`)
- **Classes/Types:** PascalCase (`UserService`)
- **Functions/Vars:** camelCase (`getUserById`)
- **Constants:** SCREAMING_SNAKE (`MAX_RETRY_COUNT`)
- **Booleans:** is/has/should prefix

## Operating Model

- **OpenSpec** defines what to build (requirements, acceptance criteria, decisions)
- **Beads** tracks how work executes (queue, dependencies, progress)
- **Human checkpoint approvals** gate transitions between major phases

## Beads — MANDATORY (enforced by hooks)

**STOP. Do not write or edit code without an active beads issue.**

### Before ANY code change

1. Run `bd list` to see current issues
2. If no in-progress issue exists:
   - Pick one: `bd ready` (shows unblocked issues)
   - Or create one: `bd create "description" -p <priority> --json`
3. Mark it active: `bd update <id> --status in_progress`

### During work

- **Commit after every meaningful change** — don't batch all changes into one commit at the end
- Commit with issue ID: `git commit -m "type(scope): description (bd-xxx)"`
- Sync periodically: `bd sync`

### When done

1. Close the issue: `bd close <id> --reason "Completed" --json`
2. Sync: `bd sync`
3. Run tests before finishing

### Critical rules

- NEVER use `bd edit` (interactive — agents cannot use it)
- Use `bd update <id> --title/--description/--notes` instead
- Always use `--json` flag when creating/querying for structured output
- Run `bd sync` after making issue changes
- Include issue ID `(bd-xxx)` in commit messages

Types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`

## Execution Loop (default)

1. Read active OpenSpec artifact (`openspec/changes/*` preferred, else `openspec/specs/*`)
2. Start/pick a bead and mark `in_progress`
3. For non-trivial work, create or update a brief in `plans/current/` or `docs/templates/task-brief.md`
4. Implement one thin vertical slice with outside-in tests
5. Run verification (`test`, `lint`, `typecheck`, scenarios where available)
6. Run a second-pass review using `docs/templates/review-prompt.md`
7. Checkpoint summary for human approval at phase boundary
8. Commit with `(bd-xxx)`, sync beads, continue or close

## Git

Commit format: `type(scope): description (bd-xxx)`
Branch naming: `feature/*`, `fix/*` from `main`

## Do Not Modify

- `package-lock.json` manually
- `.env` files
- `infrastructure/` without explicit request

## Always

- Follow outside-in test order: acceptance/E2E -> integration -> unit
- Prefer scenario-based verification for critical flows, not just low-level tests
- Run tests before marking work complete
- Update `docs/DECISIONS.md` for architectural changes
- Keep bead notes linked to spec paths (`Spec source: openspec/...`)
- Run `bd sync` before ending a session

## Context Files

- `docs/SPEC.md` - Project specification
- `docs/DECISIONS.md` - Architecture decisions
- `openspec/specs/` - Feature specifications
