import SecuritySettingsSection from './SecuritySettingsSection'

/** `/settings/security`: the security section on its own page (the app bar carries the title and Back). */
export default function SecuritySettingsScreen() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-4 pb-24 medium:px-6 medium:py-6 expanded:px-8">
      <SecuritySettingsSection headingLevel="h2" hideTitle />
    </div>
  )
}
