import {
  assignmentsRepo,
  attachmentsRepo,
  backupLogRepo,
  errorLogRepo,
  personsRepo,
  settingsRepo,
  shipsRepo,
  watchSchedulesRepo,
} from '@/data/repositories'

/** The repository groups (docs/architecture.md §4.4), handed to screens through `useRepos()`. */
export const repos = {
  persons: personsRepo,
  ships: shipsRepo,
  assignments: assignmentsRepo,
  watchSchedules: watchSchedulesRepo,
  settings: settingsRepo,
  errorLog: errorLogRepo,
  backupLog: backupLogRepo,
  attachments: attachmentsRepo,
} as const

export type Repos = typeof repos
