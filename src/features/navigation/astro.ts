/**
 * The navigation core is loaded lazily (`import('@/lib/astro')`), never statically, so the ephemeris
 * code and its data stay out of the entry chunk and the hub. One load is shared by every tool.
 */
import { useEffect, useState } from 'react'

import type * as AstroModule from '@/lib/astro'

export type Astro = typeof AstroModule

let cached: Astro | null = null
let pending: Promise<Astro> | null = null

export function loadAstro(): Promise<Astro> {
  pending ??= import('@/lib/astro').then((module) => {
    cached = module
    return module
  })
  return pending
}

/**
 * The core once it is loaded (null while the chunk loads, usually a frame or two). With
 * `enabled` false nothing is loaded, for screens that need the core only sometimes.
 */
export function useAstro(enabled = true): Astro | null {
  const [astro, setAstro] = useState<Astro | null>(cached)
  useEffect(() => {
    if (astro || !enabled) return
    let alive = true
    void loadAstro().then((module) => {
      if (alive) setAstro(module)
    })
    return () => {
      alive = false
    }
  }, [astro, enabled])
  return astro
}
