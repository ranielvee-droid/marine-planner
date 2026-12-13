import { useCallback, useEffect, useRef, useState } from 'react'

import { haptics } from '@/data/platform/haptics'
import { reportError } from '@/data/platform/errorReporting'
import { type AttemptGuard, PIN_MAX_LENGTH, PIN_MIN_LENGTH, verifyPin } from '@/data/security'

import { lockGuard } from './guard'

export type PinVerifyPhase = 'idle' | 'checking' | 'short' | 'wrong' | 'cooldown' | 'error'

export interface UsePinVerifyOptions {
  onVerified: () => void
  /** Injectable for tests; production uses pin.ts. */
  verify?: (pin: string) => Promise<boolean>
  /** Injectable for tests; production shares one guard across every PIN prompt. */
  guard?: AttemptGuard
  /** Cool-down refresh interval in ms. */
  tickMs?: number
}

export interface PinVerifyState {
  pin: string
  phase: PinVerifyPhase
  attemptsLeft: number
  /** Whole seconds left in the cool-down (0 when none). */
  remainingSeconds: number
  /** Increments on every wrong PIN, so the dots can replay their shake. */
  shakeKey: number
  append: (digit: string) => void
  backspace: () => void
  submit: () => Promise<void>
}

function secondsOf(ms: number): number {
  return ms > 0 ? Math.ceil(ms / 1000) : 0
}

/**
 * PIN entry state for a verifying prompt: digits (never stored anywhere but React state), the
 * attempt guard, the live cool-down, and the haptic + shake on a wrong PIN.
 */
export function usePinVerify({ onVerified, verify = verifyPin, guard, tickMs = 250 }: UsePinVerifyOptions): PinVerifyState {
  // The guard is fixed for the prompt's lifetime.
  const [g] = useState<AttemptGuard>(() => guard ?? lockGuard())
  const [pin, setPinValue] = useState('')
  const [phase, setPhase] = useState<PinVerifyPhase>(() => (g.canTry() ? 'idle' : 'cooldown'))
  const [attemptsLeft, setAttemptsLeft] = useState(() => g.state().attemptsLeft)
  const [remainingSeconds, setRemainingSeconds] = useState(() => secondsOf(g.remainingMs()))
  const [shakeKey, setShakeKey] = useState(0)
  const busy = useRef(false)
  const pinRef = useRef('')
  const onVerifiedRef = useRef(onVerified)
  const verifyRef = useRef(verify)
  useEffect(() => {
    onVerifiedRef.current = onVerified
    verifyRef.current = verify
  })

  const update = (next: string): void => {
    pinRef.current = next
    setPinValue(next)
  }

  // Live cool-down: re-read the guard until it opens again.
  useEffect(() => {
    if (phase !== 'cooldown') return
    const read = (): void => {
      const ms = g.remainingMs()
      setRemainingSeconds(secondsOf(ms))
      if (ms <= 0) {
        setPhase('idle')
        setAttemptsLeft(g.state().attemptsLeft)
      }
    }
    read()
    const id = setInterval(read, tickMs)
    return () => clearInterval(id)
  }, [phase, tickMs, g])

  const append = useCallback(
    (digit: string): void => {
      if (busy.current || phase === 'cooldown') return
      if (!/^\d$/.test(digit) || pinRef.current.length >= PIN_MAX_LENGTH) return
      update(pinRef.current + digit)
      if (phase === 'short' || phase === 'wrong' || phase === 'error') setPhase('idle')
    },
    [phase],
  )

  const backspace = useCallback((): void => {
    if (busy.current || phase === 'cooldown') return
    update(pinRef.current.slice(0, -1))
  }, [phase])

  const submit = useCallback(async (): Promise<void> => {
    if (busy.current) return
    if (!g.canTry()) {
      setPhase('cooldown')
      return
    }
    const entered = pinRef.current
    if (entered.length < PIN_MIN_LENGTH) {
      setPhase('short')
      void haptics.warning()
      return
    }
    busy.current = true
    setPhase('checking')
    try {
      const ok = await verifyRef.current(entered)
      if (ok) {
        g.reset()
        update('')
        setPhase('idle')
        void haptics.success()
        onVerifiedRef.current()
        return
      }
      const state = g.recordFailure()
      update('')
      setAttemptsLeft(state.attemptsLeft)
      setShakeKey((key) => key + 1)
      void haptics.error()
      if (state.locked) {
        setRemainingSeconds(secondsOf(state.remainingMs))
        setPhase('cooldown')
      } else {
        setPhase('wrong')
      }
    } catch (err) {
      reportError(err, { source: 'lock.verifyPin' })
      setPhase('error')
    } finally {
      busy.current = false
    }
  }, [g])

  return { pin, phase, attemptsLeft, remainingSeconds, shakeKey, append, backspace, submit }
}
