import {
  assignmentsRepo,
  attachmentsRepo,
  backupLogRepo,
  bankAccountsRepo,
  certificatesRepo,
  employersRepo,
  errorLogRepo,
  homeLeavePlansRepo,
  nextOfKinRepo,
  personProfilesRepo,
  personsRepo,
  restDaysRepo,
  seaServiceEntriesRepo,
  settingsRepo,
  shipsRepo,
  studyExamRepo,
  studyRepo,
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
  personProfiles: personProfilesRepo,
  nextOfKin: nextOfKinRepo,
  employers: employersRepo,
  bankAccounts: bankAccountsRepo,
  certificates: certificatesRepo,
  seaServiceEntries: seaServiceEntriesRepo,
  homeLeavePlans: homeLeavePlansRepo,
  restDays: restDaysRepo,
  study: studyRepo,
  studyExam: studyExamRepo,
} as const

export type Repos = typeof repos
