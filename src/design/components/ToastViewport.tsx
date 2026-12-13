import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '../cn'
import { rise, toastStack, useMotionVariants } from '../motion'
import { useRichMotion } from '../motionTier'
import { Snackbar } from './Snackbar'
import { useToastStore } from './toastStore'

export interface ToastViewportProps {
  className?: string
}

/**
 * Only one viewport may render at a time (the shell mounts one; the /dev/kit gallery mounts one so it
 * works standalone). Mounted viewports queue up; the first one owns the toasts and the rest render
 * nothing until it unmounts, so a toast is never shown (or announced) twice.
 */
const mounted: symbol[] = []
const listeners = new Set<() => void>()
const ownership = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  owner: (): symbol | null => mounted[0] ?? null,
  register(token: symbol): () => void {
    mounted.push(token)
    for (const listener of listeners) listener()
    return () => {
      const index = mounted.indexOf(token)
      if (index >= 0) mounted.splice(index, 1)
      for (const listener of listeners) listener()
    }
  },
}

function useViewportOwnership(): boolean {
  const [token] = useState(() => Symbol('toast-viewport'))
  useEffect(() => ownership.register(token), [token])
  const owner = useSyncExternalStore(ownership.subscribe, ownership.owner, () => null)
  return owner === token
}

/**
 * Renders the toast queue one at a time as a snackbar: surface-inverse + text-inverse, action in
 * inverse-action (Night: border-strong edge, underlined action). Place once, inside the shell,
 * above the bottom bar: it is fixed to the bottom and reads `--toast-offset` (default 16 px + inset).
 *
 * Two live regions stay mounted: polite (role=status) for info/success, assertive (role=alert) for
 * errors, so an error is not nested inside a polite region. The auto-dismiss timer pauses while the
 * snackbar has keyboard focus or a pointer over it (WCAG 2.2.1), and restarts in full afterwards.
 * z-45: under dialogs and sheets (z-50). While a modal is open the page behind it is inert, so a toast
 * there must not paint on top of the modal looking operable.
 */
export function ToastViewport({ className }: ToastViewportProps) {
  const owns = useViewportOwnership()
  const { t } = useTranslation('common')
  const current = useToastStore((state) => state.toasts[0])
  const queued = useToastStore((state) => state.toasts.length - 1)
  const dismiss = useToastStore((state) => state.dismiss)
  // Rich tier (tablets): toasts stack. The incoming one rises over the outgoing one, which recedes up
  // and behind (popped out of the layout); a toast waiting in the queue shows as an edge peeking above.
  const rich = useRichMotion()
  const variants = useMotionVariants(rich ? toastStack : rise)
  const presence: 'popLayout' | 'sync' = rich ? 'popLayout' : 'sync'
  // Paused for one toast id; a new toast therefore starts unpaused.
  const [pausedId, setPausedId] = useState<string | null>(null)
  const paused = current !== undefined && pausedId === current.id
  const setPaused = (on: boolean): void => setPausedId(on && current ? current.id : null)

  useEffect(() => {
    if (!owns || !current || current.duration === null || paused) return
    const timer = setTimeout(() => dismiss(current.id), current.duration)
    return () => clearTimeout(timer)
  }, [owns, current, dismiss, paused])

  if (!owns) return null

  const snackbar = current ? (
    <motion.div
      key={current.id}
      variants={variants}
      initial="initial"
      animate="animate"
      exit="exit"
      className={rich ? 'pointer-events-auto relative' : 'pointer-events-auto'}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false)
      }}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
    >
      <Snackbar
        kind={current.kind}
        role="none"
        message={current.message}
        action={
          current.action
            ? {
                label: current.action.label,
                onAction: () => {
                  current.action?.onAction()
                  dismiss(current.id)
                },
              }
            : undefined
        }
        onDismiss={() => dismiss(current.id)}
        dismissLabel={t('actions.close')}
      />
    </motion.div>
  ) : null
  const isError = current?.kind === 'error'

  return (
    <div
      data-toast-viewport=""
      className={cn(
        'pointer-events-none fixed inset-x-0 z-45 flex justify-center px-4',
        'bottom-[calc(var(--toast-offset,16px)+env(safe-area-inset-bottom,0px))]',
        className,
      )}
    >
      <div className={rich ? 'relative w-full max-w-140' : 'w-full max-w-140'}>
        {rich && current && queued > 0 ? (
          // Decoration only: the queued toasts are still announced one at a time when they show.
          <div
            aria-hidden
            data-testid="toast-stack-edge"
            className="motion-reveal absolute inset-x-3 top-0 h-full -translate-y-1.5 rounded-snackbar bg-surface-inverse night:border night:border-border-strong"
          />
        ) : null}
        <div role="status" aria-live="polite" aria-atomic="true">
          <AnimatePresence mode={presence}>{isError ? null : snackbar}</AnimatePresence>
        </div>
        <div role="alert" aria-live="assertive" aria-atomic="true">
          <AnimatePresence mode={presence}>{isError ? snackbar : null}</AnimatePresence>
        </div>
      </div>
    </div>
  )
}
