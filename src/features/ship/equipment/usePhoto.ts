import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { deleteAttachmentFile, getDefaultAttachmentStore, isAttachmentError, prepareScan, readAttachmentFile, setLsaItemPhoto } from '@/data/attachments'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { listLsaItemPhotos } from '@/data/repositories'
import { toast } from '@/design/components'
import type { Attachment } from '@/domain/types'
import { CaptureCancelled, type CaptureSource, captureScan } from '@/features/certificates/capture'

export interface PhotoApi {
  /** Null while the item has no photo. */
  attachment: Attachment | null
  /** Object URL of the photo (revoked when replaced or on unmount). */
  url: string | null
  loading: boolean
  busy: boolean
  error: string | null
  add: (source: Extract<CaptureSource, 'camera' | 'image'>) => Promise<void>
  remove: () => Promise<void>
}

/** The equipment photo (one per item): read, take or pick, compress and store, remove. */
export function useItemPhoto(itemId: string | null): PhotoApi {
  const db = useDb()
  const { t } = useTranslation('ship-equipment')
  const [state, setState] = useState<{ forId: string | null; attachment: Attachment | null; url: string | null; loaded: boolean; error: string | null }>({
    forId: itemId,
    attachment: null,
    url: null,
    loaded: false,
    error: null,
  })
  const [busy, setBusy] = useState(false)
  const setError = useCallback((error: string | null) => setState((prev) => ({ ...prev, error })), [])
  const idRef = useRef(itemId)
  const urlRef = useRef<string | null>(null)

  useEffect(() => {
    idRef.current = itemId
  }, [itemId])

  const setUrl = useCallback((bytes: Uint8Array | null, mime: string): string | null => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = bytes ? URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime })) : null
    return urlRef.current
  }, [])

  useEffect(() => {
    let alive = true
    void (async () => {
      let attachment: Attachment | null = null
      let url: string | null = null
      let error: string | null = null
      try {
        attachment = itemId ? ((await listLsaItemPhotos(db, itemId))[0] ?? null) : null
        if (attachment) {
          const found = await readAttachmentFile(db, getDefaultAttachmentStore(), attachment.id)
          if (!alive) return
          url = found ? setUrl(found.bytes, attachment.mime) : null
          if (!found) error = t('photo.readFailed')
        }
      } catch (err) {
        reportError(err, { source: 'ship.equipment.photo' })
        error = t('photo.readFailed')
      }
      if (alive) setState({ forId: itemId, attachment, url, loaded: true, error })
    })()
    return () => {
      alive = false
    }
  }, [db, itemId, setUrl, t])


  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      urlRef.current = null
    },
    [],
  )

  const add = useCallback(
    async (source: Extract<CaptureSource, 'camera' | 'image'>): Promise<void> => {
      const ownerId = idRef.current
      if (!ownerId) return
      let captured
      try {
        captured = await captureScan(source)
      } catch (err) {
        if (err instanceof CaptureCancelled) return
        reportError(err, { source: 'ship.equipment.capture' })
        setError(t('photo.saveFailed'))
        return
      }
      setBusy(true)
      setError(null)
      try {
        const prepared = await prepareScan(captured)
        if (!prepared.mime.startsWith('image/')) throw new Error('not an image')
        const saved = await setLsaItemPhoto(db, getDefaultAttachmentStore(), ownerId, { bytes: prepared.bytes, fileName: prepared.fileName, mime: prepared.mime })
        if (idRef.current !== ownerId) return
        setState({ forId: ownerId, attachment: saved, url: setUrl(prepared.bytes, prepared.mime), loaded: true, error: null })
        void haptics.success()
        toast({ message: t('photo.saved'), kind: 'success' })
      } catch (err) {
        if (!isAttachmentError(err)) reportError(err, { source: 'ship.equipment.photoSave' })
        void haptics.error()
        setError(t('photo.saveFailed'))
      } finally {
        setBusy(false)
      }
    },
    [db, t, setUrl, setError],
  )

  const remove = useCallback(async (): Promise<void> => {
    const current = state.attachment
    if (!current) return
    try {
      await deleteAttachmentFile(db, getDefaultAttachmentStore(), current.id)
      setState((prev) => ({ ...prev, attachment: null, url: setUrl(null, '') }))
      toast({ message: t('photo.removed'), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'ship.equipment.photoRemove' })
      void haptics.error()
      toast({ message: t('photo.removeFailed'), kind: 'error' })
    }
  }, [db, state.attachment, t, setUrl])

  const current = state.forId === itemId
  return {
    attachment: current ? state.attachment : null,
    url: current ? state.url : null,
    loading: itemId !== null && (!current || !state.loaded),
    busy,
    error: current ? state.error : null,
    add,
    remove,
  }
}
