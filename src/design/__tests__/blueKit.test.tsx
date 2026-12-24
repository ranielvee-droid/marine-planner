/**
 * The blue kit (DESIGN.md) and the craft-rule kit fixes (docs/design/craft-rules.md): blue pills for what
 * you press, white cards that float a little, flat pale fields; the hero card and its parts.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import {
  Button,
  Card,
  FactList,
  FilterPill,
  Figures,
  HeroCard,
  HeroProgress,
  IconButton,
  IconTile,
  InlineNotice,
  KeyValue,
  ListGroup,
  ListItem,
  PageContainer,
  PageGrid,
  RadioCard,
  Readout,
  ScanSlot,
  SearchField,
  SectionHeader,
  StatTile,
  SwitchTrack,
  Tag,
  TAG_ICONS,
  TextField,
  keepTogether,
  useFieldValidation,
} from '../components'
import { fieldBoxClass } from '../components/styles'
import { formatYmdDisplay } from '../dates'
import { Plus } from '../icons'
import { setupI18n } from './setup'


beforeAll(async () => {
  await setupI18n()
})

afterEach(() => {
  cleanup()
})

const NBSP = '\u00A0'
const classOf = (element: Element | null | undefined): string => element?.getAttribute('class') ?? ''

describe('Button', () => {
  it('primary is the one blue gradient pill with a soft blue shadow; press darkens it', () => {
    render(<Button>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveClass('bg-action-bg', 'bg-(image:--gradient-accent)', 'text-action-fg', 'shadow-(--shadow-accent)', 'rounded-button')
    expect(button).toHaveClass('active:bg-(image:--gradient-accent-pressed)')
    // C2, C13: at least px-5, wider at the sides than top and bottom; 48 dp high.
    expect(button).toHaveClass('px-5', 'py-2', 'min-h-12')
  })

  it('secondary is a white pill, tonal a pale blue one, on-hero a white pill for blue surfaces', () => {
    render(
      <>
        <Button variant="secondary">Export</Button>
        <Button variant="tonal" leadingIcon={Plus}>
          Add document
        </Button>
        <Button variant="on-hero">Edit contract</Button>
      </>,
    )
    expect(screen.getByRole('button', { name: 'Export' })).toHaveClass('bg-surface-raised', 'border-outline', 'text-text', 'active:bg-state-pressed')
    expect(screen.getByRole('button', { name: 'Add document' })).toHaveClass('bg-accent-muted', 'text-accent-text', 'active:bg-accent-muted-pressed')
    expect(screen.getByRole('button', { name: 'Edit contract' })).toHaveClass('bg-surface', 'text-accent-text')
    for (const name of ['Export', 'Add document', 'Edit contract']) expect(classOf(screen.getByRole('button', { name }))).not.toMatch(/gradient/)
  })

  it('ghost, danger-ghost and disabled buttons are flat', () => {
    render(
      <>
        <Button variant="ghost">View working</Button>
        <Button variant="danger-ghost">Delete record</Button>
        <Button disabled>Save</Button>
      </>,
    )
    for (const name of ['View working', 'Delete record', 'Save']) {
      expect(classOf(screen.getByRole('button', { name }))).not.toMatch(/shadow-\(--shadow-(soft-raised|accent)/)
    }
  })

  it('a flush ghost button lines its label up with the text around it', () => {
    render(
      <Button variant="ghost" flush>
        View working
      </Button>,
    )
    expect(screen.getByRole('button', { name: 'View working' })).toHaveClass('px-5', '-ml-5')
  })

  it('icon buttons are round: standard flat, outlined the white header circle, filled blue, tonal pale', () => {
    render(
      <>
        <IconButton icon={Plus} label="Standard" />
        <IconButton icon={Plus} label="Filled" variant="filled" />
        <IconButton icon={Plus} label="Tonal" variant="tonal" />
        <IconButton icon={Plus} label="Header" variant="outlined" />
      </>,
    )
    expect(classOf(screen.getByRole('button', { name: 'Standard' }))).not.toMatch(/shadow/)
    expect(screen.getByRole('button', { name: 'Filled' })).toHaveClass('bg-(image:--gradient-accent)', 'shadow-(--shadow-accent)')
    expect(screen.getByRole('button', { name: 'Tonal' })).toHaveClass('bg-accent-muted', 'text-accent-text')
    expect(screen.getByRole('button', { name: 'Header' })).toHaveClass('bg-surface-raised', 'shadow-(--shadow-soft-raised-1)')
    for (const button of screen.getAllByRole('button')) expect(button).toHaveClass('rounded-full', 'size-12')
  })
})

describe('Card and ListGroup', () => {
  it('a card is white and floats a little; variant="flat" (or elevation 0) is content on the ground: no fill, no shadow', () => {
    render(
      <>
        <Card data-testid="raised">A</Card>
        <Card data-testid="flat" variant="flat">
          B
        </Card>
        <Card data-testid="legacy" elevation={0}>
          C
        </Card>
      </>,
    )
    expect(screen.getByTestId('raised')).toHaveClass('bg-surface', 'rounded-card', 'shadow-(--shadow-soft-raised-1)')
    expect(screen.getByTestId('raised')).toHaveAttribute('data-surface', 'raised')
    for (const id of ['flat', 'legacy']) {
      const card = screen.getByTestId(id)
      expect(card).toHaveAttribute('data-surface', 'flat')
      expect(card).toHaveClass('bg-transparent', 'border', 'border-border')
      expect(classOf(card)).not.toMatch(/shadow/)
    }
  })

  it('an interactive card deepens its shadow on DeX hover and tints on press', () => {
    render(<Card interactive>Open</Card>)
    const card = screen.getByRole('button', { name: /Open/ })
    expect(card).toHaveClass('hover:shadow-(--shadow-soft-raised-2)', 'active:bg-state-pressed')
    expect(card).toHaveAttribute('data-interactive')
  })

  it('a list is one white container with hairline dividers; rows carry no shadow', () => {
    render(
      <ListGroup label="Documents">
        <ListItem title="Passport" chevron onSelect={() => undefined} />
        <ListItem title="Seaman's book" chevron onSelect={() => undefined} />
      </ListGroup>,
    )
    const list = screen.getByRole('list', { name: 'Documents' })
    expect(list).toHaveClass('rounded-card', 'bg-surface', 'shadow-(--shadow-soft-raised-1)')
    const row = screen.getByRole('button', { name: 'Passport' })
    expect(classOf(row)).not.toMatch(/shadow/)
    expect(row).toHaveClass('active:bg-state-pressed')
    // On the pressed fill the chevron takes text-muted (text-faint misses 4.5:1 there).
    expect(classOf(row.querySelector('.lucide-chevron-right'))).toMatch(/group-active\/row:text-text-muted/)
    expect(list.querySelectorAll('li[aria-hidden]')).toHaveLength(1)
  })
})

describe('fields and switches', () => {
  it('fields are pale and flat with a 1 dp edge; focus and error draw 2 dp without moving', () => {
    const rest = fieldBoxClass({})
    expect(rest).toMatch(/(^| )border( |$)/)
    expect(rest).toContain('border-edge')
    expect(rest).toContain('bg-surface-inset')
    expect(rest).toContain('rounded-field')
    expect(rest).toContain('focus-within:shadow-[inset_0_0_0_1px_var(--color-accent)]')
    expect(fieldBoxClass({ error: true })).toContain('shadow-[inset_0_0_0_1px_var(--color-status-overdue-border)]')
    // Disabled is flat.
    expect(fieldBoxClass({ disabled: true })).not.toMatch(/shadow-\(--shadow-soft/)
    render(<SearchField label="Search documents" value="" onChange={() => undefined} />)
    const box = screen.getByRole('searchbox').parentElement
    expect(classOf(box)).toContain('bg-surface')
    expect(classOf(box)).toContain('border-edge')
  })

  it('the switch: pale with an edge when off; a solid blue track with a white knob and a Check when on', () => {
    const { container, rerender } = render(<SwitchTrack checked={false} />)
    const track = container.firstElementChild as HTMLElement
    expect(track).toHaveClass('bg-surface-inset', 'border-edge')
    expect(track.firstElementChild).toHaveClass('bg-edge', 'translate-x-0')
    rerender(<SwitchTrack checked />)
    expect(track).toHaveClass('bg-accent', 'border-accent')
    expect(track.firstElementChild).toHaveClass('bg-surface', 'text-accent', 'translate-x-5')
    expect(screen.getByTestId('toggle-on-glyph')).toBeInTheDocument()
  })

  it('an empty scan slot is a pale well with the dashed frame; a thumbnail sits in a reserved 4:3 box', () => {
    const { rerender } = render(<ScanSlot slot="front" state="empty" onAdd={() => undefined} />)
    const empty = screen.getByRole('button', { name: /Add front scan/ })
    expect(empty).toHaveClass('bg-surface-inset', 'border-dashed')
    rerender(<ScanSlot slot="front" state="filled" thumbnailSrc="data:image/png;base64,AA==" onAdd={() => undefined} />)
    const img = screen.getByRole('img')
    expect(img.parentElement).toHaveClass('aspect-[4/3]', 'h-40')
    expect(img).toHaveClass('object-contain')
  })
})

describe('pills and choices', () => {
  it('a filter pill is white; chosen it turns pale blue with an accent edge and a Check', () => {
    const { rerender } = render(<FilterPill label="Expired" selected={false} />)
    const pill = () => screen.getByRole('button', { name: 'Expired' }).firstElementChild as HTMLElement
    expect(screen.getByRole('button', { name: 'Expired' })).toHaveAttribute('data-press', 'sink')
    expect(pill()).toHaveClass('bg-surface-raised', 'border-outline')
    rerender(<FilterPill label="Expired" selected />)
    expect(pill()).toHaveClass('bg-accent-muted', 'border-accent', 'text-accent-text')
    expect(pill().querySelector('.lucide-check')).not.toBeNull()
  })

  it('a radio card is white with an outline; chosen it turns pale blue with an accent edge', () => {
    const { rerender } = render(<RadioCard title="Weekly" checked={false} />)
    expect(screen.getByRole('radio')).toHaveClass('bg-surface-raised', 'border-outline')
    rerender(<RadioCard title="Weekly" checked />)
    expect(screen.getByRole('radio')).toHaveClass('bg-accent-muted', 'border-accent')
  })

  it('tags are flat: a hairline, no fill, no shadow', () => {
    render(<Tag icon={TAG_ICONS.current} label="Current" />)
    const tag = screen.getByText('Current').parentElement
    expect(tag).toHaveClass('border-outline', 'bg-transparent')
    expect(classOf(tag)).not.toMatch(/shadow/)
  })
})

describe('the blue card and its parts', () => {
  it('HeroCard turns the text tokens white inside; its drawing is decorative', () => {
    render(
      <HeroCard data-testid="hero">
        <p>MV Example</p>
      </HeroCard>,
    )
    const hero = screen.getByTestId('hero')
    expect(hero.className).toMatch(/surface-hero/)
    for (const svg of hero.querySelectorAll('svg')) expect(svg.closest('[aria-hidden]')).not.toBeNull()
  })

  it('HeroProgress is a progressbar with a name, a value and words', () => {
    render(<HeroProgress label="Contract progress" value={46} max={181} valueText="Day 46 of 181" />)
    const bar = screen.getByRole('progressbar', { name: 'Contract progress' })
    expect(bar).toHaveAttribute('aria-valuenow', '46')
    expect(bar).toHaveAttribute('aria-valuemax', '181')
    expect(bar).toHaveAttribute('aria-valuetext', 'Day 46 of 181')
  })

  it('StatTile is a named button with a figure; due soon carries dark ink on amber', () => {
    render(
      <>
        <StatTile icon={Plus} tone="due" label="Due soon" value={2} onSelect={() => undefined} data-testid="due" />
        <StatTile icon={Plus} tone="overdue" label="Overdue" value={0} onSelect={() => undefined} data-testid="overdue" />
      </>,
    )
    expect(screen.getByRole('button', { name: /Due soon/ })).toHaveTextContent('2')
    expect(screen.getByTestId('due').className).toMatch(/text-on-amber/)
    expect(screen.getByTestId('overdue').className).toMatch(/text-on-hero/)
  })

  it('IconTile is decorative', () => {
    const { container } = render(<IconTile icon={Plus} tone="azure" />)
    expect(container.firstElementChild).toHaveAttribute('aria-hidden')
  })
})

describe('layout and text (finish review #1, #4, #5)', () => {
  it('PageContainer "wide" is the full-width page grid; PageGrid is the same grid on its own', () => {
    render(
      <>
        <PageContainer variant="wide" columns={3} data-testid="wide" />
        <PageGrid data-testid="grid" />
      </>,
    )
    const wide = screen.getByTestId('wide')
    expect(wide).toHaveAttribute('data-page-container', 'wide')
    expect(wide).toHaveClass('grid', 'grid-cols-1', 'expanded:grid-cols-2', 'min-[1400px]:grid-cols-3', 'items-start')
    expect(wide).not.toHaveClass('max-w-4xl')
    expect(screen.getByTestId('grid')).toHaveClass('grid', 'expanded:grid-cols-2')
    expect(screen.getByTestId('grid')).not.toHaveClass('min-[1400px]:grid-cols-3')
  })

  it('SectionHeader: the description runs full width under the title row on phones (not beside the action)', () => {
    render(<SectionHeader title="Documents" description="Keep the originals on board." action={<Button variant="tonal">Add</Button>} />)
    const description = screen.getByText('Keep the originals on board.')
    expect(description).toHaveClass('col-span-2', 'row-start-2', 'medium:col-span-1')
    expect(screen.getByRole('button', { name: 'Add' }).parentElement).toHaveClass('col-start-2', 'row-start-1', 'medium:row-span-2')
  })

  it('InlineNotice actions start on the text line and never centre-wrap', () => {
    render(<InlineNotice action={<Button variant="ghost">Open the next-contract check</Button>}>Two documents expire before you join.</InlineNotice>)
    const actions = screen.getByRole('button', { name: 'Open the next-contract check' }).parentElement
    expect(actions).toHaveAttribute('data-notice-actions')
    expect(actions).toHaveClass('justify-start', '[&_button]:justify-start', '[&_button]:text-left')
  })

  it('dates and number-unit pairs never break inside', () => {
    expect(formatYmdDisplay('2027-04-29')).toBe(`29${NBSP}Apr${NBSP}2027`)
    expect(keepTogether('Expired 12 d ago')).toBe(`Expired 12${NBSP}d ago`)
    expect(keepTogether('Expires 29 Apr 2027')).toBe(`Expires 29${NBSP}Apr${NBSP}2027`)
    expect(keepTogether('17 of 25')).toBe('17 of 25')
    const { container } = render(<Figures text="Overdue 12 d" />)
    expect(container.textContent).toBe(`Overdue 12${NBSP}d`)
  })

  it('KeyValue rows align label and value on the baseline (C10)', () => {
    render(<KeyValue layout="inline" rows={[{ label: 'IMO', value: '9876543', numeric: true }]} />)
    expect(screen.getByText('IMO').parentElement).toHaveClass('items-baseline')
  })
})

describe('FactList (craft rule D2: no " · " joiners)', () => {
  it('lays facts out apart, skips empty ones, and keeps each fact unbroken', () => {
    render(<FactList facts={['Bulk carrier', { label: 'GRT', value: '32,000', numeric: true }, null, false, '', { value: '9,000 kW', numeric: true }]} />)
    const list = screen.getByRole('list')
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(list.textContent).not.toContain('·')
    expect(within(items[1]!).getByText('32,000')).toHaveClass('numerals')
    expect(items[2]!.textContent).toBe(`9,000${NBSP}kW`)
  })

  it('renders nothing for no facts', () => {
    const { container } = render(<FactList facts={[null, undefined]} />)
    expect(container.firstChild).toBeNull()
  })
})

describe('Readout', () => {
  it('value and unit on one baseline, the label under the ledger (no eyebrow), and an optional instrument well', () => {
    const { rerender } = render(<Readout value="42" unit="d" label="Contract days left" meta="Signed on 01 Dec 2026" />)
    const group = screen.getByRole('group', { name: 'Contract days left' })
    expect(group.querySelector('[data-instrument-well]')).toBeNull()
    const value = screen.getByText('42')
    expect(value.closest('.items-baseline')).not.toBeNull()
    // The label follows the value in reading order: no label above the figure.
    const label = screen.getByText('Contract days left')
    expect(value.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    rerender(<Readout value="42" unit="d" label="Contract days left" instrumentWell />)
    const well = screen.getByRole('group').querySelector('[data-instrument-well]')
    expect(well).toHaveClass('bg-surface-inset', 'rounded-inner', 'px-4')
    rerender(<Readout value="42" unit="d" label="Contract days left" instrumentWell="hero" />)
    expect(screen.getByRole('group').querySelector('[data-instrument-well]')).toHaveClass('surface-hero')
  })
})

describe('validate on blur (craft rule B7)', () => {
  const required = (value: string) => (value.trim() ? null : 'Enter the vessel name.')

  it('TextField with `validate`: silent while typing, speaks on blur, clears as soon as it is fixed', () => {
    render(<TextField label="Vessel name" validate={required} />)
    const input = screen.getByLabelText('Vessel name')
    fireEvent.change(input, { target: { value: '' } })
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.blur(input)
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the vessel name.')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    fireEvent.change(input, { target: { value: 'M' } })
    expect(screen.queryByRole('alert')).toBeNull()
    // Fixed once: a new problem waits for the next blur again.
    fireEvent.change(input, { target: { value: '' } })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('an explicit `error` wins; validateOn="change" speaks while typing', () => {
    const { rerender } = render(<TextField label="Name" validate={required} error="Server says no." />)
    expect(screen.getByRole('alert')).toHaveTextContent('Server says no.')
    rerender(<TextField label="Name" validate={required} validateOn="change" value="" onChange={() => undefined} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the vessel name.')
  })

  it('useFieldValidation: reveal() on submit reports validity and shows the message', () => {
    let api: ReturnType<typeof useFieldValidation<string>> | null = null
    function Probe({ value }: { value: string }) {
      api = useFieldValidation(value, required)
      return <p data-testid="error">{api.error ?? ''}</p>
    }
    render(<Probe value="" />)
    expect(screen.getByTestId('error')).toHaveTextContent('')
    let valid = true
    act(() => {
      valid = api!.reveal()
    })
    expect(valid).toBe(false)
    expect(screen.getByTestId('error')).toHaveTextContent('Enter the vessel name.')
  })
})

describe('CSS rules the kit relies on', () => {
  const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8')

  it('focusables clear a sticky header and footer (scroll margin, craft rule B6)', () => {
    const tokens = read('tokens.css')
    expect(tokens).toMatch(/scroll-margin-top: var\(--scroll-clear-top\)/)
    expect(tokens).toMatch(/scroll-margin-bottom: var\(--scroll-clear-bottom\)/)
  })

  it('press: box-shadow never transitions; keys sink to 0.97 and the FAB lifts to 1.02 on tablets only', () => {
    const motion = read('motion.css')
    const transitions = [...motion.matchAll(/transition-property:([^;]+);/g)].map((match) => match[1]!)
    expect(transitions.length).toBeGreaterThan(0)
    for (const list of transitions) expect(list).not.toMatch(/box-shadow/)
    expect(motion).toMatch(/html\[data-motion="rich"\] \[data-press="sink"\]:active:not\(:disabled\)/)
    expect(motion).toMatch(/\[data-press="lift"\]:active:not\(:disabled\) \{\s*transform: scale\(1\.02\)/)
  })
})
