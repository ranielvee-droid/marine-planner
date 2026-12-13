import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Dialog, IconButton, PageContainer, Spinner } from '@/design/components'
import { cn } from '@/design/cn'
import { FileText, ICON_SIZES, ICON_STROKE, Image as ImageIcon, Maximize2, Plus, RotateCw, ScanLine, Trash2, TriangleAlert } from '@/design/icons'
import { inSentence } from '@/design/mask'
import { useThemeStore } from '@/design/theme'
import { CERTIFICATE_SCAN_KINDS, type CertificateScanKind } from '@/domain/types'

import { formatSize } from './model'
import { useScanCapture } from './useScanCapture'
import { useScanViewer } from './useScanViewer'
import type { ScanState, ScansApi } from './useScans'

export interface ScanPreviewPanelProps {
  /** Null when no document is selected. */
  label: string | null
  /** The preset label for shared file names (never the officer's own text). */
  shareLabel: string
  api: ScansApi | null
  readOnly?: boolean
  /** The create step: the record does not exist yet, so the empty state offers "Add a scan first". */
  creating?: boolean
}

/**
 * The third panel (>= 1200 dp): the selected document's scan, large, beside the form, so the officer can
 * type while reading it (owner's tablet request). One way to look at a scan: the page tiles choose what
 * the preview shows, and "Full screen" opens the viewer. Replace and Remove act on the page shown. In
 * Night the image stays hidden until "Show image" (Night rule 3) and is then drawn red-only.
 */
export function ScanPreviewPanel({ label, shareLabel, api, readOnly = false, creating = false }: ScanPreviewPanelProps) {
  const { t } = useTranslation('certificates')
  if (!api || !label) {
    return (
      <PageContainer variant="dashboard" className="flex flex-col gap-3" data-testid="cert-preview">
        <h2 className="text-title font-strong text-text">{t('scans.previewTitle')}</h2>
        <p className="text-body text-text-muted">{t('scans.previewChoose')}</p>
      </PageContainer>
    )
  }
  return <Preview label={label} shareLabel={shareLabel} api={api} readOnly={readOnly} creating={creating} />
}

function Preview({ label, shareLabel, api, readOnly, creating }: { label: string; shareLabel: string; api: ScansApi; readOnly: boolean; creating: boolean }) {
  const { t } = useTranslation('certificates')
  const { kind, choose } = useShownKind(api)
  const viewer = useScanViewer(label, shareLabel, api)
  const capture = useScanCapture(api)
  const [nightShown, setNightShown] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState<CertificateScanKind | null>(null)
  const filled = CERTIFICATE_SCAN_KINDS.filter((k) => api.scans[k].attachment)
  const tiles = readOnly ? filled : CERTIFICATE_SCAN_KINDS
  const errors = CERTIFICATE_SCAN_KINDS.map((k) => api.scans[k]).filter((s) => s.error)
  const side = kind ? t(`scans.${kind}`) : ''

  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-4" data-testid="cert-preview">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-title font-strong text-text">{t('scans.previewTitle')}</h2>
        <p className="text-body text-text-muted">{label}</p>
      </div>

      {tiles.length > 0 ? (
        <div role="group" aria-label={t('scans.pages')} className="grid grid-cols-3 gap-2" data-testid="cert-preview-pages">
          {tiles.map((k) => (
            <PageTile key={k} scan={api.scans[k]} loading={api.loading} selected={k === kind} nightShown={nightShown} label={label} onChoose={() => choose(k)} onAdd={() => capture.start(k)} />
          ))}
        </div>
      ) : null}
      {kind ? (
        <>
          <LargeImage scan={api.scans[kind]} label={label} side={side} nightShown={nightShown} onShowAtNight={() => setNightShown(true)} onOpen={() => viewer.open(kind)} tall />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Button variant="secondary" leadingIcon={Maximize2} onClick={() => viewer.open(kind)} data-testid="cert-preview-full">
              {t('scans.fullScreen')}
            </Button>
            {readOnly ? null : (
              <>
                <Button variant="ghost" leadingIcon={RotateCw} onClick={() => capture.start(kind)} data-testid="cert-preview-replace">
                  {t('scans.replaceSide', { side: inSentence(side) })}
                </Button>
                <Button variant="danger-ghost" onClick={() => setConfirmRemove(kind)} data-testid="cert-preview-remove">
                  {t('scans.removeSide', { side: inSentence(side) })}
                </Button>
              </>
            )}
          </div>
        </>
      ) : api.loading ? (
        <div className="min-h-64 rounded-card bg-divider" aria-hidden />
      ) : (
        <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-card border border-border p-6 text-center" data-testid="cert-preview-empty">
          <ScanLine aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="text-text-faint" />
          <p className="max-w-[36ch] text-body text-text-muted">{creating ? t('scans.previewEmptyNew') : readOnly ? t('detail.readOnlyNoScans') : t('scans.previewEmpty')}</p>
        </div>
      )}
      {errors.length > 0 ? (
        <div className="flex flex-col gap-1">
          {errors.map((s) => (
            <p key={s.kind} role="alert" className="flex items-start gap-1.5 text-label font-strong text-status-overdue-fg">
              <TriangleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
              <span>
                {t(`scans.${s.kind}`)}: {s.error}
              </span>
            </p>
          ))}
        </div>
      ) : null}

      <Dialog
        open={confirmRemove !== null}
        onClose={() => setConfirmRemove(null)}
        role="alertdialog"
        title={t('kit:scan.removeTitle', { slot: confirmRemove ? t(`kit:scan.slotNouns.${confirmRemove}`) : '' })}
        description={t('kit:scan.removeBody')}
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirmRemove(null)}>
              {t('common:actions.cancel')}
            </Button>
            <Button
              variant="danger"
              leadingIcon={Trash2}
              onClick={() => {
                const k = confirmRemove
                setConfirmRemove(null)
                if (k) void api.remove(k)
              }}
              data-testid="cert-preview-remove-confirm"
            >
              {t('kit:scan.remove')}
            </Button>
          </>
        }
      />
      {capture.element}
      {viewer.element}
    </PageContainer>
  )
}

