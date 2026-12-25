---
name: Seafarer Assistant
description: "Offline assistant for a ship's Third Officer. One light, blue look: white rounded cards on a pale blue deck, one blue gradient card per screen, a bottom bar with a raised centre button on phones and a sidebar on tablets."
colors:
  bg: "#EDF2FB"
  surface: "#FFFFFF"
  surface-inset: "#F3F6FD"
  text: "#0A1633"
  text-muted: "#44526F"
  accent: "#1D5BF0"
  accent-text: "#1147CC"
  accent-muted: "#E3ECFF"
  edge: "#7B8BAB"
  status-ok: "#0B7A45"
  status-due: "#B85407"
  status-overdue: "#C4203A"
typography:
  display: { fontFamily: "Red Hat Display", fontWeight: 800 }
  body: { fontFamily: "Red Hat Text", fontSize: "16px", lineHeight: "24px", fontWeight: 400 }
rounded:
  field: "18px"
  button: "24px"
  card: "28px"
  sheet: "32px"
spacing:
  base: "4px"
---

# Design System: Seafarer Assistant, "Blue deck"

> **Owner's direction (24 Dec 2026, binding).** "Change overall UI dont need for dark and light mode always light mode. On mobile put bottom bar like in gcash and for tablet use sidebar . Use the UI style i sent but makw it blue.  themed."
>
> This file replaces the three-theme soft-surface system. The runtime source of every value is `src/design/tokens.css`; when the two disagree, the CSS is right and this file is out of date. The earlier spec is in git history (this file before 24 Dec 2026) and in `docs/design/soft-surface.md`, marked superseded.

## 1. Overview

The app is a pale blue deck with white, very round cards floating a little above it. Blue does the pointing: the one gradient card of a screen, the one primary button, the current place in the navigation. Everything else stays white and ink-navy so figures and status words read first.

What came from the owner's reference picture, and how it is used here:

| In the picture | In this app |
|---|---|
| Violet gradient hero card with a slider | `HeroCard`: the contract countdown, the result of a calculation. Blue. `HeroProgress` shows today's place between two dates (a meter, not a slider: nothing to drag). |
| Vivid rounded stat tiles | `StatTile`: overdue (red), due soon (amber), jobs today (blue). Coloured only while they count something. |
| Gradient icon tiles in rows | `IconTile` in four blues, for menus. Never a status colour. |
| White round header buttons, white pill switch | `IconButton variant="outlined"`, `Segmented`. |
| Bottom sheet with a dome | `Sheet` with `Dome`, and the same dome in the bottom bar. |
| Full-colour welcome with a boxed word | The welcome step of the first run, and the app lock. |

The drawings are our own (`HeroArt`: a compass card and sea lines). Nothing was copied from the reference or from GCash.

**One look.** There is no Dark, no Night red and no switch. `color-scheme: light` is fixed, Android's dark mode is ignored, and a theme saved by an older version is ignored too. Known cost: the screen is bright on a dark bridge. Lower the tablet's own brightness on watch at night; Night red can be brought back from git history if the owner wants it.

## 2. Colours

Literal colours live only in `src/design/tokens.css`. `src/design/__tests__/tokens.test.ts` recomputes every contrast below and fails on a literal colour anywhere else in `src/`.

| Token | Value | For |
|---|---|---|
| `bg` · `bg-sunken` | #EDF2FB · #E3EAF7 | The deck; image stages |
| `surface`, `surface-raised` | #FFFFFF | Cards, rows, bars, sheets, buttons |
| `surface-inset` | #F3F6FD | Fields and wells on white |
| `text` · `text-muted` · `text-faint` | #0A1633 · #44526F · #5A6885 | 17.9, 7.8 and 5.6 : 1 on white |
| `edge` | #7B8BAB | 1 dp edge of a field, box or switch (3 : 1 or more) |
| `outline` · `border` · `divider` | #B4C3E0 · #DAE3F3 · #E5EBF7 | Outlined buttons and tags; hairlines (decorative) |
| `accent` · `accent-pressed` | #1D5BF0 · #1447C8 | The one accent (white on it: 5.5 : 1) |
| `accent-text` · `accent-muted` | #1147CC · #E3ECFF | Links and tonal buttons (6.3 : 1 together) |
| `on-hero` · `on-hero-muted` | #FFFFFF · #EEF4FF | Text on the blue gradients (4.5 : 1 at every stop) |
| `status-ok` · `-due` · `-overdue` · `-info` | green · amber · red · slate, each with `-fg`, `-bg`, `-solid`, `-on-solid` | Meaning only, always with the icon and the word |

