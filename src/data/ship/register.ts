/**
 * The current ship and a snapshot of its register (Phase 3). Ship records belong to a ship: the
 * "current ship" is the ship of the user's current contract (the oldest person's `is_current`
 * assignment). A new contract on another ship shows that ship's register; old ships keep theirs.
 */
import { getCurrentAssignment } from '@/data/repositories/assignments'
import { listChecklistTemplatesWithLastRecord } from '@/data/repositories/checklists'
import { listDefects } from '@/data/repositories/defects'
import { type LsaItemWithDues, listLsaItemsWithDues } from '@/data/repositories/lsaItems'
import { getFirstPerson } from '@/data/repositories/persons'
import { listShipCertificates } from '@/data/repositories/shipCertificates'
import { getShip } from '@/data/repositories/ships'
import type { Executor } from '@/data/repositories/_shared'
import type { ChecklistRecord, ChecklistTemplate, Defect, Ship, ShipCertificate } from '@/domain/types'

/** The ship of the current contract, or null (no person, no current contract). */
export async function getCurrentShipId(db: Executor): Promise<string | null> {
  const person = await getFirstPerson(db)
  if (!person) return null
  return (await getCurrentAssignment(db, person.id))?.shipId ?? null
}

export async function getCurrentShip(db: Executor): Promise<Ship | null> {
  const id = await getCurrentShipId(db)
  return id ? getShip(db, id) : null
}

export interface ShipRegisterSnapshot {
  ship: Ship
  items: LsaItemWithDues[]
  certificates: ShipCertificate[]
  checklists: Array<{ template: ChecklistTemplate; lastRecord: ChecklistRecord | null }>
  defects: Defect[]
}

/** Everything the dashboard, alerts and reports read about one ship. Null for an unknown ship. */
export async function loadShipRegister(db: Executor, shipId: string): Promise<ShipRegisterSnapshot | null> {
  const ship = await getShip(db, shipId)
  if (!ship) return null
  const items = await listLsaItemsWithDues(db, shipId)
  const certificates = await listShipCertificates(db, shipId)
  const checklists = await listChecklistTemplatesWithLastRecord(db, shipId)
  const defects = await listDefects(db, shipId)
  return { ship, items, certificates, checklists, defects }
}

/** The current ship's register, or null when there is no current ship. */
export async function loadCurrentShipRegister(db: Executor): Promise<ShipRegisterSnapshot | null> {
  const id = await getCurrentShipId(db)
  return id ? loadShipRegister(db, id) : null
}

/** In-app routes (the UI agent registers them). */
export const shipEquipmentHref = (id: string): string => `/ship/equipment/${encodeURIComponent(id)}`
export const shipCertificateHref = (id: string): string => `/ship/certificates/${encodeURIComponent(id)}`
export const shipChecklistHref = (templateId: string): string => `/ship/checklists/${encodeURIComponent(templateId)}`
