import type { ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { Numeral } from '@/design/components'
import { cn } from '@/design/cn'
import { CircleAlert, CircleCheck, ICON_SIZES, ICON_STROKE, Info, TriangleAlert, type LucideIcon } from '@/design/icons'

import type { PinVerifyPhase } from './usePinVerify'

/** One status line: icon + words, never colour alone. */
export type StatusLineKind = 'error' | 'warning' | 'ok' | 'info'

const LINE: Record<StatusLineKind, { icon: LucideIcon; className: string }> = {
  error: { icon: TriangleAlert, className: 'text-status-overdue-fg' },
  warning: { icon: CircleAlert, className: 'text-status-due-fg' },
  ok: { icon: CircleCheck, className: 'text-status-ok-fg' },
  info: { icon: Info, className: 'text-text-muted' },
}

export function StatusLine({ kind, children, testId }: { kind: StatusLineKind; children: ReactNode; testId?: string }) {
  const { icon: Icon, className } = LINE[kind]
  return (
    <p data-testid={testId} className={cn('flex items-start justify-center gap-2 text-left text-body font-strong', className)}>
      <Icon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  )
}

/** The live cool-down: a countdown figure in the numeral face, with its words. */
export function Cooldown({ seconds }: { seconds: number }) {
  const { t } = useTranslation('lock')
  return (
    <div data-testid="pin-cooldown" className="flex flex-col items-center gap-1 text-center">
      <StatusLine kind="error">{t('screen.cooldownTitle')}</StatusLine>
      <span role="timer" aria-label={t('screen.cooldownLabel')}>
        <Numeral value={seconds} unit="s" size="l" maxChars={3} />
      </span>
      <p className="text-label text-text-muted">{t('screen.cooldownBody')}</p>
    </div>
  )
}

export interface VerifyMessageProps {
  phase: PinVerifyPhase
  attemptsLeft: number
  remainingSeconds: number
}

/** The message under the dots for a verifying prompt. */
export function VerifyMessage({ phase, attemptsLeft, remainingSeconds }: VerifyMessageProps) {
  const { t } = useTranslation('lock')
  switch (phase) {
    case 'checking':
      return <StatusLine kind="info">{t('screen.checking')}</StatusLine>
    case 'short':
      return <StatusLine kind="error">{t('screen.tooShort')}</StatusLine>
    case 'wrong':
      return (
        <StatusLine kind="error" testId="pin-wrong">
          {/* A sentence: the count stays in the UI face (its figures are tabular already; mono rule). */}
          <Trans ns="lock" i18nKey="screen.wrong" count={attemptsLeft} components={{ num: <span /> }} />
        </StatusLine>
      )
    case 'cooldown':
      return <Cooldown seconds={remainingSeconds} />
    case 'error':
      return <StatusLine kind="error">{t('common:errors.generic')}</StatusLine>
    default:
      return null
  }
}