**Rules.**
- Body text is 4.5 : 1 or better, essential text 7 : 1 or better (`text`, `text-muted`), control edges 3 : 1 or better.
- Red, amber and green mean status and nothing else. Decorative colour stays in the blue family: azure, indigo, teal, navy.
- A zero is a white tile. Colour appears when there is something to act on.
- Gradients are only for: the hero, the primary button and centre nav button, stat tiles, icon tiles, the delete confirm. Never on text, never as a page background except the welcome and the lock.

## 3. Type

One family in two optical sizes, both bundled (OFL): **Red Hat Display** for headings and large figures, **Red Hat Text** for the rest. Both have tabular figures, so bearings, times and positions line up without a monospace face. Atkinson Hyperlegible Next is the fallback for √, σ and Δ, and the face of exported PDFs.

| Step | Size / line | Weight | For |
|---|---|---|---|
| `caption` | 12 / 16 | 600 | Nav labels only |
| `label` | 14 / 20 | 400 or 600 | Supporting lines, chips, field labels |
| `body` · `body-lg` | 16 / 24 · 17 / 24 | 400 or 600 | Text · row titles |
| `title` | 20 / 26 | 700 | Card and section headings |
| `headline` · `display` | 24 / 29 · 30 / 36 | 800 | Screen titles |
| `numeral-m` · `-l` · `-xl` | 24 · 36 · 56 | 500 · 800 · 800 | Figures |

Sentence case. No italics, no eyebrows, no capitals for emphasis. A date is "02 Jan 2027" with no-break spaces; a number never parts from its unit.

## 4. Shape and depth

- **Radii:** field 18, inner block 20, button 24 (a 48 dp button is a full pill), card 28, sheet 32, chips and icon buttons fully round, icon tile 16.
- **Depth:** soft blue shadows straight down, two layers. `raised-1` for cards and white buttons, `raised-2` for hover and lifted items, `overlay` for sheets, `--shadow-accent` under the primary button and the centre nav button, `--shadow-hero` under the hero. Fields, tracks, tags, notices and disabled controls are flat. No glow, no inner shadow, no blur. `box-shadow` never animates.
- **Space:** 4 dp base. Card padding 18 on phones and 24 on tablets, 16 or 20 between cards, page gutter 16 or 24. A label sits closer to its field than to the field above.

## 5. Do and don't

- **Do** give a screen one hero at most, one primary button at most, and let the first figure win.
- **Do** group with one white container and hairline dividers. **Don't** put a card on every row or a card in a card.
- **Do** say it in words. **Don't** use " · " joiners, arrows on action buttons, sparkles, badges above titles, or a coloured bar down one side.
- **Do** name what an empty screen will hold and offer the action. **Don't** show a green OK for something the app has not checked.
- **Do** keep Delete away from Save, red text with a bin, and confirm it.
- **Don't** use `opacity` for disabled or muted text. It breaks the measured contrast.
- **Don't** use native date pickers, selects or progress bars.

The owner's five craft lists still bind (`docs/design/craft-rules.md`); where they conflict with the reference picture, the picture wins, and that file says where.

## 6. Icons

### 6d. Iconography

Lucide only, exported from `src/design/icons.ts`, stroke 2, `currentColor`, outline style. A selected state is shown by the container, never by a filled glyph. Sizes: 20 in chips and helper rows, 24 by default, 28 in tiles and the app bar, 32 for empty states and the result line. Decorative icons are `aria-hidden`; an icon-only button must have a name.

| Meaning | Icon |
|---|---|
| Home, Planner, Navigation, Ship, Me | `House`, `CalendarDays`, `Compass`, `Ship`, `UserRound` |
| OK, due soon, overdue or expired, info | `CircleCheck`, `Clock`, `TriangleAlert`, `Info` |
| Working steps, add, search, back, more | `ListChecks`, `Plus`, `Search`, `ArrowLeft`, `EllipsisVertical` |
| Opens, choose, date, clear, undo, delete, keypad backspace | `ChevronRight`, `ChevronDown`, `Calendar`, `X`, `Undo2`, `Trash2`, `Delete` |

`IconTile` tones (azure, indigo, teal, navy, soft) go round a menu in order (`tileToneAt`) so neighbours differ. The tone carries no meaning.

