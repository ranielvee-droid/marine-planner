// @vitest-environment node
/**
 * docs/navigation/almanac-check.md is generated from the code; this test keeps it current.
 * Regenerate:  ALMANAC_REPORT=1 npx vitest run src/lib/astro/almanacCheckDoc.test.ts
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

import { de421Summary } from './testing/de421Compare'
import { buildAlmanacCheckDoc } from './testing/report'

const DOC = fileURLToPath(new URL('../../../docs/navigation/almanac-check.md', import.meta.url))

it('docs/navigation/almanac-check.md matches the code', () => {
  const doc = buildAlmanacCheckDoc(de421Summary())
  if (process.env.ALMANAC_REPORT === '1') writeFileSync(DOC, doc)
  expect(readFileSync(DOC, 'utf8')).toBe(doc)
})
