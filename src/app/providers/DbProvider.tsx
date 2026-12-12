import { createContext, useContext, type ReactNode } from 'react'

import type { Database } from '@/data/db/Database'

import { type Repos, repos as defaultRepos } from '../repos'

interface DbContextValue {
  db: Database
  repos: Repos
}

const DbContext = createContext<DbContextValue | null>(null)

export interface DbProviderProps {
  db: Database
  repos?: Repos
  children: ReactNode
}

/** Hands the open database and the repository groups to every screen. */
export function DbProvider({ db, repos = defaultRepos, children }: DbProviderProps) {
  return <DbContext.Provider value={{ db, repos }}>{children}</DbContext.Provider>
}

function useDbContext(): DbContextValue {
  const value = useContext(DbContext)
  if (!value) throw new Error('useDb/useRepos must be used inside <DbProvider>')
  return value
}

/** The open `Database`. Pass it as the first argument of repository functions. */
// eslint-disable-next-line react-refresh/only-export-components
export function useDb(): Database {
  return useDbContext().db
}

/** `const { persons, ships } = useRepos()`; each call still takes the db: `persons.first(db)`. */
// eslint-disable-next-line react-refresh/only-export-components
export function useRepos(): Repos {
  return useDbContext().repos
}
