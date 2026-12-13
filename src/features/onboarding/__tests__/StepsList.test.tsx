import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { STEPS } from '../model'
import { StepDots, StepsList } from '../StepsList'

const names = STEPS.map((id) => id)

afterEach(cleanup)

describe('onboarding step marks', () => {
  it('preview opens every step but ticks none that were not completed in this run', () => {
    render(<StepsList current={0} furthest={0} openUpTo={STEPS.length - 1} names={names} onSelect={() => {}} />)
    const list = screen.getByTestId('onboarding-steps-list')
    // Nothing is done on Welcome: every mark shows its number, none a Check.
    expect(list.querySelectorAll('svg')).toHaveLength(0)
    // Every other step still opens directly (buttons), the current one does not.
    expect(list.querySelectorAll('button')).toHaveLength(STEPS.length - 1)
  })

  it('a step is done only once passed: jumping ahead in preview does not tick the skipped steps', () => {
    render(<StepsList current={4} furthest={2} openUpTo={STEPS.length - 1} names={names} onSelect={() => {}} />)
    expect(screen.getByTestId('onboarding-steps-list').querySelectorAll('svg')).toHaveLength(2)
  })

  it('phone dots follow the same rule', () => {
    render(<StepDots current={4} furthest={0} names={names} label="Setup steps" />)
    const dots = screen.getByTestId('onboarding-step-dots').querySelectorAll('li > span[aria-hidden]')
    expect(Array.from(dots).filter((d) => d.className.includes('bg-text-muted'))).toHaveLength(0)
  })
})
