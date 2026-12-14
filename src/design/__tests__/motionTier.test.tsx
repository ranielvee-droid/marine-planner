/**
 * Tablet-only micro-interactions (DESIGN.md §9 "Motion tiers", docs/design/craft-rules.md A and F):
 * the tier rule (sw600dp, reduced motion), the `data-motion` attribute, and the guarantee that phones
 * (`base`) render exactly what they rendered before while tablets (`rich`) get the motion classes.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import {
  AutosaveIndicator,
  Badge,
  Button,
  Checkbox,
  Dialog,
  FilterPill,
  LoadingReveal,
  MaskedValue,
  Numeral,
  SearchField,
  Segmented,
  SuccessCheck,
  TextSwap,
  ThemeSwitcher,
  ToastViewport,
  useToastStore,
} from '../components'
import { Moon, Sun } from '../icons'
import { useDelayedFlag, useSuccessFlash } from '../motionHooks'
import { getMotionTier, installMotionTier, motionTierFor, MOTION_ATTR, readMotionTier, refreshMotionTier, type MotionTier } from '../motionTier'
import { setupI18n } from './setup'

beforeAll(async () => {
  await setupI18n()
})

/** Pretends to be a device: `screen` size in dp and the reduced-motion preference. */
function emulate(width: number, height: number, reduced = false): void {
  Object.defineProperty(window.screen, 'width', { value: width, configurable: true })
  Object.defineProperty(window.screen, 'height', { value: height, configurable: true })
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: reduced && query.includes('prefers-reduced-motion: reduce'),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  )
  act(() => {
    refreshMotionTier()
  })
}

const PHONE_PORTRAIT = [412, 915] as const
const TABLET = [1232, 1973] as const

function tier(name: 'phone' | 'tablet'): void {
  if (name === 'phone') emulate(...PHONE_PORTRAIT)
  else emulate(...TABLET)
}

afterEach(() => {
  cleanup()
  useToastStore.getState().clear()
  vi.restoreAllMocks()
  // Back to jsdom's 0 x 0 screen: `base`, as every other suite expects.
  Object.defineProperty(window.screen, 'width', { value: 0, configurable: true })
  Object.defineProperty(window.screen, 'height', { value: 0, configurable: true })
  act(() => {
    refreshMotionTier()
  })
  vi.useRealTimers()
})

describe('motion tier rule (sw600dp)', () => {
  const cases: [string, number, number, boolean, MotionTier][] = [
    ['phone portrait 412 x 915', 412, 915, false, 'base'],
    ['phone landscape 915 x 412 (still a phone)', 915, 412, false, 'base'],
    ['tablet portrait 1232 x 1973', 1232, 1973, false, 'rich'],
    ['tablet landscape 1973 x 1232', 1973, 1232, false, 'rich'],
    ['medium tablet 800 x 1280', 800, 1280, false, 'rich'],
    ['599 dp short side', 599, 1000, false, 'base'],
    ['600 dp short side', 1000, 600, false, 'rich'],
    ['tablet with reduced motion', 1232, 1973, true, 'base'],
    ['phone with reduced motion', 412, 915, true, 'base'],
  ]
  it.each(cases)('%s', (_, screenWidth, screenHeight, reducedMotion, expected) => {
    expect(motionTierFor({ screenWidth, screenHeight, reducedMotion })).toBe(expected)
  })

  it('reads the screen (not the viewport) and the reduced-motion query from a window', () => {
    const fake = (width: number, height: number, reduced: boolean) =>
      ({ screen: { width, height }, matchMedia: (q: string) => ({ matches: reduced && q.includes('reduce') }) }) as unknown as Window
    expect(readMotionTier(fake(915, 412, false))).toBe('base')
    expect(readMotionTier(fake(1232, 1973, false))).toBe('rich')
    expect(readMotionTier(fake(1232, 1973, true))).toBe('base')
    expect(readMotionTier(undefined)).toBe('base')
  })

  it('writes data-motion on <html> at install and keeps it current on resize and rotation', () => {
    const root = document.createElement('html')
    const listeners = new Map<string, () => void>()
    const screenState = { width: 412, height: 915 }
    const win = {
      screen: screenState,
      matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
      addEventListener: (type: string, listener: () => void) => listeners.set(type, listener),
      removeEventListener: (type: string) => listeners.delete(type),
    } as unknown as Window
    const uninstall = installMotionTier(win, root)
    try {
      expect(root.getAttribute(MOTION_ATTR)).toBe('base')
      // Rotating a phone keeps it a phone.
      screenState.width = 915
      screenState.height = 412
      act(() => listeners.get('orientationchange')?.())
      expect(root.getAttribute(MOTION_ATTR)).toBe('base')
      // A tablet (e.g. the app moved to a DeX screen) becomes rich.
      screenState.width = 1973
      screenState.height = 1232
      act(() => listeners.get('resize')?.())
      expect(root.getAttribute(MOTION_ATTR)).toBe('rich')
      expect(getMotionTier()).toBe('rich')
    } finally {
      uninstall()
    }
    expect(listeners.size).toBe(0)
  })

  it('reduced motion turns a tablet to base', () => {
    emulate(...TABLET, true)
    expect(getMotionTier()).toBe('base')
    emulate(...TABLET)
    expect(getMotionTier()).toBe('rich')
  })
})

