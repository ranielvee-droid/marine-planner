/**
 * Fictional ship register for the demo seed (`?seed=demo` only; `?seed=fresh` stays empty).
 * Everything is invented: serials and certificate numbers say DEMO, authorities are "Example …".
 *
 * Covers every status the screens need, relative to today (T):
 * - overdue: the port liferaft's annual service (last done T − 13 months)
 * - expired: the hand flares in the port lifeboat (expired T − 10 days)
 * - due soon: the EPIRB battery (T + 40 days) and the port falls' end-for-end turn (T + 3 months)
 * - out of service: the galley extinguisher
 * - no date: lifejackets, immersion suits and the other counted items without tracked dates
 * - the four default checklists: LSA weekly with a record at T − 7 that found 2 defects (one closed,
 *   one still open), FFA weekly last done T − 9 (overdue), others recent
 * - 13 ship certificates: the ISM SMC expiring in 45 days, the Safety Equipment annual window open now
 */
import type { Executor } from '@/data/repositories/_shared'
import { addAttachment } from '@/data/repositories/attachments'
import { completeChecklistRecord, listChecklistTemplateItems, loadDefaultChecklistTemplates } from '@/data/repositories/checklists'
import { closeDefect } from '@/data/repositories/defects'
import { markLsaDueDone } from '@/data/repositories/lsaDues'
import { createLsaItem } from '@/data/repositories/lsaItems'
import { createShipCertificate, markSurveyWindowDone } from '@/data/repositories/shipCertificates'
import type { LsaDueDraft, LsaItemInput, ShipCertificateInput } from '@/domain/schemas'
import { addDaysYmd, addMonthsYmd } from '@/domain/ymd'

export interface SeedFile {
  id: string
  bytes: Uint8Array
  sha256: string
}

/** Placeholder pictures the demo uses (key → text on the card). Written before the transaction. */
export const DEMO_SHIP_PHOTOS: Record<string, readonly string[]> = {
  liferaft: ['SAMPLE', 'LIFERAFT'],
  epirb: ['SAMPLE', 'EPIRB'],
  defect: ['SAMPLE', 'DEFECT PHOTO'],
  safety_equipment: ['SAMPLE', 'SAFETY EQUIPMENT'],
}

type DemoItem = { key: string; input: Omit<LsaItemInput, 'shipId'>; dues?: LsaDueDraft[] }

