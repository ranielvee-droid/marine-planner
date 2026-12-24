/** Everything the module can say exists in the translation file, for every question, signal, vessel and meeting. */
import i18next from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'

import { MEETINGS, POLICIES, runEncounter, shipsOf } from '@/domain/colregs/encounter'
import { QUIZ_ITEMS, QUIZ_TOPICS, questionFor } from '@/domain/colregs/quiz'
import { SIGNAL_IDS } from '@/domain/colregs/signals'
import { VESSEL_TYPES, VESSELS } from '@/domain/colregs/vessels'
import { seededRandom } from '@/domain/study'
import en from '@/i18n/locales/en/colregs.json'

import { eventText, momentText } from '../encounterWords'
import { choiceText, reasonOf } from '../quizWords'

let t: ReturnType<typeof i18next.getFixedT<'colregs'>>
const missing: string[] = []

beforeAll(async () => {
  const i18n = i18next.createInstance()
  await i18n.init({ lng: 'en', resources: { en: { colregs: en } }, defaultNS: 'colregs', saveMissing: true, missingKeyHandler: (_l, _n, key) => missing.push(key), interpolation: { escapeValue: false } })
  t = i18n.getFixedT('en', 'colregs') as typeof t
})

describe('words of the quiz', () => {
  it('every question has four different choices, or three in fog, with the answer once among them, and a reason', () => {
    for (const topic of QUIZ_TOPICS) {
      for (const item of QUIZ_ITEMS[topic]) {
        for (let seed = 1; seed <= 6; seed++) {
          const question = questionFor(item, seededRandom(seed))
          const texts = question.choices.map((c) => choiceText(t, topic, c))
          expect(new Set(texts).size, item).toBe(topic === 'fog' ? 3 : 4)
          expect(texts.filter((x) => x === choiceText(t, topic, question.answer)), item).toHaveLength(1)
          const reason = reasonOf(t, question)
          expect(reason.text.length, item).toBeGreaterThan(20)
          expect(reason.text, item).not.toMatch(/{{|undefined/)
        }
      }
    }
    expect(missing).toEqual([])
  })
})

describe('words of the module', () => {
  it('names every vessel, each of her versions, and every signal', () => {
    for (const type of VESSEL_TYPES) {
      expect(t(`vessel.${type}.name`).length).toBeGreaterThan(2)
      for (const v of VESSELS[type].variants) if (VESSELS[type].variants.length > 1) expect(t(`vessel.${type}.as.${v.id}` as never)).toBeTruthy()
    }
    for (const id of SIGNAL_IDS) for (const part of ['name', 'sounds', 'note'] as const) expect(t(`signal.${id}.${part}`)).toBeTruthy()
    expect(missing).toEqual([])
  })

  it('tells every moment of every meeting, whoever acts', () => {
    for (const meeting of Object.values(MEETINGS)) {
      const { own, other } = shipsOf(meeting)
      for (const policy of POLICIES) {
        const run = runEncounter(own, other, policy)
        for (const event of run.events) expect(eventText(t, event, run)).not.toMatch(/{{|undefined|NaN/)
        for (let at = 0; at <= run.end; at += 2) expect(momentText(t, run, at)).not.toMatch(/{{|undefined|NaN/)
      }
    }
    expect(missing).toEqual([])
  })
})