## 7. Components

All from `@/design/components`; every state is in the gallery at `/dev/kit` (demo build).

**State grammar.**

| State | Look |
|---|---|
| pressed | At once: rows, white and flat buttons take `state-pressed`; tonal `accent-muted-pressed`; the blue pill darkens. On tablets buttons, cards and pills also scale to 0.97. Keypad keys never scale. A light haptic on filled buttons, a selection tick on choices |
| hover | Only with a mouse (DeX): `state-hover`, cards deepen their shadow. Never the only sign |
| focus | 2 dp `focus-ring`, offset 2 (white on the hero) |
| selected | `accent-muted` fill, `accent` edge, `accent-text`, a Check. The current nav item and the chosen segment are solid blue |
| disabled | `disabled-fg` on `disabled-bg`, flat. A submit button is only disabled while it is working |
| error | 2 dp red edge, an icon and a sentence under the field that names the fix; validation speaks on leaving the field |
| loading | Sized skeleton blocks after 150 ms. Never a lone spinner |

| Component | Spec |
|---|---|
| `HeroCard`, `HeroProgress` | The one blue card. Text tokens turn white inside, status chips and white controls keep their own colours. `onOpen` makes the whole card one button |
| `StatTile` | Icon, label, one figure, at least 144 high, three across. `tone="plain"` for zero, a dash while unknown |
| `Card`, `ListGroup`, `ListItem` | White, radius 28. A list is one container. An `interactive` card is one target with a chevron |
| `Button` | Pill, 48 high (56 for the main action at the bottom of a phone screen). primary, secondary (white), tonal ("Add …"), ghost, danger, danger-ghost, on-hero |
| `IconButton` | Round, 48. `outlined` is the white header button |
| `TextField`, `SelectField`, `DateField`, `NumberField` | Label above, field 56 high, pale fill, 1 dp edge, helper below. Focus and error draw 2 dp without moving anything |
| `Segmented` | White pill with a hairline; the chosen part is blue with a Check (or its own icon with `appearance="track"`). Turns into a list when the labels do not fit |
| `FilterPill`, `RadioCard`, `Checkbox`, `Toggle` | Selected per the grammar; the switch is a blue track with a white knob carrying a Check |
| `StatusChip` · `Tag` · `Badge` | Health, always icon and word · a neutral fact, outlined · a count |
| `Sheet`, `Dialog`, `SelectField` | Phone: bottom sheet with a dome and its icon tile, radius 32. Tablet: a centred panel. Dialogs only for a decision that must stop you |
| `InlineNotice`, `DisclaimerBanner` | Flat, one frame, icon and text. The disclaimer sits on every navigation tool |
| `EmptyState` | A large icon tile, a title, one sentence, one button |
| `FormGroup` | A white card per group of fields, with its heading inside |
| `Slider` | A value set by feel: 48 dp to touch, a white 28 dp thumb with a blue ring, the value in words beside its name, marks on the track. Native range input, so arrow keys, Home and End work |

## 8. Layout and navigation

Sizes are dp (CSS px in the WebView). Classes: compact < 600, medium 600 to 839, expanded 840 to 1199, large 1200 and up.

**Phone: the bottom bar.** White, round top corners, 68 high plus the inset. Five places with their names always shown: Home, Planner, **Navigation**, Ship, Me. Navigation is a raised round blue button, 60 across, on a dome in the bar's edge, 20 above it. The current place has a pale blue pill and blue text; the centre button gets a ring. The bar shows on the five main screens only. A screen below them has a white round Back button and a centred title, and its own action at the bottom. The bar hides while the keyboard is open.

**Tablet: the sidebar.** A white rounded panel floating 12 inside the window edge. From 960 × 600 it is full: 232 wide, the app mark and name, five pills with the current one in blue, Settings at the foot. Smaller windows, split screen and a phone held sideways get the narrow one: 76 wide, icons over names. Up and down arrows move between items.

**Panels.** Two from 800, three from 1400 (`PANEL_FIT`). Below that a detail replaces the list and Back returns to it. In landscape below 1400 the Planner puts the calendar and the agenda side by side, and a job opens in place of the agenda.

**App bar.** 72 high on the deck, no fill; a hairline appears once content scrolls under it.

**Always:** 48 × 48 targets with 8 between them, safe-area insets, no page scroll behind a sheet, no sideways scroll, text up to 1.3 × without cutting words.

