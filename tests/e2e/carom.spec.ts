import { expect, test } from '@playwright/test';
import { discById, dragOnBoard, expectNoScroll, getState, openApp, striker, tapOnBoard, toClient } from './helpers';

const speed = (d: { vx: number; vy: number }) => Math.hypot(d.vx, d.vy);

test('starts level, at rest, with default friction and a full rack', async ({ page }) => {
  const errors = await openApp(page);
  const state = await getState(page);
  expect(state.tilt).toEqual({ ns: 0, ew: 0 });
  expect(state.friction).toBeCloseTo(0.12, 9);
  expect(state.mode).toBe('flick');
  expect(state.paused).toBe(false);
  expect(state.atRest).toBe(true);
  const kinds = (k: string) => state.discs.filter((d) => d.kind === k).length;
  expect([kinds('black'), kinds('ivory'), kinds('red'), kinds('striker')]).toEqual([9, 9, 1, 1]);
  expect(state.discs.some((d) => d.pocketed)).toBe(false);

  await expect(page.locator('#hint')).toContainText('FLICK');
  await expect(page.locator('#fatal')).toBeHidden();
  await expect(page.locator('#tilt-ns-out')).toHaveText('Level');
  await expect(page.locator('#tilt-ew-out')).toHaveText('Level');
  await expect(page.locator('#friction-out')).toContainText('0.12');
  await expect(page.getByRole('button', { name: 'Flick' })).toHaveAttribute('aria-pressed', 'true');

  // Zero-tilt equilibrium in the running app: nothing drifts.
  await page.waitForTimeout(400);
  const later = await getState(page);
  expect(later.time).toBeGreaterThan(state.time);
  expect(later.discs.map((d) => [d.x, d.y])).toEqual(state.discs.map((d) => [d.x, d.y]));
  expect(errors).toEqual([]);
});

test('FLICK: pulling back previews power and direction, releasing shoots the striker', async ({ page, isMobile }) => {
  await openApp(page);
  const start = await striker(page);
  // A gentle pull (about 15% power) so the striker stops short of the rack and the result is deterministic.
  await dragOnBoard(page, isMobile, start, { x: start.x, y: start.y - 0.035 }, async () => {
    await expect(page.locator('#aim-readout')).toBeVisible();
    await expect(page.locator('#aim-text')).toHaveText(/^\d+% · heading 0°$/);
    await expect(page.locator('#hint')).toContainText('Release to shoot');
    expect(speed(await striker(page))).toBe(0);
  });
  await expect(page.locator('#aim-readout')).toBeHidden();
  await expect.poll(async () => (await striker(page)).y).toBeGreaterThan(start.y + 0.05);
  await expect.poll(async () => (await getState(page)).atRest).toBe(true);
  const end = await striker(page);
  expect(end.x).toBeCloseTo(start.x, 3);
  expect(end.y).toBeGreaterThan(start.y + 0.05);
  await expectNoScroll(page);
});

test('FLICK: a short tap selects a counter, which can then be flicked from empty board', async ({ page, isMobile }) => {
  await openApp(page);
  const state = await getState(page);
  // Northernmost coin of the rack: nothing between it and the north rail.
  const coin = state.discs.filter((d) => d.kind !== 'striker').sort((a, b) => b.y - a.y)[0];
  await tapOnBoard(page, isMobile, coin);
  await expect.poll(async () => (await getState(page)).selectedId).toBe(coin.id);
  expect(speed(await discById(page, coin.id))).toBe(0);

  // Gentle pull south from empty board: the selected coin (not the striker) glides north and stops.
  await dragOnBoard(page, isMobile, { x: 0.25, y: 0.05 }, { x: 0.25, y: 0.02 });
  await expect.poll(async () => (await discById(page, coin.id)).y).toBeGreaterThan(coin.y + 0.05);
  await expect.poll(async () => (await getState(page)).atRest).toBe(true);
  expect((await discById(page, coin.id)).y).toBeGreaterThan(coin.y + 0.05);
  const s = await striker(page);
  expect(s.y).toBeCloseTo(state.discs.find((d) => d.kind === 'striker')!.y, 6);
});

