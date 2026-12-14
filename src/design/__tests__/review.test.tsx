/**
 * Adversarial tests from the ui-kit review: each one pins a defect that was found and fixed
 * (or a contract that was only implied before).
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import enDev from '@/i18n/locales/en/dev.json'
import filDev from '@/i18n/locales/fil/dev.json'

import { routes } from '@/features/dev/routes'
import { KitGallery } from '@/features/dev/KitGallery'

import { Button, Dialog, Segmented, SelectField, Sheet, StatusChip, ToastViewport, Toggle, useOverlayStore, useToastStore, TOAST_DURATION_MS } from '../components'
import { focusableIn } from '../components/focus'
import { useThemeStore } from '../theme'
import { setupI18n } from './setup'

beforeAll(async () => {
  await setupI18n()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  useToastStore.getState().clear()
  document.body.style.overflow = ''
})

function flatKeys(tree: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    value && typeof value === 'object' ? flatKeys(value as Record<string, unknown>, `${prefix}${key}.`) : [`${prefix}${key}`],
  )
}

describe('Button (review)', () => {
  it('a destructive button is not a large bright slab in Night (Night rule 7): it renders as the action frame', () => {
    render(<Button variant="danger">Delete ship</Button>)
    const button = screen.getByRole('button', { name: 'Delete ship' })
    expect(button).toHaveClass('night:bg-action-bg', 'night:text-action-fg', 'night:border-action-border', 'night:border-2')
    // Day and Dark: a solid red key with its bezel drawn as a border, never a ring (a ring is a third
    // shadow layer on a soft element: soft-surface.md §4a).
    expect(button).toHaveClass('bg-status-overdue-solid', 'border', 'border-status-overdue-border', 'shadow-(--shadow-soft-raised-1)', 'active:shadow-(--shadow-soft-pressed-solid)')
    expect(button.className).not.toMatch(/(^| )ring-/)
  })

  it('loading with a leading icon swaps the icon for the spinner and keeps padding and label', () => {
    function Icon() {
      return <svg data-testid="lead" />
    }
    render(
      <Button loading leadingIcon={Icon as never}>
        Write backup
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Write backup' })
    expect(within(button).queryByTestId('lead')).toBeNull()
    expect(button.querySelector('.spin-busy')).not.toBeNull()
    expect(button).toHaveClass('px-5')
  })
})

describe('StatusChip (review)', () => {
  it('never truncates its word: min height, wrapping label, no ellipsis', () => {
    render(<StatusChip kind="overdue" label="Overdue 1234 d" />)
    const chip = screen.getByText('Overdue 1234 d').parentElement!
    expect(chip.className).not.toMatch(/\btruncate\b|whitespace-nowrap|(^|\s)h-8(\s|$)/)
    expect(chip).toHaveClass('min-h-8')
    expect(screen.getByText('Overdue 1234 d').className).not.toMatch(/truncate/)
  })
})

describe('Segmented (review)', () => {
  const options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Bravo' },
  ] as const

  it('keeps one tab stop even when the value matches no option', () => {
    render(<Segmented options={options} value={'zulu' as 'a'} onChange={() => undefined} label="Pick" />)
    const radios = screen.getAllByRole('radio')
    expect(radios.map((radio) => radio.tabIndex)).toEqual([0, -1])
  })

  it('ignores arrow keys while disabled', () => {
    const onChange = vi.fn()
    render(<Segmented options={options} value="a" onChange={onChange} label="Pick" disabled />)
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowRight' })
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('Toggle (review)', () => {
  it('shows a glyph in the thumb when on, so on/off is not told by brightness alone in Night', () => {
    const { rerender } = render(<Toggle checked={false} onChange={() => undefined} label="App lock" />)
    expect(screen.queryByTestId('toggle-on-glyph')).toBeNull()
    rerender(<Toggle checked onChange={() => undefined} label="App lock" />)
    expect(screen.getByTestId('toggle-on-glyph')).toBeInTheDocument()
  })
})

describe('focus trap (review)', () => {
  it('focusableIn skips roving items (tabindex=-1)', () => {
    const root = document.createElement('div')
    root.innerHTML = '<button>a</button><button tabindex="-1">b</button><input /><button disabled>c</button>'
    expect(focusableIn(root).map((el) => el.tagName + (el.textContent ?? ''))).toEqual(['BUTTONa', 'INPUT'])
  })

  it('SelectField: focus lands on the chosen option; one tab stop; Tab from a roving option stays inside the sheet', async () => {
    const options = [
      { value: 'c', label: 'Container ship' },
      { value: 'b', label: 'Bulk carrier' },
      { value: 't', label: 'Tanker' },
    ]
    render(<SelectField label="Ship type" options={options} value="b" onChange={() => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: /Ship type/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Ship type' })
    const bulk = within(sheet).getByRole('radio', { name: 'Bulk carrier' })
    await waitFor(() => expect(bulk).toHaveFocus())
    expect(within(sheet).getAllByRole('radio').map((radio) => radio.tabIndex)).toEqual([-1, 0, -1])
    // Arrow keys move focus onto a tabindex=-1 radio; Tab from there must not escape the sheet.
    fireEvent.keyDown(bulk, { key: 'ArrowDown' })
    const tanker = within(sheet).getByRole('radio', { name: 'Tanker' })
    expect(tanker).toHaveFocus()
    fireEvent.keyDown(tanker, { key: 'Tab' })
    expect(sheet.contains(document.activeElement)).toBe(true)
    expect(within(sheet).getByRole('button', { name: 'Close' })).toHaveFocus()
  })

  it('makes the page behind a modal inert and restores it on close (only what it changed)', async () => {
    const outside = document.createElement('div')
    outside.id = 'already-inert'
    outside.setAttribute('inert', '')
    document.body.appendChild(outside)
    function Harness() {
      const [open, setOpen] = useState(true)
      return (
        <Dialog open={open} onClose={() => setOpen(false)} title="Lock now?">
          <p>Body</p>
        </Dialog>
      )
    }
    const { container } = render(<Harness />)
    const dialog = await screen.findByRole('dialog')
    const appRoot = container
    expect(appRoot).toHaveAttribute('inert')
    expect(dialog.closest('[inert]')).toBeNull()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(appRoot).not.toHaveAttribute('inert')
    expect(outside).toHaveAttribute('inert')
    outside.remove()
  })

  it('a sheet opened from a dialog: Tab and Escape act on the inner sheet only', async () => {
    function Harness() {
      const [outer, setOuter] = useState(true)
      const [inner, setInner] = useState(false)
      return (
        <Dialog open={outer} onClose={() => setOuter(false)} title="Edit ship" actions={<button type="button" onClick={() => setInner(true)}>Pick type</button>}>
          <Sheet open={inner} onClose={() => setInner(false)} title="Ship type" actions={<button type="button">Tanker</button>} />
        </Dialog>
      )
    }
    render(<Harness />)
    const outer = await screen.findByRole('dialog', { name: 'Edit ship' })
    fireEvent.click(within(outer).getByRole('button', { name: 'Pick type' }))
    const inner = await screen.findByRole('dialog', { name: 'Ship type' })
    const tanker = within(inner).getByRole('button', { name: 'Tanker' })
    tanker.focus()
    fireEvent.keyDown(tanker, { key: 'Tab' })
    expect(inner.contains(document.activeElement)).toBe(true)
    expect(useOverlayStore.getState().stack).toHaveLength(2)
    fireEvent.keyDown(inner, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ship type' })).not.toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: 'Edit ship' })).toBeInTheDocument()
    expect(useOverlayStore.getState().stack).toHaveLength(1)
  })

  it('StrictMode double effects leave one overlay entry, and closing restores scroll and the stack', async () => {
    function Harness() {
      const [open, setOpen] = useState(true)
      return <Dialog open={open} onClose={() => setOpen(false)} title="Discard?" />
    }
    render(
      <StrictMode>
        <Harness />
      </StrictMode>,
    )
    await screen.findByRole('dialog')
    expect(useOverlayStore.getState().stack).toHaveLength(1)
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(useOverlayStore.getState().stack).toHaveLength(0)
    expect(document.body.style.overflow).toBe('')
  })
})

describe('Toast (review)', () => {
  it('two mounted viewports never show the same toast twice; the second takes over when the first unmounts', () => {
    function Two({ first }: { first: boolean }) {
      return (
        <>
          {first ? (
            <div data-testid="a">
              <ToastViewport />
            </div>
          ) : null}
          <div data-testid="b">
            <ToastViewport />
          </div>
        </>
      )
    }
    const { rerender } = render(<Two first />)
    act(() => {
      useToastStore.getState().show({ message: 'Saved', kind: 'success', duration: null })
    })
    expect(screen.getAllByText('Saved')).toHaveLength(1)
    expect(within(screen.getByTestId('a')).getByText('Saved')).toBeInTheDocument()
    rerender(<Two first={false} />)
    expect(within(screen.getByTestId('b')).getByText('Saved')).toBeInTheDocument()
  })

  it('errors go to an assertive region and are not nested inside the polite one', () => {
    render(<ToastViewport />)
    act(() => {
      useToastStore.getState().show({ message: 'Backup failed', kind: 'error' })
    })
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Backup failed')
    expect(screen.getByRole('status')).not.toHaveTextContent('Backup failed')
    expect(within(alert).queryByRole('alert')).toBeNull()
  })

  it('pauses auto-dismiss while the snackbar has focus, then gives the full time again', () => {
    vi.useFakeTimers()
    render(<ToastViewport />)
    act(() => {
      // No action: a toast with an action never auto-dismisses (craft rules B9, tested in motionTier.test).
      useToastStore.getState().show({ message: 'Ship saved' })
    })
    const undo = screen.getByRole('button', { name: /close/i })
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS - 100)
    })
    act(() => {
      undo.focus()
    })
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS * 3)
    })
    expect(useToastStore.getState().toasts).toHaveLength(1)
    act(() => {
      undo.blur()
    })
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS)
    })
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })
})

describe('/dev/kit gallery (review)', () => {
  it('the route is lazy (kept out of the main bundle) and resolves to the gallery', async () => {
    const route = routes[0]!
    expect(route.path).toBe('/dev/kit')
    expect(route.element).toBeUndefined()
    const lazy = route.lazy as () => Promise<{ Component: unknown }>
    const loaded = await lazy()
    expect(loaded.Component).toBe(KitGallery)
  })

  it('renders every section with no missing i18n keys and no unnamed controls', () => {
    useThemeStore.getState().setTheme('dark')
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(<KitGallery />)
    expect(errors).not.toHaveBeenCalled()
    errors.mockRestore()
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/\bkit\.[a-zA-Z]+\./)
    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    for (const key of Object.keys(enDev.kit.sections)) {
      expect(headings).toContain(enDev.kit.sections[key as keyof typeof enDev.kit.sections])
    }
    for (const control of [...screen.getAllByRole('button'), ...screen.getAllByRole('radio'), ...screen.getAllByRole('switch')]) {
      const name = control.getAttribute('aria-label') ?? control.textContent ?? ''
      const labelledBy = control.getAttribute('aria-labelledby')
      expect(name.trim().length > 0 || Boolean(labelledBy), control.outerHTML.slice(0, 120)).toBe(true)
    }
    for (const attr of ['aria-label', 'title']) {
      for (const el of document.querySelectorAll(`[${attr}]`)) expect(el.getAttribute(attr)).not.toMatch(/\bkit\./)
    }
  })

  it('the Filipino gallery file only holds keys that exist in English', () => {
    const en = new Set(flatKeys(enDev))
    for (const key of flatKeys(filDev)) expect(en.has(key), key).toBe(true)
  })
})