## 9. Motion

- 120 ms for state, 180 for feedback, 240 for panels; exits at two thirds. Enter with `--ease-out`, phones leave with `--ease-in`, things that travel use `--ease-in-out`. No springs, no bounce.
- Screens open complete. Nothing animates on load, on scroll or at rest. Key presses and tab switches are instant.
- **Teaching pictures (COLREGs) are content, not decoration**, and have their own rules, on phones as well. What the officer starts (a meeting, a signal, a walk round a ship, the answer of a quiz picture) may run for seconds: it shows its time or has an end, can be paused or sought where it is longer than two seconds, stops when the app is hidden, and never loops. A picture in a rule card draws its lines once (`.pic-draw`, 520 ms, `.pic-in`, 240 ms). Under reduced motion a run goes step by step, once a second, and pictures stand complete.
- Reduced motion (Android "Remove animations") turns movement off and keeps a 120 ms fade on sheets and snackbars; scrolling to a section jumps.
- System Back closes a sheet first, then goes up one screen, and leaves the app from a main screen. Nothing listens on the edge-swipe zones.

### 9a. Motion tiers (tablet-only micro-interactions)

The owner's rule (13 Dec 2026): rich micro-interactions run **on tablets only**; phones keep the quiet motion above, unchanged. `docs/design/craft-rules.md` sections A and F bind this tier.

- **Tier rule** (`src/design/motionTier.ts`, the one source of truth): `rich` when `Math.min(screen.width, screen.height) >= 600` (Android sw600dp, so a phone in landscape stays a phone) **and** `prefers-reduced-motion` is not `reduce`; otherwise `base`. The screen, not the viewport, decides, so a tablet in split screen stays rich. `installMotionTier()` runs at boot (main.tsx), writes `data-motion="rich" | "base"` on `<html>` and re-reads it on resize, orientation change and a reduced-motion change. CSS scopes every rich rule under `html[data-motion="rich"]` inside `@media (prefers-reduced-motion: no-preference)` (`src/design/motion.css`); components read `useMotionTier()` / `useRichMotion()`.
- **Easing tokens.** `--ease-out` `cubic-bezier(0.16, 1, 0.3, 1)` for entering **and, in the rich tier, exiting**; `--ease-in-out` `cubic-bezier(0.65, 0, 0.35, 1)` for things that move on screen (the error shake, a resizing panel); `--ease-in` stays for the phone exits above. JS mirrors: `EASINGS.out / in / inOut` (Motion) and `EASINGS_CSS` (Web Animations API). No `linear` (except the progress fill) and no default `ease`. Durations stay 120 / 180 / 240 ms; nothing runs over 300 ms.
- **Never animated, in any tier:** navigation and screen entry (screens open instantly), key presses and the PIN keypad, tab switches, row-selection highlights, scrolling, idle or looping decoration (in the rich tier the skeleton is a still block; the crossfade is its only motion). Nothing blocks input; every animation is interrupted by the next change; nothing plays on a screen's first render.
- **Colour.** No colour is ever set by motion: glyphs keep `currentColor`, surfaces their tokens, the success check uses `status-ok-fg`. No glow, flash or shimmer.
- **Accessibility.** No animation carries meaning alone: the words, `aria-live` regions and accessible names are identical in both tiers (reserved labels and rolling digits are generated content, never text nodes).
- **Exceptions to transform + opacity**, both on glyphs ≤ 48 px and owner-sanctioned: the check draw (`stroke-dashoffset`) and the 2 px icon-swap blur.

What the rich tier adds (all automatic once a screen uses the kit):

