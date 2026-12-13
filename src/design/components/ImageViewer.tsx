import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, type WheelEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { cn } from '../cn'
import { ChevronLeft, ChevronRight, FileText, ICON_SIZES, ICON_STROKE, ImageOff, Maximize2, TriangleAlert, X, ZoomIn, ZoomOut } from '../icons'
import { fade, useMotionVariants } from '../motion'
import { useThemeStore } from '../theme'
import { IconButton } from './IconButton'
import { useModalBehavior } from './useModalBehavior'

export interface ViewerPage {
  /** Stable key ("front", "back", "pdf"). */
  id: string
  /** Shown and announced: "Front", "Back", "PDF". */
  label: string
  /** The scan, or for a PDF a page image rendered by the caller. Omit for a PDF with no preview. */
  src?: string
  /** Describes the image ("Passport, front"). */
  alt: string
  kind?: 'image' | 'pdf'
  /** File card details when there is no image (PDF): name and a short meta such as "2 pages, 340 KB". */
  fileName?: string
  meta?: string
}

export interface ImageViewerProps {
  open: boolean
  onClose: () => void
  /** The document ("Passport"). */
  title: string
  pages: readonly ViewerPage[]
  /** Page shown when the viewer opens (default 0). */
  initialIndex?: number
  /** Called when the page changes (swipe, arrows, buttons). */
  onIndexChange?: (index: number) => void
  /** Extra header actions (Share, Download): 48 dp IconButtons. */
  actions?: ReactNode
  /** Inside the PDF file card when there is no page image (e.g. an "Open PDF" button). */
  pdfAction?: ReactNode
}

export const VIEWER_MIN_SCALE = 1
export const VIEWER_MAX_SCALE = 4
const ZOOM_STEP = 1.5
const DOUBLE_TAP_SCALE = 2.5
const DOUBLE_TAP_MS = 300
const TAP_SLOP_PX = 24
const SWIPE_PX = 60
const KEY_PAN_PX = 48

interface View {
  scale: number
  x: number
  y: number
}

const FIT: View = { scale: 1, x: 0, y: 0 }

function clampScale(scale: number): number {
  return Math.min(VIEWER_MAX_SCALE, Math.max(VIEWER_MIN_SCALE, scale))
}

/**
 * Full-screen scan viewer. Pinch, drag and double-tap with pointer events; zoom buttons, + / - / 0 and
 * arrow keys for DeX; swipe or arrow keys between pages. In Night the image renders through the red-only
 * `.night-media` multiply (G = B = 0), with a per-view "Show true colours" switch that is off by default
 * and carries a warning while on. Modal contract: role=dialog, focus trap, Escape and Back close, focus returns.
 */
