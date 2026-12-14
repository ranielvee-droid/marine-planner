import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '../cn'
import { Camera, EllipsisVertical, Eye, FileText, ICON_SIZES, ICON_STROKE, Image as ImageIcon, ImageOff, Plus, RotateCw, Trash2, TriangleAlert } from '../icons'
import { inSentence } from '../mask'
import { useThemeStore } from '../theme'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { IconButton } from './IconButton'
import { ProgressBar } from './ProgressBar'
import { Sheet } from './Sheet'

export type ScanSlotKind = 'front' | 'back' | 'pdf'
export type ScanSlotState = 'empty' | 'filled' | 'busy' | 'error'

export interface ScanSlotProps {
  slot: ScanSlotKind
  state: ScanSlotState
  /** Override the slot title ("Front"); also used, lower-cased, in sentences. */
  label?: string
  /** Filled: a thumbnail of the scan (or of a PDF's first page). Without one, a file card is shown. */
  thumbnailSrc?: string
  /** Filled: alt text for the thumbnail ("Passport, front"). */
  thumbnailAlt?: string
  /** Filled: file name (PDF) and a short meta such as "340 KB". */
  fileName?: string
  meta?: string
  /** Busy: 0..1, or omit for an indeterminate bar. */
  progress?: number
  /** Error: names the problem and the fix. */
  error?: string
  /** Capture is the caller's job (camera or file picker). */
  onAdd: () => void
  onView?: () => void
  onReplace?: () => void
  /** Called only after the officer confirms. */
  onRemove?: () => void
  /** Error: retry the failed capture or save (defaults to onAdd). */
  onRetry?: () => void
  disabled?: boolean
  className?: string
}

const SLOT_ICON = { front: Camera, back: Camera, pdf: FileText } as const

/**
 * One scan tile (front, back or PDF) for the certificate form. Empty: one "Add front scan" target. Filled:
 * a thumbnail, "View" and a More menu (Replace / Remove; Remove asks first). Busy: a progress bar.
 * Error: the reason, Retry. In Night the thumbnail stays hidden behind "Show image" (Night rule 3) and
 * is then drawn through the red-only filter.
 */
