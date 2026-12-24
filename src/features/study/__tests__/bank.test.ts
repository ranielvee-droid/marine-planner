import { describe, expect, it } from 'vitest'

import { STUDY_CATEGORIES } from '@/domain/study'

import { BANK } from '../bank'

const PREFIX = { navigation: 'nav', colregs: 'col', stability: 'sta', cargo: 'car', meteorology: 'met', gmdss: 'gmd' } as const
const answerOf = (id: string): string => BANK.find((q) => q.id === id)!.answer
const deg = Math.PI / 180

describe('the app’s own questions', () => {
  it('has at least 40 questions in each of the six subjects', () => {
    for (const c of STUDY_CATEGORIES) expect(BANK.filter((q) => q.category === c).length, c).toBeGreaterThanOrEqual(40)
  })

  it('gives every question its own id, of its own subject, and its own wording', () => {
    expect(new Set(BANK.map((q) => q.id)).size).toBe(BANK.length)
    expect(new Set(BANK.map((q) => q.prompt + (q.figure?.alt ?? ''))).size).toBe(BANK.length)
    for (const q of BANK) expect(q.id).toMatch(new RegExp(`^${PREFIX[q.category]}-\\d{3}$`))
  })

  it('has four different choices, a question and an explanation everywhere', () => {
    for (const q of BANK) {
      const choices = [q.answer, ...q.wrong]
      expect(new Set(choices.map((c) => c.toLowerCase())).size, q.id).toBe(4)
      expect(q.prompt, q.id).toMatch(/[?.]$/)
      expect(q.explanation, q.id).toMatch(/\.$/)
      expect(q.own).toBe(false)
      for (const c of choices) expect(c.length, `${q.id}: ${c}`).toBeLessThanOrEqual(64)
    }
  })

  it('does not give the answer away by its length', () => {
    for (const c of STUDY_CATEGORIES) {
      const list = BANK.filter((q) => q.category === c)
      const longest = list.filter((q) => q.wrong.every((w) => w.length < q.answer.length))
      expect(longest.length / list.length, `${c}: ${longest.map((q) => q.id).join(' ')}`).toBeLessThanOrEqual(0.4)
    }
  })

  it('keeps to the wording rules of the app', () => {
    for (const q of BANK) for (const text of [q.prompt, q.answer, ...q.wrong, q.explanation ?? '']) expect(text, q.id).not.toMatch(/ · |'|"|--|\s{2}| [.,;:?]/)
  })

  it('has the right answer in every question that is calculated', () => {
    const sum: Record<string, string> = {
      'nav-001': `0${95 - 2}°`,
      'nav-002': `0${40 + 3 - 7}°`,
      'nav-003': `${270 - 12 + 2}°`,
      'nav-004': `${(120 * Math.cos(60 * deg)).toFixed(0)} nm`,
      'nav-005': `${(200 * Math.cos(30 * deg)).toFixed(1)} nm`,
      'nav-009': `${(3.5 - 1.2).toFixed(1)} m`,
      'nav-010': `${((6 * 3) / 12).toFixed(1)} m`,
      'nav-018': `${(40 / 1852 / Math.tan(0.5 * deg)).toFixed(1)} nm`,
      'nav-019': `${(2.08 * (Math.sqrt(36) + Math.sqrt(16))).toFixed(1)} nm`,
      'nav-021': `${90 - 50 + 10}° N`,
      'nav-022': `${100 + 120}°`,
      'nav-028': `0${(90 - Math.asin(Math.sin(10 * deg) / Math.cos(60 * deg)) / deg).toFixed(1)}°`,
      'sta-001': `${(8.4 - 7.6).toFixed(2)} m`,
      'sta-002': `${((8000 * 7 + 2000 * 2) / 10000).toFixed(1)} m`,
      'sta-003': `${((100 * 10) / 5000).toFixed(2)} m`,
      'sta-005': `${(850 / 5000).toFixed(2)} m`,
      'sta-008': `${((2000 * 1.025) / 100).toFixed(1)} t`,
      'sta-009': `${500 / 25} cm`,
      'sta-010': `${16000 / (4 * 20)} mm`,
      'sta-011': `${(200 * (1025 - 1015)) / 25} mm`,
      'sta-013': `${(200 * 50) / 500} cm by the stern`,
      'sta-021': `${(0.8 * 25) / Math.sqrt(1)} s`,
      'sta-025': `${(10000 * 0.6 * Math.sin(5 * deg)).toFixed(0)} t·m`,
      'sta-026': `${(Math.atan((50 * 8) / (10000 * 0.5)) / deg).toFixed(1)}°`,
      'sta-027': (18450 / 1.025 / (150 * 20 * 8)).toFixed(2),
      'sta-033': `${((8 + 8.4 + 6 * 8.24) / 8).toFixed(2)} m`,
      'car-003': `${(10 * 0.9).toFixed(1)} %`,
      'car-007': `${(5000 / 1.25).toLocaleString('en-US')} t`,
      'car-008': `${((5000 * 0.9) / 1.25).toLocaleString('en-US')} t`,
      'car-024': `About ${(30 * 9.81).toFixed(0)} kN`,
      'car-025': `${200 * 0.5} kN`,
      'car-032': `${(15 * 0.4).toFixed(1)} m`,
      'met-027': `${25 - 15} knots from the north`,
    }
    for (const [id, value] of Object.entries(sum)) expect(answerOf(id), id).toBe(value)
  })
})
