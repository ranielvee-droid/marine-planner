import type { RouteObject } from 'react-router'

import { KitFallback } from './KitFallback'

/**
 * The gallery exists only in dev (`vite`) and in demo builds made for screenshots and design
 * reviews (`npm run build:demo`, i.e. `vite build --mode demo`). A production build has no
 * /dev/kit route at all: the condition is a build-time constant, so the gallery chunk is not
 * even emitted.
 */
const KIT_ENABLED = import.meta.env.DEV || import.meta.env.MODE === 'demo'

/**
 * Component gallery for screenshots and design reviews (ui-kit module). Loaded lazily so the gallery
 * and its sample data stay out of the main bundle; React Router keeps the current page while
 * the chunk loads (it is local, so this is one frame); `HydrateFallback` covers a first load straight
 * onto /dev/kit.
 */
export const routes: RouteObject[] = KIT_ENABLED
  ? [
      {
        path: '/dev/kit',
        HydrateFallback: KitFallback,
        lazy: async () => {
          const { KitGallery } = await import('./KitGallery')
          return { Component: KitGallery }
        },
      },
    ]
  : []
