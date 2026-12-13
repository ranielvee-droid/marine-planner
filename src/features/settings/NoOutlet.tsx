/**
 * Component for the `/settings/<section>` child routes: SettingsScreen reads the section from the
 * path, so the children draw nothing. A Component (rather than none) keeps React Router from
 * warning about an empty leaf route on every Settings visit.
 */
export function NoOutlet() {
  return null
}