/** The demo items relative to today (exported for tests). */
export function demoLsaItems(today: string): DemoItem[] {
  const d = (days: number): string => addDaysYmd(today, days) ?? today
  const m = (months: number): string => addMonthsYmd(today, months) ?? today
  const every = (kind: LsaDueDraft['kind'], months: number, last: string): LsaDueDraft => ({ kind, mode: 'interval', intervalMonths: months, lastDoneDate: last })
  const until = (kind: LsaDueDraft['kind'], date: string): LsaDueDraft => ({ kind, mode: 'expiry', expiryDate: date })
  const item = (key: string, input: Omit<LsaItemInput, 'shipId'>, dues?: LsaDueDraft[]): DemoItem => ({ key, input, dues })
  return [
    // LSA
    item('liferaft_port', { typeKey: 'liferaft', location: 'Boat deck, port', serialNumber: 'LR-DEMO-0001', makeModel: 'Example 25-person', manufactureDate: m(-50) }, [every('service', 12, m(-13)), every('hru_expiry', 24, m(-6))]),
    item('liferaft_stbd', { typeKey: 'liferaft', location: 'Boat deck, starboard', serialNumber: 'LR-DEMO-0002', makeModel: 'Example 25-person', manufactureDate: m(-50) }, [every('service', 12, m(-4)), every('hru_expiry', 24, m(-10))]),
    item('liferaft_fwd', { typeKey: 'liferaft', location: 'Forecastle', serialNumber: 'LR-DEMO-0003', makeModel: 'Example 6-person', manufactureDate: m(-40) }, [every('service', 12, m(-2)), every('hru_expiry', 24, m(-2))]),
    item('lifeboat', { typeKey: 'lifeboat', location: 'Boat deck, port', serialNumber: 'LB-DEMO-0001', makeModel: 'Example enclosed lifeboat' }, [every('service', 12, m(-3))]),
    item('rescue_boat', { typeKey: 'rescue_boat', location: 'Boat deck, starboard', serialNumber: 'RB-DEMO-0001' }, [every('service', 12, m(-5))]),
    item('falls_port', { typeKey: 'davit_falls', location: 'Boat deck, port', notes: 'Sample record for the lifeboat falls.' }, [
      every('end_for_end', 30, m(-27)),
      every('renewal', 60, m(-27)),
      every('release_gear_test', 60, m(-20)),
    ]),
    item('epirb', { typeKey: 'epirb', location: 'Bridge wing, starboard', serialNumber: 'EP-DEMO-0001', makeModel: 'Example float-free EPIRB' }, [
      until('battery_expiry', d(40)),
      every('hru_expiry', 24, m(-12)),
      every('annual_test', 12, m(-9)),
      every('shore_maintenance', 60, m(-30)),
    ]),
    item('sart', { typeKey: 'sart', location: 'Bridge', quantity: 2, serialNumber: 'SA-DEMO-0001' }, [until('battery_expiry', m(30))]),
    item('rockets', { typeKey: 'rocket_parachute_flare', location: 'Bridge', quantity: 12 }, [until('expiry', m(20))]),
    item('hand_flares', { typeKey: 'hand_flare', location: 'Lifeboat, port', quantity: 6 }, [until('expiry', d(-10))]),
    item('smoke', { typeKey: 'buoyant_smoke_signal', location: 'Lifeboat, port', quantity: 2 }, [until('expiry', m(14))]),
    item('line_throwing', { typeKey: 'line_throwing_appliance', location: 'Bridge', quantity: 4 }, [until('expiry', m(26))]),
    item('lifejackets_accom', { typeKey: 'lifejacket', location: 'Accommodation, cabins', quantity: 24 }),
    item('lifejackets_bridge', { typeKey: 'lifejacket', location: 'Bridge', quantity: 4 }),
    item('lifejackets_er', { typeKey: 'lifejacket', location: 'Engine control room', quantity: 3 }),
    item('immersion', { typeKey: 'immersion_suit', location: 'Accommodation, cabins', quantity: 24 }),
    item('tpa', { typeKey: 'tpa', location: 'Lifeboat, port', quantity: 4 }),
    item('lifebuoys', { typeKey: 'lifebuoy', location: 'Bridge wings', quantity: 2 }),
    item('lifebuoy_lights', { typeKey: 'lifebuoy_light', location: 'Bridge wings', quantity: 2 }, [until('battery_expiry', m(9))]),
    item('lifebuoy_smoke', { typeKey: 'lifebuoy_smoke_signal', location: 'Bridge wings', quantity: 2 }, [until('expiry', m(16))]),
    // FFA
    item('ext_er', { typeKey: 'portable_extinguisher', location: 'Engine room', quantity: 8, makeModel: 'Example 6 kg powder' }, [every('annual_inspection', 12, m(-5)), until('hydrostatic_test', m(36))]),
    item('ext_accom', { typeKey: 'portable_extinguisher', location: 'Accommodation, cabins', quantity: 12, makeModel: 'Example 9 l foam' }, [every('annual_inspection', 12, m(-5)), until('hydrostatic_test', m(24))]),
    item('ext_galley', { typeKey: 'portable_extinguisher', location: 'Galley', quantity: 1, serialNumber: 'EX-DEMO-0042', statusOverride: 'out_of_service', notes: 'Sample note: seal broken, spare in use.' }, [
      every('annual_inspection', 12, m(-11)),
      until('hydrostatic_test', m(18)),
    ]),
    item('scba', { typeKey: 'scba_cylinder', location: 'Fire control station', quantity: 4 }, [until('hydrostatic_test', m(18))]),
    item('eebd', { typeKey: 'eebd', location: 'Engine room', quantity: 4 }, [until('hydrostatic_test', m(30))]),
    item('co2', { typeKey: 'fixed_co2', location: 'CO2 room' }, [every('service', 12, m(-7))]),
    item('outfits', { typeKey: 'firemans_outfit', location: 'Fire control station', quantity: 2 }),
    item('hoses', { typeKey: 'fire_hose', location: 'Main deck', quantity: 10 }),
    item('isc', { typeKey: 'intl_shore_connection', location: 'Fire control station' }),
  ]
}

type DemoCert = { key: string; input: Omit<ShipCertificateInput, 'shipId'>; done?: number[] }

