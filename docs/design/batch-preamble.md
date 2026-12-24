# Shared brief for the soft-surface feature batches and Phase 3 UI (14 Dec 2026)

> **Superseded on 24 Dec 2026.** The look is now blue and always light: read `DESIGN.md` first. The raised and inset rules, `ThemeControl` and every Night red rule below no longer apply. The craft rules and the tablet-only motion rule still do.

**App.** Seafarer Assistant is an offline Android app for a merchant-ship Third Officer: React 19, Tailwind 4, Capacitor 8. The repo is /home/user/marine-planner.

**The owner's direction, in order:**
1. "Fix the UI in everything use impeccable and ui ux pro max… professional look"
2. "Use neomorphism or soft surface UI"
3. Five lists of craft rules: "Implement these also. Avoid AI slop"
4. Tablet-only micro-interactions

## Read before editing (all binding)
- `DESIGN.md`, updated: the soft elevation model, the state grammar, the kit API list, §9a motion, and the craft-rules summary.
- `docs/design/soft-surface.md`:
  - §5: what is raised and what sits flat. Content is flat by default. A list is one raised container, never a card per row.
  - §7: press and lift.
  - §13: the slop check.
- `docs/design/craft-rules.md`, sections A–F: the owner's rules, all of them.
- `docs/phase-2/polish-plan.md`:
  - the binding grammar: one primary per view, the open/add/delete grammar, the mono rule, three chip shapes, status as icon + word, Night red with no exceptions;
  - the last section, "Final Impeccable review": material fixes 1–8.
- `.claude/skills/impeccable/reference/polish.md` and `craft-floor.md`, and the UI UX Pro Max pre-delivery checklist (`.claude/skills/ui-ux-pro-max/SKILL.md`). The skill scripts and the detector can't run here, so don't try.
- `PRODUCT.md`.

## Kit APIs to adopt (exported from `@/design/components` unless noted)
- **Containers and layout:**
  - `Card variant="raised"|"flat"` (raised by default)
  - `ListGroup`
  - `PageContainer variant="form"|"reading"|"dashboard"|"wide"`, with `columns`
  - `PageGrid({columns})`
- **Content:**
  - `Readout`: the label sits under the ledger line, never as an eyebrow.
  - `FactList`, `keepTogether`: these replace every " · " joiner.
- **Forms:**
  - `TextField validate` / `validateOn` (blur by default)
  - `useFieldValidation`
- **Controls and titles:**
  - `ThemeControl`
  - `DetailTitle`, and `usePageTitle` from `@/app/shell/pageTitleContext`: one large title on phone detail screens.
  - `Button variant`: primary, secondary, tonal, ghost, danger-ghost, danger. Also `busyLabel`, `successLabel` and `success`.
- **Motion and feedback:**
  - `SuccessCheck`, `LoadingReveal`, `TextSwap`
  - `useShake` and `useErrorShake` from `@/design/motionHooks`
  - `PRESS_SINK` and `PRESS_LIFT`
- **Existing:** Tag/TAG_ICONS, StatusChip, InlineNotice (`caution`/`compact`), SectionHeader `action`, SettingRow, Segmented, FilterChipGroup, DateField, SearchField, MaskedValue, ImageViewer, ScanSlot.
- **Never hand-write `shadow-(--shadow-*)`.** Use Card, ListGroup, Button and the kit's soft classes.

## Working rules
- Edit ONLY your listed paths. Other agents are editing other features at the same time. If you need a kit or shell change, describe it in your report.
- Keep test ids stable: e2e and the screenshots depend on them. Update unit tests whose markup changes, without dropping coverage.
- All text goes through i18n:
  - English required. Filipino where easy.
  - Sentence case.
  - Full plain sentences, no two-word fragments.
  - Never the words "quiet" or "real".
  - Never " · " joiners.
  - Verb + object on buttons.
- No network code, no console.log, no localStorage for data.
- **Don't commit.** The lead commits.

## Gates
Use these commands. Don't run `npm run build` or the full Playwright suite: they share `dist/` and port 4173 with other agents, and the lead runs them at the end.
- `npm run typecheck`
- `npm run lint`
- `npx vitest run`
- `npm run check:i18n`
- `npx vite build --outDir /tmp/claude-0/s/614090061852/scratchpad/dist-<your-name>`

If another agent's unfinished work breaks a gate, say so; don't fix their files.

## Visual check
1. Serve your own build: `npx vite preview --outDir /tmp/claude-0/s/614090061852/scratchpad/dist-<your-name> --port <your port> --strictPort`, in the background.
2. Drive it with Playwright: `import { chromium } from '/home/user/marine-planner/node_modules/playwright/index.mjs'`, with your scripts in a scratchpad folder named after you. Use a fresh context per seed: `?seed=demo` for full data, `?seed=fresh` for a new user.
3. Capture your routes at 412×915, 915×412, 800×1280, 1232×1973 and 1973×1232, in Day, Dark and Night red.
4. LOOK at them as a demanding product designer and iterate until they are calm, premium and legible.
5. Night pixels must have no G or B.
6. Kill your server when you're done.

## Return
- What changed, per item.
- The files.
- Gate results.
- Screenshot paths.
- Requests for others.
- Owner questions.