export function ScanSlot({ slot, state, label, thumbnailSrc, thumbnailAlt, fileName, meta, progress, error, onAdd, onView, onReplace, onRemove, onRetry, disabled = false, className }: ScanSlotProps) {
  const { t } = useTranslation('kit')
  const night = useThemeStore((s) => s.resolved) === 'night'
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [shownAtNight, setShownAtNight] = useState(false)
  const [thumbBroken, setThumbBroken] = useState(false)
  const title = label ?? t(`scan.slots.${slot}`)
  const noun = label ? inSentence(label) : t(`scan.slotNouns.${slot}`)
  const SlotIcon = SLOT_ICON[slot]
  const hasMenu = Boolean(onReplace || onRemove)

  const frame = 'flex min-h-56 flex-col overflow-hidden rounded-card border bg-surface'

  if (state === 'empty') {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onAdd}
        aria-label={t('scan.addNamed', { slot: noun })}
        data-state="empty"
        className={cn(
          '@container/slot flex min-h-56 w-full min-w-0 cursor-pointer flex-col items-center justify-center gap-3 rounded-card border-2 border-dashed p-3 text-center transition-colors duration-(--duration-1) ease-out',
          // An empty slot is an inset well you drop a scan into: surface-inset + inset shadow + the 2 dp dashed
          // border-strong (the only dashed thing in the app). Flat when disabled.
          disabled
            ? 'cursor-not-allowed border-border bg-disabled-bg text-disabled-fg'
            : 'border-border-strong bg-surface-inset text-text shadow-(--shadow-soft-inset) hover:bg-state-hover active:bg-state-pressed',
          className,
        )}
      >
        <span className="text-label font-strong text-text-muted">{title}</span>
        <SlotIcon aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className={disabled ? 'text-disabled-fg' : 'text-text-faint'} />
        {/* "Add scan" never wraps; in a narrow slot (two columns on a 360 dp phone) the plus stacks over the words instead. */}
        <span
          className={cn(
            'inline-flex min-h-12 items-center gap-2 rounded-button px-4 text-body font-strong whitespace-nowrap @max-[10rem]/slot:flex-col @max-[10rem]/slot:gap-0.5 @max-[10rem]/slot:px-3 @max-[10rem]/slot:py-1.5',
            disabled ? 'text-disabled-fg' : 'bg-accent-muted text-accent-text',
          )}
        >
          <Plus aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
          {t('scan.add')}
        </span>
      </button>
    )
  }

  if (state === 'busy') {
    const determinate = typeof progress === 'number'
    const percent = determinate ? Math.round(Math.min(1, Math.max(0, progress)) * 100) : 0
    return (
      <div data-state="busy" aria-busy="true" className={cn(frame, 'border-border', className)}>
        <SlotHeader title={title} />
        <div className="flex flex-1 flex-col justify-center gap-3 px-4 pb-4">
          {determinate ? <p className="m-0 text-body text-text">{t('scan.busy')}</p> : null}
          <ProgressBar
            label={t('scan.busyNamed', { slot: noun })}
            value={determinate ? percent : undefined}
            valueText={determinate ? t('scan.percent', { percent }) : t('scan.busy')}
          />
        </div>
      </div>
    )
  }

  if (state === 'error') {
    return (
      <div data-state="error" className={cn(frame, 'border-2 border-status-overdue-border', className)}>
        <SlotHeader title={title} />
        <div className="flex flex-1 flex-col justify-center gap-3 px-4 pb-4">
          <p role="alert" className="m-0 flex items-start gap-1.5 text-label font-strong text-status-overdue-fg">
            <TriangleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
            <span>{error ?? t('scan.failed')}</span>
          </p>
          <Button variant="secondary" leadingIcon={RotateCw} onClick={onRetry ?? onAdd} disabled={disabled}>
            {t('scan.retry')}
          </Button>
        </div>
      </div>
    )
  }

  // Filled.
  const nightGate = night && !shownAtNight
  const preview = thumbnailSrc && !thumbBroken
  return (
    <div data-state="filled" className={cn(frame, 'border-border', className)}>
      <SlotHeader title={title}>
        {hasMenu ? <IconButton icon={EllipsisVertical} label={t('scan.more', { slot: noun })} onClick={() => setMenuOpen(true)} disabled={disabled} className="-mr-2" /> : null}
      </SlotHeader>
      <div className="flex min-h-32 flex-1 items-center justify-center bg-surface-inset">
        {preview && nightGate ? (
          <button
            type="button"
            onClick={() => setShownAtNight(true)}
            className="flex min-h-12 cursor-pointer flex-col items-center gap-1 rounded-button px-4 py-2 text-text hover:bg-state-hover active:bg-state-pressed"
          >
            <span className="inline-flex items-center gap-2 text-body font-strong">
              <ImageIcon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
              {t('scan.showImage')}
            </span>
            <span className="text-label text-text-muted">{t('scan.nightHidden')}</span>
          </button>
        ) : preview ? (
          // A reserved 4:3 box (craft rule B4): the slot never changes height while the thumbnail loads.
          <span className={cn('block aspect-[4/3] h-40 max-w-full', night && 'night-media isolate')} data-filtered={night}>
            <img src={thumbnailSrc} alt={thumbnailAlt ?? title} draggable={false} onError={() => setThumbBroken(true)} className={cn('block size-full object-contain', night && 'bg-bg')} />
          </span>
        ) : (
          <span className="flex flex-col items-center gap-1 p-4 text-center">
            {thumbnailSrc ? (
              <ImageOff aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="text-text-faint" />
            ) : (
              <FileText aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="text-text-faint" />
            )}
            {fileName ? <span className="text-body break-all text-text">{fileName}</span> : null}
          </span>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 px-4 py-2">
        {meta ? <span className="numerals text-label text-text-muted">{meta}</span> : <span />}
        {onView ? (
          <Button variant="tonal" leadingIcon={Eye} onClick={onView} disabled={disabled} aria-label={t('scan.viewNamed', { slot: noun })}>
            {t('scan.view')}
          </Button>
        ) : null}
      </div>
      {hasMenu ? (
        <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={t('scan.menuTitle', { slot: title })}>
          <div className="-mx-2 flex flex-col gap-1 pb-2">
            {onReplace ? (
              <MenuRow
                icon={RotateCw}
                label={t('scan.replace')}
                hint={t('scan.replaceHint')}
                onClick={() => {
                  setMenuOpen(false)
                  onReplace()
                }}
              />
            ) : null}
            {onRemove ? (
              <MenuRow
                icon={Trash2}
                label={t('scan.remove')}
                hint={t('scan.removeHint')}
                danger
                onClick={() => {
                  setMenuOpen(false)
                  setConfirmOpen(true)
                }}
              />
            ) : null}
          </div>
        </Sheet>
      ) : null}
      {onRemove ? (
        <Dialog
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          role="alertdialog"
          title={t('scan.removeTitle', { slot: noun })}
          description={t('scan.removeBody')}
          actions={
            <>
              <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
                {t('common:actions.cancel')}
              </Button>
              <Button
                variant="danger"
                leadingIcon={Trash2}
                onClick={() => {
                  setConfirmOpen(false)
                  onRemove()
                }}
              >
                {t('scan.remove')}
              </Button>
            </>
          }
        />
      ) : null}
    </div>
  )
}

function SlotHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-2 pr-2 pl-4">
      <span className="text-label font-strong text-text-muted">{title}</span>
      {children}
    </div>
  )
}

function MenuRow({ icon: Icon, label, hint, danger = false, onClick }: { icon: typeof Trash2; label: string; hint: string; danger?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-button px-3 py-2 text-left text-text transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
    >
      <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className={cn('shrink-0', danger ? 'text-status-overdue-fg' : 'text-text-muted')} />
      <span className="min-w-0 flex-1">
        <span className={cn('block text-body-lg font-strong', danger && 'text-status-overdue-fg')}>{label}</span>
        <span className="block text-label text-text-muted">{hint}</span>
      </span>
    </button>
  )
}
