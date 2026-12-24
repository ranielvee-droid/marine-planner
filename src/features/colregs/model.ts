import type { VesselType } from '@/domain/colregs/vessels'

export const COLREGS_BASE = '/study/colregs'
export const RULES_PATH = `${COLREGS_BASE}/rules`
export const LIGHTS_PATH = `${COLREGS_BASE}/lights`
export const ENCOUNTER_PATH = `${COLREGS_BASE}/encounter`
export const FOG_PATH = `${COLREGS_BASE}/fog`
export const SOUNDS_PATH = `${COLREGS_BASE}/sounds`
export const QUIZ_PATH = `${COLREGS_BASE}/quiz`

export const rulePath = (id: string): string => `${RULES_PATH}/${id}`
export const lightsPath = (type: VesselType, variant?: string): string => `${LIGHTS_PATH}/${type}${variant ? `?as=${variant}` : ''}`
export const encounterPath = (preset?: string): string => `${ENCOUNTER_PATH}${preset ? `?meet=${preset}` : ''}`
export const quizPath = (topic?: string): string => `${QUIZ_PATH}${topic ? `?topic=${topic}` : ''}`
