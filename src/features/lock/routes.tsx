import type { RouteObject } from 'react-router'

/**
 * PLACEHOLDER (app shell). The lock is an overlay, not a route (LockGate / MeGate render
 * LockScreen). The security module may add routes here (e.g. '/settings/security'); they are
 * mounted inside the shell.
 */
export const routes: RouteObject[] = []