export function ImageViewer(props: ImageViewerProps) {
  const variants = useMotionVariants(fade)
  const panelRef = useRef<HTMLDivElement>(null)
  // Lives outside AnimatePresence, so closing returns focus at once rather than after the exit fade.
  const modalKeyDown = useModalBehavior({ open: props.open, onClose: props.onClose, panelRef })
  if (typeof document === 'undefined') return null
  return createPortal(
    <AnimatePresence>
      {props.open ? (
        <motion.div key="viewer" className="fixed inset-0 z-50" variants={variants} initial="initial" animate="animate" exit="exit">
          <ViewerBody {...props} panelRef={panelRef} modalKeyDown={modalKeyDown} />
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

interface ViewerBodyProps extends ImageViewerProps {
  panelRef: RefObject<HTMLDivElement | null>
  modalKeyDown: (event: KeyboardEvent<HTMLElement>) => void
}

function ViewerBody({ onClose, title, pages, initialIndex = 0, onIndexChange, actions, pdfAction, panelRef, modalKeyDown }: ViewerBodyProps) {
  const { t } = useTranslation('kit')
  const id = useId()
  const stageRef = useRef<HTMLDivElement>(null)
  const night = useThemeStore((state) => state.resolved) === 'night'
  const [index, setIndex] = useState(() => Math.min(Math.max(0, initialIndex), Math.max(0, pages.length - 1)))
  const [view, setView] = useState<View>(FIT)
  const [gesturing, setGesturing] = useState(false)
  const [trueColours, setTrueColours] = useState(false)
  const [broken, setBroken] = useState<Record<string, boolean>>({})
  const [stage, setStage] = useState<{ width: number; height: number } | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ start: View; startDist: number; startMid: { x: number; y: number }; origin: { x: number; y: number }; moved: boolean } | null>(null)
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null)

  useEffect(() => {
    const node = stageRef.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setStage({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const page = pages[index]
  const total = pages.length
  const filtered = night && !trueColours

  const stageSize = (): { width: number; height: number } => {
    const rect = stageRef.current?.getBoundingClientRect()
    return { width: rect?.width ?? stage?.width ?? 0, height: rect?.height ?? stage?.height ?? 0 }
  }

  /** Keeps the scaled image covering the stage: no panning past its edges. */
  const clampView = (next: View): View => {
    const scale = clampScale(next.scale)
    if (scale === 1) return FIT
    const { width, height } = stageSize()
    const maxX = (width * (scale - 1)) / 2
    const maxY = (height * (scale - 1)) / 2
    return { scale, x: Math.min(maxX, Math.max(-maxX, next.x)), y: Math.min(maxY, Math.max(-maxY, next.y)) }
  }

  /** Zoom to `scale` keeping the stage point `at` (relative to the stage centre) still. */
  const zoomTo = (scale: number, at: { x: number; y: number } = { x: 0, y: 0 }, from: View = view): void => {
    const target = clampScale(scale)
    const ratio = target / from.scale
    setView(clampView({ scale: target, x: at.x - (at.x - from.x) * ratio, y: at.y - (at.y - from.y) * ratio }))
  }

  const goTo = (next: number): void => {
    if (total === 0) return
    const bounded = Math.min(total - 1, Math.max(0, next))
    if (bounded === index) return
    setIndex(bounded)
    setView(FIT)
    onIndexChange?.(bounded)
  }

  const relative = (event: { clientX: number; clientY: number }): { x: number; y: number } => {
    const rect = stageRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 }
  }

  const beginGesture = (): void => {
    const points = Array.from(pointers.current.values())
    const [a, b] = points
    if (!a) return
    const mid = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a
    gesture.current = { start: view, startDist: b ? Math.hypot(a.x - b.x, a.y - b.y) : 0, startMid: mid, origin: a, moved: gesture.current?.moved ?? false }
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    pointers.current.set(event.pointerId, relative(event))
    if (pointers.current.size === 1) gesture.current = null
    beginGesture()
    setGesturing(true)
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, relative(event))
    const g = gesture.current
    if (!g) return
    const points = Array.from(pointers.current.values())
    const [a, b] = points
    if (!a) return
    if (b && g.startDist > 0) {
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const scale = clampScale(g.start.scale * (Math.hypot(a.x - b.x, a.y - b.y) / g.startDist))
      const ratio = scale / g.start.scale
      g.moved = true
      setView(clampView({ scale, x: mid.x - (g.startMid.x - g.start.x) * ratio, y: mid.y - (g.startMid.y - g.start.y) * ratio }))
      return
    }
    const dx = a.x - g.origin.x
    const dy = a.y - g.origin.y
    if (Math.hypot(dx, dy) > TAP_SLOP_PX / 2) g.moved = true
    if (g.start.scale > 1) setView(clampView({ scale: g.start.scale, x: g.start.x + dx, y: g.start.y + dy }))
  }

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>): void => {
    const point = pointers.current.get(event.pointerId)
    if (!point) return
    pointers.current.delete(event.pointerId)
    const g = gesture.current
    if (pointers.current.size > 0) {
      // One finger lifted from a pinch: carry on as a pan from where we are.
      beginGesture()
      return
    }
    setGesturing(false)
    gesture.current = null
    if (!g) return
    const dx = point.x - g.origin.x
    const dy = point.y - g.origin.y
    if (g.start.scale === 1 && !g.startDist && Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) {
      goTo(dx < 0 ? index + 1 : index - 1)
      lastTap.current = null
      return
    }
    if (g.moved || event.type === 'pointercancel') return
    const now = Date.now()
    const previous = lastTap.current
    if (previous && now - previous.time < DOUBLE_TAP_MS && Math.hypot(point.x - previous.x, point.y - previous.y) < TAP_SLOP_PX) {
      lastTap.current = null
      if (view.scale > 1) setView(FIT)
      else zoomTo(DOUBLE_TAP_SCALE, point, FIT)
      return
    }
    lastTap.current = { time: now, x: point.x, y: point.y }
  }

  const onWheel = (event: WheelEvent<HTMLDivElement>): void => {
    if (event.deltaY === 0) return
    zoomTo(view.scale * Math.exp(-event.deltaY * 0.002), relative(event))
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    modalKeyDown(event)
    if (event.defaultPrevented || event.key === 'Escape') return
    const zoomed = view.scale > 1
    const pan = (x: number, y: number): void => setView(clampView({ ...view, x: view.x + x, y: view.y + y }))
    let handled = true
    switch (event.key) {
      case 'ArrowLeft':
        if (zoomed) pan(KEY_PAN_PX, 0)
        else goTo(index - 1)
        break
      case 'ArrowRight':
        if (zoomed) pan(-KEY_PAN_PX, 0)
        else goTo(index + 1)
        break
      case 'ArrowUp':
        if (zoomed) pan(0, KEY_PAN_PX)
        else handled = false
        break
      case 'ArrowDown':
        if (zoomed) pan(0, -KEY_PAN_PX)
        else handled = false
        break
      case 'PageUp':
        goTo(index - 1)
        break
      case 'PageDown':
        goTo(index + 1)
        break
      case '+':
      case '=':
        zoomTo(view.scale * ZOOM_STEP)
        break
      case '-':
        zoomTo(view.scale / ZOOM_STEP)
        break
      case '0':
        setView(FIT)
        break
      default:
        handled = false
    }
    if (handled) event.preventDefault()
  }

  const titleId = `${id}-title`
  const hintId = `${id}-hint`
  const showImage = page?.src && !broken[page.id]
  const percent = Math.round(view.scale * 100)
  const imageStyle = stage ? { maxWidth: stage.width, maxHeight: stage.height } : undefined

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={hintId}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="flex h-full w-full flex-col bg-bg text-text outline-none pt-safe pb-safe px-safe"
    >
      <p id={hintId} className="visually-hidden">
        {t('viewer.keys')}
      </p>
      <header className="flex min-h-16 items-center gap-2 border-b border-border bg-surface px-2">
        <IconButton icon={X} label={t('viewer.close')} onClick={onClose} />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="m-0 truncate text-title font-strong">
            {title}
          </h2>
          {page ? (
            <p className="m-0 text-label text-text-muted" aria-live="polite">
              {page.label}
              {total > 1 ? (
                <>
                  {' · '}
                  <span className="numerals">{t('viewer.position', { index: index + 1, total })}</span>
                </>
              ) : null}
            </p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </header>
      {night && showImage ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-surface px-4 py-1">
          <button
            type="button"
            aria-pressed={trueColours}
            onClick={() => setTrueColours((on) => !on)}
            className={cn(
              'inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-button border-2 px-4 text-label font-strong transition-colors duration-(--duration-1) ease-out',
              trueColours ? 'border-accent bg-accent-muted text-accent-text' : 'border-border-strong text-text hover:bg-state-hover active:bg-state-pressed',
            )}
          >
            {t('viewer.trueColours')}
          </button>
          {trueColours ? (
            <p role="alert" className="m-0 flex items-center gap-1.5 text-label font-strong text-status-due-fg">
              <TriangleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
              {t('viewer.trueColoursWarning')}
            </p>
          ) : (
            <p className="m-0 text-label text-text-muted">{t('viewer.redFilter')}</p>
          )}
        </div>
      ) : null}
      <div
        ref={stageRef}
        data-testid="viewer-stage"
        onPointerDown={showImage ? onPointerDown : undefined}
        onPointerMove={showImage ? onPointerMove : undefined}
        onPointerUp={showImage ? onPointerEnd : undefined}
        onPointerCancel={showImage ? onPointerEnd : undefined}
        onWheel={showImage ? onWheel : undefined}
        className={cn('relative min-h-0 flex-1 overflow-hidden bg-bg-sunken select-none', showImage && 'cursor-grab touch-none active:cursor-grabbing')}
      >
        {page && showImage ? (
          <div
            data-testid="viewer-transform"
            data-scale={view.scale}
            className={cn('absolute inset-0 flex items-center justify-center', !gesturing && 'transition-transform duration-(--duration-2) ease-out')}
            style={{ transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})` }}
          >
            <span className={cn('block', filtered && 'night-media isolate')} data-filtered={filtered}>
              <img
                src={page.src}
                alt={page.alt}
                draggable={false}
                onError={() => setBroken((state) => ({ ...state, [page.id]: true }))}
                className={cn('block max-h-[80dvh] max-w-[100vw] object-contain', filtered && 'bg-bg')}
                style={imageStyle}
              />
            </span>
          </div>
        ) : page ? (
          <div className="flex h-full items-center justify-center p-6">
            <div className="flex w-full max-w-90 flex-col items-center gap-3 rounded-card border border-border bg-surface p-6 text-center">
              {page.src && broken[page.id] ? (
                <>
                  <ImageOff aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="text-text-faint" />
                  <p role="alert" className="m-0 text-body text-text">
                    {t('viewer.loadError')}
                  </p>
                </>
              ) : (
                <>
                  <FileText aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="text-text-faint" />
                  <p className="m-0 text-body-lg font-strong break-all text-text">{page.fileName ?? t('viewer.pdfCard')}</p>
                  {page.meta ? <p className="numerals m-0 text-label text-text-muted">{page.meta}</p> : null}
                  <p className="m-0 text-body text-text-muted">{t('viewer.pdfNoPreview')}</p>
                  {pdfAction}
                </>
              )}
            </div>
          </div>
        ) : null}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-2 py-2">
        <div className="flex items-center gap-2">
          {total > 1 ? (
            <>
              <IconButton icon={ChevronLeft} label={t('viewer.previous')} disabled={index === 0} onClick={() => goTo(index - 1)} />
              <span className="numerals min-w-12 text-center text-label text-text-muted" aria-hidden>
                {t('viewer.position', { index: index + 1, total })}
              </span>
              <IconButton icon={ChevronRight} label={t('viewer.next')} disabled={index === total - 1} onClick={() => goTo(index + 1)} />
            </>
          ) : null}
        </div>
        {showImage ? (
          <div className="flex items-center gap-2">
            <IconButton icon={ZoomOut} label={t('viewer.zoomOut')} disabled={view.scale <= VIEWER_MIN_SCALE} onClick={() => zoomTo(view.scale / ZOOM_STEP)} />
            <span className="numerals min-w-14 text-center text-label text-text" data-testid="viewer-zoom">
              {t('viewer.zoomLevel', { percent })}
            </span>
            <IconButton icon={ZoomIn} label={t('viewer.zoomIn')} disabled={view.scale >= VIEWER_MAX_SCALE} onClick={() => zoomTo(view.scale * ZOOM_STEP)} />
            <IconButton icon={Maximize2} label={t('viewer.fit')} disabled={view.scale === 1} onClick={() => setView(FIT)} />
          </div>
        ) : null}
      </footer>
    </div>
  )
}
