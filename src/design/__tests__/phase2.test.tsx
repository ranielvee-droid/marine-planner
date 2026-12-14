/**
 * Phase 2 kit: DateField, SearchField, MaskedValue, ImageViewer, ScanSlot, FilterChipGroup, Tag and the
 * certificate status map. Pins the contracts the feature builders rely on.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import {
  CERTIFICATE_STATUS_KIND,
  DateField,
  FilterChipGroup,
  ImageViewer,
  MASK_REVEAL_MS,
  MaskedValue,
  ScanSlot,
  SearchField,
  StatusChip,
  Tag,
  ToastViewport,
  useOverlayStore,
  useToastStore,
  WORKFLOW_TAG_ICONS,
  type DateFieldProps,
  type ViewerPage,
} from '../components'
import { RotateCw } from '../icons'
import { useThemeStore } from '../theme'
import { setupI18n } from './setup'

beforeAll(async () => {
  await setupI18n()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  useToastStore.getState().clear()
  useThemeStore.getState().setTheme('dark')
  document.body.style.overflow = ''
})

// ---------------------------------------------------------------------------------------------
// DateField
// ---------------------------------------------------------------------------------------------

function renderDate(props: Partial<DateFieldProps> = {}) {
  const onChange = vi.fn()
  const result = render(<DateField label="Expiry date" value="2027-06-13" today="2026-12-13" onChange={onChange} {...props} />)
  return { onChange, ...result }
}

async function openPicker(name: RegExp | string = /Expiry date/): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole('button', { name }))
  return screen.findByRole('dialog')
}

function preview(dialog: HTMLElement): string {
  // Dates are set with no-break spaces (they never break inside); compare with plain spaces.
  return (within(dialog).getByTestId('date-preview').textContent ?? '').replace(/\u00A0/g, ' ')
}

describe('DateField', () => {
  it('is a read-only field: the value shows as DD Mon YYYY in the numeral face, and it opens a dialog', () => {
    renderDate()
    const field = screen.getByRole('button', { name: 'Expiry date 13\u00A0Jun\u00A02027' })
    expect(field).toHaveAttribute('aria-haspopup', 'dialog')
    expect(field).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText('13 Jun 2027')).toHaveClass('numerals')
    // No typed input and no native date input on the field itself.
    expect(document.querySelector('input')).toBeNull()
  })

  it('shows the placeholder when empty', () => {
    renderDate({ value: null })
    expect(screen.getByRole('button', { name: 'Expiry date Choose a date' })).toBeInTheDocument()
  })

  it('wires hint and error through aria-describedby; error sets aria-invalid and role=alert', () => {
    const { rerender, onChange } = renderDate({ hint: 'As printed on the document.' })
    const field = screen.getByRole('button', { name: /Expiry date/ })
    expect(document.getElementById(field.getAttribute('aria-describedby') ?? '')).toHaveTextContent('As printed on the document.')
    rerender(<DateField label="Expiry date" value="2027-06-13" onChange={onChange} error="Choose a later date." />)
    expect(field).toHaveAttribute('aria-invalid', 'true')
    const error = document.getElementById(field.getAttribute('aria-describedby') ?? '')
    expect(error).toHaveAttribute('role', 'alert')
    expect(error).toHaveTextContent('Choose a later date.')
  })

  it('never offers a one-tap clear on the field (Phase 1 finding A-F2)', () => {
    renderDate({ clearable: true })
    expect(screen.queryByRole('button', { name: /clear/i })).toBeNull()
  })

  it('opens a modal sheet, focuses the day column, and Escape closes it and returns focus', async () => {
    renderDate()
    const field = screen.getByRole('button', { name: /Expiry date/ })
    field.focus()
    const dialog = await openPicker()
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(field).toHaveAttribute('aria-expanded', 'true')
    await waitFor(() => expect(document.activeElement).toBe(within(dialog).getByRole('spinbutton', { name: 'Day' })))
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(field))
  })

  it('day, month and year are spinbuttons driven by arrows, PageUp/PageDown and Home/End; Set date commits once', async () => {
    const { onChange } = renderDate()
    const dialog = await openPicker()
    const day = within(dialog).getByRole('spinbutton', { name: 'Day' })
    const month = within(dialog).getByRole('spinbutton', { name: 'Month' })
    const year = within(dialog).getByRole('spinbutton', { name: 'Year' })
    expect(month).toHaveAttribute('aria-valuetext', 'June')
    fireEvent.keyDown(day, { key: 'ArrowUp' })
    expect(preview(dialog)).toBe('14 Jun 2027')
    fireEvent.keyDown(month, { key: 'PageUp' })
    expect(preview(dialog)).toBe('14 Sep 2027')
    fireEvent.keyDown(year, { key: 'PageDown' })
    expect(preview(dialog)).toBe('14 Sep 2017')
    fireEvent.keyDown(day, { key: 'End' })
    expect(preview(dialog)).toBe('30 Sep 2017')
    fireEvent.keyDown(day, { key: 'Home' })
    expect(preview(dialog)).toBe('01 Sep 2017')
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Set date' }))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('2017-09-01', { noExpiry: false })
  })

  it('clamps the day when the month gets shorter', async () => {
    renderDate({ value: '2027-01-31' })
    const dialog = await openPicker()
    fireEvent.keyDown(within(dialog).getByRole('spinbutton', { name: 'Month' }), { key: 'ArrowUp' })
    expect(preview(dialog)).toBe('28 Feb 2027')
  })

  it('touch: chevrons step and dragging the value up moves to later values', async () => {
    renderDate()
    const dialog = await openPicker()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Later day' }))
    expect(preview(dialog)).toBe('14 Jun 2027')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Earlier year' }))
    expect(preview(dialog)).toBe('14 Jun 2026')
    const day = within(dialog).getByRole('spinbutton', { name: 'Day' })
    fireEvent.pointerDown(day, { pointerId: 1, clientY: 200 })
    fireEvent.pointerMove(day, { pointerId: 1, clientY: 130 })
    fireEvent.pointerUp(day, { pointerId: 1, clientY: 130 })
    expect(preview(dialog)).toBe('16 Jun 2026')
    fireEvent.wheel(day, { deltaY: 100 })
    expect(preview(dialog)).toBe('15 Jun 2026')
  })

  it('respects min and max: columns stop at the limits and expose them', async () => {
    renderDate({ value: '2027-06-13', min: '2027-06-10', max: '2027-06-15' })
    const dialog = await openPicker()
    const day = within(dialog).getByRole('spinbutton', { name: 'Day' })
    expect(day).toHaveAttribute('aria-valuemin', '10')
    expect(day).toHaveAttribute('aria-valuemax', '15')
    for (let i = 0; i < 5; i += 1) fireEvent.keyDown(day, { key: 'ArrowUp' })
    expect(preview(dialog)).toBe('15 Jun 2027')
    expect(within(dialog).getByRole('button', { name: 'Later day' })).toBeDisabled()
    fireEvent.keyDown(within(dialog).getByRole('spinbutton', { name: 'Year' }), { key: 'PageDown' })
    expect(preview(dialog)).toBe('15 Jun 2027')
  })

  it('Cancel closes without saving', async () => {
    const { onChange } = renderDate()
    const dialog = await openPicker()
    fireEvent.keyDown(within(dialog).getByRole('spinbutton', { name: 'Day' }), { key: 'ArrowUp' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(onChange).not.toHaveBeenCalled()
  })

  it('quick chips: Today, Yesterday and caller offsets set the draft; chips outside the range are left out', async () => {
    const { onChange } = renderDate({
      value: null,
      max: '2032-01-01',
      quick: ['today', 'yesterday', { label: '+5 years', offset: { years: 5 }, from: '2026-06-13' }, { label: '+10 years', offset: { years: 10 } }],
    })
    const dialog = await openPicker()
    const group = within(dialog).getByRole('group', { name: 'Quick picks' })
    expect(within(group).queryByRole('button', { name: '+10 years' })).toBeNull()
    fireEvent.click(within(group).getByRole('button', { name: 'Yesterday' }))
    expect(preview(dialog)).toBe('12 Dec 2026')
    expect(within(group).getByRole('button', { name: 'Yesterday' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(group).getByRole('button', { name: '+5 years' }))
    expect(preview(dialog)).toBe('13 Jun 2031')
    fireEvent.click(within(group).getByRole('button', { name: 'Today' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Set date' }))
    expect(onChange).toHaveBeenCalledWith('2026-12-13', { noExpiry: false })
  })

  it('No expiry mode: the switch hides the columns and commits null with the flag', async () => {
    const { onChange, rerender } = renderDate({ allowNoExpiry: true })
    const dialog = await openPicker()
    fireEvent.click(within(dialog).getByRole('switch', { name: /No expiry/ }))
    expect(within(dialog).queryByRole('spinbutton')).toBeNull()
    expect(preview(dialog)).toBe('No expiry')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Set date' }))
    expect(onChange).toHaveBeenCalledWith(null, { noExpiry: true })
    rerender(<DateField label="Expiry date" value={null} noExpiry allowNoExpiry onChange={onChange} />)
    const field = screen.getByRole('button', { name: 'Expiry date No expiry' })
    expect(within(field).getByText('No expiry')).not.toHaveClass('numerals')
  })

  it('clear lives inside the sheet, named with the field, and only when allowed', async () => {
    const { onChange, unmount } = renderDate({ clearable: true })
    let dialog = await openPicker()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear expiry date' }))
    expect(onChange).toHaveBeenCalledWith(null, { noExpiry: false })
    unmount()
    renderDate()
    dialog = await openPicker()
    expect(within(dialog).queryByRole('button', { name: /clear/i })).toBeNull()
  })

  it('typed entry for DeX keyboards: lenient parsing updates the draft and Enter commits', async () => {
    const { onChange } = renderDate()
    const dialog = await openPicker()
    const input = within(dialog).getByRole('textbox', { name: 'Or type a date' })
    fireEvent.change(input, { target: { value: '01/02/2028' } })
    expect(preview(dialog)).toBe('01 Feb 2028')
    fireEvent.change(input, { target: { value: '13 Jun 2029' } })
    expect(preview(dialog)).toBe('13 Jun 2029')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith('2029-06-13', { noExpiry: false })
  })

  it('typed entry that cannot be read, or is out of range, shows an error and saves nothing', async () => {
    const { onChange } = renderDate({ max: '2030-01-01' })
    const dialog = await openPicker()
    const input = within(dialog).getByRole('textbox', { name: 'Or type a date' })
    fireEvent.change(input, { target: { value: '31/02/2027' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Set date' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/Can't read that date/)
    expect(input).toHaveAttribute('aria-invalid', 'true')
    fireEvent.change(input, { target: { value: '2031-01-01' } })
    fireEvent.blur(input)
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Choose 01 Jan 2030 or earlier.')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not open when disabled', () => {
    renderDate({ disabled: true })
    const field = screen.getByRole('button', { name: /Expiry date/ })
    expect(field).toBeDisabled()
    fireEvent.click(field)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('registers in the overlay stack so Android Back closes the sheet first', async () => {
    renderDate()
    await openPicker()
    expect(useOverlayStore.getState().stack.length).toBe(1)
  })
})

// ---------------------------------------------------------------------------------------------
// SearchField
// ---------------------------------------------------------------------------------------------

describe('SearchField', () => {
  function Harness({ onChange, count, initial = '' }: { onChange: (q: string) => void; count?: number; initial?: string }) {
    const [query, setQuery] = useState(initial)
    return (
      <SearchField
        label="Search certificates"
        value={query}
        onChange={(q) => {
          setQuery(q)
          onChange(q)
        }}
        resultCount={count}
      />
    )
  }

  it('is a labelled searchbox in a search landmark', () => {
    render(<Harness onChange={() => undefined} />)
    expect(screen.getByRole('search')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Search certificates' })).toHaveAttribute('enterkeyhint', 'search')
  })

  it('debounces onChange', () => {
    vi.useFakeTimers()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    const box = screen.getByRole('searchbox')
    fireEvent.change(box, { target: { value: 'b' } })
    fireEvent.change(box, { target: { value: 'bt' } })
    act(() => vi.advanceTimersByTime(200))
    expect(onChange).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(60))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('bt')
  })

  it('has a 48 dp "Clear search" button only while there is text; clearing is immediate and refocuses the box', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} initial="stcw" />)
    const clear = screen.getByRole('button', { name: 'Clear search' })
    expect(clear).toHaveClass('size-12')
    fireEvent.click(clear)
    expect(onChange).toHaveBeenCalledWith('')
    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(document.activeElement).toBe(screen.getByRole('searchbox'))
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull()
  })

  it('Escape clears a non-empty box', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} initial="bt" />)
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' })
    expect(onChange).toHaveBeenCalledWith('')
  })

  it('announces the settled result count politely, only while there is a query', () => {
    vi.useFakeTimers()
    const { rerender } = render(<SearchField label="Search" value="bt" onChange={() => undefined} resultCount={3} />)
    const live = screen.getByTestId('search-announcer')
    expect(live).toHaveAttribute('aria-live', 'polite')
    act(() => vi.advanceTimersByTime(500))
    expect(live).toHaveTextContent('3 results')
    rerender(<SearchField label="Search" value="bt" onChange={() => undefined} resultCount={1} />)
    act(() => vi.advanceTimersByTime(500))
    expect(live).toHaveTextContent('1 result')
    rerender(<SearchField label="Search" value="btx" onChange={() => undefined} resultCount={0} />)
    act(() => vi.advanceTimersByTime(500))
    expect(live).toHaveTextContent('No results')
    rerender(<SearchField label="Search" value="" onChange={() => undefined} resultCount={24} />)
    act(() => vi.advanceTimersByTime(500))
    expect(live).toHaveTextContent('')
  })

  it('follows a value set from outside', () => {
    const { rerender } = render(<SearchField label="Search" value="bt" onChange={() => undefined} />)
    rerender(<SearchField label="Search" value="" onChange={() => undefined} />)
    expect(screen.getByRole('searchbox')).toHaveValue('')
  })

  it('"/" focuses the box when the shortcut is on, but not while typing elsewhere', () => {
    render(
      <>
        <input aria-label="Other" />
        <SearchField label="Search" value="" onChange={() => undefined} slashShortcut />
      </>,
    )
    const other = screen.getByRole('textbox', { name: 'Other' })
    other.focus()
    fireEvent.keyDown(other, { key: '/' })
    expect(document.activeElement).toBe(other)
    other.blur()
    fireEvent.keyDown(window, { key: '/' })
    expect(document.activeElement).toBe(screen.getByRole('searchbox'))
  })
})

// ---------------------------------------------------------------------------------------------
// MaskedValue
// ---------------------------------------------------------------------------------------------

describe('MaskedValue', () => {
  it('masks to the last 4 and tells screen readers it is masked', () => {
    render(<MaskedValue label="Account number" value="0000 1234 5678 6789" />)
    expect(screen.getByTestId('masked-text')).toHaveTextContent('•••• 6789')
    expect(screen.getByTestId('masked-text')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('Account number, masked, ends in 6789')).toHaveClass('visually-hidden')
    expect(screen.queryByText(/1234/)).toBeNull()
  })

  it('reveals with a 48 dp Eye button and hides again with EyeOff', () => {
    render(<MaskedValue label="Account number" value="0000 1234 5678 6789" />)
    const show = screen.getByRole('button', { name: 'Show account number' })
    expect(show).toHaveClass('size-12')
    fireEvent.click(show)
    expect(screen.getByTestId('masked-text')).toHaveTextContent('0000 1234 5678 6789')
    fireEvent.click(screen.getByRole('button', { name: 'Hide account number' }))
    expect(screen.getByTestId('masked-text')).toHaveTextContent('•••• 6789')
  })

  it('re-masks after 30 s', () => {
    vi.useFakeTimers()
    const onRevealChange = vi.fn()
    render(<MaskedValue label="Account number" value="0000 1234 5678 6789" onRevealChange={onRevealChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Show account number' }))
    act(() => vi.advanceTimersByTime(MASK_REVEAL_MS - 1))
    expect(screen.getByTestId('masked-text')).toHaveTextContent('0000 1234 5678 6789')
    act(() => vi.advanceTimersByTime(1))
    expect(screen.getByTestId('masked-text')).toHaveTextContent('•••• 6789')
    expect(onRevealChange).toHaveBeenLastCalledWith(false)
  })

  it('re-masks when the app goes to the background', () => {
    render(<MaskedValue label="Account number" value="0000 1234 5678 6789" />)
    fireEvent.click(screen.getByRole('button', { name: 'Show account number' }))
    const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByTestId('masked-text')).toHaveTextContent('•••• 6789')
    spy.mockRestore()
  })

  it('copy is optional and confirms with a toast', async () => {
    const onCopyValue = vi.fn()
    const { rerender } = render(<MaskedValue label="Crew ID" value="SMP-4471" />)
    expect(screen.queryByRole('button', { name: /Copy/ })).toBeNull()
    rerender(
      <>
        <MaskedValue label="Crew ID" value="SMP-4471" copyable onCopyValue={onCopyValue} />
        <ToastViewport />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Copy crew ID' }))
    await waitFor(() => expect(onCopyValue).toHaveBeenCalledWith('SMP-4471'))
    await waitFor(() => expect(useToastStore.getState().toasts[0]?.message).toBe('Crew ID copied'))
  })

  it('short values show only dots; empty values say Not set', () => {
    const { rerender } = render(<MaskedValue label="Card PIN" value="000" />)
    expect(screen.getByTestId('masked-text')).toHaveTextContent(/^••••$/)
    expect(screen.getByText('Card PIN, masked')).toBeInTheDocument()
    rerender(<MaskedValue label="Card PIN" value="" />)
    expect(screen.getByText('Not set')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

// ---------------------------------------------------------------------------------------------
// ImageViewer
// ---------------------------------------------------------------------------------------------

const PAGES: ViewerPage[] = [
  { id: 'front', label: 'Front', src: 'front.png', alt: 'Passport, front', kind: 'image' },
  { id: 'back', label: 'Back', src: 'back.png', alt: 'Passport, back', kind: 'image' },
]

function zoomOf(): number {
  return Number(screen.getByTestId('viewer-transform').getAttribute('data-scale'))
}

describe('ImageViewer', () => {
  it('is a full-screen modal dialog with a close button; Escape closes it and focus returns', async () => {
    const onClose = vi.fn()
    function Host() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>Open passport</button>
          <ImageViewer
            open={open}
            onClose={() => {
              onClose()
              setOpen(false)
            }}
            title="Passport"
            pages={PAGES}
          />
        </>
      )
    }
    render(<Host />)
    const opener = screen.getByRole('button', { name: 'Open passport' })
    opener.focus()
    fireEvent.click(opener)
    const dialog = await screen.findByRole('dialog', { name: 'Passport' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    await waitFor(() => expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Close viewer' })))
    expect(within(dialog).getByRole('img', { name: 'Passport, front' })).toBeInTheDocument()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(document.activeElement).toBe(opener))
  })

  it('arrow keys, PageDown and the buttons move between pages; the view resets', () => {
    const onIndexChange = vi.fn()
    render(<ImageViewer open onClose={() => undefined} title="Passport" pages={PAGES} onIndexChange={onIndexChange} />)
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('button', { name: 'Previous page' })).toBeDisabled()
    fireEvent.keyDown(dialog, { key: 'ArrowRight' })
    expect(within(dialog).getByRole('img', { name: 'Passport, back' })).toBeInTheDocument()
    expect(onIndexChange).toHaveBeenLastCalledWith(1)
    expect(within(dialog).getAllByText('2 of 2').length).toBeGreaterThan(0)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Previous page' }))
    expect(within(dialog).getByRole('img', { name: 'Passport, front' })).toBeInTheDocument()
    fireEvent.keyDown(dialog, { key: 'PageDown' })
    expect(onIndexChange).toHaveBeenLastCalledWith(1)
  })

  it('zoom buttons and keys work for keyboards in DeX, within 100-400 %', () => {
    render(<ImageViewer open onClose={() => undefined} title="Passport" pages={PAGES} />)
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('button', { name: 'Zoom out' })).toBeDisabled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Zoom in' }))
    expect(zoomOf()).toBe(1.5)
    expect(screen.getByTestId('viewer-zoom')).toHaveTextContent('150 %')
    fireEvent.keyDown(dialog, { key: '+' })
    fireEvent.keyDown(dialog, { key: '+' })
    fireEvent.keyDown(dialog, { key: '+' })
    expect(zoomOf()).toBe(4)
    expect(within(dialog).getByRole('button', { name: 'Zoom in' })).toBeDisabled()
    // Zoomed: arrows pan instead of changing page.
    fireEvent.keyDown(dialog, { key: 'ArrowRight' })
    expect(within(dialog).getByRole('img', { name: 'Passport, front' })).toBeInTheDocument()
    fireEvent.keyDown(dialog, { key: '0' })
    expect(zoomOf()).toBe(1)
    fireEvent.keyDown(dialog, { key: '+' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Fit to screen' }))
    expect(zoomOf()).toBe(1)
  })

  it('double-tap zooms in and double-tap again fits', () => {
    render(<ImageViewer open onClose={() => undefined} title="Passport" pages={PAGES} />)
    const stage = screen.getByTestId('viewer-stage')
    const tap = (): void => {
      fireEvent.pointerDown(stage, { pointerId: 1, clientX: 100, clientY: 100, pointerType: 'touch' })
      fireEvent.pointerUp(stage, { pointerId: 1, clientX: 100, clientY: 100, pointerType: 'touch' })
    }
    tap()
    tap()
    expect(zoomOf()).toBe(2.5)
    tap()
    tap()
    expect(zoomOf()).toBe(1)
  })

  it('pinch with two pointers zooms by the change in distance', () => {
    render(<ImageViewer open onClose={() => undefined} title="Passport" pages={PAGES} />)
    const stage = screen.getByTestId('viewer-stage')
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 100, clientY: 100, pointerType: 'touch' })
    fireEvent.pointerDown(stage, { pointerId: 2, clientX: 200, clientY: 100, pointerType: 'touch' })
    fireEvent.pointerMove(stage, { pointerId: 2, clientX: 300, clientY: 100, pointerType: 'touch' })
    expect(zoomOf()).toBe(2)
    fireEvent.pointerUp(stage, { pointerId: 2, clientX: 300, clientY: 100, pointerType: 'touch' })
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 100, clientY: 100, pointerType: 'touch' })
    expect(zoomOf()).toBe(2)
  })

  it('a horizontal swipe at fit changes page', () => {
    render(<ImageViewer open onClose={() => undefined} title="Passport" pages={PAGES} />)
    const stage = screen.getByTestId('viewer-stage')
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 300, clientY: 100, pointerType: 'touch' })
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 150, clientY: 110, pointerType: 'touch' })
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 150, clientY: 110, pointerType: 'touch' })
    expect(screen.getByRole('img', { name: 'Passport, back' })).toBeInTheDocument()
  })

  it('Night: the image always renders through the red-only filter; no true-colour switch, a "Switch to Dark" action instead', () => {
    useThemeStore.getState().setTheme('night')
    render(<ImageViewer open onClose={() => undefined} title="Passport" pages={PAGES} />)
    const wrapper = screen.getByRole('img', { name: 'Passport, front' }).parentElement as HTMLElement
    expect(wrapper).toHaveClass('night-media')
    expect(screen.queryByRole('button', { name: 'Show true colours' })).toBeNull()
    expect(screen.getByTestId('viewer-night-note')).toHaveTextContent('Switch to Dark theme to see true colours.')
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Dark' }))
    expect(useThemeStore.getState().resolved).toBe('dark')
    expect(screen.getByRole('img', { name: 'Passport, front' }).parentElement).not.toHaveClass('night-media')
    expect(screen.queryByTestId('viewer-night-note')).toBeNull()
  })

  it('Day and Dark: true colours, no filter and no switch', () => {
    useThemeStore.getState().setTheme('day')
    render(<ImageViewer open onClose={() => undefined} title="Passport" pages={PAGES} />)
    expect(screen.getByRole('img', { name: 'Passport, front' }).parentElement).not.toHaveClass('night-media')
    expect(screen.queryByRole('button', { name: 'Switch to Dark' })).toBeNull()
  })

  it('a PDF without a page image shows a file card with the caller action and no zoom', () => {
    render(
      <ImageViewer
        open
        onClose={() => undefined}
        title="Medical certificate"
        pages={[{ id: 'pdf', label: 'PDF', alt: 'Medical certificate', kind: 'pdf', fileName: 'medical.pdf', meta: '2 pages' }]}
        pdfAction={<button>Open with another app</button>}
      />,
    )
    expect(screen.getByText('medical.pdf')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open with another app' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Zoom in' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull()
  })

  it('a scan that fails to load says so', () => {
    render(<ImageViewer open onClose={() => undefined} title="Passport" pages={PAGES} />)
    fireEvent.error(screen.getByRole('img', { name: 'Passport, front' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/Can't show this scan/)
  })
})

// ---------------------------------------------------------------------------------------------
// ScanSlot
// ---------------------------------------------------------------------------------------------

describe('ScanSlot', () => {
  it('empty: one named target that asks the caller to capture', () => {
    const onAdd = vi.fn()
    render(<ScanSlot slot="front" state="empty" onAdd={onAdd} />)
    fireEvent.click(screen.getByRole('button', { name: 'Add front scan' }))
    expect(onAdd).toHaveBeenCalledTimes(1)
  })

  it('filled: thumbnail, View, and a More menu whose Remove asks for confirmation', async () => {
    const onView = vi.fn()
    const onReplace = vi.fn()
    const onRemove = vi.fn()
    render(<ScanSlot slot="back" state="filled" thumbnailSrc="back.png" thumbnailAlt="Passport, back" onAdd={() => undefined} onView={onView} onReplace={onReplace} onRemove={onRemove} />)
    expect(screen.getByRole('img', { name: 'Passport, back' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'View back scan' }))
    expect(onView).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'More actions for the back scan' }))
    let sheet = await screen.findByRole('dialog', { name: 'Back scan' })
    fireEvent.click(within(sheet).getByRole('button', { name: /Replace scan/ }))
    expect(onReplace).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'More actions for the back scan' }))
    sheet = await screen.findByRole('dialog', { name: 'Back scan' })
    fireEvent.click(within(sheet).getByRole('button', { name: /Remove scan/ }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Remove the back scan?' })
    expect(onRemove).not.toHaveBeenCalled()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    expect(onRemove).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'More actions for the back scan' }))
    sheet = await screen.findByRole('dialog', { name: 'Back scan' })
    fireEvent.click(within(sheet).getByRole('button', { name: /Remove scan/ }))
    const again = await screen.findByRole('alertdialog')
    fireEvent.click(within(again).getByRole('button', { name: 'Remove scan' }))
    expect(onRemove).toHaveBeenCalledTimes(1)
  })

  it('busy: a progress bar with a mono percentage; indeterminate when unknown', () => {
    const { rerender } = render(<ScanSlot slot="front" state="busy" progress={0.68} onAdd={() => undefined} />)
    const bar = screen.getByRole('progressbar', { name: 'Adding the front scan' })
    expect(bar).toHaveAttribute('aria-valuenow', '68')
    // Mono rule: only the figure is mono; the unit stays in the UI face.
    expect(screen.getByText('68')).toHaveClass('numerals')
    expect(screen.getByTestId('progress-value')).toHaveTextContent('68 %')
    rerender(<ScanSlot slot="front" state="busy" onAdd={() => undefined} />)
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow')
  })

  it('error: names the problem and offers Try again', () => {
    const onRetry = vi.fn()
    render(<ScanSlot slot="pdf" state="error" error="The file is too large." onAdd={() => undefined} onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('The file is too large.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('Night: the thumbnail stays behind "Show image", then renders red-only', () => {
    useThemeStore.getState().setTheme('night')
    render(<ScanSlot slot="front" state="filled" thumbnailSrc="front.png" thumbnailAlt="Passport, front" onAdd={() => undefined} />)
    expect(screen.queryByRole('img', { name: 'Passport, front' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Show image/ }))
    expect(screen.getByRole('img', { name: 'Passport, front' }).parentElement).toHaveClass('night-media')
  })

  it('a PDF without a thumbnail shows its file name', () => {
    render(<ScanSlot slot="pdf" state="filled" fileName="medical.pdf" meta="340 KB" onAdd={() => undefined} />)
    expect(screen.getByText('medical.pdf')).toBeInTheDocument()
    expect(screen.getByText('340 KB')).toHaveClass('numerals')
  })
})

// ---------------------------------------------------------------------------------------------
// FilterChipGroup, Tag, certificate status
// ---------------------------------------------------------------------------------------------

describe('FilterChipGroup', () => {
  const options = [
    { value: 'expired', label: 'Expired', count: 2 },
    { value: 'valid', label: 'Valid', count: 14 },
  ] as const

  it('multiple: toggle buttons with counts in mono, part of the name', () => {
    const onChange = vi.fn()
    render(<FilterChipGroup multiple label="Filter by status" options={options} value={['expired']} onChange={onChange} />)
    const group = screen.getByRole('group', { name: 'Filter by status' })
    const expired = within(group).getByRole('button', { name: 'Expired 2' })
    expect(expired).toHaveAttribute('aria-pressed', 'true')
    expect(within(expired).getByTestId('pill-count')).toHaveClass('numerals')
    fireEvent.click(within(group).getByRole('button', { name: 'Valid 14' }))
    expect(onChange).toHaveBeenCalledWith(['expired', 'valid'])
  })

  it('single: a radiogroup', () => {
    const onChange = vi.fn()
    render(<FilterChipGroup label="Type" options={options} value="expired" onChange={onChange} />)
    const group = screen.getByRole('radiogroup', { name: 'Type' })
    fireEvent.keyDown(group, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalledWith('valid')
  })

  it('scrolls on one line in scroll layout and wraps in wrap layout', () => {
    const { rerender } = render(<FilterChipGroup label="Type" options={options} value="expired" onChange={() => undefined} layout="scroll" />)
    expect(screen.getByRole('radiogroup')).toHaveAttribute('data-layout', 'scroll')
    expect(screen.getByRole('radiogroup')).toHaveClass('overflow-x-auto', 'flex-nowrap')
    rerender(<FilterChipGroup label="Type" options={options} value="expired" onChange={() => undefined} layout="wrap" />)
    expect(screen.getByRole('radiogroup')).toHaveClass('flex-wrap')
  })
})

describe('Tag and certificate status', () => {
  it('maps certificate health onto the placard vocabulary', () => {
    expect(CERTIFICATE_STATUS_KIND).toEqual({ expired: 'overdue', expiringSoon: 'due', valid: 'ok', noExpiry: 'ok' })
    expect(WORKFLOW_TAG_ICONS.inRenewal).toBe(RotateCw)
  })

  it('a workflow tag is icon + word, outlined and neutral, and is not a status placard', () => {
    render(
      <>
        <Tag icon={WORKFLOW_TAG_ICONS.submittedToAgency} label="Submitted to agency" />
        <StatusChip kind="ok" label="Valid" />
      </>,
    )
    const tag = screen.getByText('Submitted to agency').parentElement as HTMLElement
    expect(tag).not.toHaveAttribute('data-status')
    // Tag spec (soft surface): flat, a 1 dp border-strong hairline (never dashed, Night: border), no fill,
    // no shadow, muted word, 16 px icon.
    expect(tag).toHaveClass('border', 'border-border-strong', 'bg-transparent', 'night:border-border', 'text-text-muted')
    expect(tag.className).not.toMatch(/shadow/)
    expect(tag).not.toHaveClass('border-dashed')
    expect(tag.querySelector('svg')).toHaveAttribute('width', '16')
    expect(tag.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    const chip = screen.getByText('Valid').parentElement as HTMLElement
    expect(chip).toHaveAttribute('data-status', 'ok')
    expect(chip).not.toHaveClass('border-dashed')
  })
})
