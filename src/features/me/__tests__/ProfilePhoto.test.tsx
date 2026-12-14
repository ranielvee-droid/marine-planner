import { cleanup, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MemoryAttachmentStore, setDefaultAttachmentStore, setProfilePhoto } from '@/data/attachments'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { makeTestDb, seedPerson } from '@/test/utils'

import { renderMe } from './renderMe'

/** A 1 × 1 PNG (fictional photo). */
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))

let db: SqlJsDatabase
let store: MemoryAttachmentStore

beforeEach(async () => {
  db = await makeTestDb()
  store = new MemoryAttachmentStore()
  setDefaultAttachmentStore(store)
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:sample')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
})
afterEach(async () => {
  cleanup()
  setDefaultAttachmentStore(null)
  vi.restoreAllMocks()
  await db.close()
})

describe('Profile photo controls (final review #8)', () => {
  it('without a photo: the silhouette, "Choose photo" and no "Remove photo"', async () => {
    await seedPerson(db)
    await renderMe(db, '/me/profile')
    expect(await screen.findByTestId('me-photo-choose')).toHaveTextContent('Choose photo')
    expect(screen.getByTestId('me-photo-placeholder')).toBeInTheDocument()
    expect(screen.queryByTestId('me-photo-remove')).toBeNull()
  })

  it('with a stored photo: "Change photo" and "Remove photo"', async () => {
    const person = await seedPerson(db)
    await setProfilePhoto(db, store, person.id, { bytes: PNG, fileName: 'photo.png', mime: 'image/png' })
    await renderMe(db, '/me/profile')
    await waitFor(() => expect(screen.getByTestId('me-photo-remove')).toHaveTextContent('Remove photo'))
    expect(screen.getByTestId('me-photo-choose')).toHaveTextContent('Change photo')
    expect(screen.getByTestId('me-photo')).toBeInTheDocument()
  })
})
