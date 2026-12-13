import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import {
  AutosaveIndicator,
  Badge,
  Button,
  Card,
  Checkbox,
  Dialog,
  IconButton,
  ListGroup,
  ListItem,
  PinKeypad,
  ProgressBar,
  Segmented,
  SelectField,
  StatusChip,
  StatusDot,
  TextField,
  ThemeToggleButton,
  ToastViewport,
  Toggle,
  closeTopOverlay,
  useToastStore,
  TOAST_DURATION_MS,
  type StatusKind,
} from '../components'
import { cn } from '../cn'
import { Search } from '../icons'
import { useThemeStore } from '../theme'
import { setupI18n } from './setup'

beforeAll(async () => {
  await setupI18n()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  useToastStore.getState().clear()
})

describe('cn', () => {
  it('joins truthy classes, arrays and object maps', () => {
    expect(cn('a', false, null, undefined, ['b', ['c']], { d: true, e: false })).toBe('a b c d')
  })
})

describe('StatusChip', () => {
  const kinds: StatusKind[] = ['ok', 'due', 'overdue', 'info', 'neutral']
  it.each(kinds)('renders icon + label for %s', (kind) => {
    render(<StatusChip kind={kind} label={`Label ${kind}`} />)
    const chip = screen.getByText(`Label ${kind}`).closest('[data-status]') as HTMLElement
    expect(chip).toHaveAttribute('data-status', kind)
    const icon = within(chip).getByTestId('status-icon')
    expect(icon).toHaveAttribute('aria-hidden', 'true')
    expect(icon.tagName.toLowerCase()).toBe('svg')
  })

  it('uses a different glyph per kind so status never depends on colour', () => {
    const { container } = render(
      <>
        {kinds.map((kind) => (
          <StatusChip key={kind} kind={kind} label={kind} />
        ))}
      </>,
    )
    const classes = Array.from(container.querySelectorAll('svg')).map((svg) => svg.getAttribute('class'))
    expect(new Set(classes).size).toBe(kinds.length)
  })

  it('solid tone uses the solid tokens', () => {
    render(<StatusChip kind="overdue" tone="solid" label="Overdue 3 d" />)
    expect(screen.getByText('Overdue 3 d').parentElement).toHaveClass('bg-status-overdue-solid')
  })
})

describe('StatusDot and Badge', () => {
  it('StatusDot keeps the word for screen readers', () => {
    render(<StatusDot kind="due" label="Due in 5 d" />)
    expect(screen.getByText('Due in 5 d')).toHaveClass('sr-only')
  })

  it('Badge exposes its label and caps the count', () => {
    render(<Badge count={120} label="120 overdue" />)
    const badge = screen.getByRole('img', { name: '120 overdue' })
    expect(badge).toHaveTextContent('99+')
  })
})

