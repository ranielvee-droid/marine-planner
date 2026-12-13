import type { OnboardingDraft } from './model'

export interface StepProps {
  draft: OnboardingDraft
  /** Functional update of the draft (autosaved by the flow). */
  update: (fn: (draft: OnboardingDraft) => OnboardingDraft) => void
  /** Translated error for a field, when it should be shown (after blur or a Next attempt). */
  errorFor: (field: string) => string | undefined
  /** Marks a field as visited, so its error shows from now on. */
  touch: (field: string) => void
  /** id of the step's h2, used as the form's accessible name. */
  headingId: string
}

/** Marks text inputs for Enter-moves-to-next-field (see OnboardingFlow). */
export const FIELD_ATTR = { 'data-onboarding-field': '' } as const
