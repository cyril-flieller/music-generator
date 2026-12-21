import { defineConfig } from '@playwright/test'

// E2E_PORT moves both previews, for a run next to another checkout that holds the default ports.
const PORT = Number(process.env.E2E_PORT ?? 4173)
// GitHub Pages serves the app under the repo name, a second preview reproduces that path.
const SUBPATH_PORT = PORT + 1
const preview = `npx vite preview --port ${PORT} --strictPort`

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Two browsers at a time locally, so a run leaves the machine usable. CI keeps the default.
  workers: process.env.CI ? undefined : 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  webServer: [
    {
      // CI serves the dist the workflow already built.
      command: process.env.CI ? preview : `npm run build && ${preview}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      command: `npx vite preview --port ${SUBPATH_PORT} --strictPort --bypass-lock --base /music-generator/`,
      url: `http://localhost:${SUBPATH_PORT}/music-generator/`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: 'only-on-failure',
    video: 'off',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'light-1280',
      // CI runs the loudness renders in a job of their own, the UI shards set E2E_NO_LEVELS.
      testIgnore: process.env.E2E_NO_LEVELS ? /demo-levels\.spec\.ts/ : undefined,
      use: { viewport: { width: 1280, height: 900 }, colorScheme: 'light' },
    },
    {
      name: 'dark-375',
      // Audio only, the viewport does not matter: one project is enough.
      testIgnore: /demo-levels\.spec\.ts/,
      use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, colorScheme: 'dark' },
    },
  ],
})
