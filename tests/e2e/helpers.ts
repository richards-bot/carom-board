import { expect, type Page } from '@playwright/test';
import type { DebugDisc, DebugState } from '../../src/debug-api';

export interface Pt {
  x: number;
  y: number;
}

/** Open the app and wait for the DEV-only debug API; fails the test on any page error. */
export async function openApp(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    // Headless software GL emits driver performance chatter that is not an app fault.
    if (message.type() === 'error' && !message.text().includes('GL Driver Message')) errors.push(message.text());
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__carom !== undefined);
  return errors;
}

export const getState = (page: Page): Promise<DebugState> => page.evaluate(() => window.__carom!.getState());

export async function getDisc(page: Page, match: (d: DebugDisc) => boolean): Promise<DebugDisc> {
  const disc = (await getState(page)).discs.find(match);
  if (!disc) throw new Error('No disc matched');
  return disc;
}

export const striker = (page: Page) => getDisc(page, (d) => d.kind === 'striker');
export const discById = (page: Page, id: number) => getDisc(page, (d) => d.id === id);

export const toClient = (page: Page, board: Pt): Promise<Pt> =>
  page.evaluate(({ x, y }) => window.__carom!.boardToClient(x, y), board);

/**
 * A real pointer gesture between two screen points: touch (via CDP, so the browser
 * synthesises genuine touch-type pointer events) on mobile projects, mouse on desktop.
 * `beforeRelease` runs while the pointer is still down.
 */
export async function dragOnScreen(
  page: Page,
  isMobile: boolean,
  from: Pt,
  to: Pt,
  beforeRelease?: () => Promise<void>,
): Promise<void> {
  const STEPS = 8;
  const at = (i: number) => ({
    x: from.x + ((to.x - from.x) * i) / STEPS,
    y: from.y + ((to.y - from.y) * i) / STEPS,
  });
  if (!isMobile) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= STEPS; i++) await page.mouse.move(at(i).x, at(i).y);
    await beforeRelease?.();
    await page.mouse.up();
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, points: Pt[]) =>
    cdp.send('Input.dispatchTouchEvent', {
      type: type as 'touchStart',
      touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: 1 })),
    });
  await touch('touchStart', [from]);
  for (let i = 1; i <= STEPS; i++) await touch('touchMove', [at(i)]);
  await beforeRelease?.();
  await touch('touchEnd', []);
  await cdp.detach();
}

/** The same gesture between two board points (metres). */
export async function dragOnBoard(
  page: Page,
  isMobile: boolean,
  fromBoard: Pt,
  toBoard: Pt,
  beforeRelease?: () => Promise<void>,
): Promise<void> {
  await dragOnScreen(page, isMobile, await toClient(page, fromBoard), await toClient(page, toBoard), beforeRelease);
}

export const settingsDrawer = (page: Page) => page.getByRole('dialog', { name: 'Settings' });

/** Friction, tilt and Reset layout live in the Settings drawer, which starts closed. */
export async function openSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(settingsDrawer(page)).toBeVisible();
}

export async function tapOnBoard(page: Page, isMobile: boolean, board: Pt): Promise<void> {
  const p = await toClient(page, board);
  if (isMobile) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

export async function expectNoScroll(page: Page): Promise<void> {
  const scroll = await page.evaluate(() => ({
    x: window.scrollX,
    y: window.scrollY,
    overflowY: document.documentElement.scrollHeight - window.innerHeight,
    overflowX: document.documentElement.scrollWidth - window.innerWidth,
  }));
  expect(scroll).toEqual({ x: 0, y: 0, overflowY: 0, overflowX: 0 });
}
