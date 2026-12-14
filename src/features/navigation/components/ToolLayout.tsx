import type { ReactNode } from 'react'

import { DisclaimerBanner, PageContainer, Skeleton } from '@/design/components'
import { cn } from '@/design/cn'

/**
 * One tool's page (DESIGN.md §8, owner's tablet-first layout): the cross-check notice on top, then
 * - phone and medium tablets: the form, then the result, stacked;
 * - from 840 dp: the form on the left, the result and its working on the right; the result column is a
 *   container, so its diagram sits beside the result once that column is wide enough (tablet landscape).
 */
export function ToolLayout({ form, result, aside, testId }: { form: ReactNode; result: ReactNode; aside?: ReactNode; testId: string }) {
  return (
    <PageContainer variant="dashboard" data-testid={testId}>
      <DisclaimerBanner data-testid="nav-disclaimer" className="max-w-3xl" />
      <div className="mt-6 grid grid-cols-1 items-start gap-8 expanded:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] expanded:gap-10">
        <div className="flex min-w-0 flex-col gap-8" data-testid={`${testId}-form`}>
          {form}
        </div>
        <div className="@container min-w-0">
          <div className={cn('grid grid-cols-1 items-start gap-6', Boolean(aside) && '@3xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]')}>
            <div className={cn('min-w-0', !aside && 'max-w-3xl')}>{result}</div>
            {aside ? <div className="min-w-0">{aside}</div> : null}
          </div>
        </div>
      </div>
    </PageContainer>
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
