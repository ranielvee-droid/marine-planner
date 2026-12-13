import { describe, expect, it, vi } from 'vitest'

import type { ErrorLogEntry } from '@/domain/types'

import { copyText, formatErrorLogText } from '../errorLogText'
import { CUSTOM_ZONE, parseCustomZone, zoneChoice, zoneLabel } from '../zoneOffset'
import { sectionFromPath } from '../sections'

describe('zone offsets', () => {
  it('parses typed offsets in the usual spellings', () => {
    expect(parseCustomZone('+5:30')).toBe(330)
    expect(parseCustomZone('UTC+8')).toBe(480)
    expect(parseCustomZone('-03:30')).toBe(-210)
    expect(parseCustomZone('−4')).toBe(-240)
    expect(parseCustomZone('8')).toBe(480)
    expect(parseCustomZone('-9.5')).toBe(-570)
    expect(parseCustomZone('Z')).toBe(0)
  })

  it('rejects nonsense and offsets beyond ±14:00', () => {
    expect(parseCustomZone('')).toBeNull()
    expect(parseCustomZone('+15')).toBeNull()
    expect(parseCustomZone('+5:75')).toBeNull()
    expect(parseCustomZone('8.3')).toBeNull()
    expect(parseCustomZone('east')).toBeNull()
  })

  it('refuses offsets that are not on a quarter hour, whatever the spelling', () => {
    expect(parseCustomZone('+05:17')).toBeNull()
    expect(parseCustomZone('UTC+8:20')).toBeNull()
    expect(parseCustomZone('-0:01')).toBeNull()
    expect(parseCustomZone('+5:45')).toBe(345)
    expect(parseCustomZone('+8:45')).toBe(525)
    expect(parseCustomZone('+14:00')).toBe(840)
    expect(parseCustomZone('-14:15')).toBeNull()
  })

  it('maps stored offsets to chips and labels', () => {
    expect(zoneChoice(480)).toBe('480')
    expect(zoneChoice(345)).toBe(CUSTOM_ZONE)
    expect(zoneLabel(330)).toBe('+05:30')
    expect(zoneLabel(-300)).toBe('-05')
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
