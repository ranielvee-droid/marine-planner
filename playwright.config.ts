import { defineConfig } from '@playwright/test'

// Viewports are in CSS px (= Android dp). Phone: Galaxy S25 Ultra class.
// Tablet: Galaxy Tab S11 Ultra class at its default density (~1.5x).
export const VIEWPORTS = {
  'phone-portrait': { width: 412, height: 915, scale: 3, mobile: true },
  'phone-landscape': { width: 915, height: 412, scale: 3, mobile: true },
  'tablet-portrait': { width: 1232, height: 1973, scale: 1.5, mobile: true },
  'tablet-landscape': { width: 1973, height: 1232, scale: 1.5, mobile: true },
  'tablet-medium-portrait': { width: 800, height: 1280, scale: 2, mobile: true },
} as const

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
    video: 'off',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: Object.entries(VIEWPORTS).map(([name, v]) => ({
    name,
    use: {
      viewport: { width: v.width, height: v.height },
      deviceScaleFactor: 1,
      isMobile: v.mobile,
      hasTouch: v.mobile,
    },
  })),
})
