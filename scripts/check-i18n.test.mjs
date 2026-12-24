import assert from 'node:assert/strict'
import { test } from 'node:test'

import { check, extractKeys, flatKeys, hasKey } from './check-i18n.mjs'

test('extractKeys takes the namespace of a helper that is handed its t', () => {
  assert.deepEqual(extractKeys("type T = TFunction<'colregs'>\nconst miles = (t: T) => t('unit.miles')"), [['colregs', 'unit.miles']])
})

test('extractKeys resolves the nearest useTranslation namespace and explicit prefixes', () => {
  const src = `
    // t('comment.ignored')
    function A() { const { t } = useTranslation('lock'); return t('title') }
    function B() { const { t } = useTranslation('common'); return t('actions.cancel') + i18n.t('shell:boot.retry') }
    const r = { handle: { titleKey: 'ship:title' } }
    t(\`dynamic.\${x}\`)
  `
  assert.deepEqual(extractKeys(src), [
    ['lock', 'title'],
    ['common', 'actions.cancel'],
    ['shell', 'boot.retry'],
    ['ship', 'title'],
  ])
})

test('plural keys count as the base key', () => {
  const keys = new Set(flatKeys({ a: { days_one: 'x', days_other: 'y' }, b: 'z' }))
  assert.ok(hasKey(keys, 'a.days'))
  assert.ok(hasKey(keys, 'b'))
  assert.ok(!hasKey(keys, 'a.missing'))
})

test('the repository passes: every used key exists in en, fil is a subset of en', () => {
  const { missing, extra } = check()
  assert.deepEqual(missing, [])
  assert.deepEqual(extra, [])
})
