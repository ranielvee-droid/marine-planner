# Integration notes: UI kit (`src/design/**`) and component gallery (`src/features/dev/**`)

Everything below is built against DESIGN.md (binding) and docs/architecture.md. Where the module brief
and DESIGN.md disagreed, DESIGN.md won; those cases are listed under "Deviations from the brief".

## 1. What the integrator must wire

1. **Stylesheets and theme before first paint** (`src/main.tsx`):
   ```ts
   import '@/design/fonts.css'      // bundled Atkinson Hyperlegible Next + Mono (variable)
   import '@/design/tokens.css'     // brings in Tailwind itself (@import "tailwindcss")
   import '@/app/app.css'           // must NOT @import "tailwindcss" again; use @reference "../design/tokens.css" for @apply
   import { initTheme } from '@/design/theme'
   initTheme()                      // reads localStorage 'sa.theme' (bare name), paints data-theme, color-scheme, theme-color
   ```
   After settings load in `boot()`, call `useThemeStore.getState().setTheme(settings.theme)` (the setting wins over the mirror).
   `index.html` still has `<meta name="theme-color" content="#0B1220">` and `data-theme="dark"`; `applyTheme` overwrites the meta
   from the `--color-bg` token at runtime. DESIGN.md Night rule 10 asks for an inline script in `index.html` that writes
   `data-theme` from `localStorage['sa.theme']` before first paint (resolve `auto` with `matchMedia('(prefers-color-scheme: dark)')`, never to night).
2. **Persist theme changes**: `ThemeSwitcher` takes `onChange(theme)`; `useThemeStore.subscribe` also works. Write it to the
   `theme` setting there, and set the Android status/navigation bar style per theme (light icons for Dark/Night, dark for Day;
   Night hides the status bar, rule 2).
3. **ToastViewport**: mount exactly once, inside the shell (after the routes, outside scroll containers):
   `<ToastViewport />`. It is `position: fixed` at the bottom and reads `--toast-offset` (default 16 px) plus the bottom
   safe-area inset. Set it on the shell so the snackbar sits 16 dp above the bottom bar on phone, e.g.
   `style={{ '--toast-offset': windowClass === 'compact' ? '96px' : '16px' }}`. Raise toasts anywhere with
   `toast({ message, kind: 'success' | 'info' | 'error', action? })` or `useToastStore`. Errors never auto-dismiss; others after 5 s.
   Only one viewport renders at a time (the first mounted owns the queue, later ones stay empty until it unmounts), so the
   `/dev/kit` gallery's own `<ToastViewport />` does not double up with the shell's. The viewport sits at `z-45`, under
   dialogs and sheets (`z-50`); the auto-dismiss timer pauses while the snackbar has focus or a pointer over it.
4. **Android Back**: dialogs and sheets register in `useOverlayStore`. The Back handler should call `closeTopOverlay()` first
   and only navigate when it returns `false` (DESIGN.md §9). While a dialog or sheet is open, every other child of `<body>`
   (including `#root`) gets the `inert` attribute and gets it back on close, so the shell must not rely on focusing page
   elements while a modal is open.
5. **Router**: add `routes` from `src/features/dev/routes.tsx` (`/dev/kit`). The route is lazy (`lazy` returns the
   `Component`), so the gallery is a separate chunk; it carries its own `HydrateFallback` (a plain `bg-bg` page) so a first
   load straight onto `/dev/kit` logs no React Router warning. The gallery needs i18n initialised (it uses the
   `dev` and `common` namespaces) and renders full-page without the shell chrome (it has its own sticky toolbar); render it
   outside `AppShell` or inside the content area, either works. It is safe to ship (no data access); gate it behind a
   setting later if wanted. `scripts/screenshot-routes.json` now lists `{ "path": "/dev/kit", "name": "kit", "waitFor": "main h2" }`.
6. **Haptics**: components call `haptics.tap()` (filled/danger buttons) and `haptics.selection()` (segments, toggles,
   checkboxes, pad keys, select choice) from `src/data/platform/haptics`; the settings module only needs `setHapticsEnabled`.
7. **Night theme entry snackbar** (Night rule 10, "Night theme on. Lower screen brightness…") and the one-time Samsung
   keyboard hint are shell/settings behaviour; `ThemeSwitcher.onChange` is the hook point.

## 2. Token names to use (Tailwind utilities generated from `src/design/tokens.css`)

The token names are DESIGN.md's, not the brief's illustrative ones:

