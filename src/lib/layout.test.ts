import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BREAKPOINTS, WINDOW_CLASS_QUERIES, getWindowClass, panelsFor, useWindowClass } from './layout'

describe('getWindowClass', () => {
  it('switches class exactly at the breakpoints', () => {
    expect(getWindowClass(599)).toBe('compact')
    expect(getWindowClass(600)).toBe('medium')
    expect(getWindowClass(839)).toBe('medium')
    expect(getWindowClass(840)).toBe('expanded')
    expect(getWindowClass(1199)).toBe('expanded')
    expect(getWindowClass(1200)).toBe('large')
  })

  it('handles extremes and garbage', () => {
    expect(getWindowClass(0)).toBe('compact')
    expect(getWindowClass(-10)).toBe('compact')
    expect(getWindowClass(Number.NaN)).toBe('compact')
    expect(getWindowClass(Number.POSITIVE_INFINITY)).toBe('large')
  })

  it('exposes the breakpoints used by the media queries', () => {
    expect(BREAKPOINTS).toEqual({ medium: 600, expanded: 840, large: 1200 })
    expect(WINDOW_CLASS_QUERIES.medium).toBe('(min-width: 600px)')
    expect(WINDOW_CLASS_QUERIES.large).toBe('(min-width: 1200px)')
  })
})

describe('panelsFor', () => {
  it('maps classes to panel counts', () => {
    expect(panelsFor('compact')).toBe(1)
    expect(panelsFor('medium')).toBe(2)
    expect(panelsFor('expanded')).toBe(3)
    expect(panelsFor('large')).toBe(3)
  })
})

type Listener = () => void

function installMatchMedia(initialWidth: number) {
  let width = initialWidth
  const registrations: { query: string; listener: Listener }[] = []
  const minWidth = (query: string) => Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0)
  const matchMedia = vi.fn((query: string) => {
    const list = {
      get matches() {
        return width >= minWidth(query)
      },
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: Listener) => {
        registrations.push({ query, listener })
      },
      removeEventListener: (_type: string, listener: Listener) => {
        const index = registrations.findIndex((r) => r.query === query && r.listener === listener)
        if (index >= 0) registrations.splice(index, 1)
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }
    return list as unknown as MediaQueryList
  })
  window.matchMedia = matchMedia
  return {
    registrations,
    resize(next: number) {
      width = next
      for (const { listener } of [...registrations]) listener()
    },
  }
}

describe('useWindowClass', () => {
  const originalMatchMedia = window.matchMedia
  const originalInnerWidth = window.innerWidth

  afterEach(() => {
    window.matchMedia = originalMatchMedia
    Object.defineProperty(window, 'innerWidth', { value: originalInnerWidth, configurable: true, writable: true })
  })

  it('reads the class from matchMedia and follows change events', () => {
    const media = installMatchMedia(400)
    const { result, unmount } = renderHook(() => useWindowClass())
    expect(result.current).toBe('compact')
    expect(media.registrations.map((r) => r.query)).toEqual(['(min-width: 600px)', '(min-width: 840px)', '(min-width: 1200px)'])

    act(() => media.resize(600))
    expect(result.current).toBe('medium')
    act(() => media.resize(840))
    expect(result.current).toBe('expanded')
    act(() => media.resize(1200))
    expect(result.current).toBe('large')
    act(() => media.resize(1199))
    expect(result.current).toBe('expanded')

    unmount()
    expect(media.registrations).toHaveLength(0)
  })

  it('falls back to innerWidth and resize events without matchMedia', () => {
    window.matchMedia = undefined as unknown as typeof window.matchMedia
    Object.defineProperty(window, 'innerWidth', { value: 700, configurable: true, writable: true })
    const { result } = renderHook(() => useWindowClass())
    expect(result.current).toBe('medium')

    act(() => {
      Object.defineProperty(window, 'innerWidth', { value: 1300, configurable: true, writable: true })
      window.dispatchEvent(new Event('resize'))
    })
    expect(result.current).toBe('large')
  })
})

describe('layout (adversarial)', () => {
  it('classifies negative, zero, fractional and infinite widths', () => {
    expect(getWindowClass(-1)).toBe('compact')
    expect(getWindowClass(0)).toBe('compact')
    expect(getWindowClass(599.99)).toBe('compact')
    expect(getWindowClass(1199.5)).toBe('expanded')
    expect(getWindowClass(Number.POSITIVE_INFINITY)).toBe('large')
    expect(getWindowClass(Number.NaN)).toBe('compact')
  })

  it('maps every class to a panel count', () => {
    expect(['compact', 'medium', 'expanded', 'large'].map((c) => panelsFor(c as Parameters<typeof panelsFor>[0]))).toEqual([1, 2, 3, 3])
    expect(BREAKPOINTS).toEqual({ medium: 600, expanded: 840, large: 1200 })
    expect(WINDOW_CLASS_QUERIES.medium).toBe('(min-width: 600px)')
  })
})
