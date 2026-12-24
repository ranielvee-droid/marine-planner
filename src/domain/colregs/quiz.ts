/**
 * The picture quiz: questions made from the same drawings and rules as the rest of the module. Pure; the words are in
 * the translation files, so a question carries keys, not text.
 */
import { seededRandom, shuffled } from '../study'
import { type EncounterKind, type Meeting, type Role, type Side, collisionCourse, fogAvoid, fogMeeting, shipsOf, situation } from './encounter'
import { SIGNALS, type SignalId } from './signals'
import { HULLS, VESSELS, VESSEL_TYPES, type SeenFrom, type VesselType, lightSignature, seenFrom, shapeSignature } from './vessels'

export const QUIZ_TOPICS = ['lights', 'shapes', 'heading', 'giveWay', 'sounds', 'fog'] as const
export type QuizTopic = (typeof QUIZ_TOPICS)[number]
export const isQuizTopic = (value: unknown): value is QuizTopic => (QUIZ_TOPICS as readonly unknown[]).includes(value)

export const QUIZ_SIZE = 10

/** Vessels by what can be told from the picture. By day, trawling and fishing show the same shapes. */
export type VesselAnswer = VesselType | 'fishing'

/** What the own ship has to do. */
export type ActionAnswer = 'giveWay' | 'standOn' | 'both' | 'overtake'

interface Base<T extends QuizTopic, A extends string> {
  topic: T
  /** What was asked, for the record: stable across releases. */
  item: string
  answer: A
  /** The answer among them, in the order shown. */
  choices: readonly A[]
}

export type LightsQuestion = Base<'lights', VesselType> & { vessel: VesselType; variant: string; aspect: number }
export type ShapesQuestion = Base<'shapes', VesselAnswer> & { vessel: VesselType; variant: string; aspect: number }
export type HeadingQuestion = Base<'heading', SeenFrom> & { vessel: VesselType; variant: string; aspect: number }
export type GiveWayQuestion = Base<'giveWay', ActionAnswer> & { meeting: Meeting; kind: EncounterKind }
export type SoundsQuestion = Base<'sounds', SignalId> & { signal: SignalId }
export type FogQuestion = Base<'fog', Side | 'either'> & { meeting: Meeting }
export type QuizQuestion = LightsQuestion | ShapesQuestion | HeadingQuestion | GiveWayQuestion | SoundsQuestion | FogQuestion

type Random = () => number
const pick = <T>(items: readonly T[], random: Random): T => items[Math.floor(random() * items.length)]!

const ASPECTS: readonly number[] = Array.from({ length: 24 }, (_, i) => i * 15 - 180)

let signatures: Map<string, Set<VesselType>> | null = null
/** Which kinds of vessel can look like this at night, from any side. */
function kindsBySignature(): Map<string, Set<VesselType>> {
  if (signatures) return signatures
  signatures = new Map()
  for (const type of VESSEL_TYPES) {
    for (const v of VESSELS[type].variants) {
      for (const aspect of ASPECTS) {
        const s = lightSignature(v.lights, aspect, HULLS[v.hull])
        const kinds = signatures.get(s) ?? new Set<VesselType>()
        signatures.set(s, kinds.add(type))
      }
    }
  }
  return signatures
}

/** A yacht under sail and power shows the lights of a power-driven vessel: at night she is one. */
const nightKind = (type: VesselType): VesselType => (type === 'motorsail' ? 'power' : type)
/** What a night picture can be called. */
const NIGHT_KINDS: readonly VesselType[] = VESSEL_TYPES.filter((t) => t !== 'motorsail')
/** Pushing is never asked: from every side her lights are also those of a vessel towing or of a power-driven vessel. */
const NIGHT_ASKED = NIGHT_KINDS.filter((t) => t !== 'push')

/** The pictures that only one kind of vessel can show. */
export function clearNightViews(): { vessel: VesselType; variant: string; aspect: number }[] {
  return NIGHT_KINDS.flatMap((vessel) =>
    VESSELS[vessel].variants.flatMap((v) =>
      ASPECTS.filter((aspect) => {
        const kinds = kindsBySignature().get(lightSignature(v.lights, aspect, HULLS[v.hull]))!
        return new Set([...kinds].map(nightKind)).size === 1
      }).map((aspect) => ({ vessel, variant: v.id, aspect })),
    ),
  )
}

