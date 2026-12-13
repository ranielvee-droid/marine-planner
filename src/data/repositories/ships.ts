import { NotFoundError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { type ShipInput, type ShipPatch, shipInputSchema, shipPatchSchema } from '@/domain/schemas'
import type { Ship, ShipRow } from '@/domain/types'
import {
  type Executor,
  asNumberOrNull,
  asText,
  asTextOrNull,
  buildUpdate,
  deleteAttachmentsOfAssignments,
  deleteAttachmentsOfShipRecords,
  validateWith,
  withTransaction,
} from './_shared'

import { normalizeImo } from '@/lib/text'

export type { ShipInput, ShipPatch } from '@/domain/schemas'

/** Postel: an IMO number pasted as "IMO 9074729" or "imo:9074729" is stored as its seven digits; anything else as typed. */
function cleanImo<T extends string | null | undefined>(imo: T): T | string {
  if (typeof imo !== 'string') return imo
  return normalizeImo(imo) ?? imo.trim()
}

const SELECT = 'SELECT id, name, imo, call_sign, flag, ship_type, mmsi, grt, kw, created_at, updated_at FROM ship'

export function rowToShip(row: ShipRow): Ship {
  return {
    id: row.id,
    name: asText(row.name),
    imo: asTextOrNull(row.imo),
    callSign: asTextOrNull(row.call_sign),
    flag: asTextOrNull(row.flag),
    shipType: asTextOrNull(row.ship_type),
    mmsi: asTextOrNull(row.mmsi),
    grt: asNumberOrNull(row.grt),
    kw: asNumberOrNull(row.kw),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function shipToRow(ship: Ship): ShipRow {
  return {
    id: ship.id,
    name: ship.name,
    imo: ship.imo,
    call_sign: ship.callSign,
    flag: ship.flag,
    ship_type: ship.shipType,
    mmsi: ship.mmsi,
    grt: ship.grt,
    kw: ship.kw,
    created_at: ship.createdAt,
    updated_at: ship.updatedAt,
  }
}

/** SQLite's NOCASE only folds ASCII, so names are ordered here (accents and case ignored). */
const nameCollator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

export async function listShips(db: Executor): Promise<Ship[]> {
  const rows = await db.query<ShipRow>(`${SELECT} ORDER BY created_at ASC, rowid ASC`)
  // Array.prototype.sort is stable, so equal names keep creation order.
  return rows.map(rowToShip).sort((a, b) => nameCollator.compare(a.name, b.name))
}

export async function getShip(db: Executor, id: string): Promise<Ship | null> {
  const rows = await db.query<ShipRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToShip(row) : null
}

export async function requireShip(db: Executor, id: string): Promise<Ship> {
  const ship = await getShip(db, id)
  if (!ship) throw new NotFoundError('ship', id)
  return ship
}

export async function findShipByImo(db: Executor, imo: string): Promise<Ship | null> {
  const rows = await db.query<ShipRow>(`${SELECT} WHERE imo = ? ORDER BY created_at ASC LIMIT 1`, [cleanImo(imo)])
  const row = rows[0]
  return row ? rowToShip(row) : null
}

export async function createShip(db: Executor, input: ShipInput): Promise<Ship> {
  const data = validateWith(shipInputSchema, { ...input, imo: cleanImo(input.imo) }, 'ship')
  const now = nowIso()
  const ship: Ship = {
    id: newId(),
    name: data.name,
    imo: data.imo ?? null,
    callSign: data.callSign ?? null,
    flag: data.flag ?? null,
    shipType: data.shipType ?? null,
    mmsi: data.mmsi ?? null,
    grt: data.grt ?? null,
    kw: data.kw ?? null,
    createdAt: now,
    updatedAt: now,
  }
  await db.run(
    'INSERT INTO ship (id, name, imo, call_sign, flag, ship_type, mmsi, grt, kw, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [ship.id, ship.name, ship.imo, ship.callSign, ship.flag, ship.shipType, ship.mmsi, ship.grt, ship.kw, ship.createdAt, ship.updatedAt],
  )
  return ship
}

/** Partial patch: `undefined` leaves a field unchanged, `null` clears it. Throws `NotFoundError`. */
export async function updateShip(db: Executor, id: string, patch: ShipPatch): Promise<Ship> {
  const data = validateWith(shipPatchSchema, patch.imo === undefined ? patch : { ...patch, imo: cleanImo(patch.imo) }, 'ship')
  const update = buildUpdate({
    table: 'ship',
    set: {
      name: data.name,
      imo: data.imo,
      call_sign: data.callSign,
      flag: data.flag,
      ship_type: data.shipType,
      mmsi: data.mmsi,
      grt: data.grt,
      kw: data.kw,
      updated_at: nowIso(),
    },
    whereValue: id,
  })
  if (!update) return requireShip(db, id)
  const result = await db.run(update.sql, update.params)
  if (result.changes === 0) throw new NotFoundError('ship', id)
  return requireShip(db, id)
}

/**
 * Deletes the ship; its assignments, watch schedules and whole register (equipment, dues, service
 * log, checklists, records, defects, ship certificates) cascade (foreign keys on), with the
 * attachment metadata of all of them. Files stay until `cleanupOrphans`; `deleteShipAndFiles`
 * (`@/data/attachments`) removes them at once.
 */
export async function deleteShip(db: Executor, id: string): Promise<boolean> {
  return withTransaction(db, async (tx) => {
    await deleteAttachmentsOfAssignments(tx, 'ship_id', id)
    await deleteAttachmentsOfShipRecords(tx, id)
    const result = await tx.run('DELETE FROM ship WHERE id = ?', [id])
    await tx.run('DELETE FROM attachment WHERE owner_table = ? AND owner_id = ?', ['ship', id])
    return result.changes > 0
  })
}

export const shipsRepo = {
  list: listShips,
  get: getShip,
  require: requireShip,
  findByImo: findShipByImo,
  create: createShip,
  update: updateShip,
  delete: deleteShip,
}
