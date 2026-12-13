/** Plain-text error log for "Copy all", and a clipboard writer that works on old WebViews too. */
import type { ErrorLogEntry } from '@/domain/types'

export interface ErrorLogTextMeta {
  header: string
  appVersion?: string
  platform?: string
  generatedAt: string
}

/** One block per entry, newest first as listed: `[time] LEVEL source: message` + indented stack. */
export function formatErrorLogText(entries: readonly ErrorLogEntry[], meta: ErrorLogTextMeta): string {
  const lines: string[] = [meta.header, `Generated (UTC): ${meta.generatedAt}`]
  if (meta.appVersion) lines.push(`Version: ${meta.appVersion}`)
  if (meta.platform) lines.push(`Platform: ${meta.platform}`)
  lines.push(`Entries: ${entries.length}`, '')
  for (const entry of entries) {
    const source = entry.source ? ` ${entry.source}` : ''
    lines.push(`[${entry.at}] ${entry.level.toUpperCase()}${source}: ${entry.message}`)
    if (entry.stack) {
      for (const line of entry.stack.split('\n')) lines.push(`    ${line}`)
    }
    if (entry.context && Object.keys(entry.context).length > 0) {
      try {
        lines.push(`    context: ${JSON.stringify(entry.context)}`)
      } catch {
        // Unserialisable context: skip it rather than fail the whole copy.
      }
    }
  }
  return `${lines.join('\n')}\n`
}

export interface ClipboardDeps {
  clipboard?: Pick<Clipboard, 'writeText'> | null
  doc?: Document
}

/**
 * Copies text: the async Clipboard API first, then a hidden textarea + `execCommand('copy')` for
 * WebViews without it (or when permission is refused). Resolves false when both fail.
 */
export async function copyText(text: string, deps: ClipboardDeps = {}): Promise<boolean> {
  const clipboard = deps.clipboard !== undefined ? deps.clipboard : typeof navigator !== 'undefined' ? navigator.clipboard : null
  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(text)
      return true
    } catch {
      // Fall through to the textarea fallback.
    }
  }
  const doc = deps.doc ?? (typeof document !== 'undefined' ? document : null)
  if (!doc?.body) return false
  const area = doc.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '0'
  area.style.left = '0'
  area.style.opacity = '0'
  doc.body.appendChild(area)
  try {
    area.select()
    return typeof doc.execCommand === 'function' ? doc.execCommand('copy') : false
  } catch {
    return false
  } finally {
    area.remove()
  }
}
