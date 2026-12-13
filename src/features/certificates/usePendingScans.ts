import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { getDefaultAttachmentStore, isAttachmentError, prepareScan, replaceAttachmentFile } from '@/data/attachments'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { CERTIFICATE_SCAN_KINDS, type Attachment, type CertificateScanKind } from '@/domain/types'

import { CaptureCancelled, type CaptureSource, captureScan } from './capture'
import type { ScanMap, ScansApi } from './useScans'

interface Held {
  bytes: Uint8Array
  fileName: string
  mime: string
}

function emptyMap(): ScanMap {
  return Object.fromEntries(CERTIFICATE_SCAN_KINDS.map((kind) => [kind, { kind, attachment: null, url: null, busy: false, error: null }])) as ScanMap
}

export interface PendingScansApi extends ScansApi {
  /** Stores every held scan on the new record. Resolves to how many could not be saved. */
  commit: (certificateId: string) => Promise<number>
  /** Drops every held scan (leaving the create step). */
  clear: () => void
}

/**
 * Scans taken before the document exists ("Add a scan first" on the create step): captured and
 * compressed like any scan, held in memory (never written to disk) until the record is created, then
 * saved on it. Same shape as `useScans`, so the slots and the preview work unchanged.
 */
export function usePendingScans(): PendingScansApi {
  const db = useDb()
  const { t } = useTranslation('certificates')
  const [scans, setScans] = useState<ScanMap>(emptyMap)
  const held = useRef(new Map<CertificateScanKind, Held>())

  const revoke = (map: ScanMap): void => {
    for (const scan of Object.values(map)) if (scan.url) URL.revokeObjectURL(scan.url)
  }
  const latest = useRef(scans)
  useEffect(() => {
    latest.current = scans
  }, [scans])
  useEffect(() => () => revoke(latest.current), [])

  const add = useCallback(
    async (kind: CertificateScanKind, source: CaptureSource): Promise<void> => {
      let captured
      try {
        captured = await captureScan(source)
      } catch (err) {
        if (err instanceof CaptureCancelled) return
        reportError(err, { source: 'certificates.capture' })
        setScans((prev) => ({ ...prev, [kind]: { ...prev[kind], error: t('scanErrors.storage') } }))
        return
      }
      setScans((prev) => ({ ...prev, [kind]: { ...prev[kind], busy: true, error: null } }))
      try {
        const prepared = await prepareScan(captured)
        held.current.set(kind, { bytes: prepared.bytes, fileName: prepared.fileName, mime: prepared.mime })
        const url = prepared.mime.startsWith('image/') ? URL.createObjectURL(new Blob([new Uint8Array(prepared.bytes)], { type: prepared.mime })) : null
        const attachment: Attachment = {
          id: `pending-${kind}`,
          ownerTable: 'certificate',
          ownerId: '',
          kind,
          fileName: prepared.fileName,
          mime: prepared.mime,
          sizeBytes: prepared.bytes.byteLength,
          sha256: null,
          createdAt: '',
        }
        setScans((prev) => {
          if (prev[kind].url) URL.revokeObjectURL(prev[kind].url)
          return { ...prev, [kind]: { kind, attachment, url, busy: false, error: null } }
        })
      } catch (err) {
        const reason = isAttachmentError(err) ? err.reason : 'storage'
        if (!isAttachmentError(err)) reportError(err, { source: 'certificates.scanPrepare' })
        void haptics.error()
        setScans((prev) => ({ ...prev, [kind]: { ...prev[kind], busy: false, error: t(`scanErrors.${reason}`) } }))
      }
    },
    [t],
  )

  const remove = useCallback(async (kind: CertificateScanKind): Promise<void> => {
    held.current.delete(kind)
    setScans((prev) => {
      if (prev[kind].url) URL.revokeObjectURL(prev[kind].url)
      return { ...prev, [kind]: { kind, attachment: null, url: null, busy: false, error: null } }
    })
  }, [])

  const read = useCallback(
    async (kind: CertificateScanKind) => {
      const file = held.current.get(kind)
      const attachment = scans[kind].attachment
      return file && attachment ? { attachment, bytes: file.bytes } : null
    },
    [scans],
  )

  const commit = useCallback(
    async (certificateId: string): Promise<number> => {
      let failed = 0
      for (const [kind, file] of held.current) {
        try {
          await replaceAttachmentFile(db, getDefaultAttachmentStore(), { ownerTable: 'certificate', ownerId: certificateId, kind, bytes: file.bytes, fileName: file.fileName, mime: file.mime })
        } catch (err) {
          failed += 1
          reportError(err, { source: 'certificates.pendingScanSave' })
        }
      }
      return failed
    },
    [db],
  )

  const clear = useCallback(() => {
    held.current.clear()
    setScans((prev) => {
      revoke(prev)
      return emptyMap()
    })
  }, [])

  const count = Object.values(scans).filter((s) => s.attachment !== null).length
  return useMemo(() => ({ scans, loading: false, count, add, remove, read, commit, clear }), [scans, count, add, remove, read, commit, clear])
}
