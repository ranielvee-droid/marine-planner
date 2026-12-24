/** The rule cards: complete, each with a picture that says in words what it shows, and found by number or word. */
import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { makeTestDb, renderWithProviders } from '@/test/utils'

import { RULES, RULE_PARTS, ruleFor } from '../rules/content'
import { RuleFigure } from '../rules/figures/RuleFigure'
import { searchRules } from '../rules/search'

afterEach(cleanup)

describe('the cards', () => {
  it('cover Rules 1 to 41 and the four Annexes, in order, each once', () => {
    const numbers = [...Array.from({ length: 38 }, (_, i) => String(i + 1)), '39-41', 'I', 'II', 'III', 'IV']
    expect(RULES.map((r) => r.id)).toEqual(numbers)
    expect([...new Set(RULES.map((r) => r.part))]).toEqual([...RULE_PARTS])
    expect([ruleFor('40')?.id, ruleFor('42'), ruleFor(undefined)]).toEqual(['39-41', null, null])
  })

  it('each says what the Rule asks and what to remember, in short sentences', () => {
    for (const r of RULES) {
      expect(r.title.length, r.id).toBeLessThanOrEqual(60)
      expect(r.summary.length, r.id).toBeGreaterThanOrEqual(1)
      expect(r.keys.length, r.id).toBeGreaterThanOrEqual(2)
      for (const text of [...r.summary, ...r.keys]) {
        // House style: no joined dots, no dashes in place of a comma, no "shall" of the Convention.
        expect(text, r.id).not.toMatch(/ · | — | – |\bshall\b/i)
      }
      for (const sentence of r.summary.flatMap((s) => s.split(/(?<=[.:])\s/))) expect(sentence.split(' ').length, `${r.id}: ${sentence}`).toBeLessThanOrEqual(36)
    }
  })

  it('each has a picture with a description', async () => {
    const db = await makeTestDb()
    for (const r of RULES) {
      await renderWithProviders(<RuleFigure id={r.id} />, { db, routes: undefined })
      // Drawn with a name, or made of words that say the same as the drawing beside them.
      const named = document.querySelector('[role="img"], [role="group"]') !== null
      expect(named || (document.body.textContent?.length ?? 0) > 20, r.id).toBe(true)
      for (const el of document.querySelectorAll('[role="img"]')) expect(el.getAttribute('aria-label')?.length ?? 0, r.id).toBeGreaterThan(5)
      expect(document.body.textContent, r.id).not.toMatch(/figure\.|{{|undefined|NaN/)
      expect(screen.queryByText(/colregs:/)).toBeNull()
      cleanup()
    }
    await db.close()
  }, 40_000)
})

describe('searching', () => {
  const ids = (text: string) => searchRules(text).map((r) => r.id)
  it('finds a Rule by its number, and only that one', () => {
    expect(ids('15')).toEqual(['15'])
    expect(ids('rule 40')).toEqual(['39-41'])
    expect(ids('annex')).toEqual(expect.arrayContaining(['I', 'II', 'III', 'IV']))
  })
  it('finds words in any order and any case, and everything without one', () => {
    expect(ids('OVERTAKING')).toContain('13')
    expect(ids('visibility restricted')).toContain('19')
    expect(ids('zebra')).toEqual([])
    expect(ids('  ')).toHaveLength(RULES.length)
  })
})