/**
 * The compact preview pinned at the top of the detail panel on medium tablets (two panels, 800-1199 dp,
 * split screen or DeX): about 200 dp, sticky while the form scrolls under it, so the scan stays in view
 * while the officer types. Shown only when the document has a scan; adding and removing stay in the
 * Scans section of the form.
 */
export function PinnedScanPreview({ label, shareLabel, api }: { label: string; shareLabel: string; api: ScansApi }) {
  const { t } = useTranslation('certificates')
  const { kind, choose } = useShownKind(api)
  const viewer = useScanViewer(label, shareLabel, api)
  const [nightShown, setNightShown] = useState(false)
  const filled = CERTIFICATE_SCAN_KINDS.filter((k) => api.scans[k].attachment)
  if (filled.length === 0 || !kind) return null
  const side = t(`scans.${kind}`)
  return (
    <div className="sticky top-0 z-10 border-b border-divider bg-bg" data-testid="cert-pinned-preview">
      <PageContainer padY={false} className="flex gap-3 py-3">
        <LargeImage scan={api.scans[kind]} label={label} side={side} nightShown={nightShown} onShowAtNight={() => setNightShown(true)} onOpen={() => viewer.open(kind)} />
        <div className="flex w-24 shrink-0 flex-col gap-2">
          {filled.length > 1 ? (
            <div role="group" aria-label={t('scans.pages')} className="flex flex-col gap-1">
              {filled.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={k === kind}
                  onClick={() => choose(k)}
                  className={cn(
                    'flex min-h-10 cursor-pointer items-center justify-center rounded-button border-2 px-2 text-label font-strong transition-colors duration-(--duration-1) ease-out',
                    k === kind ? 'border-accent bg-accent-muted text-accent-text' : 'border-border-strong bg-surface text-text hover:bg-state-hover active:bg-state-pressed',
                  )}
                >
                  {t(`scans.${k}`)}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-label font-strong text-text-muted">{side}</p>
          )}
          <IconButton icon={Maximize2} label={t('scans.fullScreenNamed', { side: inSentence(side) })} onClick={() => viewer.open(kind)} className="mt-auto" data-testid="cert-pinned-full" />
        </div>
      </PageContainer>
      {viewer.element}
    </div>
  )
}

/** Which page the preview shows: the one chosen while it still has a file, else the first filled one. */
function useShownKind(api: ScansApi): { kind: CertificateScanKind | null; choose: (kind: CertificateScanKind) => void } {
  const [chosen, setChosen] = useState<CertificateScanKind | null>(null)
  const filled = CERTIFICATE_SCAN_KINDS.filter((k) => api.scans[k].attachment)
  const kind = chosen && filled.includes(chosen) ? chosen : (filled[0] ?? null)
  return { kind, choose: setChosen }
}

function PageTile({
  scan,
  loading,
  selected,
  nightShown,
  label,
  onChoose,
  onAdd,
}: {
  scan: ScanState
  loading: boolean
  selected: boolean
  nightShown: boolean
  label: string
  onChoose: () => void
  onAdd: () => void
}) {
  const { t } = useTranslation('certificates')
  const night = useThemeStore((s) => s.resolved) === 'night'
  const side = t(`scans.${scan.kind}`)
  const busy = loading || scan.busy
  const base = 'flex min-h-14 min-w-0 items-center gap-2 rounded-card px-2 py-1.5 text-left text-label font-strong transition-colors duration-(--duration-1) ease-out'
  if (!scan.attachment) {
    return (
      <button
        type="button"
        onClick={onAdd}
        disabled={busy}
        aria-label={t('kit:scan.addNamed', { slot: t(`kit:scan.slotNouns.${scan.kind}`) })}
        className={cn(base, 'cursor-pointer border-2 border-dashed border-border-strong bg-surface text-text hover:bg-state-hover active:bg-state-pressed')}
        data-testid={`cert-preview-add-${scan.kind}`}
      >
        <span className="flex size-10 shrink-0 items-center justify-center text-text-muted">
          {busy ? <Spinner size="sm" label={t('kit:scan.busy')} showLabel={false} /> : <Plus aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />}
        </span>
        <span className="min-w-0 truncate">{side}</span>
      </button>
    )
  }
  const showThumb = scan.url && (!night || nightShown)
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onChoose}
      className={cn(
        base,
        'cursor-pointer border-2',
        selected ? 'border-accent bg-accent-muted text-accent-text' : 'border-border bg-surface text-text hover:bg-state-hover active:bg-state-pressed',
      )}
      data-testid={`cert-preview-page-${scan.kind}`}
    >
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-bg-sunken text-text-muted">
        {busy ? (
          <Spinner size="sm" label={t('kit:scan.busy')} showLabel={false} />
        ) : showThumb ? (
          <span className={cn('block size-full', night && 'night-media isolate')}>
            <img src={scan.url ?? undefined} alt="" draggable={false} className="block size-full object-cover" />
          </span>
        ) : scan.url ? (
          <ImageIcon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} />
        ) : (
          <FileText aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} />
        )}
      </span>
      <span className="min-w-0 truncate" title={t('scans.alt', { label, side })}>
        {side}
      </span>
    </button>
  )
}

