/** Ship tab writes that touch more than one row. */
import type { Database } from '@/data/db/Database'
import { createAssignment, createPerson, createShip, updateAssignment } from '@/data/repositories'
import type { Ship, ShipAssignment, Ymd } from '@/domain/types'

/** Ends the contract: records the actual sign-off date and clears "current". */
export async function signOffAssignment(db: Database, assignmentId: string, signOffDate: Ymd): Promise<ShipAssignment> {
  return updateAssignment(db, assignmentId, { signOffDate, isCurrent: false })
}

export interface NewShipInput {
  /** The app's user; created (blank) when missing. */
  personId: string | null
  name: string
  imo: string | null
  /** Gross tonnage and main engine kW (optional; sea service and the CV use them). */
  grt?: number | null
  kw?: number | null
  rank: string
  signOnDate: Ymd | null
  contractMonths: number | null
  /**
   * Start a current contract on the new ship (default). Making it current ends any other
   * current contract (repository rule), so the sheet warns first. `false` adds the ship only.
   */
  startContract?: boolean
}

/** Creates the ship and (by default) a current contract on it, in one transaction. */
export async function createShipWithAssignment(db: Database, input: NewShipInput): Promise<{ ship: Ship; assignment: ShipAssignment | null }> {
  return db.transaction(async (tx) => {
    const ship = await createShip(tx, { name: input.name, imo: input.imo, grt: input.grt ?? null, kw: input.kw ?? null })
    if (input.startContract === false) return { ship, assignment: null }
    const personId = input.personId ?? (await createPerson(tx, { rank: input.rank })).id
    const assignment = await createAssignment(tx, {
      personId,
      shipId: ship.id,
      rank: input.rank,
      signOnDate: input.signOnDate,
      contractMonths: input.contractMonths,
      isCurrent: true,
    })
    return { ship, assignment }
  })
}
