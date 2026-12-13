import { themes } from './tokens.mjs'
import { cr } from './c.mjs'

// Floors from DESIGN.md section 4 (Day · Dark · Night).
const F = {
  text: [7, 7, 4.5],
  status: [7, 4.5, 4.5],
  faint: [4.5, 4.5, 3],
  nontext: [4.5, 3, 3],
}
const T = ['day', 'dark', 'night']
const S = ['bg', 'surface', 'surface-inset', 'surface-overlay']
const rows = []
const add = (group, fg, bg, kind, use, themesOnly = T) => rows.push({ group, fg, bg, kind, use, themesOnly })

// A. Text on the new background and surfaces
for (const fg of ['text', 'text-muted', 'accent-text', 'numeral-fg']) for (const bg of S) add('A text', fg, bg, 'text', '')
for (const fg of ['text', 'text-muted']) add('A text', fg, 'state-pressed', 'text', 'pressed row')
add('A text', 'text-muted', 'state-hover', 'text', 'DeX hover row')
add('A text', 'accent-text', 'accent-muted', 'text', 'selected nav well, tonal key')
add('A text', 'accent-text', 'accent-muted-pressed', 'text', 'tonal key pressed')
add('A text', 'text', 'selection', 'text', 'selected row')
for (const bg of S) add('A text', 'text-faint', bg, 'faint', 'chevrons, meta')
add('A text', 'text-faint', 'state-hover', 'faint', 'chevron on hover row')
add('A text', 'action-fg', 'action-bg', 'text', 'primary key')
add('A text', 'action-fg', 'action-pressed', 'text', 'primary key pressed')
add('A text', 'text-inverse', 'surface-inverse', 'text', 'snackbar (tinted)')
add('A text', 'status-overdue-fg', 'bg', 'status', 'danger-ghost, field error')
add('A text', 'status-overdue-fg', 'surface', 'status', 'danger-ghost, field error')
add('A text', 'status-overdue-fg', 'surface-overlay', 'status', 'danger-ghost in sheet')

// B. Edges and boundaries of interactive elements
for (const bg of S) add('B edges', 'edge', bg, 'nontext', 'raised key / field / pill / toggle edge', ['day', 'dark'])
add('B edges', 'edge', 'accent-muted', 'nontext', 'tonal key edge inside', ['day', 'dark'])
add('B edges', 'edge', 'accent-muted-pressed', 'nontext', 'tonal key edge, pressed', ['day', 'dark'])
for (const bg of ['bg', 'surface', 'surface-inset']) add('B edges', 'border-strong', bg, 'nontext', 'scan-slot dashes, Night 2 dp frames')
for (const bg of ['bg', 'surface', 'surface-inset']) add('B edges', 'accent', bg, 'nontext', 'selected pill edge, focused field, checked toggle track')
add('B edges', 'action-border', 'bg', 'nontext', 'primary key on page')
add('B edges', 'action-border', 'surface', 'nontext', 'primary key in card')
add('B edges', 'action-border', 'surface-overlay', 'nontext', 'primary key in sheet')
add('B edges', 'on-accent', 'accent', 'nontext', 'Check glyph on teal knob / checkbox (tinted)')
add('B edges', 'accent', 'accent-muted', 'nontext', 'teal knob on checked (tinted) toggle track')
add('B edges', 'accent', 'progress-track', 'nontext', 'progress fill on track')

// C. Focus ring vs soft surfaces
for (const bg of [...S, 'accent-muted', 'state-pressed']) add('C focus', 'focus-ring', bg, 'nontext', '2 dp ring, offset 2')

// D. Status placards
for (const k of ['ok', 'due', 'overdue', 'info']) {
  add('D status', `status-${k}-fg`, `status-${k}-bg`, 'status', 'tint placard word + icon')
  add('D status', `status-${k}-on-solid`, `status-${k}-solid`, 'status', 'solid placard word + icon')
  for (const bg of S) add('D status', `status-${k}-border`, bg, 'nontext', k === 'info' ? 'bezel (Night info is a frameless #330000 block, rule 6)' : 'placard bezel vs soft surface', k === 'info' ? ['day', 'dark'] : T)
}

const fmt = (n) => n.toFixed(2)
let pass = 0, fail = 0, na = 0
const lines = []
lines.push('| # | Group | Foreground | Background | Use | Floor (Day · Dark · Night) | Day | Dark | Night |')
lines.push('|---|---|---|---|---|---|---|---|---|')
rows.forEach((r, i) => {
  const cells = T.map((t, ti) => {
    if (!r.themesOnly.includes(t)) { na++; return '—' }
    const c = themes[t].colors
    const v = cr(c[r.fg], c[r.bg])
    const ok = v >= F[r.kind][ti] - 1e-9
    ok ? pass++ : fail++
    return `${fmt(v)} ${ok ? '✓' : '✗ FAIL'}`
  })
  lines.push(`| ${i + 1} | ${r.group} | \`${r.fg}\` | \`${r.bg}\` | ${r.use} | ${r.kind} ≥ ${F[r.kind].join(' · ')} | ${cells.join(' | ')} |`)
})
console.log(lines.join('\n'))
console.log(`\nRESULT rows=${rows.length} pass=${pass} fail=${fail} n/a=${na}`)
