import { defineConfig, devices } from '@playwright/test';

const PORT = 5183;
const pixel = devices['Pixel 7'];
const pixelLandscape = devices['Pixel 7 landscape'];

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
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
