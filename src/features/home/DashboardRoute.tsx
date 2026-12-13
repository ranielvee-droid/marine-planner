import { DashboardItemsContext, combineProviders } from './statusProvider'
import { certificatesProvider } from '@/data/certificates/dashboardProvider'

import DashboardScreen from './DashboardScreen'

/** Real sources for the Overdue and Expiring soon cards: the certificate register (Phase 2). */
const provider = combineProviders(certificatesProvider)

/** The Home route: the Dashboard with its item sources wired in. */
export default function DashboardRoute() {
  return (
    <DashboardItemsContext.Provider value={provider}>
      <DashboardScreen />
    </DashboardItemsContext.Provider>
  )
}
