/** Shown for the frame while the local gallery chunk loads: the page background only (no spinner, no flash). */
export function KitFallback() {
  return <div className="min-h-dvh bg-bg" aria-busy="true" />
}
