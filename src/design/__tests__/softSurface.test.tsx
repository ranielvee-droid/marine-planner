/**
 * Soft surface (docs/design/soft-surface.md) and the craft-rule kit fixes (docs/design/craft-rules.md):
 * raised = pressable, inset = input or track, flat = content; the finish-review kit fixes #1, #3, #4, #5.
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
  IconButton,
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
  SwitchTrack,
  Tag,
  TAG_ICONS,
  TextField,
  ThemeControl,
  keepTogether,
  useFieldValidation,
} from '../components'
import { fieldBoxClass } from '../components/styles'
import { formatYmdDisplay } from '../dates'
import { Plus } from '../icons'
import { useThemeStore } from '../theme'
import { setupI18n } from './setup'


beforeAll(async () => {
  await setupI18n()
})

afterEach(() => {
  cleanup()
})

const NBSP = '\u00A0'
const classOf = (element: Element | null | undefined): string => element?.getAttribute('class') ?? ''

describe('raised keys (Button)', () => {
  it('primary is the solid teal key: a 1 dp action edge, raised-1, pressed-solid on press, 2 dp frame in Night', () => {
    render(<Button>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveClass('bg-action-bg', 'border', 'border-action-border', 'shadow-(--shadow-soft-raised-1)', 'hover:shadow-(--shadow-soft-raised-2)')
    expect(button).toHaveClass('active:bg-action-pressed', 'active:shadow-(--shadow-soft-pressed-solid)', 'night:border-2')
    expect(button).not.toHaveClass('border-2')
    // C2, C13: at least px-5, wider at the sides than top and bottom.
    expect(button).toHaveClass('px-5', 'py-2')
  })

  it('secondary and tonal are raised soft keys with the 1 dp edge; press cuts to the inset well', () => {
    render(
      <>
        <Button variant="secondary">Export</Button>
        <Button variant="tonal" leadingIcon={Plus}>
          Add document
        </Button>
      </>,
    )
    const secondary = screen.getByRole('button', { name: 'Export' })
    expect(secondary).toHaveClass('bg-surface-raised', 'border-edge', 'shadow-(--shadow-soft-raised-1)', 'active:bg-surface-inset', 'active:shadow-(--shadow-soft-pressed)')
    const tonal = screen.getByRole('button', { name: 'Add document' })
    expect(tonal).toHaveClass('bg-accent-muted', 'border-edge', 'shadow-(--shadow-soft-raised-1)', 'active:shadow-(--shadow-soft-pressed)', 'night:border-transparent')
  })

  it('ghost, danger-ghost and disabled buttons are flat (no soft shadow)', () => {
    render(
      <>
        <Button variant="ghost">View working</Button>
        <Button variant="danger-ghost">Delete record</Button>
        <Button disabled>Save</Button>
      </>,
    )
    for (const name of ['View working', 'Delete record', 'Save']) {
      expect(classOf(screen.getByRole('button', { name }))).not.toMatch(/shadow-\(--shadow-soft/)
    }
  })

  it('icon buttons: standard is flat, filled and tonal are raised keys', () => {
    render(
      <>
        <IconButton icon={Plus} label="Standard" />
        <IconButton icon={Plus} label="Filled" variant="filled" />
        <IconButton icon={Plus} label="Tonal" variant="tonal" />
      </>,
    )
    expect(classOf(screen.getByRole('button', { name: 'Standard' }))).not.toMatch(/shadow/)
    expect(screen.getByRole('button', { name: 'Filled' })).toHaveClass('shadow-(--shadow-soft-raised-1)', 'active:shadow-(--shadow-soft-pressed-solid)')
    expect(screen.getByRole('button', { name: 'Tonal' })).toHaveClass('shadow-(--shadow-soft-raised-1)')
  })
})

describe('Card and ListGroup', () => {
  it('a card is raised by default; variant="flat" (or elevation 0) is content on the panel: no fill, no shadow', () => {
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
    expect(screen.getByTestId('raised')).toHaveClass('bg-surface', 'border-border', 'shadow-(--shadow-soft-raised-1)')
    expect(screen.getByTestId('raised')).toHaveAttribute('data-surface', 'raised')
    for (const id of ['flat', 'legacy']) {
      const card = screen.getByTestId(id)
      expect(card).toHaveAttribute('data-surface', 'flat')
      expect(card).toHaveClass('bg-transparent', 'border', 'night:bg-surface')
      expect(classOf(card)).not.toMatch(/shadow/)
    }
  })

  it('an interactive card deepens its shadow on DeX hover and sinks on press', () => {
    render(<Card interactive>Open</Card>)
    const card = screen.getByRole('button', { name: /Open/ })
    expect(card).toHaveClass('hover:shadow-(--shadow-soft-raised-2)', 'active:bg-surface-inset', 'active:shadow-(--shadow-soft-pressed)')
    expect(card).toHaveAttribute('data-interactive')
  })

  it('a list is one raised container with hairline dividers; rows carry no shadow', () => {
    render(
      <ListGroup label="Documents">
        <ListItem title="Passport" chevron onSelect={() => undefined} />
        <ListItem title="Seaman's book" chevron onSelect={() => undefined} />
      </ListGroup>,
    )
    const list = screen.getByRole('list', { name: 'Documents' })
    expect(list).toHaveClass('rounded-card', 'border', 'bg-surface', 'shadow-(--shadow-soft-raised-1)')
    const row = screen.getByRole('button', { name: 'Passport' })
    expect(classOf(row)).not.toMatch(/shadow/)
    expect(row).toHaveClass('active:bg-state-pressed')
    // On the pressed fill the chevron takes text-muted (text-faint misses 4.5:1 there).
    expect(classOf(row.querySelector('.lucide-chevron-right'))).toMatch(/group-active\/row:text-text-muted/)
    expect(list.querySelectorAll('li[aria-hidden]')).toHaveLength(1)
  })
})

describe('inset wells', () => {
  it('fields, search and the date field are inset with a 1 dp edge; focus and error draw 2 dp without moving', () => {
    const rest = fieldBoxClass({})
    expect(rest).toMatch(/(^| )border( |$)/)
    expect(rest).toContain('border-edge')
    expect(rest).toContain('bg-surface-inset')
    expect(rest).toContain('shadow-(--shadow-soft-inset)')
    expect(rest).toContain('focus-within:shadow-[inset_0_0_0_1px_var(--color-accent)]')
    expect(rest).toContain('night:border-2')
    expect(fieldBoxClass({ error: true })).toContain('shadow-[inset_0_0_0_1px_var(--color-status-overdue-border)]')
    // Disabled is flat.
    expect(fieldBoxClass({ disabled: true })).not.toMatch(/shadow-\(--shadow-soft/)
    render(<SearchField label="Search documents" value="" onChange={() => undefined} />)
    const box = screen.getByRole('searchbox').parentElement
    expect(classOf(box)).toContain('bg-surface-inset')
    expect(classOf(box)).toContain('border-edge')
  })

  it('the switch: an inset track and a raised knob; checked is a pale teal track with a solid teal knob', () => {
    const { container, rerender } = render(<SwitchTrack checked={false} />)
    const track = container.firstElementChild as HTMLElement
    expect(track).toHaveClass('bg-surface-inset', 'border-edge', 'shadow-(--shadow-soft-inset)')
    expect(track.firstElementChild).toHaveClass('bg-surface-raised', 'shadow-(--shadow-soft-raised-1)', 'night:bg-border-strong')
    rerender(<SwitchTrack checked />)
    expect(track).toHaveClass('bg-accent-muted', 'border-accent')
    expect(track).not.toHaveClass('bg-accent')
    expect(track.firstElementChild).toHaveClass('bg-accent', 'text-on-accent')
  })

  it('an empty scan slot is an inset well with the dashed frame; a thumbnail sits in a reserved 4:3 box', () => {
    const { rerender } = render(<ScanSlot slot="front" state="empty" onAdd={() => undefined} />)
    const empty = screen.getByRole('button', { name: /Add front scan/ })
    expect(empty).toHaveClass('bg-surface-inset', 'shadow-(--shadow-soft-inset)', 'border-dashed')
    rerender(<ScanSlot slot="front" state="filled" thumbnailSrc="data:image/png;base64,AA==" onAdd={() => undefined} />)
    const img = screen.getByRole('img')
    expect(img.parentElement).toHaveClass('aspect-[4/3]', 'h-40')
    expect(img).toHaveClass('object-contain')
  })
})

describe('pills and choices', () => {
  it('a filter pill is raised at rest and stays pressed in (inset, accent edge, Check) when selected', () => {
    const { rerender } = render(<FilterPill label="Expired" selected={false} />)
    const pill = () => screen.getByRole('button', { name: 'Expired' }).firstElementChild as HTMLElement
    expect(screen.getByRole('button', { name: 'Expired' })).toHaveAttribute('data-press', 'sink')
    expect(pill()).toHaveClass('bg-surface-raised', 'border-edge', 'shadow-(--shadow-soft-raised-1)')
    rerender(<FilterPill label="Expired" selected />)
    expect(pill()).toHaveClass('bg-surface-inset', 'border-accent', 'shadow-(--shadow-soft-pressed)', 'text-accent-text', 'night:bg-accent-muted')
    expect(pill().querySelector('.lucide-check')).not.toBeNull()
  })

  it('a radio card is a raised key; chosen it is pressed in with an accent edge', () => {
    const { rerender } = render(<RadioCard title="Weekly" checked={false} />)
    expect(screen.getByRole('radio')).toHaveClass('bg-surface-raised', 'shadow-(--shadow-soft-raised-1)', 'border-edge')
    rerender(<RadioCard title="Weekly" checked />)
    expect(screen.getByRole('radio')).toHaveClass('bg-surface-inset', 'border-accent', 'shadow-(--shadow-soft-pressed)', 'night:bg-selection')
  })

  it('tags are flat: a hairline, no fill, no shadow', () => {
    render(<Tag icon={TAG_ICONS.current} label="Current" />)
    const tag = screen.getByText('Current').parentElement
    expect(tag).toHaveClass('border-border-strong', 'bg-transparent')
    expect(classOf(tag)).not.toMatch(/shadow/)
  })
})

describe('ThemeControl (polish review #3: one theme control everywhere)', () => {
  it('is the inset track with the chosen theme as the raised key, in the bar and the rail', () => {
    useThemeStore.getState().setTheme('day')
    const { unmount } = render(<ThemeControl />)
    const group = screen.getByRole('radiogroup', { name: 'Theme' })
    expect(group).toHaveAttribute('data-appearance', 'track')
    expect(group).toHaveClass('bg-surface-inset', 'shadow-(--shadow-soft-inset)')
    expect(within(group).getByRole('radio', { checked: true })).toHaveClass('bg-surface-raised', 'shadow-(--shadow-soft-raised-1)')
    unmount()
    render(<ThemeControl placement="rail" />)
    const rail = screen.getByRole('radiogroup', { name: 'Theme' })
    expect(rail).toHaveAttribute('aria-orientation', 'vertical')
    expect(rail).toHaveClass('bg-surface-inset', 'shadow-(--shadow-soft-inset)')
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
    expect(wide).toHaveClass('grid', 'grid-cols-1', 'expanded:grid-cols-2', 'wide:grid-cols-3', 'items-start')
    expect(wide).not.toHaveClass('max-w-4xl')
    expect(screen.getByTestId('grid')).toHaveClass('grid', 'expanded:grid-cols-2')
    expect(screen.getByTestId('grid')).not.toHaveClass('wide:grid-cols-3')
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
    expect(well).toHaveClass('bg-surface-inset', 'shadow-(--shadow-soft-inset)', 'rounded-[10px]', 'px-4', 'py-3', 'night:bg-transparent')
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
