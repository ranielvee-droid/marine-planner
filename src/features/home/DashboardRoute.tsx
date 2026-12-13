import { certificatesProvider } from '@/data/certificates/dashboardProvider'
import { listActiveCertificates } from '@/data/repositories/certificates'

import { DashboardItemsContext, combineProviders, type DashboardItemsProvider } from './statusProvider'
import DashboardScreen from './DashboardScreen'

/** The document register as a Home source, plus its size (an empty register is not "OK"). */
const documentsSource: DashboardItemsProvider = {
  overdue: (query) => certificatesProvider.overdue(query),
  expiringSoon: (query) => certificatesProvider.expiringSoon(query),
  tracked: async (query) => (await listActiveCertificates(query.db)).length,
}

/** Real sources for the Overdue and Expiring soon cards: the certificate register (Phase 2). */
const provider = combineProviders(documentsSource)

/** The Home route: the Dashboard with its item sources wired in. */
export default function DashboardRoute() {
  return (
    <DashboardItemsContext.Provider value={provider}>
      <DashboardScreen />
    </DashboardItemsContext.Provider>
  )
}
