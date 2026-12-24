import type { TFunction } from 'i18next'

import type { QuizQuestion, QuizTopic, VesselAnswer } from '@/domain/colregs/quiz'
import { fogSector, shipsOf, situation } from '@/domain/colregs/encounter'
import { SIGNALS, type SignalId } from '@/domain/colregs/signals'
import { VESSELS } from '@/domain/colregs/vessels'

import { verdictKey } from './encounterWords'

type T = TFunction<'colregs'>

/** A choice in words. */
export function choiceText(t: T, topic: QuizTopic, choice: string): string {
  switch (topic) {
    case 'lights':
    case 'shapes':
      return (choice as VesselAnswer) === 'fishing' ? t('quiz.fishing') : t(`vessel.${choice}.name`)
    case 'heading':
      return t(`quiz.side.${choice}`)
    case 'giveWay':
      return t(`quiz.action.${choice}`)
    case 'sounds':
      return t(`signal.${choice as SignalId}.name`)
    case 'fog':
      return t(`quiz.turn.${choice}`)
  }
}

/** Why the answer is right, and the Rule that says so. */
export function reasonOf(t: T, question: QuizQuestion): { text: string; rule: number } {
  switch (question.topic) {
    case 'lights':
    case 'shapes':
      return { text: t(`vessel.${question.vessel}.note`), rule: VESSELS[question.vessel].rule }
    case 'heading':
      return { text: t(`quiz.reason.${question.answer}`), rule: 21 }
    case 'giveWay': {
      const { own, other } = shipsOf(question.meeting)
      const now = situation(own, other)
      return { text: t(`encounter.verdict.${verdictKey(now.kind, now.role)}.body`), rule: now.rule }
    }
    case 'sounds':
      return { text: `${t(`signal.${question.signal}.sounds`)}. ${t(`signal.${question.signal}.note`)}`, rule: SIGNALS[question.signal].rule }
    case 'fog':
      return { text: t(`fog.verdict.${fogSector(question.meeting.bearing)}.body`), rule: 19 }
  }
}
