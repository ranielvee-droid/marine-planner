import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '../cn'
import { rise, useMotionVariants } from '../motion'
import { Snackbar } from './Snackbar'
import { useToastStore } from './toastStore'

export interface ToastViewportProps {
  className?: string
}

/**
 * Renders the toast queue one at a time as a snackbar: surface-inverse + text-inverse, action in
 * inverse-action (Night: border-strong edge, underlined action). Place once, inside the shell,
 * above the bottom bar: it is fixed to the bottom and reads `--toast-offset` (default 16 px + inset).
 * The live region is always mounted: polite for info/success, assertive (role=alert) for errors.
 */
export function ToastViewport({ className }: ToastViewportProps) {
  const { t } = useTranslation('common')
  const current = useToastStore((state) => state.toasts[0])
  const dismiss = useToastStore((state) => state.dismiss)
  const variants = useMotionVariants(rise)

  useEffect(() => {
    if (!current || current.duration === null) return
    const timer = setTimeout(() => dismiss(current.id), current.duration)
    return () => clearTimeout(timer)
  }, [current, dismiss])

  return (
    <div
      className={cn(
        'pointer-events-none fixed inset-x-0 z-60 flex justify-center px-4',
        'bottom-[calc(var(--toast-offset,16px)+env(safe-area-inset-bottom,0px))]',
        className,
      )}
    >
      <div role="status" aria-live="polite" aria-atomic="true" className="w-full max-w-140">
        <AnimatePresence>
          {current ? (
            <motion.div key={current.id} variants={variants} initial="initial" animate="animate" exit="exit" className="pointer-events-auto">
              <Snackbar
                kind={current.kind}
                message={current.message}
                action={current.action ? { label: current.action.label, onAction: () => {
                  current.action?.onAction()
                  dismiss(current.id)
                } } : undefined}
                onDismiss={() => dismiss(current.id)}
                dismissLabel={t('actions.close')}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  )
}
