import { RotateCw, Send, type LucideIcon } from '../icons'
import type { StatusTone } from './styles'

/**
 * Certificate health, computed from dates (never stored), mapped onto the one placard vocabulary:
 * Expired = overdue (TriangleAlert), Expiring soon = due (Clock), Valid and No expiry = ok (CircleCheck).
 * The word on the chip comes from the feature's i18n ("Expired", "Expiring soon", "Valid", "No expiry").
 */
export type CertificateHealth = 'expired' | 'expiringSoon' | 'valid' | 'noExpiry'

export const CERTIFICATE_STATUS_KIND: Record<CertificateHealth, Exclude<StatusTone, 'neutral' | 'info'>> = {
  expired: 'overdue',
  expiringSoon: 'due',
  valid: 'ok',
  noExpiry: 'ok',
}

/** Stored workflow flags, shown with a neutral `Tag` beside the health placard, never instead of it. */
export type CertificateWorkflow = 'inRenewal' | 'submittedToAgency'

export const WORKFLOW_TAG_ICONS: Record<CertificateWorkflow, LucideIcon> = {
  inRenewal: RotateCw,
  submittedToAgency: Send,
}
