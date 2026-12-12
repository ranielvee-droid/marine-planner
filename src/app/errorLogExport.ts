/**
 * "Export error log" for the boot error screen. When boot fails the database is usually not open,
 * so the report is built from the failure itself plus platform facts and written as a text file:
 * Documents/SeafarerAssistant/ on Android, a download on the web. Nothing is sent anywhere.
 */
import { isNative, platform } from '@/data/platform/capacitor'
import { normalizeError } from '@/data/platform/errorReporting'
import { nowIso } from '@/domain/ids'

export function buildErrorReport(error: unknown, at: string = nowIso()): string {
  const normalized = normalizeError(error)
  const lines = [
    'Seafarer Assistant error report',
    `Time (UTC): ${at}`,
    `Platform: ${platform()}`,
    `Version: ${String(import.meta.env.VITE_APP_VERSION ?? 'unknown')} (${String(import.meta.env.VITE_APP_BUILD ?? 'local')})`,
    `User agent: ${typeof navigator === 'undefined' ? 'n/a' : navigator.userAgent}`,
    '',
    `${normalized.name}: ${normalized.message}`,
    normalized.stack ?? '(no stack)',
  ]
  return `${lines.join('\n')}\n`
}

export function errorReportFileName(at: string = nowIso()): string {
  return `seafarer-error-log-${at.replace(/[:.]/g, '-')}.txt`
}

/** Writes the report; resolves to the file name. Rejects if the file could not be written. */
export async function exportErrorReport(text: string, fileName: string = errorReportFileName()): Promise<string> {
  if (isNative()) {
    const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem')
    await Filesystem.writeFile({ path: `SeafarerAssistant/${fileName}`, data: text, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true })
    return fileName
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return fileName
}