| Brief name | Use | Brief name | Use |
|---|---|---|---|
| bg / canvas | `bg-bg` (`bg-bg-sunken` for rails, tracks) | accent | `bg-accent` (small marks only) |
| surface / raised / sunken | `bg-surface`, `bg-surface-raised`, `bg-surface-overlay` (sheets), `bg-bg-sunken` | accent-fg | `text-on-accent` |
| border / border-strong | `border-border` (hairlines), `border-border-strong` (control outlines, 2 dp), `bg-divider` | accent-soft | `bg-accent-muted` + `text-accent-text` |
| fg / fg-muted / fg-subtle | `text-text`, `text-text-muted`, `text-text-faint` (never essential text in Night) | focus | `outline-focus-ring` (base `:focus-visible` already applies it) |
| status ok/due/overdue/info | `{bg,text,border}-status-<kind>-{fg,bg,border,solid,on-solid}` | selection | `bg-selection` + `night:ring-2 night:ring-inset night:ring-selection-edge` |
| primary button fill | `bg-action-bg text-action-fg border-action-border`, pressed `bg-action-pressed` | overlay | `bg-scrim` |
| pressed / hover | `active:bg-state-pressed`, `hover:bg-state-hover` | disabled | `bg-disabled-bg text-disabled-fg border-border` (never opacity) |

Other scales: type `text-{caption,label,body,body-lg,title,headline,display,numeral-m,numeral-l,numeral-xl}`; weights
`font-{body,strong,figure,figure-display}` (theme-dependent); families `font-ui`, `font-numeral`; radii
`rounded-{checkbox,skeleton,chip,field,snackbar,card,button,key,segmented,fab,sheet,pill}`; shadows `shadow-(--shadow-1|2|3)`
(Day only); durations `duration-(--duration-1|2|3)`; variants `day:`, `dark:`, `night:`, `medium:`, `expanded:`, `wide:`.
Tailwind's default palette, `sm/md/lg` breakpoints and default radii/shadows are removed.

Extra utilities: `numerals` (mono face, tabular, slashed zero: use for every bearing, time, position, count), `touch-target`
(48 x 48 min), `pt-safe pb-safe pl-safe pr-safe px-safe mb-safe`, `visually-hidden`, `night-media`, `skeleton-pulse`,
`spin-busy`, `progress-indeterminate` (all static under reduced motion).

## 3. Component inventory (`import { … } from '@/design/components'`)