test('MOVE: drags the striker and a counter to new positions without launching them', async ({ page, isMobile }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Move' }).click();
  await expect(page.locator('#hint')).toContainText('MOVE');
  expect((await getState(page)).mode).toBe('move');

  const s = await striker(page);
  await dragOnBoard(page, isMobile, s, { x: 0.22, y: -0.12 });
  const moved = await striker(page);
  expect(moved.x).toBeCloseTo(0.22, 2);
  expect(moved.y).toBeCloseTo(-0.12, 2);
  expect(speed(moved)).toBe(0);

  const state = await getState(page);
  const coin = state.discs.filter((d) => d.kind !== 'striker').sort((a, b) => b.y - a.y)[0];
  await dragOnBoard(page, isMobile, coin, { x: -0.2, y: 0.22 });
  const movedCoin = await discById(page, coin.id);
  expect(movedCoin.x).toBeCloseTo(-0.2, 2);
  expect(movedCoin.y).toBeCloseTo(0.22, 2);
  expect(speed(movedCoin)).toBe(0);
  await expectNoScroll(page);
});

test('tilt sliders drive gravity on each signed axis, diagonals, and Level restores equilibrium', async ({ page }) => {
  await openApp(page);
  const board = page.locator('#board');
  const levelShot = await board.screenshot();
  const home = await striker(page);

  await page.getByLabel('East / west').fill('12');
  await expect(page.locator('#tilt-ew-out')).toHaveText('12.0° east down');
  await expect(page.locator('#slip-note')).toContainText('toward E');
  expect((await getState(page)).tilt).toEqual({ ns: 0, ew: 12 });
  await expect.poll(async () => (await striker(page)).x).toBeGreaterThan(home.x + 0.05);
  // The board is drawn leaning too, not just simulated.
  expect(Buffer.compare(levelShot, await board.screenshot())).not.toBe(0);

  await page.getByLabel('East / west').fill('-12');
  await expect(page.locator('#tilt-ew-out')).toHaveText('12.0° west down');
  await expect.poll(async () => (await striker(page)).x).toBeLessThan(home.x - 0.05);

  await page.getByRole('button', { name: 'Level' }).click();
  await expect(page.locator('#tilt-ew-out')).toHaveText('Level');
  await expect(page.getByLabel('East / west')).toHaveValue('0');
  await expect.poll(async () => (await getState(page)).atRest).toBe(true);
  await page.getByRole('button', { name: 'Reset layout' }).click();

  await page.getByLabel('North / south').fill('12');
  await expect(page.locator('#tilt-ns-out')).toHaveText('12.0° north down');
  await expect.poll(async () => (await striker(page)).y).toBeGreaterThan(home.y + 0.05);
  await page.getByLabel('North / south').fill('-12');
  await expect(page.locator('#tilt-ns-out')).toHaveText('12.0° south down');
  await expect.poll(async () => (await striker(page)).vy).toBeLessThan(0);

  // Diagonal: north-west corner down.
  await page.getByRole('button', { name: 'Level' }).click();
  await page.getByRole('button', { name: 'Reset layout' }).click();
  await page.getByLabel('North / south').fill('10');
  await page.getByLabel('East / west').fill('-10');
  await expect(page.locator('#slip-note')).toContainText('toward NW');
  await expect
    .poll(async () => {
      const s = await striker(page);
      return s.pocketed || (s.x < home.x - 0.03 && s.y > home.y + 0.03);
    })
    .toBe(true);

  await page.getByRole('button', { name: 'Level' }).click();
  expect((await getState(page)).tilt).toEqual({ ns: 0, ew: 0 });
  await expect(page.getByLabel('North / south')).toHaveValue('0');
});

