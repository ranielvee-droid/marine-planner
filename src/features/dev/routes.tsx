import type { RouteObject } from 'react-router'

import { KitGallery } from './KitGallery'

/** Component gallery for screenshots and design reviews (ui-kit module). */
export const routes: RouteObject[] = [{ path: '/dev/kit', element: <KitGallery /> }]
