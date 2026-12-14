import { defineConfig } from '@playwright/test'

import base from './playwright.config'

// Temporary (p3b): run e2e/ship-checks.spec.ts against p3b's own preview on 4211.
export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: 'http://localhost:4211' },
  webServer: undefined,
  outputDir: '/tmp/claude-0/s/614090061852/scratchpad/p3b/test-results',
})
