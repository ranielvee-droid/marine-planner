import { Anchor, Building2, FileText, GraduationCap, IdCard, Stethoscope, type LucideIcon } from '@/design/icons'
import type { CertificateCategory } from '@/domain/types'

/** One leading glyph per register category (list group heads and rows). */
export const CATEGORY_ICONS: Record<CertificateCategory, LucideIcon> = {
  identity: IdCard,
  competency: Anchor,
  stcw: GraduationCap,
  medical: Stethoscope,
  company: Building2,
  other: FileText,
}
