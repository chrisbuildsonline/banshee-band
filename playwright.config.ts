import { defineConfig, devices } from '@playwright/test';

// Own ports so other repos' dev servers on 5173 never block or leak into e2e: the dev server on 5287, and a
// production build under `vite preview` on 5288 for the service worker and offline tests.
const url = 'http://localhost:5287';
const preview = 'http://localhost:5288';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: true,
  reporter: 'list',
  use: {
    baseURL: url,
  },
  projects: [
    // hasTouch: the station counts phone vibration only on a touch device, and these specs test that path.
    { name: 'chromium', testIgnore: /offline\.spec\.ts/, use: { ...devices['Desktop Chrome'], hasTouch: true } },
    { name: 'offline', testMatch: /offline\.spec\.ts/, use: { ...devices['Desktop Chrome'], baseURL: preview } },
  ],
  webServer: [
    {
      command: 'bun run dev --port 5287',
      url,
      // Every parallel test pairs from 127.0.0.1, so the per-client room cap would refuse some of them.
      env: { BANSHEE_ROOMS_PER_CLIENT: '64' },
      reuseExistingServer: false,
    },
    {
      command: 'bun run build && bunx vite preview --port 5288 --strictPort',
      url: preview,
      env: { BANSHEE_ROOMS_PER_CLIENT: '64' },
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
