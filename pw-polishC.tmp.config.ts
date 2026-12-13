import base from './playwright.config'
import { defineConfig } from '@playwright/test'
export default defineConfig({
  ...base,
  testDir: '/home/user/marine-planner/e2e',
  use: { ...base.use, baseURL: 'http://localhost:4195' },
  webServer: { command: 'true', url: 'http://localhost:4195', reuseExistingServer: true, timeout: 10_000 },
})