function choicesFor<A extends string>(answer: A, others: readonly A[], random: Random, count = 4): A[] {
  return shuffled([answer, ...shuffled(others.filter((o) => o !== answer), random).slice(0, count - 1)], random)
}

function lightsQuestion(random: Random, vessel: VesselType): LightsQuestion {
  const view = pick(clearNightViews().filter((v) => v.vessel === vessel), random)
  return { topic: 'lights', item: `lights:${vessel}`, answer: vessel, choices: choicesFor(vessel, NIGHT_KINDS, random), ...view }
}

const dayAnswer = (type: VesselType): VesselAnswer => (type === 'trawl' || type === 'fish' ? 'fishing' : type)
/** A mine hunter's three balls are told from those of a grounded ship by where they hang, so she is not asked for by name. */
const DAY_KINDS: readonly VesselType[] = ['motorsail', 'fish', 'trawl', 'nuc', 'ram', 'dredge', 'mine', 'cbd', 'tow', 'anchor', 'aground']

function shapesQuestion(random: Random, vessel: VesselType): ShapesQuestion {
  const variant = pick(VESSELS[vessel].variants.filter((v) => v.shapes.length > 0), random)
  const answer = dayAnswer(vessel)
  const same = shapeSignature(variant.shapes)
  const others = [...new Set(DAY_KINDS.filter((t) => VESSELS[t].variants.every((v) => shapeSignature(v.shapes) !== same)).map(dayAnswer))]
  // From abeam or nearly so, where shapes on both sides of a mast do not hide each other.
  const aspect = pick(vessel === 'mine' || vessel === 'dredge' ? [-40, -20, 20, 40] : [-120, -75, -50, 50, 75, 120], random)
  return { topic: 'shapes', item: `shapes:${answer}`, answer, choices: choicesFor<VesselAnswer>(answer, others, random), vessel, variant: variant.id, aspect }
}

const HEADINGS: Partial<Record<SeenFrom, readonly number[]>> = { ahead: [0], starboardBow: [30, 45, 60], portBow: [-30, -45, -60], astern: [180] }

function headingQuestion(random: Random, from: SeenFrom): HeadingQuestion {
  const aspect = pick(HEADINGS[from]!, random)
  return { topic: 'heading', item: `heading:${from}`, answer: seenFrom(aspect), choices: shuffled(Object.keys(HEADINGS) as SeenFrom[], random), vessel: 'power', variant: 'long', aspect }
}

const actionOf = (role: Role, kind: EncounterKind): ActionAnswer => (role === 'both' ? 'both' : role === 'standOn' ? 'standOn' : kind === 'overtaking' ? 'overtake' : 'giveWay')
export const GIVE_WAY_CASES = ['headOn', 'starboard', 'port', 'overtaking', 'overtaken'] as const
type GiveWayCase = (typeof GIVE_WAY_CASES)[number]

function giveWayQuestion(random: Random, which: GiveWayCase): GiveWayQuestion {
  const bearing = Math.round({ headOn: 0, starboard: 25 + random() * 70, port: -(25 + random() * 70), overtaking: (random() - 0.5) * 16, overtaken: 180 + (random() - 0.5) * 80 }[which])
  const [ownSpeed, speed] = { headOn: [12, 12], starboard: [12, 15], port: [12, 15], overtaking: [16, 7], overtaken: [9, 20] }[which] as [number, number]
  const course = Math.round(collisionCourse({ course: 0, speed: ownSpeed }, bearing, speed, which === 'overtaking')!) % 360
  const meeting: Meeting = { ownSpeed, bearing, speed, course, range: which === 'headOn' ? 4.8 : which === 'overtaking' || which === 'overtaken' ? 2 : 3.6 }
  const { own, other } = shipsOf(meeting)
  const { role, kind } = situation(own, other)
  return { topic: 'giveWay', item: `giveWay:${which}`, answer: actionOf(role, kind), choices: ['giveWay', 'standOn', 'both', 'overtake'], meeting, kind }
}

/** Signals that sound alike are never offered together ("one prolonged blast" is sounded in fog and at a bend). */
const SOUND_ITEMS: readonly SignalId[] = ['toStarboard', 'toPort', 'astern', 'doubt', 'overtakeStarboard', 'overtakePort', 'overtakeAgree', 'making', 'stopped', 'hampered', 'towed', 'anchorBell', 'anchorGong', 'anchorWarning', 'agroundBell']

