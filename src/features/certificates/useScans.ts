import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { getDefaultAttachmentStore, isAttachmentError, prepareScan, readAttachmentFile, replaceAttachmentFile, deleteAttachmentFile } from '@/data/attachments'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { listCertificateScans } from '@/data/repositories'
import { toast } from '@/design/components'
import { CERTIFICATE_SCAN_KINDS, type Attachment, type CertificateScanKind } from '@/domain/types'

import { CaptureCancelled, type CaptureSource, captureScan } from './capture'

export interface ScanState {
  kind: CertificateScanKind
  attachment: Attachment | null
  /** Object URL of an image scan (revoked when replaced or on unmount). */
  url: string | null
  busy: boolean
  /** Translated reason the last capture or read failed. */
  error: string | null
}

export type ScanMap = Record<CertificateScanKind, ScanState>

function emptyMap(): ScanMap {
  return Object.fromEntries(CERTIFICATE_SCAN_KINDS.map((kind) => [kind, { kind, attachment: null, url: null, busy: false, error: null }])) as ScanMap
}

const EMPTY: ScanMap = emptyMap()

export interface ScansApi {
  scans: ScanMap
  loading: boolean
  count: number
  /** Capture (camera, image or PDF), compress and store; replaces the slot's file. */
  add: (kind: CertificateScanKind, source: CaptureSource) => Promise<void>
  remove: (kind: CertificateScanKind) => Promise<void>
  /** Reads the stored bytes (the PDF "Open" action). */
  read: (kind: CertificateScanKind) => Promise<{ attachment: Attachment; bytes: Uint8Array } | null>
}

/**
 * A certificate's scans (front, back, PDF): rows from the database, image files as object URLs.
 * `readOnly` loads without offering capture (older versions). `onChanged` runs after a save or a removal.
 */
export function useScans(certificateId: string | null, onChanged?: () => void): ScansApi {
  const db = useDb()
  const { t } = useTranslation('certificates')
  // Keyed by the record they belong to, so a new selection never shows the previous record's scans.
  const [state, setState] = useState<{ forId: string | null; scans: ScanMap; loaded: boolean }>(() => ({ forId: certificateId, scans: emptyMap(), loaded: false }))
  const urls = useRef(new Set<string>())
  const idRef = useRef(certificateId)
  useEffect(() => {
    idRef.current = certificateId
  }, [certificateId])
  const current = state.forId === certificateId
  const scans = current ? state.scans : EMPTY
  const loading = certificateId !== null && (!current || !state.loaded)
  const setScans = useCallback(
    (fn: (prev: ScanMap) => ScanMap) => setState((prev) => (prev.forId === idRef.current ? { ...prev, scans: fn(prev.scans) } : prev)),
    [],
  )

  const revokeAll = useCallback(() => {
    for (const url of urls.current) URL.revokeObjectURL(url)
    urls.current.clear()
  }, [])

  const makeUrl = useCallback((bytes: Uint8Array, mime: string): string => {
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }))
    urls.current.add(url)
    return url
  }, [])

  const loadOne = useCallback(
    async (attachment: Attachment): Promise<ScanState> => {
      const kind = attachment.kind as CertificateScanKind
      if (!attachment.mime.startsWith('image/')) return { kind, attachment, url: null, busy: false, error: null }
      try {
        const found = await readAttachmentFile(db, getDefaultAttachmentStore(), attachment.id)
        if (!found) return { kind, attachment, url: null, busy: false, error: t('scans.readFailed') }
        return { kind, attachment, url: makeUrl(found.bytes, attachment.mime), busy: false, error: null }
      } catch (err) {
        reportError(err, { source: 'certificates.scanRead' })
        return { kind, attachment, url: null, busy: false, error: t('scans.readFailed') }
      }
    },
    [db, t, makeUrl],
  )

  useEffect(() => {
    let alive = true
    void (async () => {
      const next = emptyMap()
      try {
        const rows = certificateId ? await listCertificateScans(db, certificateId) : []
        for (const row of rows) {
          if (!(CERTIFICATE_SCAN_KINDS as readonly string[]).includes(row.kind)) continue
          next[row.kind as CertificateScanKind] = await loadOne(row)
        }
      } catch (err) {
        reportError(err, { source: 'certificates.scans' })
      }
      if (alive) setState({ forId: certificateId, scans: next, loaded: true })
    })()
    return () => {
      alive = false
      revokeAll()
    }
  }, [db, certificateId, loadOne, revokeAll])

  const patch = useCallback(
    (kind: CertificateScanKind, value: Partial<ScanState>): void => setScans((prev) => ({ ...prev, [kind]: { ...prev[kind], ...value } })),
    [setScans],
  )

  const add = useCallback(
    async (kind: CertificateScanKind, source: CaptureSource): Promise<void> => {
      const ownerId = idRef.current
      if (!ownerId) return
      let captured
      try {
        captured = await captureScan(source)
      } catch (err) {
        if (err instanceof CaptureCancelled) return
        reportError(err, { source: 'certificates.capture' })
        patch(kind, { error: t('scanErrors.storage') })
        return
      }
      patch(kind, { busy: true, error: null })
      try {
        const prepared = await prepareScan(captured)
        const saved = await replaceAttachmentFile(db, getDefaultAttachmentStore(), {
          ownerTable: 'certificate',
          ownerId,
          kind,
          bytes: prepared.bytes,
          fileName: prepared.fileName,
          mime: prepared.mime,
        })
        if (idRef.current !== ownerId) return
        const url = prepared.mime.startsWith('image/') ? makeUrl(prepared.bytes, prepared.mime) : null
        setScans((prev) => {
          const old = prev[kind].url
          if (old) {
            URL.revokeObjectURL(old)
            urls.current.delete(old)
          }
          return { ...prev, [kind]: { kind, attachment: saved, url, busy: false, error: null } }
        })
        void haptics.success()
        toast({ message: t('scans.saved'), kind: 'success' })
        onChanged?.()
      } catch (err) {
        const reason = isAttachmentError(err) ? err.reason : 'storage'
        if (!isAttachmentError(err)) reportError(err, { source: 'certificates.scanSave' })
        void haptics.error()
        patch(kind, { busy: false, error: t(`scanErrors.${reason}`) })
      }
    },
    [db, t, onChanged, setScans, patch, makeUrl],
  )

  const remove = useCallback(
    async (kind: CertificateScanKind): Promise<void> => {
      const current = scans[kind].attachment
      if (!current) return
      try {
        await deleteAttachmentFile(db, getDefaultAttachmentStore(), current.id)
        setScans((prev) => {
          const old = prev[kind].url
          if (old) {
            URL.revokeObjectURL(old)
            urls.current.delete(old)
          }
          return { ...prev, [kind]: { kind, attachment: null, url: null, busy: false, error: null } }
        })
        toast({ message: t('scans.removed'), kind: 'success' })
        onChanged?.()
      } catch (err) {
        reportError(err, { source: 'certificates.scanRemove' })
        void haptics.error()
        toast({ message: t('scans.removeFailed'), kind: 'error' })
      }
    },
    [db, scans, t, onChanged, setScans],
  )

  const read = useCallback(
    async (kind: CertificateScanKind) => {
      const current = scans[kind].attachment
      if (!current) return null
      return readAttachmentFile(db, getDefaultAttachmentStore(), current.id)
    },
    [db, scans],
  )

  const count = Object.values(scans).filter((s) => s.attachment !== null).length
  return { scans, loading, count, add, remove, read }
}
