import { defineConfig, devices } from '@playwright/test';

const PORT = 5183;
const pixel = devices['Pixel 7'];
const pixelLandscape = devices['Pixel 7 landscape'];

/**
 * Headless Chromium defaults to SwiftShader (CPU) WebGL, which renders this scene at
 * roughly 10 fps. These flags let it use a real GPU through Vulkan when one exists and
 * fall back to SwiftShader otherwise. Set CAROM_E2E_SOFTWARE_GL=1 to force the CPU path;
 * the suite then runs serially because parallel software rendering starves the sim.
 */
const softwareGl = process.env.CAROM_E2E_SOFTWARE_GL === '1';
const gpuArgs = softwareGl ? [] : ['--enable-gpu', '--use-angle=vulkan', '--ignore-gpu-blocklist'];

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: softwareGl ? 1 : 3,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    launchOptions: { args: gpuArgs },
  },
  // E2E runs against the dev server so the DEV-only debug API is present.
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'mobile-portrait', use: { ...pixel } },
    { name: 'mobile-landscape', use: { ...pixelLandscape } },
  ],
});