describe('phones keep today’s behaviour (base tier)', () => {
  it('Checkbox: ticking shows the plain Check, no draw', () => {
    tier('phone')
    function Box() {
      const [on, setOn] = useState(false)
      return <Checkbox label="Lifebuoy" checked={on} onChange={setOn} />
    }
    const { container } = render(<Box />)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(container.querySelector('.lucide-check')).not.toBeNull()
    expect(container.querySelector('.motion-check-draw')).toBeNull()
  })

  it('Numeral and Badge: a changed value is plain text, no rolling digits', () => {
    tier('phone')
    const { container, rerender } = render(
      <>
        <Numeral value="041.5" />
        <Badge count={3} label="3 overdue" />
      </>,
    )
    rerender(
      <>
        <Numeral value="042.0" />
        <Badge count={4} label="4 overdue" />
      </>,
    )
    expect(container.querySelector('.motion-digit')).toBeNull()
    expect(container.textContent).toContain('042.0')
    expect(container.textContent).toContain('4')
  })

  it('Button: busy and success labels are ignored; the label and width rule stay as before', () => {
    tier('phone')
    const { rerender } = render(
      <Button busyLabel="Backing up…" successLabel="Backed up">
        Back up now
      </Button>,
    )
    rerender(
      <Button busyLabel="Backing up…" successLabel="Backed up" loading>
        Back up now
      </Button>,
    )
    expect(screen.getByRole('button')).toHaveTextContent(/^Back up now$/)
    rerender(
      <Button busyLabel="Backing up…" successLabel="Backed up" success>
        Back up now
      </Button>,
    )
    expect(screen.getByRole('button')).toHaveTextContent(/^Back up now$/)
    expect(document.querySelector('[data-text-swap]')).toBeNull()
    expect(document.querySelector('.lucide-circle-check')).toBeNull()
  })

  it('FilterPill, Segmented, MaskedValue: no draw, no swap', async () => {
    tier('phone')
    const { container, rerender } = render(
      <>
        <FilterPill label="Expired" selected={false} count={2} />
        <Segmented label="Units" value="a" onChange={() => {}} options={[{ value: 'a', label: 'A', icon: Sun }, { value: 'b', label: 'B', icon: Moon }]} />
      </>,
    )
    rerender(
      <>
        <FilterPill label="Expired" selected count={3} />
        <Segmented label="Units" value="b" onChange={() => {}} options={[{ value: 'a', label: 'A', icon: Sun }, { value: 'b', label: 'B', icon: Moon }]} />
      </>,
    )
    expect(container.querySelector('[class*="motion-"]')).toBeNull()
    cleanup()
    render(<MaskedValue value="12345678" label="Account number" />)
    fireEvent.click(screen.getByRole('button', { name: /show/i }))
    expect(document.querySelector('[class*="motion-"]')).toBeNull()
  })

  it('SearchField clear: no dissolving copy; AutosaveIndicator: no text swap', () => {
    tier('phone')
    render(<SearchField label="Search" value="lifejacket" onChange={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /clear/i }))
    expect(screen.queryByTestId('search-dissolve')).toBeNull()
    cleanup()
    const { rerender, container } = render(<AutosaveIndicator status="saving" />)
    rerender(<AutosaveIndicator status="saved" />)
    expect(container.querySelector('[class*="motion-"]')).toBeNull()
  })

  it('Dialog: no morph origin; toasts: no stack edge', () => {
    tier('phone')
    const opener = document.createElement('button')
    document.body.append(opener)
    opener.focus()
    render(
      <Dialog open onClose={() => {}} title="Delete?">
        body
      </Dialog>,
    )
    expect(screen.getByRole('dialog').style.transformOrigin).toBe('')
    opener.remove()
    cleanup()
    render(<ToastViewport />)
    act(() => {
      useToastStore.getState().show({ message: 'One' })
      useToastStore.getState().show({ message: 'Two' })
    })
    expect(screen.queryByTestId('toast-stack-edge')).toBeNull()
  })

  it('the success flash never turns on', () => {
    tier('phone')
    function Probe() {
      const [n, setN] = useState(0)
      const flash = useSuccessFlash(n)
      return <button onClick={() => setN(n + 1)}>{flash ? 'flash' : 'rest'}</button>
    }
    render(<Probe />)
    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByRole('button')).toHaveTextContent('rest')
  })
})

