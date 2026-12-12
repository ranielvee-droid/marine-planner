import type { Transaction } from '../Database'

/** One schema step. Migrations are append-only; never edit a shipped migration. */
export interface Migration {
  /** Consecutive from 1. Stored in `PRAGMA user_version` after `up` succeeds. */
  version: number
  name: string
  up: (tx: Transaction) => Promise<void>
}
