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
  rank: string
  signOnDate: Ymd | null
  contractMonths: number | null
}

/** Creates the ship and a current contract on it, in one transaction. */
export async function createShipWithAssignment(db: Database, input: NewShipInput): Promise<{ ship: Ship; assignment: ShipAssignment }> {
  return db.transaction(async (tx) => {
    const personId = input.personId ?? (await createPerson(tx, { rank: input.rank })).id
    const ship = await createShip(tx, { name: input.name, imo: input.imo })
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
