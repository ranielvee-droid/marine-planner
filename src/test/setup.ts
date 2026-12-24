import '@testing-library/jest-dom/vitest'
import * as jestDomMatchers from '@testing-library/jest-dom/matchers'
import { expect } from 'vitest'
import 'fake-indexeddb/auto'
import { webcrypto } from 'node:crypto'

// jsdom has no SubtleCrypto; use Node's WebCrypto so PIN hashing and backup encryption are testable.
if (!globalThis.crypto?.subtle) {
  try {
    Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true })
  } catch {
    Object.defineProperty(globalThis.crypto, 'subtle', { value: webcrypto.subtle, configurable: true })
  }
}

// Guard: suites marked `// @vitest-environment node` have no window.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}

// Dates and number-unit pairs are set with no-break spaces (U+00A0) so they never break across lines
// (src/design/dates.ts formatYmdDisplay, Figures). jest-dom's toHaveTextContent collapses the element's
// whitespace, U+00A0 included, but not the expected string: normalise a string expectation the same way,
// so `toHaveTextContent(\`Expires ${formatYmdDisplay(ymd)}\`)` matches the rendered text.
{
  const NBSP = /\u00A0/g
  type TextMatcher = (this: unknown, element: unknown, expected?: unknown, options?: unknown) => { pass: boolean; message: () => string }
  const original = (jestDomMatchers as unknown as { toHaveTextContent: TextMatcher }).toHaveTextContent
  expect.extend({
    toHaveTextContent(this: unknown, element: unknown, expected?: unknown, options?: unknown) {
      return original.call(this, element, typeof expected === 'string' ? expected.replace(NBSP, ' ') : expected, options)
    },
  })
}

// A sheet leaves the page after its exit animation, which runs on a real clock: on a busy machine (two test runs side
// by side, a CI runner) that takes longer than the library's 1 s. Nothing is checked less strictly.
if (typeof window !== 'undefined') {
  const { configure } = await import('@testing-library/react')
  configure({ asyncUtilTimeout: 4000 })
}
