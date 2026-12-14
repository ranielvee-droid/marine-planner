/** Routes of the inspection checklists (the hub, Home and alerts link here). */
export const CHECKLISTS_BASE = '/ship/checklists'
export const checklistHref = (templateId: string): string => `${CHECKLISTS_BASE}/${encodeURIComponent(templateId)}`
export const checklistRunHref = (templateId: string): string => `${checklistHref(templateId)}/run`
export const checklistEditHref = (templateId: string): string => `${checklistHref(templateId)}/edit`
export const checklistRecordHref = (recordId: string): string => `${CHECKLISTS_BASE}/records/${encodeURIComponent(recordId)}`
/** Defects are p3a's screens. */
export const defectHref = (defectId: string): string => `/ship/defects/${encodeURIComponent(defectId)}`
