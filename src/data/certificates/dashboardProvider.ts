/**
 * Dashboard source for certificates: implements `DashboardItemsProvider`
 * (`src/features/home/statusProvider.ts`). Not wired in here; the Home feature does:
 *
 *   <DashboardItemsContext.Provider value={combineProviders(certificatesProvider)}>
 *
 * Overdue = expired records; expiring soon = inside `windowMonths` of the due date (or 6 months
 * for passports and visas). Superseded (renewed) records are left out. Links go to
 * `/me/certificates/<id>`.
 */
import type { DashboardItem, DashboardItemsProvider, DashboardItemsQuery } from '@/features/home/statusProvider'
import { listActiveCertificates } from '@/data/repositories/certificates'
import { certificateTypeLabel } from '@/domain/certificatePresets'
import { type CertificateStatus, certificateStatus } from '@/domain/expiry'
import type { Certificate } from '@/domain/types'
import { i18n } from '@/i18n'

export interface CertificatesProviderOptions {
  /** Translated title of an item; default: the type label (custom label or preset name). */
  label?: (cert: Certificate) => string
  /** Only this person's records (default: everyone's; the app has one user). */
  personId?: string
}

export function certificateHref(id: string): string {
  return `/me/certificates/${encodeURIComponent(id)}`
}

const defaultLabel = (cert: Certificate): string => certificateTypeLabel(cert, (key) => i18n.t(key))

async function evaluate(query: DashboardItemsQuery, options: CertificatesProviderOptions): Promise<Array<{ cert: Certificate; status: CertificateStatus }>> {
  const all = await listActiveCertificates(query.db)
  const certs = options.personId ? all.filter((c) => c.personId === options.personId) : all
  // The dashboard's window is the widest alert window; the 6-month rule is added per record.
  const alerts = { monthsBefore: query.windowMonths > 0 ? [query.windowMonths] : [], onDay: true }
  return certs.map((cert) => ({ cert, status: certificateStatus(cert, query.today, alerts) }))
}

function toItem(cert: Certificate, status: CertificateStatus, label: (cert: Certificate) => string): DashboardItem {
  return { id: cert.id, title: label(cert), source: 'certificate', daysLeft: status.daysLeft ?? 0, href: certificateHref(cert.id) }
}

export function createCertificatesProvider(options: CertificatesProviderOptions = {}): DashboardItemsProvider {
  const label = options.label ?? defaultLabel
  const pick = async (query: DashboardItemsQuery, wanted: CertificateStatus['status']): Promise<DashboardItem[]> =>
    (await evaluate(query, options))
      .filter(({ status }) => status.status === wanted)
      .map(({ cert, status }) => toItem(cert, status, label))
      .sort((a, b) => a.daysLeft - b.daysLeft)
  return {
    overdue: (query) => pick(query, 'expired'),
    expiringSoon: (query) => pick(query, 'expiring_soon'),
  }
}

/** Default instance (English/Filipino labels through the app's i18next). */
export const certificatesProvider: DashboardItemsProvider = createCertificatesProvider()
