import { z } from 'zod'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { getAllSettings } from '@/data/repositories/settings'
import { ValidationError } from '@/domain/errors'
import { makeTestDb } from '@/test/utils'
import { MAX_DRAFT_CHARS, clearDraft, loadDraft, saveDraft } from './drafts'

let db: SqlJsDatabase
beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('drafts', () => {
  it('saves, loads, overwrites and clears under draft.<key>', async () => {
    expect(await loadDraft(db, 'onboarding')).toBeNull()
    await saveDraft(db, 'onboarding', { step: 2, name: 'Synthetic' })
    expect(await loadDraft(db, 'onboarding')).toEqual({ step: 2, name: 'Synthetic' })
    await saveDraft(db, 'onboarding', { step: 3 })
    expect(await loadDraft(db, 'onboarding')).toEqual({ step: 3 })
    const rows = await db.query<{ key: string }>("SELECT key FROM app_setting WHERE key LIKE 'draft.%'")
    expect(rows).toEqual([{ key: 'draft.onboarding' }])
    await clearDraft(db, 'onboarding')
    expect(await loadDraft(db, 'onboarding')).toBeNull()
  })

  it('validates with a schema and treats mismatches as absent', async () => {
    const schema = z.object({ step: z.number() })
    await saveDraft(db, 'flow', { step: 'two' })
    expect(await loadDraft(db, 'flow', schema)).toBeNull()
    await saveDraft(db, 'flow', { step: 2 })
    expect(await loadDraft(db, 'flow', schema)).toEqual({ step: 2 })
  })

  it('returns null for unreadable stored JSON', async () => {
    await db.run("INSERT INTO app_setting (key, value_json, updated_at) VALUES ('draft.bad', '{oops', '2026-12-12T00:00:00.000Z')")
    expect(await loadDraft(db, 'bad')).toBeNull()
  })

  it('rejects bad keys and values that are not plain JSON', async () => {
    await expect(saveDraft(db, '../x', {})).rejects.toBeInstanceOf(ValidationError)
    await expect(saveDraft(db, '', {})).rejects.toBeInstanceOf(ValidationError)
    await expect(saveDraft(db, 'k', 'text')).rejects.toBeInstanceOf(ValidationError)
    await expect(saveDraft(db, 'k', { when: new Date() })).rejects.toBeInstanceOf(ValidationError)
    await expect(saveDraft(db, 'k', { n: Number.NaN })).rejects.toBeInstanceOf(ValidationError)
    await expect(saveDraft(db, 'k', { big: 'x'.repeat(MAX_DRAFT_CHARS) })).rejects.toBeInstanceOf(ValidationError)
  })

  it('does not disturb typed settings', async () => {
    await saveDraft(db, 'onboarding', { step: 1 })
    const settings = await getAllSettings(db)
    expect(settings.language).toBe('en')
  })
})
