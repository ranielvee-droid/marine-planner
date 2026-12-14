import { certificatesProvider } from '@/data/certificates/dashboardProvider'
import { listActiveCertificates } from '@/data/repositories/certificates'

import { jobOrdersProvider } from './jobOrdersProvider'
import { DashboardItemsContext, combineProviders, type DashboardItemsProvider } from './statusProvider'
import DashboardScreen from './DashboardScreen'

/** The document register as a Home source, plus its size (an empty register is not "OK"). */
const documentsSource: DashboardItemsProvider = {
  overdue: (query) => certificatesProvider.overdue(query),
  expiringSoon: (query) => certificatesProvider.expiringSoon(query),
  tracked: async (query) => (await listActiveCertificates(query.db)).length,
}

/**
 * The sources of the Overdue and Expiring soon cards: the personal document register (Me-locked labels)
 * and the Planner's overdue job orders. "Nothing tracked yet" means the document register is empty (only
 * the documents count as tracked: an empty register is never vouched for as OK).
 */
const provider = combineProviders(documentsSource, jobOrdersProvider)

/** The Home route: the Dashboard with its item sources wired in. */
export default function DashboardRoute() {
  return (
    <DashboardItemsContext.Provider value={provider}>
      <DashboardScreen />
    </DashboardItemsContext.Provider>
  )
}
