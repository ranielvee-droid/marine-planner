import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { ThemeControl, ToastViewport } from '@/design/components'
import { useWindowClass } from '@/lib/layout'

import { ButtonsSection, IconButtonsSection, TypographySection } from './sections/TypeAndButtons'
import { CardsSection, StatusSection } from './sections/StatusAndCards'
import { ChoicesSection } from './sections/Choices'
import { EmptyAndPinSection, ReadoutsSection } from './sections/Readouts'
import { FeedbackSection, ProgressSection } from './sections/Feedback'
import { FieldsSection, ListsSection } from './sections/ListsAndFields'
import { OverlaysSection } from './sections/Overlays'
import { CertStatusSection, DatesSection, FilterChipsSection, ListDetailSection, MaskedSection, ScansSection, SearchSection } from './sections/Certificates'

function subscribeResize(onChange: () => void): () => void {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

function useViewportWidth(): number {
  return useSyncExternalStore(
    subscribeResize,
    () => window.innerWidth,
    () => 0,
  )
}

const SECTION_IDS = ['typography', 'buttons', 'icon-buttons', 'status', 'cards', 'lists', 'fields', 'choices', 'feedback', 'progress', 'overlays', 'readouts', 'empty', 'pin', 'dates', 'search', 'masked', 'scans', 'filter-chips', 'cert-status', 'list-detail'] as const
const SECTION_KEYS: Record<(typeof SECTION_IDS)[number], string> = {
  typography: 'typography',
  buttons: 'buttons',
  'icon-buttons': 'iconButtons',
  status: 'status',
  cards: 'cards',
  lists: 'lists',
  fields: 'fields',
  choices: 'choices',
  feedback: 'feedback',
  progress: 'progress',
  overlays: 'overlays',
  readouts: 'readouts',
  empty: 'empty',
  pin: 'pin',
  dates: 'dates',
  search: 'search',
  masked: 'masked',
  scans: 'scans',
  'filter-chips': 'filterChips',
  'cert-status': 'certStatus',
  'list-detail': 'listDetail',
}

/**
 * /dev/kit: every UI kit component in every state and size, grouped by section, with a sticky
 * theme switcher and a window-class readout. Used for screenshots and design reviews.
 */
export function KitGallery() {
  const { t } = useTranslation('dev')
  const windowClass = useWindowClass()
  const width = useViewportWidth()
  return (
    <div className="min-h-dvh bg-bg text-text">
      {/* Flat like the app bar (soft-surface.md §5b): the panel colour and a 1 dp divider, no shadow. */}
      <header className="sticky top-0 z-40 border-b border-divider bg-bg pt-safe">
        <div role="toolbar" aria-label={t('kit.toolbar.label')} className="mx-auto flex max-w-[90rem] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 medium:px-6 expanded:px-8">
          <h1 className="text-title font-strong medium:text-headline">{t('kit.title')}</h1>
          <div className="flex items-center gap-4">
            <p className="m-0 flex flex-col items-end text-right">
              <span className="text-caption font-strong text-text-muted">{t('kit.toolbar.window')}</span>
              <span className="text-label font-strong">
                {t(`kit.windowClass.${windowClass}`)} <span className="numerals text-text-muted">{t('kit.toolbar.width', { width })}</span>
              </span>
            </p>
            <ThemeControl label={t('kit.toolbar.theme')} />
          </div>
        </div>
      </header>
      <main className="mx-auto flex max-w-[90rem] flex-col gap-8 px-4 pt-6 pb-24 medium:px-6 expanded:px-8">
        <div className="flex flex-col gap-3">
          <p className="m-0 max-w-[68ch] text-body text-text-muted">{t('kit.intro')}</p>
          <nav aria-label={t('kit.nav.label')}>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {SECTION_IDS.map((id) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="inline-flex min-h-12 items-center rounded-pill border-2 border-border-strong px-4 text-label font-strong text-text no-underline hover:bg-state-hover active:bg-state-pressed"
                  >
                    {t(`kit.sections.${SECTION_KEYS[id]}`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <TypographySection />
        <ButtonsSection />
        <IconButtonsSection />
        <StatusSection />
        <CardsSection />
        <ListsSection />
        <FieldsSection />
        <ChoicesSection />
        <FeedbackSection />
        <ProgressSection />
        <OverlaysSection />
        <ReadoutsSection />
        <EmptyAndPinSection />
        <DatesSection />
        <SearchSection />
        <MaskedSection />
        <ScansSection />
        <FilterChipsSection />
        <CertStatusSection />
        <ListDetailSection />
      </main>
      {/* The gallery works standalone; when the shell already mounts a viewport this one stays empty. */}
      <ToastViewport />
    </div>
  )
}

export default KitGallery
