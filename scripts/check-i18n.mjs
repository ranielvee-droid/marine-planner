#!/usr/bin/env node
/**
 * i18n consistency check (no dependencies):
 *   1. every literal key used in src/ (t('…'), i18n.t('…'), titleKey: '…', <Trans i18nKey="…">)
 *      exists in the English locale files (plural forms _one/_other count as the key);
 *   2. every Filipino file is a subset of its English file (no key that English lacks).
 *
 *   node scripts/check-i18n.mjs        exit 1 and a list when anything is missing
 *
 * Namespace: an explicit "ns:key" wins; otherwise the nearest useTranslation('ns') /
 * useTranslation(['ns', …]) / getFixedT(null, 'ns') / TFunction<'ns'> above the call; otherwise 'common'.
 * Keys built at runtime (template literals with ${…}, variables) are not checked.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const LOCALES = join(ROOT, 'src', 'i18n', 'locales')

export function flatKeys(obj, prefix = '') {
  const out = []
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) out.push(...flatKeys(v, key))
    else out.push(key)
  }
  return out
}

const PLURAL = /_(zero|one|two|few|many|other)$/

export function hasKey(keys, key) {
  if (keys.has(key)) return true
  return keys.has(`${key}_one`) || keys.has(`${key}_other`)
}

export function loadLocale(lang) {
  const dir = join(LOCALES, lang)
  const map = new Map()
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json')) continue
    map.set(f.slice(0, -5), new Set(flatKeys(JSON.parse(readFileSync(join(dir, f), 'utf8')))))
  }
  return map
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) {
      if (name === 'node_modules' || name === 'locales') continue
      walk(p, out)
    } else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) && !p.includes('__tests__')) out.push(p)
  }
  return out
}

/** Blank out comments (keeping offsets) so examples in doc comments are not read as keys. */
export function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\/|(^|[^:'"`\\])\/\/[^\n]*/g, (m, pre = '') => pre + m.slice(pre.length).replace(/[^\n]/g, ' '))
}

/**
 * Extract [namespace, key] pairs from one source file. The namespace of an unprefixed key is the
 * nearest useTranslation('ns') / getFixedT(…, 'ns') / TFunction<'ns'> above it (a file can hold several components).
 */
export function extractKeys(input) {
  const source = stripComments(input)
  const scopes = []
  for (const m of source.matchAll(/useTranslation\(\s*(?:\[\s*)?['"]([\w-]+)['"]|getFixedT\([^,]*,\s*['"]([\w-]+)['"]|TFunction<\s*['"]([\w-]+)['"]/g)) {
    scopes.push([m.index ?? 0, m[1] ?? m[2] ?? m[3]])
  }
  const nsAt = (index) => {
    let ns = scopes[0]?.[1] ?? 'common'
    for (const [at, name] of scopes) if (at <= index) ns = name
    return ns
  }
  const found = []
  const patterns = [
    /(?<![\w.])(?:i18n\.)?t\(\s*'([^'$`\n]+)'/g,
    /(?<![\w.])(?:i18n\.)?t\(\s*"([^"$`\n]+)"/g,
    /\btitleKey:\s*'([^'$`\n]+)'/g,
    /\bi18nKey=["']([^"'$`\n]+)["']/g,
  ]
  for (const re of patterns) {
    for (const m of source.matchAll(re)) {
      const raw = m[1]
      if (!/^[\w-]+(?::[\w.-]+|(?:\.[\w-]+)*)$/.test(raw)) continue // not a key (prose, paths)
      const [ns, key] = raw.includes(':') ? raw.split(':', 2) : [nsAt(m.index ?? 0), raw]
      found.push([ns, key])
    }
  }
  return found
}

export function check() {
  const en = loadLocale('en')
  const fil = loadLocale('fil')
  const missing = []
  for (const file of walk(join(ROOT, 'src'))) {
    for (const [ns, key] of extractKeys(readFileSync(file, 'utf8'))) {
      const keys = en.get(ns)
      if (!keys || !hasKey(keys, key)) missing.push(`${relative(ROOT, file)}: ${ns}:${key}`)
    }
  }
  const extra = []
  for (const [ns, keys] of fil) {
    const enKeys = en.get(ns)
    for (const key of keys) {
      if (!enKeys || !(enKeys.has(key) || (PLURAL.test(key) && hasKey(enKeys, key.replace(PLURAL, ''))))) extra.push(`fil/${ns}.json: ${key}`)
    }
  }
  return { missing: [...new Set(missing)], extra }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { missing, extra } = check()
  if (missing.length) console.error(`✗ ${missing.length} key(s) used in src/ but missing in en:\n  ${missing.join('\n  ')}`)
  if (extra.length) console.error(`✗ ${extra.length} fil key(s) not in en:\n  ${extra.join('\n  ')}`)
  if (missing.length || extra.length) process.exit(1)
  console.log('i18n: every literal key exists in en; fil is a subset of en')
}
