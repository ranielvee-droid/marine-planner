import { certificatesProvider } from '@/data/certificates/dashboardProvider'
import { listActiveCertificates } from '@/data/repositories/certificates'
import { shipProvider } from '@/data/ship/dashboardProvider'

import { DashboardItemsContext, combineProviders, type DashboardItemsProvider } from './statusProvider'
import DashboardScreen from './DashboardScreen'

/** The document register as a Home source, plus its size (an empty register is not "OK"). */
const documentsSource: DashboardItemsProvider = {
  overdue: (query) => certificatesProvider.overdue(query),
  expiringSoon: (query) => certificatesProvider.expiringSoon(query),
  tracked: async (query) => (await listActiveCertificates(query.db)).length,
}

/**
 * Sources for the Overdue and Expiring soon cards: the personal document register (Me-locked labels)
 * and the current ship's register (equipment, ship certificates, survey windows, checklists; not
 * personal, so never Me-locked). `tracked` adds both, so "Nothing tracked yet" means both are empty.
 */
const provider = combineProviders(documentsSource, shipProvider)

/** The Home route: the Dashboard with its item sources wired in. */
export default function DashboardRoute() {
  return (
    <DashboardItemsContext.Provider value={provider}>
      <DashboardScreen />
    </DashboardItemsContext.Provider>
  )
}