function LargeImage({
  scan,
  label,
  side,
  nightShown,
  onShowAtNight,
  onOpen,
  tall = false,
}: {
  scan: ScanState | null
  label: string
  side: string
  nightShown: boolean
  onShowAtNight: () => void
  onOpen: () => void
  tall?: boolean
}) {
  const { t } = useTranslation('certificates')
  const night = useThemeStore((s) => s.resolved) === 'night'
  return (
    <div
      className={cn('flex min-w-0 flex-1 items-center justify-center overflow-hidden rounded-card border border-border bg-bg-sunken', tall ? 'min-h-64' : 'h-44')}
      data-testid="cert-preview-image"
    >
      {scan?.url ? (
        night && !nightShown ? (
          <button
            type="button"
            onClick={onShowAtNight}
            className="flex min-h-12 cursor-pointer flex-col items-center gap-1 rounded-button px-4 py-2 text-text hover:bg-state-hover active:bg-state-pressed"
          >
            <span className="inline-flex items-center gap-2 text-body font-strong">
              <ImageIcon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
              {t('scans.showImage')}
            </span>
            <span className="text-label text-text-muted">{t('scans.nightHidden')}</span>
          </button>
        ) : (
          // Pointer shortcut to the viewer; keyboard and screen readers use the one "Full screen" button.
          <button type="button" tabIndex={-1} aria-hidden onClick={onOpen} className={cn('block size-full cursor-zoom-in', night && 'night-media isolate')}>
            <img
              src={scan.url}
              alt={t('scans.alt', { label, side })}
              draggable={false}
              className={cn('block size-full object-contain', tall ? 'max-h-[60vh]' : 'h-full', night && 'bg-bg')}
            />
          </button>
        )
      ) : scan?.attachment ? (
        <span className="flex flex-col items-center gap-2 p-4 text-center">
          <FileText aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="text-text-faint" />
          <span className="text-label font-strong text-text">{side}</span>
          {scan.attachment.sizeBytes ? <span className="numerals text-label text-text-muted">{formatSize(scan.attachment.sizeBytes, (k, o) => t(k, o ?? {}))}</span> : null}
        </span>
      ) : null}
    </div>
  )
}
