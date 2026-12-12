import { CircleCheck, CircleDashed, Clock, Info, TriangleAlert, type LucideIcon } from '../icons'
import type { StatusTone } from './styles'

/** Fixed status vocabulary (DESIGN.md §6d): OK CircleCheck, Due Clock, Overdue TriangleAlert, Info Info. */
export const STATUS_ICONS: Record<StatusTone, LucideIcon> = {
  ok: CircleCheck,
  due: Clock,
  overdue: TriangleAlert,
  info: Info,
  neutral: CircleDashed,
}
