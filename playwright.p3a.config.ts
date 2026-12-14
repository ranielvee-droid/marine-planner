import { defineConfig } from '@playwright/test'
import { VIEWPORTS } from './playwright.config'

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  outputDir: '/tmp/claude-0/s/614090061852/scratchpad/p3a/pw-results',
  use: { baseURL: 'http://localhost:4210', trace: 'off', video: 'off', screenshot: 'only-on-failure' },
  projects: Object.entries(VIEWPORTS).map(([name, v]) => ({ name, use: { viewport: { width: v.width, height: v.height }, deviceScaleFactor: 1, isMobile: v.mobile, hasTouch: v.mobile } })),
})