describe('tablets get the micro-interactions (rich tier)', () => {
  it('Checkbox draws its check only after a change, never on first render', () => {
    tier('tablet')
    function Box({ initial }: { initial: boolean }) {
      const [on, setOn] = useState(initial)
      return <Checkbox label="Lifebuoy" checked={on} onChange={setOn} />
    }
    const first = render(<Box initial />)
    expect(first.container.querySelector('.motion-check-draw')).toBeNull()
    cleanup()
    const { container } = render(<Box initial={false} />)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(container.querySelector('.motion-check-draw')).not.toBeNull()
  })

  it('Checkbox draws when "check all" goes from indeterminate to ticked', () => {
    tier('tablet')
    const { container, rerender } = render(<Checkbox label="All" checked={false} indeterminate onChange={() => {}} />)
    rerender(<Checkbox label="All" checked indeterminate={false} onChange={() => {}} />)
    expect(container.querySelector('.motion-check-draw')).not.toBeNull()
  })

  it('Numeral rolls only the digits that changed; the text stays the new value', () => {
    tier('tablet')
    const { container, rerender } = render(<Numeral value="041.5" unit="°" />)
    expect(container.querySelector('.motion-digit')).toBeNull()
    rerender(<Numeral value="042.5" unit="°" />)
    const digits = container.querySelectorAll('.motion-digit')
    expect(digits).toHaveLength(1)
    const roll = digits[0]?.firstElementChild
    expect(roll).toHaveClass('motion-digit-up')
    expect(roll).toHaveAttribute('data-from', '1')
    expect(container.textContent).toBe('042.5°')
    rerender(<Numeral value="040.5" unit="°" />)
    expect(container.querySelector('.motion-digit > span')).toHaveClass('motion-digit-down')
  })

  it('Button swaps Back up now → Backing up… → Backed up and reserves the widest label', () => {
    tier('tablet')
    const { rerender } = render(
      <Button busyLabel="Backing up…" successLabel="Backed up">
        Back up now
      </Button>,
    )
    rerender(
      <Button busyLabel="Backing up…" successLabel="Backed up" loading>
        Back up now
      </Button>,
    )
    const button = screen.getByRole('button')
    // Reserved labels are generated content: the text is only the current label.
    expect(button).toHaveTextContent(/^Backing up…$/)
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button.querySelectorAll('[data-label]')).toHaveLength(2)
    rerender(
      <Button busyLabel="Backing up…" successLabel="Backed up" success>
        Back up now
      </Button>,
    )
    expect(button).toHaveTextContent(/^Backed up$/)
    expect(button.querySelector('.motion-success-draw')).not.toBeNull()
    expect(button.querySelector('.motion-text-in')).not.toBeNull()
  })

  it('TextSwap does not animate on first render', () => {
    tier('tablet')
    const { container } = render(<TextSwap text="Saving…" reserve={['Saved']} />)
    expect(container.querySelector('.motion-text-in')).toBeNull()
  })

  it('the theme control never animates (frequent UI, instant cut)', () => {
    tier('tablet')
    const { container } = render(<ThemeSwitcher />)
    fireEvent.click(screen.getByRole('radio', { name: /night/i }))
    expect(container.querySelector('[class*="motion-"]')).toBeNull()
  })

  it('SuccessCheck draws in the status-ok token', () => {
    tier('tablet')
    const { container } = render(<SuccessCheck />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveClass('motion-success-draw')
    expect(svg).toHaveClass('text-status-ok-fg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
  })

  it('SearchField clear leaves a dissolving, aria-hidden copy while the box is already empty', () => {
    tier('tablet')
    const onChange = vi.fn()
    render(<SearchField label="Search" value="lifejacket" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /clear/i }))
    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(onChange).toHaveBeenCalledWith('')
    const ghost = screen.getByTestId('search-dissolve')
    expect(ghost).toHaveAttribute('aria-hidden', 'true')
    expect(ghost).toHaveClass('motion-dissolve')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'e' } })
    expect(screen.queryByTestId('search-dissolve')).toBeNull()
  })

  it('a centred dialog grows from its trigger (transform-origin at the opener)', () => {
    tier('tablet')
    const opener = document.createElement('button')
    document.body.append(opener)
    opener.getBoundingClientRect = () => ({ left: 100, top: 50, width: 40, height: 40, right: 140, bottom: 90, x: 100, y: 50, toJSON: () => ({}) })
    opener.focus()
    render(
      <Dialog open onClose={() => {}} title="Delete?">
        body
      </Dialog>,
    )
    expect(screen.getByRole('dialog').style.transformOrigin).toMatch(/px .*px/)
    opener.remove()
  })

  it('queued toasts show a stack edge; a toast with an action never auto-dismisses', () => {
    tier('tablet')
    render(<ToastViewport />)
    act(() => {
      useToastStore.getState().show({ message: 'One' })
      useToastStore.getState().show({ message: 'Two', action: { label: 'Undo', onAction: () => {} }, duration: 3000 })
    })
    expect(screen.getByTestId('toast-stack-edge')).toHaveAttribute('aria-hidden', 'true')
    expect(useToastStore.getState().toasts[1]?.duration).toBeNull()
  })

  it('the success flash lasts a moment, then ends', () => {
    tier('tablet')
    vi.useFakeTimers()
    function Probe() {
      const [n, setN] = useState(0)
      const flash = useSuccessFlash(n, 500)
      return <button onClick={() => setN(n + 1)}>{flash ? 'flash' : 'rest'}</button>
    }
    render(<Probe />)
    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByRole('button')).toHaveTextContent('flash')
    act(() => {
      vi.advanceTimersByTime(600)
    })
    expect(screen.getByRole('button')).toHaveTextContent('rest')
  })
})

describe('Doherty threshold (every tier)', () => {
  it('LoadingReveal shows the skeleton only after 150 ms', () => {
    vi.useFakeTimers()
    const { rerender } = render(
      <LoadingReveal loading skeleton={<p>skeleton</p>}>
        <p>content</p>
      </LoadingReveal>,
    )
    expect(screen.queryByText('skeleton')).toBeNull()
    act(() => {
      vi.advanceTimersByTime(160)
    })
    expect(screen.getByText('skeleton')).toBeInTheDocument()
    rerender(
      <LoadingReveal loading={false} skeleton={<p>skeleton</p>}>
        <p>content</p>
      </LoadingReveal>,
    )
    expect(screen.getByText('content')).toBeInTheDocument()
  })

  it('useDelayedFlag turns on after the delay and off with the work', () => {
    vi.useFakeTimers()
    function Probe({ busy }: { busy: boolean }) {
      return <p>{useDelayedFlag(busy, 1000) ? 'progress' : 'none'}</p>
    }
    const { rerender } = render(<Probe busy />)
    expect(screen.getByText('none')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText('progress')).toBeInTheDocument()
    rerender(<Probe busy={false} />)
    expect(screen.getByText('none')).toBeInTheDocument()
  })
})
