/**
 * Polish review #2: a single-pane detail screen owns the one large title (usePageTitle / DetailTitle), so
 * the app bar and the content never stack "Documents" over "Passport". Beside its list the detail keeps
 * its own heading and the bar keeps the section name.
 */
import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type * as LayoutModule from '@/lib/layout'
import type { WindowClass } from '@/lib/layout'
import { renderWithProviders } from '@/test/utils'

import { AppShell } from './AppShell'
import { DetailTitle } from './pageTitle'
import { usePageTitle } from './pageTitleContext'
import type { RouteHandle } from './routeHandle'

let windowClass: WindowClass = 'compact'
vi.mock('@/lib/layout', async (importOriginal) => {
  const actual = await importOriginal<typeof LayoutModule>()
  return { ...actual, useWindowClass: () => windowClass, useMinWidth: () => windowClass !== 'compact' && windowClass !== 'medium' }
})

afterEach(() => {
  cleanup()
  windowClass = 'compact'
})

function Detail() {
  return (
    <div>
      <DetailTitle>Passport</DetailTitle>
      <p>Expires soon</p>
    </div>
  )
}

function HookProbe({ title }: { title: string | null }) {
  const owns = usePageTitle(title)
  return <p data-testid="probe">{owns ? 'bar' : 'own'}</p>
}

const handle = { titleKey: 'shell:titles.me', showBack: true } satisfies RouteHandle

function routes(element: React.ReactElement) {
  return [{ element: <AppShell />, children: [{ path: '/detail', element, handle }] }]
}

describe('usePageTitle / DetailTitle', () => {
  it('single pane (phone): the record name is the app-bar title and the detail renders no second heading', async () => {
    const { db } = await renderWithProviders(<p />, { routes: routes(<Detail />), route: '/detail' })
    const h1 = await screen.findByRole('heading', { level: 1 })
    expect(h1).toHaveTextContent('Passport')
    expect(screen.queryByRole('heading', { level: 2, name: 'Passport' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Me' })).toBeNull()
    await db.close()
  })

  it('two panels (tablet): the bar keeps the section name and the detail keeps its own heading', async () => {
    windowClass = 'expanded'
    const { db } = await renderWithProviders(<p />, { routes: routes(<Detail />), route: '/detail' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Me' })).toBeInTheDocument()
    const own = screen.getByRole('heading', { level: 2, name: 'Passport' })
    expect(own).toHaveAttribute('data-detail-heading')
    await db.close()
  })

  it('no title, or no shell: the hook claims nothing', async () => {
    const { db, unmount } = await renderWithProviders(<p />, { routes: routes(<HookProbe title={null} />), route: '/detail' })
    expect(await screen.findByTestId('probe')).toHaveTextContent('own')
    expect(screen.getByRole('heading', { level: 1, name: 'Me' })).toBeInTheDocument()
    unmount()
    await db.close()
    const outside = await renderWithProviders(<HookProbe title="Passport" />)
    expect(screen.getByTestId('probe')).toHaveTextContent('own')
    await outside.db.close()
  })
})