| # | Micro-interaction | Where | Spec |
|---|---|---|---|
| 1 | Press | `Button` (`data-variant`), interactive `Card`, `FilterPill`, `RadioCard` (`data-press="sink"`); the FAB lifts (`data-press="lift"`, 1.02) | scale 0.97, `--duration-1`, `--ease-out` (`box-shadow` never transitions). Not the PIN keys or any key. |
| 2 | Number roll | `Numeral`, `Badge`, `FilterPill` count (`RollingFigures`) | Only the changed digits roll, up when the value grows and down when it falls, `--duration-3`, in a clipped slot. Signs, units and qualifiers swap in place |
| 3 | Text state swap | `Button` `busyLabel` / `successLabel` + `success`, `AutosaveIndicator`, `ProgressBar` step labels, `TextSwap` | New words rise 4 px over `--duration-2`; the slot reserves the widest label, so the button never changes width. Backup: "Back up now" / "Backing up…" / "Backed up"; export: "Create PDF" / "Creating…" / "Done" |
| 6 | Icon swap | `IconButton`, `SwapIcon` (Eye ↔ EyeOff, Copy → Check) | Crossfade from a 2 px blur, `--duration-1`. A swap to `Check` draws instead |
| 7 | Success check | `SuccessCheck`, success toasts, `Button` success, `AutosaveIndicator` "Saved", export result | Ring from 12 o'clock (180 ms), then the tick (120 ms, 120 ms delay): it finishes 60 ms after a 180 ms label swap (F5). `status-ok-fg` |
| 10 | Error shake | `PinPanel` (wrong PIN), `FieldFrame` (every field), `Checkbox`; `useShake()` for anything else | ≤ 6 px, 240 ms, `--ease-in-out`, with the error haptic. Phones keep their original PIN shake |
| 11 | Clear dissolve | `SearchField` only (autosaved fields never get a one-tap clear) | The cleared query fades and drifts 6 px over `--duration-2` as an `aria-hidden` copy; the box is empty and typeable at once |
| 12 | Skeleton → content | `LoadingReveal` | Content fades in (180 ms) under the skeleton fading out (120 ms). No shimmer. Every tier: the skeleton only appears after 150 ms |
| 13 | Detail reveal | `PanelLayout` (`detailKey` change, two or three panels) | The detail's sections fade and rise 8 px, 180 ms each, staggered 30 ms, capped at 4 steps (≤ 270 ms). Focus still moves to the detail heading |
| 16 | Sheet / dialog / select morph | `Modal` (centred `Sheet`, `Dialog`, `SelectField`, `DateField`) | From scale 0.96 + opacity, `transform-origin` at the opener's centre, `--duration-3`; exits back to it at 160 ms. The phone bottom sheet is unchanged |
| 17 | Toasts | `ToastViewport` | Rise in from y 16 and scale 0.98; the outgoing toast recedes up and behind (popped out of the layout); a queued toast shows as an `aria-hidden` edge peeking 6 px above |
| 20 | Check draw | `Checkbox`, `FilterPill`, `Segmented` (`CheckMark`) | The `Check` draws from its short stroke, `--duration-2`, only when ticked after the screen opened. |
| 9/19 | DeX hover | interactive `Card`, any chevron / "Open …" arrow | Only under `(hover: hover) and (pointer: fine)`: hover the parent, move the child. The card changes only its shadow (`raised-1` → `raised-2`, set by `Card` itself); `ChevronRight` and link `ArrowRight` nudge 2 px |

**API** (screens get the above from the kit; these are for new cases):

- `useMotionTier(): 'rich' | 'base'`, `useRichMotion(): boolean`, `getMotionTier()`, `motionTierFor({ screenWidth, screenHeight, reducedMotion })`, `installMotionTier()`, `refreshMotionTier()` from `@/design/motionTier`.
- `useChangedSinceMount(value)` and `useChangeCount(value)`: gate an animation class on a change after mount, never on first render.
- `useShake<T>()` → `{ ref, shake() }`; `useErrorShake<T>(error)` → `ref` (shakes, with the error haptic, when an error appears); `useSuccessFlash(signal, ms = 2000)` → `true` for a moment after each new truthy `signal` (drives `Button success`); `useDelayedFlag(active, ms)` with `SKELETON_DELAY_MS` 150 and `PROGRESS_DELAY_MS` 1000 (Doherty threshold, every tier) from `@/design/motionHooks`.
- Components from `@/design/components`: `SuccessCheck` (`tone="ok" | "inherit"`, `animate`), `CheckMark` (`shown`, `still`), `SwapIcon` (`icon`, `still`), `TextSwap` (`text`, `reserve`, `align`), `LoadingReveal` (`loading`, `skeleton`, `delayMs`), `RollingFigures` (`text`, used inside `Numeral`), `Button` `busyLabel` / `successLabel` / `success`, `Segmented` `animate`.
- Variants in `@/design/motion`: `morphIn`, `toastStack`, `SHAKE_X_PX`.

Toasts (craft rules B9, every tier): the timer pauses on hover and focus; a toast with an action, and an error toast, never auto-dismisses.

## 11. The Readout

