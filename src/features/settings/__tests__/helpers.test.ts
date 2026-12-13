import { describe, expect, it, vi } from 'vitest'

import type { ErrorLogEntry } from '@/domain/types'

import { copyText, formatErrorLogText } from '../errorLogText'
import { ZONE_OFFSETS, zoneLabel, zoneName, zoneOptions } from '../zoneOffset'
import { sectionFromPath } from '../sections'

describe('zone offsets', () => {
  it('lists every offset in use, west to east, within ±14:00', () => {
    expect(ZONE_OFFSETS[0]).toBe(-720)
    expect(ZONE_OFFSETS[ZONE_OFFSETS.length - 1]).toBe(840)
    expect([...ZONE_OFFSETS].sort((a, b) => a - b)).toEqual([...ZONE_OFFSETS])
    expect(ZONE_OFFSETS).toEqual(expect.arrayContaining([-570, -210, 0, 330, 345, 525, 765]))
  })

  it('labels offsets with a true minus sign and a ± for zero', () => {
    expect(zoneLabel(330)).toBe('+05:30')
    expect(zoneLabel(-300)).toBe('\u221205:00')
    expect(zoneLabel(0)).toBe('\u00b100:00')
    expect(zoneName(480)).toBe('UTC+08:00')
  })

  it('keeps an off-list stored offset selectable', () => {
    expect(zoneOptions(480)).toEqual([...ZONE_OFFSETS])
    const options = zoneOptions(15)
    expect(options).toContain(15)
    expect(options.length).toBe(ZONE_OFFSETS.length + 1)
    expect([...options].sort((a, b) => a - b)).toEqual(options)
  })
})

describe('error log text and clipboard', () => {
  const entries: ErrorLogEntry[] = [
    { id: 2, at: '2026-12-12T10:00:00.000Z', level: 'error', source: 'backup.now', message: 'Disk full', stack: 'Error: Disk full\n  at save', context: { fileName: 'a.seabak' } },
    { id: 1, at: '2026-12-11T10:00:00.000Z', level: 'warn', source: null, message: 'Setting repaired', stack: null, context: null },
  ]

  it('formats a readable report with stacks indented', () => {
    const text = formatErrorLogText(entries, { header: 'Log', appVersion: '0.1.0 (web)', platform: 'web', generatedAt: '2026-12-12T12:00:00.000Z' })
    expect(text).toContain('Entries: 2')
    expect(text).toContain('[2026-12-12T10:00:00.000Z] ERROR backup.now: Disk full')
    expect(text).toContain('    at save')
    expect(text).toContain('context: {"fileName":"a.seabak"}')
    expect(text).toContain('[2026-12-11T10:00:00.000Z] WARN: Setting repaired')
  })

  it('copies through the Clipboard API, then falls back to execCommand', async () => {
    const writeText = vi.fn(async () => undefined)
    expect(await copyText('a', { clipboard: { writeText } })).toBe(true)
    expect(writeText).toHaveBeenCalledWith('a')

    const refused = { writeText: vi.fn(async () => Promise.reject(new Error('denied'))) }
    const exec = vi.fn(() => true)
    Object.defineProperty(document, 'execCommand', { value: exec, configurable: true })
    expect(await copyText('b', { clipboard: refused })).toBe(true)
    expect(exec).toHaveBeenCalledWith('copy')
    expect(document.querySelector('textarea')).toBeNull()

    exec.mockReturnValue(false)
    expect(await copyText('c', { clipboard: null })).toBe(false)
  })
})


describe('sectionFromPath', () => {
  it('reads the section from the URL', () => {
    expect(sectionFromPath('/settings/units')).toBe('units')
    expect(sectionFromPath('/settings/security/')).toBe('security')
    expect(sectionFromPath('/settings')).toBeUndefined()
    expect(sectionFromPath('/settings/backup')).toBeUndefined()
  })
})
