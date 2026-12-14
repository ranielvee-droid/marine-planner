import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { Button, IconButton, Sheet, TextField, toast } from '@/design/components'
import { Plus, X } from '@/design/icons'
import { AutosaveField } from '@/features/ship/AutosaveField'

import { readWhole, showNumber } from './fields'
import { useSaveStatus } from './useSaveStatus'

export interface TargetSheetProps {
  open: boolean
  onClose: () => void
  delay?: number
}

/**
 * The sea-service target (`seaService` setting): months the owner's company or MARINA asks for
 * before 2nd Officer, and which ranks count toward it. No default target (owner decision); the
 * app does not suggest one. Both save as they change.
 */
export function TargetSheet({ open, onClose, delay }: TargetSheetProps) {
  const { t } = useTranslation('me')
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('target.sheetTitle')}
      description={t('target.sheetBody')}
      actions={
        <Button variant="primary" size="lg" onClick={onClose} data-testid="me-target-done">
          {t('sheet.done')}
        </Button>
      }
    >
      {open ? <TargetForm delay={delay} onDone={onClose} /> : null}
    </Sheet>
  )
}

function TargetForm({ delay, onDone }: { delay?: number; onDone: () => void }) {
  const { t } = useTranslation('me')
  const { settings, patchSetting } = useSettings()
  const [initialMonths] = useState(() => showNumber(settings.seaService.targetMonths))
  const ranks = settings.seaService.countingRanks
  const [newRank, setNewRank] = useState('')
  const [rankError, setRankError] = useState<string | undefined>(undefined)
  const rankSave = useSaveStatus('me.target')

  const setRanks = (next: string[]): Promise<boolean> =>
    rankSave.run(async () => {
      await patchSetting('seaService', { countingRanks: next })
    })

  const addRank = async (): Promise<void> => {
    const v = newRank.trim().replace(/\s+/g, ' ')
    if (!v) {
      setRankError(t('target.rankRequired'))
      return
    }
    if (v.length > 100) {
      setRankError(t('errors.tooLong'))
      return
    }
    if (ranks.some((r) => r.toLowerCase() === v.toLowerCase())) {
      setRankError(t('target.rankDuplicate'))
      return
    }
    if (ranks.length >= 20) {
      setRankError(t('target.rankLimit'))
      return
    }
    if (await setRanks([...ranks, v])) setNewRank('')
  }

  const removeRank = async (rank: string): Promise<void> => {
    const before = ranks
    if (await setRanks(ranks.filter((r) => r !== rank))) {
      // One tap removes; Undo puts it back (no one-tap loss of saved data).
      toast({ message: t('target.rankRemoved', { rank }), kind: 'success', action: { label: t('undo'), onAction: () => void setRanks(before) } })
    }
  }

  return (
    <div className="flex flex-col gap-5" data-testid="me-target-form">
      <section className="flex flex-col gap-4">
        <AutosaveField
          label={t('target.months')}
          hint={t('target.monthsHint')}
          inputMode="numeric"
          numeric
          suffix={t('target.monthsUnit')}
          autoComplete="off"
          enterKeyHint="done"
          initial={initialMonths}
          parse={readWhole(600)}
          // The sheet's one typed setting: Enter saves it and closes the sheet (craft rule B5) when the value
          // reads; otherwise Enter leaves the field and the message shows.
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing || !readWhole(600)(event.currentTarget.value).ok) return
            event.preventDefault()
            event.currentTarget.blur()
            onDone()
          }}
          display={showNumber}
          formatError={(key) => t(`errors.${key}`)}
          save={async (targetMonths) => {
            await patchSetting('seaService', { targetMonths })
          }}
          source="me.target"
          delay={delay}
          data-testid="me-target-months"
        />
      </section>
      <section aria-labelledby="me-ranks-title" className="flex flex-col gap-2">
        <h3 id="me-ranks-title" className="text-body font-strong text-text">
          {t('target.ranksTitle')}
        </h3>
        <p className="text-body text-text-muted">{t('target.ranksBody')}</p>
        {ranks.length === 0 ? (
          <p className="text-body text-text-muted">{t('target.ranksEmpty')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0" data-testid="me-target-ranks">
            {ranks.map((rank) => (
              <li key={rank} className="flex min-h-12 items-center justify-between gap-2 border-b border-divider last:border-b-0">
                <span className="min-w-0 text-body break-words text-text">{rank}</span>
                <IconButton icon={X} label={t('target.removeRank', { rank })} onClick={() => void removeRank(rank)} />
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-end gap-2">
          <TextField
            label={t('target.addRankLabel')}
            placeholder={t('target.addRankPlaceholder')}
            value={newRank}
            autoComplete="off"
            enterKeyHint="done"
            error={rankError}
            containerClassName="min-w-0 flex-1"
            onChange={(event) => {
              setNewRank(event.target.value)
              setRankError(undefined)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void addRank()
              }
            }}
            data-testid="me-target-rank-input"
          />
          <Button variant="secondary" leadingIcon={Plus} className={rankError ? 'mb-7' : undefined} onClick={() => void addRank()} data-testid="me-target-rank-add">
            {t('target.addRank')}
          </Button>
        </div>
      </section>
    </div>
  )
}