| Component | Notes |
|---|---|
| `Button` | `variant` primary / secondary (outlined) / tonal / ghost (text) / danger; `size` md 48 / lg 56; `leadingIcon`, `trailingIcon`, `loading` (disabled + aria-busy, label and width kept), `fullWidth`. Disabled uses tokens, never opacity. |
| `IconButton` | `icon`, required `label` (aria-label; logs an error if empty), `variant` standard / tonal / filled / outlined, `size` md 48 / lg 56 (app bar), `pressed`. |
| `Card`, `CardHeader` (`trailing` slot), `CardTitle`, `CardDescription`, `CardBody`, `CardFooter` | `elevation` 0/1/2, `interactive` (role=button, Enter/Space, ChevronRight), `selected`, `padding`, `as`. Logs an error when nested. |
| `StatusChip` | `kind` ok / due / overdue / info / neutral, `label`, `tone` tint / solid, `size` sm / md (32) / lg (48 tile). Always icon + word; Night overdue is always solid, due has a 2 dp frame. |
| `StatusDot` | The status glyph (shape per kind) with an sr-only word (or `showLabel`). |
| `Badge` | Count badge (overdue solid by default), required `label` ("3 overdue"), caps at 99+. |
| `TextField` | `label`, `hint`, `error` (role=alert, aria-invalid, aria-describedby), `prefix`, `suffix`, `autosave` slot (right of the label), `onClear` + `clearLabel`, `numeric`, `required`, all input props. |
| `NumberField` | String value, numeral face, `unit`, `mode` decimal (allows a leading minus) / numeric. |
| `SelectField` | Custom select (native `<select>` is banned by DESIGN.md): 56 dp field that opens a `Sheet` of radio rows. `options [{ value, label, description? }]`, `value`, `onChange`, `placeholder`, `hint`, `error`, `disabled`, `autosave`. |
| `Toggle` | Switch row (role=switch, >= 56 dp), Space/Enter/click. `label`, `description`, `disabled`. |
| `Checkbox` | Checklist row (>= 56 dp, whole row toggles), `indeterminate`, `description`, `meta` (mono timestamp), `error`. |
| `Segmented` | Radiogroup with roving tabindex; arrows/Home/End move and select. `iconOnly` (48 x 48 segments), `fullWidth`, `disabled`. |
| `ThemeSwitcher` | The three-way Day / Dark / Night segmented control DESIGN.md puts in every app bar (`iconOnly` on phone). |
| `ThemeToggleButton` | One-tap cycle day -> dark -> night -> day; icon = current theme; aria-label `common:theme.themeToggleLabel`. |
| `ListGroup`, `ListItem` | Rows 64 / 72 dp, leading icon slot 40, title, supporting, trailing, `chevron`, `onSelect` (whole row is the target), `selected`, `disabled`; dividers inset 68. `variant` surface / plain. Do not put a surface ListGroup inside a Card. |
| `SectionHeader` | Title, description, trailing action. No kicker labels. |
| `EmptyState` | Icon 32, title, one sentence, one action. |
| `InlineNotice` | info / success / warning / error, icon + text + full frame; error is role=alert. `title`, `action`. |
| `DisclaimerBanner` | The cross-check sentence (`common:disclaimer.crossCheck`), compact. |
| `Dialog` | Modal (`role` dialog / alertdialog): focus moves in, Tab trapped, Escape closes, focus returns to the opener, scroll locked, registered for Back. `title`, `description`, `actions`, `initialFocusRef`, `dismissOnScrim`, `showClose`. |
| `Sheet` | Same API; bottom sheet on compact (drag handle, <= 90 % height), centred dialog <= 560 from medium; `layout` to force. |
| `ToastViewport`, `Snackbar`, `useToastStore`, `toast()` | See section 1.3. `Snackbar` is the presentational surface. |
| `ProgressSteps` (alias `Stepper`) | Onboarding steps, `variant` full (every name under its mark) / compact (marks + current name). `aria-current="step"`. |
| `ProgressBar` | Custom progressbar (native `<progress>` banned): `value`/`max` or indeterminate, `label`, `valueText` always shown, `tone`. |
| `Skeleton`, `SkeletonText` | `divider` blocks at the final size; pulse is static under reduced motion. |
| `Spinner` | Busy glyph + required words; not for content loading. |
| `Divider` | Hairline; `inset="list"`, vertical. |
| `Numeral` | Figure in the numeral face: `value`, `unit`, `qualifier`, `size` body / m / l / xl, `maxChars` (fixed width so a changing value never shifts layout). |
| `KeyValue` | Particulars rows (`dl`): `rows [{ label, value, numeric? }]`, `emptyText`, `layout` auto / stacked / inline. |
| `AutosaveIndicator` | `status` idle / saving / saved / error + `onRetry`; polite live region; `common:autosave.*`. Type-compatible with `useAutosave().status`. |
| `PinKeypad`, `PinDots` | 3 x 4 pad, 56 dp keys, `biometric` slot, `backspaceLabel`, `disabled`, selection haptic per press; dots show entered length. |
| `closeTopOverlay`, `hasOpenOverlay`, `useOverlayStore` | Back-button integration. |
| `STATUS_ICONS`, `THEME_ICONS` | The fixed glyph maps. |

Also: `@/design/theme` (`THEMES`, `Theme`, `ThemePreference`, `applyTheme`, `resolveTheme`, `nextTheme`, `readInitialTheme`,
`initTheme`, `useThemeStore { theme, resolved, setTheme, cycle }`, `THEME_STORAGE_KEY = 'sa.theme'`),
`@/design/motion` (`DURATIONS`, `DURATIONS_MS`, `EASINGS`, `transitions`, `fade`, `rise`, `scaleIn`, `sheetUp`, `listStagger`,
`listItem`, `useMotionVariants`, `useMotionTransition`, `pickVariants`), `@/design/icons` (every Lucide icon the app uses +
`ICON_SIZES` 20/24/28/32 + `ICON_STROKE`; add new icons there), `@/design/cn`.

## 4. Deviations from the brief (DESIGN.md wins)

- Token names follow DESIGN.md (`text`, `text-muted`, `on-accent`, `accent-muted` …), table above.
- Motion durations are DESIGN.md's 120 / 180 / 240 ms (exits 80 / 120 / 160), not 120 / 200 / 320.
- `SelectField` is not a styled native `<select>`: DESIGN.md bans native select, date input and progress in every theme.
- DESIGN.md calls the theme control "a three-way choice, not a cycle" (leaving Night must never pass through Day).
  Both exist: `ThemeSwitcher` (three-way, recommended for the app bar and Settings) and `ThemeToggleButton` (the brief's
  cycle). If the shell uses the toggle, note that from Night it goes to Day.
