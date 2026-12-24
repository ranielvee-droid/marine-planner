import { describe, expect, it } from 'vitest'

import { seededRandom } from '../study'
import { fogAvoid, runEncounter, shipsOf, situation } from './encounter'
import { QUIZ_ITEMS, QUIZ_SIZE, QUIZ_TOPICS, type QuizAnswerLine, clearNightViews, composeQuiz, questionFor, streaks, topicProgress } from './quiz'
import { HULLS, VESSELS, VESSEL_TYPES, lightSignature, shapeSignature, variantOf } from './vessels'

const every = QUIZ_TOPICS.flatMap((t) => QUIZ_ITEMS[t])

describe('questions of the picture quiz', () => {
  it('every item can be asked, with its one right answer among different choices', () => {
    for (const item of every) {
      for (let seed = 1; seed <= 25; seed++) {
        const q = questionFor(item, seededRandom(seed))
        expect(q.item).toBe(item)
        expect(q.choices).toContain(q.answer)
        expect(new Set(q.choices).size).toBe(q.choices.length)
        expect(q.choices.length).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('a night picture is only asked when no other kind of vessel can look like that', () => {
    const views = clearNightViews()
    // Each kind can be asked from some side.
    expect([...new Set(views.map((v) => v.vessel))].sort()).toEqual(VESSEL_TYPES.filter((t) => t !== 'motorsail' && t !== 'push').sort())
    for (const { vessel, variant, aspect } of views) {
      const v = variantOf(vessel, variant)
      const seen = lightSignature(v.lights, aspect, HULLS[v.hull])
      for (const type of VESSEL_TYPES) {
        if (type === vessel || (type === 'motorsail' && vessel === 'power')) continue
        for (const o of VESSELS[type].variants) for (let a = -180; a < 180; a += 15) expect(lightSignature(o.lights, a, HULLS[o.hull]), `${vessel} ${variant} ${aspect} looks like ${type} ${o.id} ${a}`).not.toBe(seen)
      }
    }
    expect(views.some((v) => v.vessel === 'power' && v.aspect === -180)).toBe(false)
  })

  it('no wrong choice shows the same shapes', () => {
    for (const item of QUIZ_ITEMS.shapes) {
      for (let seed = 1; seed <= 25; seed++) {
        const q = questionFor(item, seededRandom(seed))
        if (q.topic !== 'shapes') throw new Error('shapes')
        const shown = shapeSignature(variantOf(q.vessel, q.variant).shapes)
        for (const c of q.choices) {
          if (c === q.answer) continue
          const kinds = c === 'fishing' ? (['fish', 'trawl'] as const) : ([c] as const)
          for (const k of kinds) for (const v of VESSELS[k].variants) expect(shapeSignature(v.shapes)).not.toBe(shown)
        }
      }
    }
  })

  it('give way: the case asked is the case drawn, with a risk of collision', () => {
    const want = { headOn: 'both', starboard: 'giveWay', port: 'standOn', overtaking: 'overtake', overtaken: 'standOn' } as const
    for (const [which, answer] of Object.entries(want)) {
      for (let seed = 1; seed <= 60; seed++) {
        const q = questionFor(`giveWay:${which}`, seededRandom(seed))
        if (q.topic !== 'giveWay') throw new Error('giveWay')
        const { own, other } = shipsOf(q.meeting)
        expect(situation(own, other).risk, `${which} ${JSON.stringify(q.meeting)}`).toBe(true)
        expect(q.answer, `${which} ${JSON.stringify(q.meeting)}`).toBe(answer)
        expect(runEncounter(own, other, 'rules').closest.range).toBeGreaterThan(0.5)
      }
    }
  })

  it('fog: the turn to avoid follows the bearing', () => {
    for (const item of QUIZ_ITEMS.fog) {
      for (let seed = 1; seed <= 30; seed++) {
        const q = questionFor(item, seededRandom(seed))
        if (q.topic !== 'fog') throw new Error('fog')
        expect(q.answer).toBe(fogAvoid(q.meeting.bearing))
        expect(item.includes('Aft')).toBe(Math.abs(q.meeting.bearing) >= 90)
      }
    }
  })
})

describe('a round', () => {
  const line = (item: string, right: boolean): QuizAnswerLine => ({ topic: item.split(':')[0] as QuizAnswerLine['topic'], item, right, day: '2026-12-24' })

  it('has ten questions, and mixes the topics', () => {
    const round = composeQuiz(null, [], 7)
    expect(round).toHaveLength(QUIZ_SIZE)
    expect(new Set(round.map((q) => q.topic)).size).toBe(QUIZ_TOPICS.length)
    expect(new Set(round.map((q) => q.item)).size).toBe(QUIZ_SIZE)
    expect(composeQuiz(null, [], 7)).toEqual(round)
  })
  it('one topic only, even when it has fewer items than questions', () => {
    for (const topic of QUIZ_TOPICS) {
      const round = composeQuiz(topic, [], 3)
      expect(round).toHaveLength(QUIZ_SIZE)
      expect(round.every((q) => q.topic === topic)).toBe(true)
    }
  })
  it('asks what went wrong first, and what is known last', () => {
    const answers = QUIZ_ITEMS.lights.flatMap((i) => (i === 'lights:pilot' ? [line(i, true), line(i, false)] : [line(i, true), line(i, true)]))
    expect(composeQuiz('lights', answers, 5)[0]!.item).toBe('lights:pilot')
  })
  it('counts an item as known after two right answers in a row', () => {
    const answers = [line('lights:pilot', true), line('lights:pilot', true), line('lights:tow', true), line('lights:nuc', true), line('lights:nuc', false)]
    expect(streaks(answers).get('lights:nuc')).toBe(0)
    const lights = topicProgress(answers).find((p) => p.topic === 'lights')!
    expect(lights).toEqual({ topic: 'lights', known: 1, learning: 2, fresh: QUIZ_ITEMS.lights.length - 3, total: QUIZ_ITEMS.lights.length })
  })
})
