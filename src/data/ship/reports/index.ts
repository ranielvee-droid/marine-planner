/**
 * Ship reports (Phase 3). Pure generators; PDF ones load `@/lib/pdf` lazily. Import the whole
 * module lazily from screens: `const reports = await import('@/data/ship/reports')`.
 *
 *   const register = await loadShipRegister(db, shipId)
 *   const ctx = { t, today, formatDate: (d) => formatYmd(d, lang), ship: register.ship }
 *   const { bytes, fileName, mime } = await reports.generateRegisterPdf(register.items, settings.shipAlerts.dueSoon, ctx)
 *   await saveExportFile(fileName, bytes, mime)
 */
export * from './model'
export * from './labels'
export * from './expiring'
export * from './register'
export * from './certificates'
export * from './checklistRecords'