/** Five-year certificate issued `issuedMonthsAgo` months before today (expiry = issue + 5 years − 1 day). */
function fiveYear(today: string, issuedMonthsAgo: number): { issueDate: string; expiryDate: string } {
  const issueDate = addMonthsYmd(today, -issuedMonthsAgo) ?? today
  return { issueDate, expiryDate: addDaysYmd(addMonthsYmd(issueDate, 60) ?? issueDate, -1) ?? issueDate }
}

/** The demo certificates relative to today (exported for tests). */
export function demoShipCertificates(today: string): DemoCert[] {
  const flag = 'Example Flag Administration'
  const cls = 'Example Classification Society'
  // Safety Equipment: the 2nd anniversary is today, so its window is open now.
  const seExpiry = addMonthsYmd(today, 36) ?? today
  const seIssue = addDaysYmd(addMonthsYmd(seExpiry, -60) ?? seExpiry, 1) ?? seExpiry
  return [
    { key: 'safety_construction', input: { typeKey: 'safety_construction', number: 'SC-DEMO-0001', issuingAuthority: cls, ...fiveYear(today, 30) }, done: [1, 2] },
    { key: 'safety_equipment', input: { typeKey: 'safety_equipment', number: 'SE-DEMO-0001', issuingAuthority: cls, issueDate: seIssue, expiryDate: seExpiry }, done: [1] },
    { key: 'safety_radio', input: { typeKey: 'safety_radio', number: 'SR-DEMO-0001', issuingAuthority: cls, ...fiveYear(today, 8) } },
    { key: 'load_line', input: { typeKey: 'load_line', number: 'LL-DEMO-0001', issuingAuthority: cls, ...fiveYear(today, 40) }, done: [1, 2, 3] },
    { key: 'iopp', input: { typeKey: 'iopp', number: 'IOPP-DEMO-0001', issuingAuthority: cls, ...fiveYear(today, 14) }, done: [1] },
    { key: 'iapp', input: { typeKey: 'iapp', number: 'IAPP-DEMO-0001', issuingAuthority: cls, ...fiveYear(today, 14) }, done: [1] },
    { key: 'ispp', input: { typeKey: 'ispp', number: 'ISPP-DEMO-0001', issuingAuthority: cls, ...fiveYear(today, 20) } },
    { key: 'ism_smc', input: { typeKey: 'ism_smc', number: 'SMC-DEMO-0001', issuingAuthority: flag, issueDate: addDaysYmd(today, 45 - 5 * 365), expiryDate: addDaysYmd(today, 45) } },
    { key: 'issc', input: { typeKey: 'issc', number: 'ISSC-DEMO-0001', issuingAuthority: flag, ...fiveYear(today, 30) } },
    { key: 'mlc', input: { typeKey: 'mlc', number: 'MLC-DEMO-0001', issuingAuthority: flag, ...fiveYear(today, 40) } },
    { key: 'tonnage', input: { typeKey: 'tonnage', number: 'TON-DEMO-0001', issuingAuthority: flag, issueDate: addMonthsYmd(today, -96), noExpiry: true } },
    { key: 'registry', input: { typeKey: 'registry', number: 'REG-DEMO-0001', issuingAuthority: flag, ...fiveYear(today, 32) } },
    { key: 'safe_manning', input: { typeKey: 'safe_manning', number: 'MSM-DEMO-0001', issuingAuthority: flag, issueDate: addMonthsYmd(today, -60), noExpiry: true } },
  ]
}

/**
 * Seeds the demo ship's register inside the caller's transaction. `files` holds the placeholder
 * pictures already written to the attachment store (keys of `DEMO_SHIP_PHOTOS`).
 */
