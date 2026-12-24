import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'

import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { EmptyState, ListGroup, ListItem, PageContainer, SearchField } from '@/design/components'
import { ScrollText } from '@/design/icons'

import { rulePath } from './model'
import { RULES, RULE_PARTS, type RulePart, ruleFor } from './rules/content'
import { RuleDetail } from './rules/RuleDetail'
import { searchRules } from './rules/search'

/** The Rules (`/study/colregs/rules`): every Rule and Annex as a card, grouped by Part. */
export default function RulesScreen() {
  const { t } = useTranslation('colregs')
  const navigate = useNavigate()
  const { rule: id } = useParams()
  const [params] = useSearchParams()
  const phone = usePanelCapacity() === 1
  const part = RULE_PARTS.find((p) => p === params.get('part')) ?? null
  const chosen = ruleFor(id)
  const open = chosen ?? (phone ? null : (RULES.find((r) => r.part === part) ?? RULES[0]!))
  const [search, setSearch] = useState('')
  const found = useMemo(() => searchRules(search), [search])
  // Opened from another screen: the row comes into view beside the card.
  const panel = useRef<HTMLDivElement>(null)
  const openId = open?.id
  useEffect(() => {
    if (!phone && openId) panel.current?.querySelector(`[data-testid="rule-row-${openId}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [phone, openId])
  const go = (next: string): void => void navigate(rulePath(next), { replace: id !== undefined })
  const parts: readonly RulePart[] = part && phone && !search.trim() ? [part] : RULE_PARTS

  const list = (
    <PageContainer variant="dashboard" data-testid="rules-list">
      <div ref={panel} className="flex flex-col gap-5">
      <SearchField label={t('rules.search')} placeholder={t('rules.search')} value={search} onChange={setSearch} resultCount={found.length} />
      {found.length === 0 ? <EmptyState icon={ScrollText} className="px-0 py-4" title={t('rules.noneTitle')} body={t('rules.noneBody')} /> : null}
      {parts.map((p) => {
        const rows = found.filter((r) => r.part === p)
        return rows.length === 0 ? null : (
          <section key={p} aria-labelledby={`part-${p}`} className="flex flex-col gap-2">
            <h2 id={`part-${p}`} className="px-1 text-title font-strong text-text">
              {t(`rules.part.${p}`)}
            </h2>
            <ListGroup inset={false} label={t(`rules.part.${p}`)}>
              {rows.map((r) => (
                <ListItem
                  key={r.id}
                  leading={
                    <span aria-hidden className="numerals grid size-11 place-items-center rounded-[14px] bg-accent-muted text-body font-strong text-accent-text">
                      {r.id === '39-41' ? '39+' : r.id}
                    </span>
                  }
                  title={r.title}
                  chevron={phone}
                  selected={!phone && open?.id === r.id}
                  onSelect={() => go(r.id)}
                  data-testid={`rule-row-${r.id}`}
                />
              ))}
            </ListGroup>
          </section>
        )
      })}
      </div>
    </PageContainer>
  )
  return <PanelLayout list={list} detail={open ? <RuleDetail key={open.id} rule={open} onOpen={go} /> : undefined} compactPanel={chosen ? 'detail' : 'list'} detailKey={open?.id ?? null} focusDetailOnChange />
}

