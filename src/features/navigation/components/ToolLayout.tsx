import { useMemo, useState, type ReactNode } from 'react'

import { DisclaimerBanner, PageContainer, Skeleton } from '@/design/components'
import { cn } from '@/design/cn'
import { BREAKPOINTS, useMinWidth } from '@/lib/layout'
import { SHORT_WINDOW_QUERY, useMediaQuery } from '@/features/certificates/layoutHooks'

import { ToolSlotsContext, type ToolSlots } from './toolSlots'

/**
 * One tool's page (DESIGN.md §8, owner's tablet-first layout): the cross-check notice on top, then
 * - phone and medium tablets: the form, then the result, stacked, with a one-line result strip pinned
 *   above the tab bar while the full result is out of view;
 * - from 840 dp: the form on the left, the result column on the right. The result column is a container:
 *   once it is wide enough (tablet landscape) it splits in two, the result card sticky on the left (it
 *   stays in view while the form scrolls) and the plot with the open working on the right. A tool without
 *   a plot gives that column to the working, so no strip of the page is left empty.
 * With `pictures` (a tool whose result holds a playing picture) a phone held sideways keeps the stack: the picture
 * and its controls need the whole width there.
 */
export function ToolLayout({ form, result, aside, pictures = false, testId }: { form: ReactNode; result: ReactNode; aside?: ReactNode; pictures?: boolean; testId: string }) {
  const low = useMediaQuery(SHORT_WINDOW_QUERY)
  const stacked = pictures && low
  const expanded = useMinWidth(BREAKPOINTS.expanded) && !stacked
  const large = useMinWidth(BREAKPOINTS.large)
  const [workingEl, setWorkingEl] = useState<HTMLDivElement | null>(null)
  const [stripEl, setStripEl] = useState<HTMLDivElement | null>(null)
  const slots = useMemo<ToolSlots>(() => ({ working: large ? workingEl : null, strip: expanded ? null : stripEl }), [expanded, large, stripEl, workingEl])
  const side = Boolean(aside) || large
  return (
    <ToolSlotsContext.Provider value={slots}>
      <PageContainer variant="dashboard" data-testid={testId}>
        <DisclaimerBanner data-testid="nav-disclaimer" className="max-w-3xl" />
        <div className={cn('mt-6 grid grid-cols-1 items-start gap-4 medium:gap-5 expanded:gap-6', expanded && 'expanded:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]')}>
          <div className="flex min-w-0 flex-col gap-4 medium:gap-5" data-testid={`${testId}-form`}>
            {form}
          </div>
          <div className="@container min-w-0 self-stretch">
            <div className={cn('grid h-full grid-cols-1 items-start gap-4 medium:gap-5', side && !stacked && '@3xl:grid-cols-2')}>
              {/* The sticky track: as tall as the row, so the result can stay in view while the form scrolls. */}
              <div className={cn('min-w-0 self-stretch', !side && !pictures && 'max-w-3xl')}>
                <div className="@3xl:[@media(min-height:700px)]:sticky @3xl:[@media(min-height:700px)]:top-6" data-testid={`${testId}-result-column`}>
                  {result}
                </div>
              </div>
              {side ? (
                <div className="flex min-w-0 flex-col gap-6">
                  {aside}
                  {large ? <div ref={setWorkingEl} className="min-w-0" data-testid={`${testId}-working-column`} /> : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>
        {expanded ? null : <div ref={setStripEl} className="sticky bottom-0 z-10 -mx-4 medium:-mx-6" />}
      </PageContainer>
    </ToolSlotsContext.Provider>
  )
}

/** Sized blocks while the navigation core loads (shown only after 150 ms by LoadingReveal callers). */
export function ToolSkeleton({ testId }: { testId: string }) {
  return (
    <PageContainer variant="dashboard" data-testid={`${testId}-loading`} aria-busy>
      <Skeleton height={48} className="max-w-3xl" />
      <div className="mt-6 grid grid-cols-1 gap-8 expanded:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-4">
          <Skeleton height={56} />
          <Skeleton height={56} />
          <Skeleton height={56} />
        </div>
        <Skeleton height={256} />
      </div>
    </PageContainer>
  )
}
