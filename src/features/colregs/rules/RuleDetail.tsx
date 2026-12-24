import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Button, Card, Figures, PageContainer } from '@/design/components'
import { cn } from '@/design/cn'
import { Check, ChevronLeft, ChevronRight, Eye, ICON_SIZES, ICON_STROKE, type LucideIcon, Radar, Route, ScrollText, Volume2 } from '@/design/icons'

import { EVEN_FIGURES } from '@/features/study/format'

import { FOG_PATH, SOUNDS_PATH, encounterPath, lightsPath } from '../model'
import { RULES, type RuleCard, type RuleTool } from './content'
import { RuleFigure } from './figures/RuleFigure'

const toolPath = (tool: RuleTool): string => (tool.to === 'lights' ? lightsPath(tool.type) : tool.to === 'encounter' ? encounterPath(tool.preset) : tool.to === 'fog' ? FOG_PATH : SOUNDS_PATH)
const TOOL_ICON: Record<RuleTool['to'], LucideIcon> = { lights: Eye, encounter: Route, fog: Radar, sounds: Volume2 }

/** One rule card: what the Rule asks in plain words, its picture, and what to remember. */
export function RuleDetail({ rule, onOpen }: { rule: RuleCard; onOpen: (id: string) => void }) {
  const { t } = useTranslation('colregs')
  const navigate = useNavigate()
  const at = RULES.indexOf(rule)
  const [before, after] = [RULES[at - 1], RULES[at + 1]]
  const name = (r: RuleCard): string => t(r.part === 'annex' ? 'rules.annex' : r.id === '39-41' ? 'rules.ruleRange' : 'rules.rule', { id: r.id.replace('-', '–') })
  return (
    <PageContainer variant="reading" className="@container flex flex-col gap-5" data-testid="rule-card" data-rule={rule.id}>
      <div>
        <h2 data-detail-heading tabIndex={-1} className={cn('text-headline font-strong text-pretty text-text outline-none', EVEN_FIGURES)}>
          <Figures text={t('rules.heading', { rule: name(rule), title: rule.title })} />
        </h2>
        {rule.summary.map((text) => (
          <p key={text} className="mt-2 max-w-[68ch] text-body-lg text-pretty text-text">
            <Figures text={text} />
          </p>
        ))}
      </div>
      <Card as="section" className="@container" aria-label={t('rules.picture')}>
        <RuleFigure key={rule.id} id={rule.id} />
      </Card>
      <Card as="section" aria-labelledby="rule-keys" className="flex flex-col gap-3">
        <h3 id="rule-keys" className="text-title font-strong text-text">
          {t('rules.keys')}
        </h3>
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {rule.keys.map((key) => (
            <li key={key} className="flex gap-3 text-body text-text">
              <Check aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0 text-accent-text" />
              <span className="max-w-[64ch]">
                <Figures text={key} />
              </span>
            </li>
          ))}
        </ul>
      </Card>
      {rule.tool ? (
        <div>
          <Button leadingIcon={TOOL_ICON[rule.tool.to] ?? ScrollText} onClick={() => void navigate(toolPath(rule.tool!))} data-testid="rule-tool">
            {t(`rules.tool.${rule.tool.to}`)}
          </Button>
        </div>
      ) : null}
      <p className="max-w-[68ch] text-label text-text-muted">{t('rules.disclaimer')}</p>
      <nav aria-label={t('rules.turnPage')} className="flex justify-between gap-3">
        {before ? (
          <Button variant="tonal" leadingIcon={ChevronLeft} onClick={() => onOpen(before.id)} aria-label={t('rules.before', { rule: name(before) })} data-testid="rule-before">
            {name(before)}
          </Button>
        ) : (
          <span />
        )}
        {after ? (
          <Button variant="tonal" trailingIcon={ChevronRight} onClick={() => onOpen(after.id)} aria-label={t('rules.after', { rule: name(after) })} data-testid="rule-after">
            {name(after)}
          </Button>
        ) : null}
      </nav>
    </PageContainer>
  )
}
