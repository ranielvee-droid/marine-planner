import type { ComponentType } from 'react'

import { useAstro, type Astro } from '../astro'
import { ToolSkeleton } from './ToolLayout'

/** A tool that needs the almanac: sized blocks until it is loaded. */
export function WithAstro({ tool: Tool, testId }: { tool: ComponentType<{ astro: Astro }>; testId: string }) {
  const astro = useAstro()
  return astro ? <Tool astro={astro} /> : <ToolSkeleton testId={testId} />
}
