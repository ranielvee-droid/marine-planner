import { useEffect, useState } from 'react'

import { useDb } from '@/app/providers'
import { getDefaultAttachmentStore, readAttachmentFile } from '@/data/attachments'
import { reportError } from '@/data/platform/errorReporting'

export type PhotoState = { state: 'none' } | { state: 'loading' } | { state: 'ready'; url: string } | { state: 'missing' }

/** Object URL of a stored attachment (revoked on change and unmount). */
export function useAttachmentUrl(attachmentId: string | null): PhotoState {
  const db = useDb()
  const [result, setResult] = useState<{ id: string; url: string | null } | null>(null)

  useEffect(() => {
    if (!attachmentId) return
    let alive = true
    let url: string | null = null
    void (async () => {
      try {
        const found = await readAttachmentFile(db, getDefaultAttachmentStore(), attachmentId)
        if (!alive) return
        if (found && typeof URL.createObjectURL === 'function') url = URL.createObjectURL(new Blob([found.bytes], { type: found.attachment.mime }))
        setResult({ id: attachmentId, url })
      } catch (err) {
        reportError(err, { source: 'me.photo' })
        if (alive) setResult({ id: attachmentId, url: null })
      }
    })()
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [db, attachmentId])

  if (!attachmentId) return { state: 'none' }
  if (!result || result.id !== attachmentId) return { state: 'loading' }
  return result.url ? { state: 'ready', url: result.url } : { state: 'missing' }
}

