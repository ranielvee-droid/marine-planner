import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Slider } from './Slider'

afterEach(cleanup)

describe('Slider', () => {
  it('is a named range input that says its value in words', () => {
    const onChange = vi.fn()
    render(<Slider label="Her course" min={0} max={350} step={10} value={270} valueText="270°, west" onChange={onChange} />)
    const slider = screen.getByRole('slider', { name: 'Her course' })
    expect(slider).toHaveAttribute('aria-valuetext', '270°, west')
    fireEvent.change(slider, { target: { value: '90' } })
    expect(onChange).toHaveBeenCalledWith(90)
  })

  it('tells once when the finger lifts, and takes marks that fall together', () => {
    const onCommit = vi.fn()
    const errors = vi.spyOn(console, 'error')
    render(<Slider label="Time" min={0} max={10} value={3} valueText="3 min" ticks={[2, 2, 5]} onChange={() => undefined} onCommit={onCommit} />)
    fireEvent.pointerUp(screen.getByRole('slider'))
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(errors).not.toHaveBeenCalled()
  })
})
