import type { StudyQuestion } from '@/domain/study'

import { CARGO } from './cargo'
import { COLREGS } from './colregs'
import { GMDSS } from './gmdss'
import { METEOROLOGY } from './meteorology'
import { NAVIGATION } from './navigation'
import { STABILITY } from './stability'

/** All questions that come with the app. Imported on demand (`loadBank`): Home needs only their number. */
export const BANK: readonly StudyQuestion[] = [...NAVIGATION, ...COLREGS, ...STABILITY, ...CARGO, ...METEOROLOGY, ...GMDSS]
