import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'

export default tseslint.config(
  { ignores: ['dist', 'android', 'node_modules', 'coverage', 'playwright-report', 'test-results'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports', fixStyle: 'inline-type-imports' }],
      // Offline-only product: forbid the network primitives outright in app code.
      'no-restricted-globals': ['error', { name: 'fetch', message: 'Seafarer Assistant is offline-only. Bundle the data instead.' }, { name: 'XMLHttpRequest', message: 'Offline-only app: no network requests.' }, { name: 'WebSocket', message: 'Offline-only app: no network requests.' }, { name: 'EventSource', message: 'Offline-only app: no network requests.' }],
      'no-restricted-syntax': ['error', { selector: "NewExpression[callee.name='Worker'][arguments.0.value=/^https?:/]", message: 'No remote workers.' }],
    },
  },
  {
    files: ['scripts/**/*.{js,mjs,ts}', 'e2e/**/*.ts', 'playwright.config.ts', 'vite.config.ts'],
    rules: { 'no-restricted-globals': 'off', 'no-restricted-syntax': 'off' },
  },
)