Every number the app works out uses `Readout`: the value in the display cut at 56, its unit, and a qualifier on the same baseline (`1.2° HIGH`); the label under it, never above; the status chip; then "View working", which opens the arithmetic step by step. The value's box is fixed to the longest value it can show, so nothing jumps. `instrumentWell` sets it in a pale well, `instrumentWell="hero"` on the blue gradient (the result of a navigation tool). Bad input shows "—" and an error under the field, never a coloured figure.

## 12. Checks before a screen is done

1. `npm run lint`, `npm run typecheck`, `npm test` (the token test covers contrast and stray colours), `npm run check:i18n`.
2. Every status is icon and word. The screen still reads in greyscale.
3. Targets 48 with 8 between; the main action in thumb reach on a phone.
4. All states: pressed, focus, disabled, selected, loading, empty, error.
5. 360, 412, 800, 1280 and 1973 wide, portrait and landscape, text at 1.0 and 1.3.
6. Nothing hides under the bottom bar, the keyboard or a sticky footer.
7. One hero, one primary, one title. No cards in cards, no joiners, no eyebrows.
8. `npm run offline-check`: no request leaves the device.

## 13. Decisions

| Date | Decision |
|---|---|
| 25 Dec 2026 | Navigation tools: the main picture stands in the result card, directly under the figure it explains, so both are seen together on a landscape tablet. Second pictures and long tables go in the side column. Round pictures stop at 416 wide (320 on a phone held sideways, where the page keeps one column and the controls stand beside the picture). A picture shows the values typed in, never a stock drawing, and plays only when asked. A limit (least CPA, least clearance) is empty until the officer gives one; without it no status is shown |
| 24 Dec 2026 | Rest hours: the day is a grid of four hours a row, as watches run, half an hour a cell, never under 48 × 48 (three hours a row where the grid is narrower than 386). Work is solid blue with white hours, planned work pale blue with blue hours, rest empty, and a day not recorded is dashed. The month shows each day as one bar in the same terms (`src/features/rest`) |
| 24 Dec 2026 | Exam study: charts use one blue in two steps (`chart-strong` #1D5BF0, `chart-soft` #7FA8FF) and `progress-track` for what is not there yet, never the status colours; checked for colour blindness, and because the pale step is under 3:1 on white every figure also stands in words, with a full table for screen readers. Green and red mark only a checked answer, with icon and word. The buttons of a session keep one place (phones: the bottom edge; tablets: under the question, the explanation opens below them). No streaks, points or badges. |
| 24 Dec 2026 | Mock exam: from 800 dp the clock and all question numbers stand beside the question; on phones the clock stays at the top and the numbers open in a sheet (a small phone held sideways has both beside the buttons). A number is filled when answered and carries a bookmark when marked, so no state rests on colour alone. The clock stays neutral until the last five minutes, then amber with words. Nothing shows right or wrong before the exam is handed in. The result chart draws the pass mark of each exam across its bar. |
| 24 Dec 2026 | COLREGs: every picture is drawn in code from the same ship models, arcs and rules the texts and the quiz use, so picture and answer cannot part. Pictures have their own tokens (`night-*`, `light-*`, `ship-*`, `chart-*`, `radar-*`), used for scenes only, never for controls or text. The own ship is always blue, the other dark. The colours of navigation lights are the lights themselves, never a status, and every light is also named in words. Anything that can be dragged (ship, eye, contact) has a slider or arrow keys that do the same. After a quiz answer the picture explains it: the outline appears, the meeting is played, the arcs or the sector show (`src/features/colregs`). A picture that plays and its controls are always in view together: on a phone held sideways they stand side by side (Tailwind variant `low:`, 600 wide or more and under 500 high) |
| 24 Dec 2026 | Exam study is the sixth place in the tablet sidebar. The phone's bottom bar keeps its five; there it opens from Home. |
| 24 Dec 2026 | One light look, in blue, after the owner's picture. Dark, Night red, Auto, the theme control and the Appearance setting removed. Vibration has its own setting |
| 24 Dec 2026 | Navigation takes the raised centre button: it is the tool used on the bridge, and it sits third of five |
| 24 Dec 2026 | Red Hat Display and Text replace the condensed and monospaced faces; Atkinson stays in PDFs |
| 24 Dec 2026 | `PANEL_FIT.three` is 1400, so a 1280 landscape tablet gets a roomy two-column Planner |
| 14 Dec 2026 | Tablet first; phones keep working. Rich motion on tablets only |