test('friction slider updates the simulation and the slip-angle readout', async ({ page }) => {
  await openApp(page);
  await page.getByLabel('Friction').fill('0.4');
  await expect(page.locator('#friction-out')).toHaveText('0.40 · sticky');
  await expect(page.locator('#slip-note')).toContainText('21.8°');
  expect((await getState(page)).friction).toBeCloseTo(0.4, 9);

  // At mu = 0.4 a 12 degree lean cannot move resting pieces; at mu = 0.05 it can.
  const home = await striker(page);
  await page.getByLabel('East / west').fill('12');
  await expect(page.locator('#slip-note')).toContainText('friction holds');
  await page.waitForTimeout(400);
  expect((await striker(page)).x).toBe(home.x);
  await page.getByLabel('Friction').fill('0.05');
  await expect(page.locator('#slip-note')).toContainText('pieces slide');
  await expect.poll(async () => (await striker(page)).x).toBeGreaterThan(home.x + 0.05);
});

test('pause freezes physics and resume continues it', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Pause' }).click();
  const resume = page.getByRole('button', { name: 'Resume' });
  await expect(resume).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#paused-badge')).toBeVisible();

  await page.getByLabel('East / west').fill('14');
  const frozen = await getState(page);
  await page.waitForTimeout(400);
  const still = await getState(page);
  expect(still.time).toBe(frozen.time);
  expect(still.discs).toEqual(frozen.discs);

  await resume.click();
  await expect(page.locator('#paused-badge')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Pause' })).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await striker(page)).x).toBeGreaterThan(0.05);
});

test('pockets capture pieces; Return pocketed and Reset layout bring them back', async ({ page, isMobile }) => {
  await openApp(page);
  const initial = await getState(page);
  const returnButton = page.getByRole('button', { name: 'Return pocketed pieces to the board' });
  await expect(returnButton).toBeDisabled();

  await page.getByRole('button', { name: 'Move' }).click();
  const s = await striker(page);
  await dragOnBoard(page, isMobile, s, { x: 0.345, y: 0.345 });
  await expect.poll(async () => (await striker(page)).pocketed).toBe(true);
  await expect(page.locator('#tally')).toContainText('striker');

  await returnButton.click();
  const back = await striker(page);
  expect(back.pocketed).toBe(false);
  expect(back.x).toBeCloseTo(s.x, 6);
  expect(back.y).toBeCloseTo(s.y, 6);
  await expect(returnButton).toBeDisabled();

  await dragOnBoard(page, isMobile, back, { x: -0.345, y: -0.345 });
  await expect.poll(async () => (await striker(page)).pocketed).toBe(true);
  await page.getByRole('button', { name: 'Reset layout' }).click();
  const reset = await getState(page);
  expect(reset.discs.map((d) => [d.x, d.y, d.pocketed])).toEqual(initial.discs.map((d) => [d.x, d.y, d.pocketed]));
});

test('layout fits the viewport with large controls and a canvas that owns its gestures', async ({ page, viewport }) => {
  await openApp(page);
  const { width, height } = viewport!;
  const canvas = (await page.locator('#board').boundingBox())!;
  const panel = (await page.locator('#panel').boundingBox())!;
  for (const box of [canvas, panel]) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 0.5);
  }
  if (width > height) expect(panel.x).toBeGreaterThanOrEqual(canvas.x + canvas.width - 0.5);
  else expect(panel.y).toBeGreaterThanOrEqual(canvas.y + canvas.height - 0.5);
  expect(canvas.width).toBeGreaterThan(200);
  expect(canvas.height).toBeGreaterThan(200);

  // The whole playing surface is on screen, inside the canvas.
  for (const corner of [
    { x: 0.37, y: 0.37 },
    { x: -0.37, y: 0.37 },
    { x: -0.37, y: -0.37 },
    { x: 0.37, y: -0.37 },
  ]) {
    const p = await toClient(page, corner);
    expect(p.x).toBeGreaterThan(canvas.x);
    expect(p.x).toBeLessThan(canvas.x + canvas.width);
    expect(p.y).toBeGreaterThan(canvas.y);
    expect(p.y).toBeLessThan(canvas.y + canvas.height);
  }

  for (const button of await page.locator('#panel button').all()) {
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  for (const slider of await page.locator('#panel input[type=range]').all()) {
    await expect(slider).toHaveAccessibleName(/Friction|North|East/);
  }
  expect(await page.locator('#board').evaluate((el) => getComputedStyle(el).touchAction)).toBe('none');
  await expect(page.locator('#board')).toHaveAttribute('aria-label', /carom board/i);
  await expectNoScroll(page);
});
