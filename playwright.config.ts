import { defineConfig } from '@playwright/test'

const PORT = 4173
const preview = `npx vite preview --port ${PORT} --strictPort`

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  webServer: {
    // CI serves the dist the workflow already built.
    command: process.env.CI ? preview : `npm run build && ${preview}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: 'only-on-failure',
    video: 'off',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'light-1280', use: { viewport: { width: 1280, height: 900 }, colorScheme: 'light' } },
    {
      name: 'dark-375',
      use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, colorScheme: 'dark' },
    },
  ],
})
