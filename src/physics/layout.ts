import { BASELINE_Y, COIN_MASS, COIN_RADIUS, STRIKER_MASS, STRIKER_RADIUS } from './constants';
import type { DiscKind, DiscSpec } from './world';

/** Small breathing room so racked coins do not start in contact. */
const RACK_SPACING = 1.03;

const coin = (kind: DiscKind, x: number, y: number): DiscSpec => ({
  kind,
  x,
  y,
  radius: COIN_RADIUS,
  mass: COIN_MASS,
});

/** Standard opening rack: red queen in the centre, two hex rings of alternating coins, striker on the south baseline. */
export function createInitialLayout(): DiscSpec[] {
  const d = 2 * COIN_RADIUS * RACK_SPACING;
  const discs: DiscSpec[] = [coin('red', 0, 0)];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 2;
    discs.push(coin(i % 2 === 0 ? 'ivory' : 'black', d * Math.cos(a), d * Math.sin(a)));
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 + Math.PI / 2;
    const r = i % 2 === 0 ? 2 * d : Math.sqrt(3) * d;
    discs.push(coin(i % 2 === 0 ? 'ivory' : 'black', r * Math.cos(a), r * Math.sin(a)));
  }
  discs.push({ kind: 'striker', x: 0, y: -BASELINE_Y, radius: STRIKER_RADIUS, mass: STRIKER_MASS });
  return discs;
}
