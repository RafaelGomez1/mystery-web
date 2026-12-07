import { defineConfig, devices } from '@playwright/test'

// The app is built twice: `e2e` talks to a same-origin API that tests intercept (fake Auth0 config),
// `preview` is the shipped VITE_PREVIEW_MOCK bundle (fixtures, fake session).
const E2E_PORT = 4173
const PREVIEW_PORT = 4174

export const E2E_ORIGIN = `http://localhost:${E2E_PORT}`
export const AUTH0 = { domain: 'e2e-tenant.auth0.test', clientId: 'e2e-client-id', audience: 'https://e2e-api.test' }

// Optional: point at an already-installed Chromium instead of the revision this Playwright version downloads
// (e.g. PLAYWRIGHT_CHROMIUM_EXECUTABLE=~/Library/Caches/ms-playwright/chromium_headless_shell-1248/.../chrome-headless-shell).
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
const launchOptions = executablePath ? { executablePath } : {}

const viewports = {
  phone: { width: 390, height: 844 },
  tablet: { width: 768, height: 1024 },
  desktop: { width: 1280, height: 800 },
  tv: { width: 1920, height: 1080 },
}

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: E2E_ORIGIN, trace: 'retain-on-failure', locale: 'es-ES' },
  projects: [
    ...Object.entries(viewports).map(([name, viewport]) => ({
      name,
      testIgnore: /(smoke|screenshots)\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport, hasTouch: name === 'phone' || name === 'tablet', launchOptions },
      metadata: { kind: name },
    })),
    {
      name: 'phone-webkit',
      testIgnore: /(smoke|screenshots)\.spec\.ts/,
      use: { ...devices['iPhone 14'] },
      metadata: { kind: 'phone' },
    },
    {
      // Multi-device screenshots (`npm run screenshots`); sets its own viewport per test.
      name: 'screenshots',
      testMatch: /screenshots\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], launchOptions },
      metadata: { kind: 'desktop' },
    },
    {
      name: 'preview-smoke',
      testMatch: /smoke\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${PREVIEW_PORT}`, launchOptions },
      metadata: { kind: 'desktop' },
    },
  ],
  webServer: [
    {
      command: `npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port ${E2E_PORT} --strictPort --bypass-lock`,
      url: E2E_ORIGIN,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        VITE_AUTH0_DOMAIN: AUTH0.domain,
        VITE_AUTH0_CLIENT_ID: AUTH0.clientId,
        VITE_AUTH0_AUDIENCE: AUTH0.audience,
        VITE_API_BASE_URL: E2E_ORIGIN,
        VITE_PUBLIC_APP_URL: E2E_ORIGIN,
      },
    },
    {
      command: `VITE_PREVIEW_MOCK=true npx vite build --mode preview --outDir dist-preview --emptyOutDir && npx vite preview --outDir dist-preview --port ${PREVIEW_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${PREVIEW_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
})
