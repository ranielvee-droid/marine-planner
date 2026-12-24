/**
 * Professional-look polish (docs/phase-2/polish-plan.md, batch A): PageContainer, Tag vocabulary, Button
 * danger-ghost, SectionHeader action, interactive Card, notices, the mono rule, Segmented's radio-list
 * fallback, SettingRow, the segmented pill, KeyValue width and AutosaveIndicator's first-change rule.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import {
  AutosaveIndicator,
  Button,
  Card,
  CardHeader,
  CardTitle,
  DisclaimerBanner,
  Figures,
  InlineNotice,
  KeyValue,
  PageContainer,
  ProgressBar,
  SectionHeader,
  Segmented,
  SettingRow,
  splitFigures,
  StatusChip,
  Tag,
  TAG_ICONS,
} from '../components'
import { layoutFor } from '../components/segmentedLayout'
import { Anchor, Bell } from '../icons'
import { setupI18n } from './setup'

beforeAll(async () => {
  await setupI18n()
})

afterEach(() => {
  cleanup()
})

describe('PageContainer (width rule)', () => {
  it.each([
    ['form', 'max-w-4xl'],
    ['reading', 'max-w-[68ch]'],
  ] as const)('%s: capped at %s, on the title gutter, never centred', (variant, cap) => {
    render(<PageContainer variant={variant}>x</PageContainer>)
    const node = screen.getByText('x')
    expect(node).toHaveClass(cap, 'px-4', 'medium:px-6')
    expect(node.className).not.toMatch(/mx-auto/)
  })

  it('dashboard runs full width; padY can be turned off', () => {
    render(
      <PageContainer variant="dashboard" padY={false} as="section">
        x
      </PageContainer>,
    )
    const node = screen.getByText('x')
    expect(node.tagName).toBe('SECTION')
    expect(node.className).not.toMatch(/max-w-/)
    expect(node.className).not.toMatch(/py-/)
  })
})

describe('Tag vocabulary', () => {
  it('carries Current (Anchor), Next and Coming as icon + word, same heights as StatusChip', () => {
    expect(TAG_ICONS.current).toBe(Anchor)
    render(
      <>
        <Tag icon={TAG_ICONS.current} label="Current" size="sm" />
        <Tag icon={TAG_ICONS.coming} label="Coming" />
        <StatusChip kind="ok" label="Valid" size="sm" />
      </>,
    )
    expect(screen.getByText('Current').parentElement).toHaveClass('min-h-6')
    expect(screen.getByText('Coming').parentElement).toHaveClass('min-h-8')
  })
})

describe('Button danger-ghost', () => {
  it('is red text with Trash2 by default, on no fill', () => {
    render(<Button variant="danger-ghost">Delete record</Button>)
    const button = screen.getByRole('button', { name: 'Delete record' })
    expect(button).toHaveAttribute('data-variant', 'danger-ghost')
    expect(button).toHaveClass('text-status-overdue-fg', 'bg-transparent')
    expect(button.querySelector('svg')?.getAttribute('class')).toMatch(/lucide-trash/)
  })
})

describe('SectionHeader action slot', () => {
  it('puts the action top-right of the title', () => {
    render(<SectionHeader title="Bank accounts" action={<Button variant="tonal">Add account</Button>} />)
    const action = screen.getByRole('button', { name: 'Add account' })
    expect(action.parentElement).toHaveClass('shrink-0')
    expect(screen.getByRole('heading', { name: 'Bank accounts' })).toBeInTheDocument()
  })
})

describe('Card interactive', () => {
  it('is one target with the chevron in its header; Enter activates', () => {
    const onClick = vi.fn()
    render(
      <Card interactive onClick={onClick}>
        <CardHeader trailing={<StatusChip kind="ok" label="Valid" />}>
          <CardTitle>Documents</CardTitle>
        </CardHeader>
      </Card>,
    )
    const card = screen.getByRole('button', { name: /Documents/ })
    expect(card.querySelector('[data-card-chevron="header"]')).not.toBeNull()
    // The card-level fallback is hidden by CSS when the header carries the chevron.
    expect(card.querySelector('[data-card-chevron="fallback"]')?.getAttribute('class')).toMatch(/group-has-\[\[data-card-chevron=header\]\]\/card:hidden/)
    expect(card).toHaveClass('bg-surface', 'shadow-(--shadow-soft-raised-1)', 'active:bg-state-pressed')
    expect(card.querySelector('[data-card-chevron="header"]')?.getAttribute('class')).toMatch(/group-active\/card:text-text-muted/)
    fireEvent.keyDown(card, { key: 'Enter' })
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('a non-interactive CardHeader has no chevron', () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>Plain</CardTitle>
        </CardHeader>
      </Card>,
    )
    expect(document.querySelector('[data-card-chevron]')).toBeNull()
  })
})

describe('Notices', () => {
  it('titles take the text colour; the info icon may keep the info hue', () => {
    render(<InlineNotice title="Heads up">Body</InlineNotice>)
    expect(screen.getByText('Heads up')).toHaveClass('text-text')
    expect(screen.getByText('Heads up').className).not.toMatch(/status-info/)
  })

  it('caution: neutral frame, CircleAlert in the text colour, no amber', () => {
    render(<InlineNotice kind="caution">Check the chart datum.</InlineNotice>)
    const notice = screen.getByRole('status')
    expect(notice).toHaveAttribute('data-notice', 'caution')
    expect(notice.className).not.toMatch(/status-due/)
    expect(notice.querySelector('svg')?.getAttribute('class')).toMatch(/lucide-circle-alert.*text-text/)
  })

  it('DisclaimerBanner is a compact notice with the exact owner sentence', () => {
    render(<DisclaimerBanner data-testid="d" />)
    const banner = screen.getByTestId('d')
    expect(banner).toHaveAttribute('role', 'note')
    expect(banner).toHaveAttribute('data-notice', 'info')
    expect(banner).toHaveTextContent("Cross-check only. Doesn't replace official methods, publications or ECDIS.")
    const en = JSON.parse(readFileSync(resolve(__dirname, '../../i18n/locales/en/common.json'), 'utf8')) as { disclaimer: { crossCheck: string } }
    expect(en.disclaimer.crossCheck).toBe("Cross-check only. Doesn't replace official methods, publications or ECDIS.")
  })
})

describe('Mono rule', () => {
  it('splits figures from words', () => {
    expect(splitFigures('17 of 25')).toEqual(['', '17', ' of ', '25', ''])
    expect(splitFigures('Writing file…')).toEqual(['Writing file…'])
    // A date, with or without its time, is one figure run: its month is not set apart from its digits.
    expect(splitFigures('Due 13\u00A0Dec\u00A02026, 16:00')).toEqual(['Due ', '13\u00A0Dec\u00A02026, 16:00', ''])
    expect(splitFigures('Valid to 02 Jan 2027 at sea')).toEqual(['Valid to ', '02 Jan 2027', ' at sea'])
    expect(splitFigures('21\u00A0Jun\u00A02026 08:30:00 UTC')).toEqual(['', '21\u00A0Jun\u00A02026 08:30:00', ' UTC'])
  })

  it('Figures and ProgressBar set only the numbers in mono', () => {
    render(<Figures text="Day 41 of 180" data-testid="f" />)
    expect(screen.getByText('41')).toHaveClass('numerals')
    expect(screen.getByText('180')).toHaveClass('numerals')
    expect(screen.getByTestId('f').className).not.toMatch(/numerals/)
  })

  it('ProgressBar accepts a node value with a spoken text', () => {
    render(<ProgressBar label="Contract" value={41} max={180} valueText={<b>41 days</b>} ariaValueText="41 of 180 days" />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '41 of 180 days')
    expect(screen.getByText('41 days').tagName).toBe('B')
  })
})

describe('Segmented radio-list fallback', () => {
  it('layoutFor: one row when it fits, otherwise a list (never a grid)', () => {
    expect(layoutFor(4, 80, 400)).toBe('row')
    expect(layoutFor(4, 120, 400)).toBe('list')
    expect(layoutFor(3, 200, 400)).toBe('list')
    expect(layoutFor(4, 0, 0)).toBe('row')
  })

  const options = [
    { value: 'a', label: 'A', icon: Bell },
    { value: 'b', label: 'B', icon: Anchor },
  ]

  it('a white pill with a hairline; the chosen segment is the one blue pill, with a Check', () => {
    render(<Segmented options={options} value="a" onChange={() => undefined} label="Pick" />)
    expect(screen.getByRole('radiogroup')).toHaveClass('rounded-segmented', 'border', 'border-border', 'bg-surface')
    const chosen = screen.getByRole('radio', { name: 'A' })
    expect(chosen).toHaveClass('surface-accent')
    expect(chosen.querySelector('svg')?.getAttribute('class')).toMatch(/lucide-check/)
    const other = screen.getByRole('radio', { name: 'B' })
    expect(other).toHaveClass('text-text-muted')
    expect(other).not.toHaveClass('surface-accent')
    expect(other.className).not.toMatch(/shadow/)
  })

  it('the track appearance keeps the option glyph on the selected segment', () => {
    render(<Segmented options={options} value="a" onChange={() => undefined} label="Pick" appearance="track" />)
    expect(screen.getByRole('radiogroup')).toHaveAttribute('data-appearance', 'track')
    expect(screen.getByRole('radio', { checked: true }).querySelector('svg')?.getAttribute('class')).toMatch(/lucide-bell/)
  })
})

describe('SettingRow', () => {
  it('a switch row: whole row toggles, 72 dp, named by its title and described', () => {
    const onChange = vi.fn()
    render(<SettingRow icon={Bell} title="Vibration" description="On taps and saves" toggle={{ checked: false, onChange }} />)
    const row = screen.getByRole('switch', { name: 'Vibration' })
    expect(row).toHaveClass('min-h-18')
    expect(row).toHaveAccessibleDescription('On taps and saves')
    fireEvent.click(row)
    expect(onChange).toHaveBeenCalledWith(true)
    fireEvent.keyDown(row, { key: ' ' })
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('a value row opens with a chevron; a static row has no role', () => {
    const onSelect = vi.fn()
    render(
      <>
        <SettingRow title="Auto-lock" value="5 min" onSelect={onSelect} />
        <SettingRow title="Version" value="0.1.0" data-testid="static" />
      </>,
    )
    const row = screen.getByRole('button', { name: 'Auto-lock' })
    expect(row).toHaveTextContent('5 min')
    fireEvent.click(row)
    expect(onSelect).toHaveBeenCalled()
    expect(screen.getByTestId('static')).not.toHaveAttribute('role')
  })
})

describe('KeyValue at wide widths', () => {
  it('caps side-by-side rows at max-w-md unless asked for full width', () => {
    const rows = [{ label: 'IMO', value: '9312345', numeric: true }]
    const { container, rerender } = render(<KeyValue rows={rows} />)
    expect(container.querySelector('dl')).toHaveClass('medium:max-w-md')
    rerender(<KeyValue rows={rows} width="full" />)
    expect(container.querySelector('dl')?.className).not.toMatch(/max-w-md/)
    rerender(<KeyValue rows={rows} layout="stacked" />)
    expect(container.querySelector('dl')?.className).not.toMatch(/max-w-md/)
  })
})

describe('AutosaveIndicator first change', () => {
  it('stays empty until it has seen a save start, then shows Saved', () => {
    const { rerender } = render(<AutosaveIndicator status="saved" showOnlyAfterChange />)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    rerender(<AutosaveIndicator status="saving" showOnlyAfterChange />)
    expect(screen.getByRole('status')).toHaveTextContent('Saving')
    rerender(<AutosaveIndicator status="saved" showOnlyAfterChange />)
    expect(screen.getByRole('status')).toHaveTextContent('Saved')
  })
})

describe('Text weights', () => {
  it('body 400, strong 600, titles 700, large figures 800', () => {
    const css = readFileSync(resolve(__dirname, '../tokens.css'), 'utf8')
    for (const [name, weight] of [['body', 400], ['strong', 600], ['title', 700], ['figure-display', 800]] as const) {
      expect(css).toMatch(new RegExp(`--font-weight-${name}: ${weight};`))
    }
  })
})
