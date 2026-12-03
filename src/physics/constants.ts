/** All lengths are metres, masses kilograms, times seconds. Board coordinates: +x east, +y north, origin at centre. */

export const BOARD_HALF = 0.37;
export const COIN_RADIUS = 0.0159;
export const STRIKER_RADIUS = 0.0207;
export const COIN_MASS = 0.0055;
export const STRIKER_MASS = 0.015;

/** Slightly wider than a regulation pocket so the simulator is forgiving on small screens. */
export const POCKET_RADIUS = 0.028;
const POCKET_OFFSET = BOARD_HALF - POCKET_RADIUS;
export const POCKETS: ReadonlyArray<{ x: number; y: number }> = [
  { x: POCKET_OFFSET, y: POCKET_OFFSET },
  { x: -POCKET_OFFSET, y: POCKET_OFFSET },
  { x: -POCKET_OFFSET, y: -POCKET_OFFSET },
  { x: POCKET_OFFSET, y: -POCKET_OFFSET },
];

export const GRAVITY = 9.81;

/** 480 Hz keeps the fastest closing speed well under one coin radius per step (no tunnelling). */
export const FIXED_DT = 1 / 480;
export const MAX_FRAME_TIME = 0.1;
export const MAX_SPEED = 8;

export const DISC_RESTITUTION = 0.92;
export const WALL_RESTITUTION = 0.7;
/** Contacts closing slower than this are treated as resting (no bounce) so piles settle. */
export const REST_CONTACT_SPEED = 0.06;
export const SOLVER_ITERATIONS = 4;
export const REST_SPEED = 1e-4;

export const MIN_FRICTION = 0.02;
export const MAX_FRICTION = 0.5;
export const DEFAULT_FRICTION = 0.12;

export const MAX_TILT_DEG = 15;

export const MAX_FLICK_SPEED = 4.5;
/** Pull-back distance (board metres) that maps to 100% power. */
export const MAX_PULL = 0.16;
/** Pulls shorter than this are treated as a tap (select only). */
export const PULL_DEADZONE = 0.012;

export const BASELINE_Y = BOARD_HALF - 0.116;
