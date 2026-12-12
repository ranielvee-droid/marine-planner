import type { RouteObject } from 'react-router'

import { KitFallback } from './KitFallback'

/**
 * Component gallery for screenshots and design reviews (ui-kit module). Loaded lazily so the gallery
 * and its sample data stay out of the main bundle; React Router keeps the current page while
 * the chunk loads (it is local, so this is one frame); `HydrateFallback` covers a first load straight
 * onto /dev/kit.
 */
export const routes: RouteObject[] = [
  {
    path: '/dev/kit',
    HydrateFallback: KitFallback,
    lazy: async () => {
      const { KitGallery } = await import('./KitGallery')
      return { Component: KitGallery }
    },
  },
]