export async function seedShipRegister(tx: Executor, shipId: string, today: string, files: ReadonlyMap<string, SeedFile>, by = 'Sample Officer'): Promise<void> {
  const ids = new Map<string, string>()
  for (const { key, input, dues } of demoLsaItems(today)) {
    const created = await createLsaItem(tx, { ...input, shipId }, { dues: dues ?? 'none' })
    ids.set(key, created.item.id)
    if (key === 'liferaft_stbd') {
      // History: the starboard liferaft's last service, recorded with "Mark done".
      const service = created.dues.find((d) => d.kind === 'service')
      if (service) {
        await tx.run('UPDATE lsa_due SET last_done_date = ? WHERE id = ?', [addMonthsYmd(today, -16), service.id])
        await markLsaDueDone(tx, service.id, { date: addMonthsYmd(today, -4) ?? today, by, note: 'Sample entry: serviced ashore by an example service station.', today })
      }
    }
  }
  const photo = async (key: string, ownerTable: string, ownerId: string, kind: string): Promise<void> => {
    const file = files.get(key)
    if (!file) return
    await addAttachment(tx, { id: file.id, ownerTable, ownerId, kind, fileName: `${kind}.png`, mime: 'image/png', sizeBytes: file.bytes.length, sha256: file.sha256 })
  }
  await photo('liferaft', 'lsa_item', ids.get('liferaft_port') ?? '', 'photo')
  await photo('epirb', 'lsa_item', ids.get('epirb') ?? '', 'photo')

  const { created } = await loadDefaultChecklistTemplates(tx, shipId)
  const byKey = new Map(created.map((c) => [c.template.presetKey, c]))
  const d = (days: number): string => addDaysYmd(today, days) ?? today
  const allOk = async (key: string, date: string, time: string): Promise<void> => {
    const t = byKey.get(key)
    if (!t) return
    await completeChecklistRecord(tx, { templateId: t.template.id, performedDate: date, performedTime: time, performedBy: by, items: t.items.map((i) => ({ templateItemId: i.id, result: 'ok' as const })) })
  }
  await allOk('lsa_weekly', d(-14), '09:30')
  // LSA weekly at T − 7 found two defects: a lifebuoy light and the port liferaft's painter.
  const weekly = byKey.get('lsa_weekly')
  if (weekly) {
    const lines = await listChecklistTemplateItems(tx, weekly.template.id)
    const lifebuoyLine = lines.find((l) => l.linkedTypeKey === 'lifebuoy')
    const liferaftLine = lines.find((l) => l.linkedTypeKey === 'liferaft')
    const record = await completeChecklistRecord(tx, {
      templateId: weekly.template.id,
      performedDate: d(-7),
      performedTime: '09:15',
      performedBy: by,
      notes: 'Sample record for the demo.',
      items: lines.map((l) =>
        l.id === lifebuoyLine?.id
          ? { templateItemId: l.id, result: 'defect' as const, note: 'Starboard lifebuoy light does not flash when tested.', lsaItemId: ids.get('lifebuoy_lights') ?? null }
          : l.id === liferaftLine?.id
            ? { templateItemId: l.id, result: 'defect' as const, note: 'Port liferaft painter is worn near the weak link.', lsaItemId: ids.get('liferaft_port') ?? null }
            : { templateItemId: l.id, result: 'ok' as const },
      ),
    })
    const light = record.defects.find((x) => x.lsaItemId === ids.get('lifebuoy_lights'))
    if (light) await closeDefect(tx, light.id, { closedDate: d(-5), closingNote: 'Sample closing note: battery pack replaced from ship spares and tested.' })
    const painterLine = record.items.find((i) => i.templateItemId === liferaftLine?.id)
    if (painterLine) await photo('defect', 'checklist_record_item', painterLine.id, 'photo')
  }
  const monthly = byKey.get('lsa_monthly')
  if (monthly) {
    await completeChecklistRecord(tx, {
      templateId: monthly.template.id,
      performedDate: d(-20),
      performedTime: '14:00',
      performedBy: by,
      items: monthly.items.map((i) => ({ templateItemId: i.id, result: i.linkedTypeKey === 'rescue_boat' ? ('na' as const) : ('ok' as const), note: i.linkedTypeKey === 'rescue_boat' ? 'Sample note: rescue boat ashore for its service.' : null })),
    })
  }
  await allOk('ffa_weekly', d(-9), '10:00')
  await allOk('ffa_monthly', d(-25), '15:30')

  for (const { key, input, done } of demoShipCertificates(today)) {
    const cert = await createShipCertificate(tx, { ...input, shipId })
    for (const index of done ?? []) {
      const anniversary = addMonthsYmd(cert.expiryDate ?? today, -12 * (5 - index))
      if (anniversary) await markSurveyWindowDone(tx, cert.id, index, addDaysYmd(anniversary, -10) ?? anniversary)
    }
    if (key === 'safety_equipment') await photo('safety_equipment', 'ship_certificate', cert.id, 'front')
  }
}