- `StatusDot` shows the status glyph rather than a plain coloured dot, so it never relies on colour.
- Spec asked for list rows >= 56 dp; DESIGN.md says 64 / 72, which is what `ListItem` uses (checklist rows are 56).

## 5. Corrections made to DESIGN.md (proven)

- `--shadow-1..3` in Dark/Night (and the pre-theme `:root` default) are `0 0 #0000` instead of `none`. Tailwind composes
  `box-shadow` as a list (`inset-shadow, inset-ring, ring-offset, ring, shadow`); a bare `none` inside that list makes the
  whole declaration invalid, which silently removed the Night `selection-edge` ring on selected cards. Seen in the Night
  screenshots of `/dev/kit`, fixed in tokens.css and DESIGN.md (CSS block + the shadow-vocabulary sentence). The value is
  transparent black, so the Night palette law (G = B = 0) still holds.
- No colour values changed. The contrast check (section 6) passes with the DESIGN.md values.

## 6. Contrast check (WCAG 2.x, computed from tokens.css)

| Pair | Day | Dark | Night |
|---|---|---|---|
| text on surface | 19.27 | 15.49 | 4.78 |
| text-muted on surface | 9.29 | 10.28 | 4.65 |
| on-accent on accent | 7.22 | 10.68 | 5.25 |
| action-fg on action-bg | 7.22 | 10.68 | 5.03 |
| status-ok fg on bg / on-solid on solid | 7.62 / 7.02 | 8.36 / 7.02 | 4.65 / 5.03 |
| status-due fg on bg / on-solid on solid | 8.16 / 8.77 | 8.49 / 8.77 | 5.03 / 4.60 |
| status-overdue fg on bg / on-solid on solid | 8.34 / 7.87 | 7.16 / 7.87 | 5.03 / 5.25 |
| status-info fg on bg / on-solid on solid | 7.34 / 8.71 | 6.89 / 8.71 | 4.60 / 4.60 |
| border-strong on surface (non-text, >= 3) | 5.51 | 6.10 | 3.20 |
| focus-ring on bg (non-text, >= 3) | 6.34 | 9.83 | 5.25 |

All 75 checked pairs pass WCAG AA (4.5 text, 3 non-text); the numbers match DESIGN.md section 4. A Playwright pass over
`/dev/kit` in Night found no computed colour with G or B above 0.

## 6a. Review pass (adversarial reviewer)

Fixed: loading buttons without an icon hid their label (now the spinner's 28 px comes out of the side padding, so the label
stays and the width is unchanged); the destructive button was a large bright #FF0000 slab in Night (now the action frame,
Night rule 7); buttons and status chips truncated their words (now min heights and wrapping); Segmented lost its tab stop
for an unknown value; the modal focus trap let Tab escape from a roving radio (SelectField) and the outer dialog's trap
also ran for a nested sheet; the page behind a modal stayed in the tab order (now `inert`); SelectField focused the close
button instead of the chosen option and every option was a tab stop; the switch told on/off in Night by brightness only
(now a `Check` in the thumb); toast errors sat inside the polite region (now separate polite and assertive regions), two
viewports would double a toast, the timer ran while the Undo button had focus, and the toast painted above an open modal;
the gallery route was eager (now lazy), the gallery could not show toasts standalone, `SectionHeader` was missing from it,
and sample dates broke at their hyphens on phones. Tests: `src/design/__tests__/review.test.tsx`.

## 7. Requests (files outside this module)

1. `src/i18n/locales/{en,fil}/common.json` (optional): `status.neutral` ("Not tracked"), `actions.clear` ("Clear"). Until
   then, callers pass these words as props (`StatusChip label`, `TextField clearLabel`).
2. ESLint (tooling): DESIGN.md pre-flight 1 asks for a ban on hex string literals outside `tokens.css`; `src/design` and
   `src/features/dev` already pass the grep in DESIGN.md §12.1.
3. Vitest has no `globals: true`, so Testing Library does not auto-clean; component tests must call `cleanup()` in
   `afterEach` (as `src/design/__tests__/components.test.tsx` does), or the tooling module can add
   `import { cleanup } from '@testing-library/react'; afterEach(cleanup)` to `src/test/setup.ts`.