function soundsQuestion(random: Random, id: SignalId): SoundsQuestion {
  const fog = SIGNALS[id].rule === 35
  const others = SOUND_ITEMS.filter((s) => (SIGNALS[s].rule === 35) === fog)
  return { topic: 'sounds', item: `sounds:${id}`, answer: id, choices: choicesFor(id, others, random), signal: id }
}

export const FOG_CASES = ['portBow', 'starboardBow', 'starboardAft', 'portAft'] as const

function fogQuestion(random: Random, which: (typeof FOG_CASES)[number]): FogQuestion {
  const off = { portBow: -(15 + random() * 65), starboardBow: 15 + random() * 65, starboardAft: 100 + random() * 60, portAft: -(100 + random() * 60) }[which]
  const bearing = Math.round(off)
  return { topic: 'fog', item: `fog:${which}`, answer: fogAvoid(bearing) ?? 'either', choices: ['port', 'starboard', 'either'], meeting: fogMeeting(bearing) }
}

/** What each topic can ask; the record keeps score per item. */
export const QUIZ_ITEMS: Readonly<Record<QuizTopic, readonly string[]>> = {
  lights: NIGHT_ASKED.map((v) => `lights:${v}`),
  shapes: [...new Set(DAY_KINDS.map(dayAnswer))].map((v) => `shapes:${v}`),
  heading: Object.keys(HEADINGS).map((v) => `heading:${v}`),
  giveWay: GIVE_WAY_CASES.map((v) => `giveWay:${v}`),
  sounds: SOUND_ITEMS.map((v) => `sounds:${v}`),
  fog: FOG_CASES.map((v) => `fog:${v}`),
}

export function questionFor(item: string, random: Random): QuizQuestion {
  const [topic, id] = item.split(':') as [QuizTopic, string]
  switch (topic) {
    case 'lights':
      return lightsQuestion(random, id as VesselType)
    case 'shapes':
      return shapesQuestion(random, id === 'fishing' ? pick(['fish', 'trawl'] as const, random) : (id as VesselType))
    case 'heading':
      return headingQuestion(random, id as SeenFrom)
    case 'giveWay':
      return giveWayQuestion(random, id as GiveWayCase)
    case 'sounds':
      return soundsQuestion(random, id as SignalId)
    case 'fog':
      return fogQuestion(random, id as (typeof FOG_CASES)[number])
  }
}

/** How an item stands: the last answers count. */
export interface QuizAnswerLine {
  topic: QuizTopic
  item: string
  right: boolean
  day: string
}

/** An item counts as known after this many right answers in a row. */
export const QUIZ_KNOWN = 2

/** Right answers in a row, by item. `answers` runs from the oldest to the newest. */
export function streaks(answers: readonly QuizAnswerLine[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const a of answers) out.set(a.item, a.right ? (out.get(a.item) ?? 0) + 1 : 0)
  return out
}

export interface TopicProgress {
  topic: QuizTopic
  known: number
  learning: number
  fresh: number
  total: number
}

export function topicProgress(answers: readonly QuizAnswerLine[]): TopicProgress[] {
  const run = streaks(answers)
  return QUIZ_TOPICS.map((topic) => {
    const items = QUIZ_ITEMS[topic]
    const known = items.filter((i) => (run.get(i) ?? 0) >= QUIZ_KNOWN).length
    const asked = items.filter((i) => run.has(i)).length
    return { topic, known, learning: asked - known, fresh: items.length - asked, total: items.length }
  })
}

/**
 * One round. Items answered wrong come first, then those never asked, then the known ones; the topics take turns, so a
 * mixed round is never ten of a kind.
 */
export function composeQuiz(topic: QuizTopic | null, answers: readonly QuizAnswerLine[], seed: number): QuizQuestion[] {
  const random = seededRandom(seed)
  const run = streaks(answers)
  const rank = (item: string): number => {
    const n = run.get(item)
    return n === 0 ? 0 : n === undefined ? 1 : n < QUIZ_KNOWN ? 2 : 3
  }
  const queues = shuffled(topic ? [topic] : QUIZ_TOPICS, random).map((t) => shuffled(QUIZ_ITEMS[t], random).sort((a, b) => rank(a) - rank(b)))
  const items: string[] = []
  for (let i = 0; items.length < QUIZ_SIZE; i++) {
    const queue = queues[i % queues.length]!
    // A short topic starts again, with a new drawing of the same case.
    items.push(queue[Math.floor(i / queues.length) % queue.length]!)
  }
  return items.map((item) => questionFor(item, random))
}
