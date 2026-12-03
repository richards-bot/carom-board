import * as THREE from 'three';
import { BASELINE_Y, BOARD_HALF, COIN_RADIUS } from '../physics/constants';
import type { DiscKind } from '../physics/world';

/** Small deterministic PRNG so the procedural wood looks the same on every load. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is unavailable; cannot generate textures');
  return ctx;
}

interface WoodOptions {
  base: string;
  dark: string;
  light: string;
  seed: number;
  grainLines: number;
}

/** Paints wood grain running along the canvas x axis: broad tonal bands, wavy grain lines, then pores. */
function paintWood(ctx: CanvasRenderingContext2D, opts: WoodOptions): void {
  const { width: w, height: h } = ctx.canvas;
  const rand = mulberry32(opts.seed);
  ctx.fillStyle = opts.base;
  ctx.fillRect(0, 0, w, h);

  const BANDS = 14;
  for (let i = 0; i < BANDS; i++) {
    const y = rand() * h;
    const thickness = h * (0.03 + rand() * 0.12);
    const band = ctx.createLinearGradient(0, y - thickness, 0, y + thickness);
    const tone = rand() > 0.5 ? opts.dark : opts.light;
    band.addColorStop(0, 'rgba(0,0,0,0)');
    band.addColorStop(0.5, tone);
    band.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.1 + rand() * 0.14;
    ctx.fillStyle = band;
    ctx.fillRect(0, y - thickness, w, thickness * 2);
  }

  const SEGMENT = 8;
  for (let i = 0; i < opts.grainLines; i++) {
    const y0 = rand() * h;
    const amp1 = h * (0.002 + rand() * 0.012);
    const amp2 = h * (0.001 + rand() * 0.004);
    const f1 = (0.5 + rand() * 2.5) / w;
    const f2 = (4 + rand() * 8) / w;
    const p1 = rand() * Math.PI * 2;
    const p2 = rand() * Math.PI * 2;
    ctx.globalAlpha = 0.05 + rand() * 0.2;
    ctx.strokeStyle = rand() > 0.3 ? opts.dark : opts.light;
    ctx.lineWidth = 0.4 + rand() * 1.8;
    ctx.beginPath();
    for (let x = 0; x <= w; x += SEGMENT) {
      const y = y0 + Math.sin(x * f1 * Math.PI * 2 + p1) * amp1 + Math.sin(x * f2 * Math.PI * 2 + p2) * amp2;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const PORES = Math.round((w * h) / 220);
  ctx.strokeStyle = opts.dark;
  ctx.lineWidth = 1;
  for (let i = 0; i < PORES; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.globalAlpha = 0.04 + rand() * 0.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 2 + rand() * 9, y + (rand() - 0.5));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function finish(ctx: CanvasRenderingContext2D, anisotropy: number): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

const LINE_COLOR = '#2a170c';
const ACCENT_RED = '#a3262b';

/** Traditional carom markings, drawn in board metres with the origin at the centre and +y pointing south. */
function paintMarkings(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = LINE_COLOR;
  ctx.lineCap = 'round';
  const baselineHalf = 0.2;
  for (let side = 0; side < 4; side++) {
    ctx.save();
    ctx.rotate((side * Math.PI) / 2);
    ctx.lineWidth = 0.0032;
    ctx.beginPath();
    ctx.moveTo(-baselineHalf, BASELINE_Y + COIN_RADIUS);
    ctx.lineTo(baselineHalf, BASELINE_Y + COIN_RADIUS);
    ctx.stroke();
    ctx.lineWidth = 0.0012;
    ctx.beginPath();
    ctx.moveTo(-baselineHalf, BASELINE_Y - COIN_RADIUS);
    ctx.lineTo(baselineHalf, BASELINE_Y - COIN_RADIUS);
    ctx.stroke();
    for (const end of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(end * (baselineHalf + COIN_RADIUS * 0.2), BASELINE_Y, COIN_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = ACCENT_RED;
      ctx.fill();
      ctx.lineWidth = 0.0016;
      ctx.stroke();
    }
    // Corner guide arrow pointing at the pocket.
    ctx.rotate(Math.PI / 4);
    ctx.lineWidth = 0.0018;
    ctx.beginPath();
    ctx.moveTo(0, 0.2);
    ctx.lineTo(0, 0.425);
    ctx.moveTo(-0.012, 0.405);
    ctx.lineTo(0, 0.425);
    ctx.lineTo(0.012, 0.405);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0.2 + 0.03, 0.03, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();
    ctx.restore();
  }

  const CENTRE_RADIUS = 0.085;
  const POINTS = 8;
  ctx.beginPath();
  for (let i = 0; i < POINTS * 2; i++) {
    const r = i % 2 === 0 ? CENTRE_RADIUS : CENTRE_RADIUS * 0.42;
    const a = (i * Math.PI) / POINTS;
    ctx.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(163, 38, 43, 0.16)';
  ctx.fill();
  ctx.lineWidth = 0.0012;
  ctx.stroke();
  ctx.lineWidth = 0.0028;
  ctx.beginPath();
  ctx.arc(0, 0, CENTRE_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, COIN_RADIUS * 1.05, 0, Math.PI * 2);
  ctx.fillStyle = ACCENT_RED;
  ctx.fill();
  ctx.lineWidth = 0.0014;
  ctx.stroke();
}

/** Pale maple playing surface with markings. North is at the top of the image. */
export function createSurfaceTexture(anisotropy: number): THREE.CanvasTexture {
  const SIZE = 1024;
  const ctx = makeCanvas(SIZE, SIZE);
  paintWood(ctx, { base: '#e2bd84', dark: '#a97843', light: '#f6dfb2', seed: 7, grainLines: 220 });
  const vignette = ctx.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.3, SIZE / 2, SIZE / 2, SIZE * 0.75);
  vignette.addColorStop(0, 'rgba(60, 30, 10, 0)');
  vignette.addColorStop(1, 'rgba(60, 30, 10, 0.22)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.save();
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.scale(SIZE / (2 * BOARD_HALF), SIZE / (2 * BOARD_HALF));
  paintMarkings(ctx);
  ctx.restore();
  return finish(ctx, anisotropy);
}

/** Dark walnut for the rails and board body. */
export function createFrameTexture(anisotropy: number): THREE.CanvasTexture {
  const ctx = makeCanvas(1024, 128);
  paintWood(ctx, { base: '#6b3a1c', dark: '#2e1508', light: '#9a5c30', seed: 23, grainLines: 90 });
  return finish(ctx, anisotropy);
}

const DISC_STYLES: Record<DiscKind, { base: string; ring: string; inlay: string }> = {
  ivory: { base: '#efe3c6', ring: '#b9a67c', inlay: '#fbf4e2' },
  black: { base: '#2a2522', ring: '#5b524b', inlay: '#171412' },
  red: { base: '#b6272d', ring: '#6e1217', inlay: '#d8474b' },
  striker: { base: '#f3efe6', ring: '#2c5f9e', inlay: '#d9e6f5' },
};

/** Turned-wood look for the top face of a piece: concentric grooves, plus a star on the striker. */
export function createDiscTexture(kind: DiscKind, anisotropy: number): THREE.CanvasTexture {
  const SIZE = 256;
  const ctx = makeCanvas(SIZE, SIZE);
  const style = DISC_STYLES[kind];
  const c = SIZE / 2;
  ctx.fillStyle = style.base;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = style.inlay;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = style.ring;
  for (const [radius, width] of [
    [0.9, 5],
    [0.74, 3],
    [0.52, 4],
    [0.2, 3],
  ]) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(c, c, c * radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (kind === 'striker') {
    const POINTS = 6;
    ctx.fillStyle = style.ring;
    ctx.beginPath();
    for (let i = 0; i < POINTS * 2; i++) {
      const r = c * (i % 2 === 0 ? 0.46 : 0.2);
      const a = (i * Math.PI) / POINTS;
      ctx.lineTo(c + Math.sin(a) * r, c + Math.cos(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }
  return finish(ctx, anisotropy);
}

export const DISC_SIDE_COLORS: Record<DiscKind, string> = {
  ivory: DISC_STYLES.ivory.base,
  black: DISC_STYLES.black.base,
  red: DISC_STYLES.red.base,
  striker: DISC_STYLES.striker.base,
};
