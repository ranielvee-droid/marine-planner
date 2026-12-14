/** Translated words the reports print (status words, kinds, titles). */
import { dueLabel, lsaCategoryLabelKey, lsaTypeLabel, shipCertificateLabel } from '@/domain/shipPresets'
import type { ExpiringEntry, SurveyWindow } from '@/domain/shipDue'
import type { LsaDue, LsaItem, LsaStatusOverride, ShipCertificate, SurveyMode } from '@/domain/types'
import type { Translate } from './model'

export const typeLabel = (item: Pick<LsaItem, 'typeKey' | 'customType'>, t: Translate): string => lsaTypeLabel(item, (k) => t(k))
export const dueName = (due: Pick<LsaDue, 'kind' | 'customLabel'>, t: Translate): string => dueLabel(due, (k) => t(k))
export const certName = (cert: Pick<ShipCertificate, 'typeKey' | 'customName'>, t: Translate): string => shipCertificateLabel(cert, (k) => t(k))
export const categoryName = (c: LsaItem['category'], t: Translate): string => t(lsaCategoryLabelKey(c))
export const overrideWord = (o: LsaStatusOverride, t: Translate): string => t(`shipregister:overrides.${o}`)
export const surveyModeWord = (m: SurveyMode, t: Translate): string => t(`shipregister:surveyModes.${m}`)

export function windowName(w: Pick<SurveyWindow, 'index' | 'intermediate'>, t: Translate): string {
  return `${t('shipregister:surveyWindow.year', { index: w.index })}, ${t(w.intermediate ? 'shipregister:surveyWindow.intermediate' : 'shipregister:surveyWindow.annual').toLowerCase()}`
}

/** The status word of an `expiringWithin` entry. */
export function entryStatusWord(entry: Pick<ExpiringEntry, 'source' | 'status'>, t: Translate): string {
  switch (entry.source) {
    case 'equipment':
      return t(`shipregister:dueStatus.${entry.status}`)
    case 'certificate':
      return t(`shipregister:certStatus.${entry.status}`)
    case 'survey':
      return t(`shipregister:surveyStatus.${entry.status}`)
    case 'checklist':
      return t(`shipregister:checklists.status.${entry.status}`)
  }
}

/** What an `expiringWithin` entry is, in words. */
export function entryTitle(entry: ExpiringEntry, t: Translate): string {
  if (entry.source === 'equipment' && entry.item && entry.due) return t('shipregister:dashboard.equipment', { item: typeLabel(entry.item, t), due: dueName(entry.due, t) })
  if (entry.source === 'certificate' && entry.certificate) return certName(entry.certificate, t)
  if (entry.source === 'survey' && entry.certificate && entry.window) {
    return t(entry.window.intermediate ? 'shipregister:dashboard.intermediateWindow' : 'shipregister:dashboard.surveyWindow', { certificate: certName(entry.certificate, t) })
  }
  return entry.template?.title ?? ''
}
