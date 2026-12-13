/**
 * One export from start to file: read the data, load the generator (lazy chunk; the PDF code and
 * its fonts are only downloaded from the app bundle when the first PDF is made), build the bytes
 * and save them (Android: Documents/SeafarerAssistant/Exports; web: a download).
 */
import type { AttachmentFileStore } from '@/data/attachments'
import type { Executor } from '@/data/repositories'
import { type SavedExport, saveExportFile } from '@/data/platform/files'
import type { SeaServiceSettings } from '@/domain/seaService'

import { loadExportData } from './loadExportData'
import { type ExportContext, type ExportData, type ExportKind, type ExportOptionsByKind, type ExportResult, exportFileName, exportMime } from './model'

export type ExportStep = 'reading' | 'building' | 'saving'

export interface ExportFile extends ExportResult {
  kind: ExportKind
  fileName: string
  mime: string
  saved: SavedExport
}

export interface RunExportDeps {
  store?: AttachmentFileStore
  save?: (fileName: string, bytes: Uint8Array, mime: string) => Promise<SavedExport>
  onStep?: (step: ExportStep) => void
}

/** Lazily loads the generator for a kind (each is its own chunk). */
export async function generate<K extends ExportKind>(kind: K, data: ExportData, options: ExportOptionsByKind[K], ctx: ExportContext): Promise<ExportResult> {
  if (kind === 'cv') {
    const { generateCv } = await import('./generators/cv')
    return generateCv(data, options as ExportOptionsByKind['cv'], ctx)
  }
  if (kind === 'registerPdf') {
    const { generateRegisterPdf } = await import('./generators/registerPdf')
    return generateRegisterPdf(data, options as ExportOptionsByKind['registerPdf'], ctx)
  }
  const { generateRegisterCsv } = await import('./generators/csv')
  return generateRegisterCsv(data, options as ExportOptionsByKind['registerCsv'], ctx)
}

export async function runExport<K extends ExportKind>(
  db: Executor,
  kind: K,
  options: ExportOptionsByKind[K],
  ctx: ExportContext & { seaServiceSettings: SeaServiceSettings },
  deps: RunExportDeps = {},
): Promise<ExportFile> {
  deps.onStep?.('reading')
  const includePhoto = kind === 'cv' && (options as ExportOptionsByKind['cv']).includePhoto
  const data = await loadExportData(db, { today: ctx.today, seaServiceSettings: ctx.seaServiceSettings, includePhoto, store: deps.store })
  deps.onStep?.('building')
  await ctx.yieldToUi?.()
  const result = await generate(kind, data, options, ctx)
  deps.onStep?.('saving')
  const fileName = exportFileName(kind, ctx.today)
  const mime = exportMime(kind)
  const saved = await (deps.save ?? saveExportFile)(fileName, result.bytes, mime)
  return { ...result, kind, fileName: saved.fileName, mime, saved }
}