describe('IconButton', () => {
  it('renders with its accessible name', () => {
    render(<IconButton icon={Search} label="Search" />)
    expect(screen.getByRole('button', { name: 'Search' })).toBeInTheDocument()
  })

  it('logs an error when the label is missing', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    // @ts-expect-error label is required at type level too
    render(<IconButton icon={Search} />)
    expect(spy).toHaveBeenCalledWith(expect.stringContaining('IconButton'))
  })

  it('reflects the pressed state', () => {
    render(<IconButton icon={Search} label="Filter" pressed />)
    expect(screen.getByRole('button', { name: 'Filter' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('Button', () => {
  it('loading disables, sets aria-busy and keeps the label (and so its width)', () => {
    const onClick = vi.fn()
    const { rerender } = render(<Button onClick={onClick}>Write backup</Button>)
    const button = screen.getByRole('button', { name: 'Write backup' })
    const idle = button.className
    rerender(
      <Button onClick={onClick} loading>
        Write backup
      </Button>,
    )
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).toHaveTextContent('Write backup')
    // The label stays visible (DESIGN.md §7 loading) and the spinner's 28 px comes out of the side padding.
    const label = within(button).getByText('Write backup')
    expect(label.className).not.toMatch(/transparent|sr-only|invisible/)
    expect(idle).toContain('px-5')
    expect(button).toHaveClass('px-1.5')
    expect(button).not.toHaveClass('px-5')
    expect(button.querySelector('.spin-busy')).not.toBeNull()
    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('disabled uses the disabled tokens, never opacity', () => {
    render(<Button disabled>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveClass('bg-disabled-bg', 'text-disabled-fg')
    expect(button.className).not.toMatch(/opacity/)
  })

  it('sizes: md is 48 dp, lg is 56 dp', () => {
    render(
      <>
        <Button size="md">A</Button>
        <Button size="lg">B</Button>
      </>,
    )
    // Minimum heights, so a long label or a 1.3x font scale wraps instead of truncating.
    expect(screen.getByRole('button', { name: 'A' })).toHaveClass('min-h-12')
    expect(screen.getByRole('button', { name: 'B' })).toHaveClass('min-h-14')
    expect(screen.getByRole('button', { name: 'A' }).innerHTML).not.toMatch(/truncate/)
  })
})

describe('Toggle', () => {
  function Harness() {
    const [on, setOn] = useState(false)
    return <Toggle checked={on} onChange={setOn} label="Daily backup" />
  }

  it('toggles with Space and Enter and by click', () => {
    render(<Harness />)
    const toggle = screen.getByRole('switch', { name: 'Daily backup' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    fireEvent.keyDown(toggle, { key: ' ' })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    fireEvent.keyDown(toggle, { key: 'Enter' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
  })

  it('does not toggle when disabled', () => {
    const onChange = vi.fn()
    render(<Toggle checked={false} onChange={onChange} label="Encrypt" disabled />)
    fireEvent.keyDown(screen.getByRole('switch'), { key: ' ' })
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('Segmented', () => {
  function Harness() {
    const [value, setValue] = useState('b')
    return (
      <Segmented
        label="Watch"
        value={value}
        onChange={setValue}
        options={[
          { value: 'a', label: '04-08' },
          { value: 'b', label: '08-12' },
          { value: 'c', label: '12-04' },
        ]}
      />
    )
  }

  it('is a radiogroup with one tab stop', () => {
    render(<Harness />)
    expect(screen.getByRole('radiogroup', { name: 'Watch' })).toBeInTheDocument()
    const radios = screen.getAllByRole('radio')
    expect(radios.map((radio) => radio.tabIndex)).toEqual([-1, 0, -1])
    expect(screen.getByRole('radio', { name: '08-12' })).toHaveAttribute('aria-checked', 'true')
  })

  it('arrow keys move and select, wrapping at the ends', () => {
    render(<Harness />)
    const group = screen.getByRole('radiogroup')
    fireEvent.keyDown(group, { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: '12-04' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: '12-04' })).toHaveFocus()
    fireEvent.keyDown(group, { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: '04-08' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.keyDown(group, { key: 'ArrowLeft' })
    expect(screen.getByRole('radio', { name: '12-04' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.keyDown(group, { key: 'Home' })
    expect(screen.getByRole('radio', { name: '04-08' })).toHaveAttribute('aria-checked', 'true')
  })
})

describe('Dialog', () => {
  function Harness() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Open
        </button>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title="Discard changes?"
          actions={
            <>
              <button type="button">Keep</button>
              <button type="button">Discard</button>
            </>
          }
        />
      </>
    )
  }

  it('moves focus in, traps Tab, closes on Escape and restores focus', async () => {
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Open' })
    opener.focus()
    fireEvent.click(opener)
    const dialog = await screen.findByRole('dialog', { name: 'Discard changes?' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    const close = within(dialog).getByRole('button', { name: 'Close' })
    // Focus lands on the title (read first; no ring drawn around the X), and Tab goes on to the X.
    const heading = within(dialog).getByRole('heading', { name: 'Discard changes?' })
    await waitFor(() => expect(heading).toHaveFocus())
    fireEvent.keyDown(heading, { key: 'Tab' })
    expect(close).toHaveFocus()
    const last = within(dialog).getByRole('button', { name: 'Discard' })
    last.focus()
    fireEvent.keyDown(last, { key: 'Tab' })
    expect(close).toHaveFocus()
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true })
    expect(last).toHaveFocus()
    fireEvent.keyDown(last, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(opener).toHaveFocus()
  })

  it('registers with the overlay stack so Android Back closes it first', async () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByRole('dialog')
    let closed = false
    act(() => {
      closed = closeTopOverlay()
    })
    expect(closed).toBe(true)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(closeTopOverlay()).toBe(false)
  })
})

describe('Toast', () => {
  it('auto-dismisses confirmations after 5 s in a polite live region', () => {
    vi.useFakeTimers()
    render(<ToastViewport />)
    act(() => {
      useToastStore.getState().show({ message: 'Saved', kind: 'success' })
    })
    const region = screen.getByRole('status')
    expect(region).toHaveAttribute('aria-live', 'polite')
    expect(within(region).getByText('Saved')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS - 1)
    })
    expect(useToastStore.getState().toasts).toHaveLength(1)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })

  it('errors never auto-dismiss; the action runs and dismisses', () => {
    vi.useFakeTimers()
    const onAction = vi.fn()
    render(<ToastViewport />)
    act(() => {
      useToastStore.getState().show({ message: 'Backup failed', kind: 'error', action: { label: 'Retry', onAction } })
    })
    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(screen.getByRole('alert')).toHaveTextContent('Backup failed')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onAction).toHaveBeenCalledOnce()
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })

  it('shows one toast at a time, in order', () => {
    render(<ToastViewport />)
    act(() => {
      useToastStore.getState().show({ message: 'First' })
      useToastStore.getState().show({ message: 'Second' })
    })
    expect(screen.getByText('First')).toBeInTheDocument()
    expect(screen.queryByText('Second')).not.toBeInTheDocument()
  })
})

describe('fields', () => {
  it('TextField wires label, error, aria-invalid and aria-describedby', () => {
    render(<TextField label="IMO number" error="An IMO number has 7 digits." defaultValue="123" />)
    const input = screen.getByLabelText('IMO number')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    const error = screen.getByRole('alert')
    expect(error).toHaveTextContent('An IMO number has 7 digits.')
    expect(input.getAttribute('aria-describedby')).toBe(error.id)
  })

  it('SelectField opens a sheet of radio options and closes on choice', async () => {
    function Harness() {
      const [value, setValue] = useState<string | null>(null)
      return (
        <SelectField
          label="Rank"
          placeholder="Choose"
          value={value}
          onChange={setValue}
          options={[
            { value: 'third', label: 'Third Officer' },
            { value: 'second', label: 'Second Officer' },
          ]}
        />
      )
    }
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: /Rank/ })
    expect(trigger).toHaveTextContent('Choose')
    fireEvent.click(trigger)
    const dialog = await screen.findByRole('dialog', { name: 'Rank' })
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Second Officer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveTextContent('Second Officer')
  })

  it('Checkbox toggles from its row label and supports indeterminate', () => {
    const onChange = vi.fn()
    render(<Checkbox label="EPIRB checked" checked={false} indeterminate onChange={onChange} />)
    const box = screen.getByRole('checkbox', { name: 'EPIRB checked' }) as HTMLInputElement
    expect(box.indeterminate).toBe(true)
    fireEvent.click(screen.getByText('EPIRB checked'))
    expect(onChange).toHaveBeenCalledWith(true)
  })
})

describe('other components', () => {
  it('ThemeToggleButton names the next theme and cycles on click', () => {
    useThemeStore.getState().setTheme('day')
    render(<ThemeToggleButton />)
    const button = screen.getByRole('button', { name: 'Switch to Dark theme' })
    fireEvent.click(button)
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(screen.getByRole('button', { name: 'Switch to Night red theme' })).toBeInTheDocument()
  })

  it('AutosaveIndicator shows words for each state and a retry on error', () => {
    const onRetry = vi.fn()
    const { rerender } = render(<AutosaveIndicator status="saving" />)
    expect(screen.getByRole('status')).toHaveTextContent('Saving…')
    rerender(<AutosaveIndicator status="saved" />)
    expect(screen.getByRole('status')).toHaveTextContent('Saved')
    rerender(<AutosaveIndicator status="error" onRetry={onRetry} />)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('PinKeypad reports digits and backspace', () => {
    const onDigit = vi.fn()
    const onBackspace = vi.fn()
    render(<PinKeypad onDigit={onDigit} onBackspace={onBackspace} label="PIN keypad" />)
    fireEvent.click(screen.getByRole('button', { name: '7' }))
    fireEvent.click(screen.getByRole('button', { name: '0' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDigit.mock.calls).toEqual([['7'], ['0']])
    expect(onBackspace).toHaveBeenCalledOnce()
    expect(screen.getAllByRole('button')).toHaveLength(11)
  })

  it('ListItem with onSelect is keyboard operable', () => {
    const onSelect = vi.fn()
    render(
      <ListGroup label="Docs">
        <ListItem title="Passport" onSelect={onSelect} />
      </ListGroup>,
    )
    fireEvent.keyDown(screen.getByRole('button', { name: /Passport/ }), { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it('interactive Card is a button that activates with Enter', () => {
    const onClick = vi.fn()
    render(
      <Card interactive onClick={onClick}>
        MV Example
      </Card>,
    )
    fireEvent.keyDown(screen.getByRole('button', { name: /MV Example/ }), { key: 'Enter' })
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('warns when cards are nested', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <Card>
        <Card>inner</Card>
      </Card>,
    )
    expect(spy).toHaveBeenCalledWith(expect.stringContaining('never nested'))
  })

  it('ProgressBar exposes value and text', () => {
    render(<ProgressBar label="Backup" value={68} valueText="68 %" />)
    const bar = screen.getByRole('progressbar', { name: 'Backup' })
    expect(bar).toHaveAttribute('aria-valuenow', '68')
    expect(bar).toHaveAttribute('aria-valuetext', '68 %')
  })
})
