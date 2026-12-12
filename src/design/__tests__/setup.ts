import { initI18n } from '@/i18n'

/** i18n with English resources for component tests. */
export async function setupI18n(): Promise<void> {
  await initI18n('en')
}
