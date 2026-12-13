# Soft-surface direction: "The Instrument Panel"

Status: **proposed spec**, ready to merge into `DESIGN.md` and `src/design/tokens.css`. This file edits no source. Owner request: "Use neomorphism or soft surface UI."

**In one line:** Day and Dark become one soft, same-hue panel. Pressable things are raised keys with a crisp 1 dp edge. Inputs and tracks are inset wells. Static content is flat. Status placards, Night red and every contrast floor stay as they are.

---

## 1. Rationale

The owner wants a soft, tactile surface. The product also needs sunlight legibility, a red-only Night theme and status that never relies on colour. Classic neumorphism fails all three. The UI UX Pro Max (UUPM) `Neumorphism` row (style #2) lists **"Do Not Use For: complex apps, critical accessibility, data-heavy dashboards, high-contrast required"** and **accessibility risk: high**. Its "no hard lines" rule and its pastel palette are the reason. Measured on its own reference palette, muted text `#6B7280` on `#E0E5EC` is 3.82:1, the accent `#6C63FF` is 3.41:1, and the white highlight that is meant to draw the shape is 1.27:1.

The direction here follows UUPM's **`Soft UI Evolution`** row (#19: "softer than flat, clearer than neumorphism; measured contrast; focus visible"; risk low). It is applied as a **quality hardware instrument panel**: a matte, single-hue panel; keys that stand slightly proud, each with a machined edge; recessed wells for entry and for readouts. Physical panels earn their depth because the depth tells you what you can press. That is the only reason depth exists here.

**The affordance grammar** (new, binding in Day and Dark):

| Shape | Means | Gets |
|---|---|---|
| **Raised** | Pressable | `--shadow-soft-raised-1`, a 1 dp `edge` (or a solid fill ≥ the non-text floor), `surface-raised` face |
| **Inset** | Enter a value, or a track / well something sits in | `surface-inset` fill, `--shadow-soft-inset`, a 1 dp `edge` when it is a control |
| **Flat** | Static content, or a quiet text action | No shadow. A hairline at most |
| **Pressed** | A raised key while held | Goes from raised to inset: `--shadow-soft-pressed` (neutral keys) or `--shadow-soft-pressed-solid` (filled keys), plus the existing pressed fill |

A soft shadow **never** defines a control on its own. Every interactive boundary keeps an edge or a fill at the DESIGN.md non-text floor (Day 4.5, Dark 3.0, Night 3.0). That is stricter than the owner's 3:1 in Day. The shadow adds shape on top. When glare washes the shadow out, the edge still holds (see the glare preview).

### 1a. How this amends DESIGN.md's material rules

There is no sentence in DESIGN.md that literally says "no faked physicality". The rule lives in four places. Each is amended as follows.

| DESIGN.md location | Current text (abridged) | Amended to |
|---|---|---|
| Overview › Key Characteristics, last bullet | "Flat and tonal: soft shadows only in Day; hairlines in Dark and Night; no glow anywhere." | "Soft instrument panel in Day and Dark: same-hue raised keys and inset wells, each control with a crisp edge; Night stays flat (red on black, hairlines). No glow anywhere." |
| §1 Scene, Day bullet | "white cards, near-black text, heavier strokes (body weight 500), 2 dp control outlines" | "a matte slate panel (`bg` #E6EDF4) with lighter raised cards (#F1F5F9), near-black text, heavier strokes (body weight 500), and a 1 dp `edge` (≥ 4.5:1) on every control. 2 dp is kept for focus, error, focused fields and every Night frame." |
| §6b Elevation | "Depth is tonal first. Shadows exist only in Day… Dark is tonal only… Night uses hairlines only." | Replace the section with §3 of this spec: the soft vocabulary in Day and Dark, and hairlines only in Night. |
| §6b The No-Glow Rule | "No zero-offset halos, no coloured shadows and no blur in any theme." | "**The No-Glow Rule.** No zero-offset halos. No accent- or status-coloured shadows. No `filter: blur()` and no `backdrop-filter` in any theme. Offset shadows may use only the panel's own hue (Day: white and navy-slate; Dark: lighter and darker navy), at most two layers, blur ≤ 14 px. Night has no shadows at all. A bright edge at night is light pollution, not elevation." |
| §6c Borders, second bullet | "2 dp `border-strong` for control outlines: fields, outlined buttons, checkboxes, the segmented-control container, pills" | "Day and Dark: **1 dp `edge`** for raised keys, inset fields, pills, toggles and segmented tracks (Day 4.67–5.12, Dark 3.43–4.64). Checkboxes and radio rings keep 2 dp `border-strong`, because they are too small to carry shape by shadow. **Night: 2 dp `border-strong` everywhere it is today**, unchanged." |
| §7 State grammar, `pressed` row | "The container takes the opaque `state-pressed` fill…" | Add: "Raised keys (buttons, pills, pad keys, interactive cards) also swap their shadow from raised to `--shadow-soft-pressed` (filled keys: `--shadow-soft-pressed-solid`) and take `surface-inset` (neutral keys) or their pressed fill (filled keys). The swap is instant, with no `box-shadow` transition. Bounds never move and nothing scales. Rows inside a container use the fill only." |
| §7 State grammar, `disabled` row | (unchanged text) | Add: "Disabled controls are **flat**: no soft shadow, because a flat control is not pressable." |
| Do's and Don'ts | (add) | See §9 of this spec. |

Everything else in DESIGN.md stands: the status placard, Night red rules 1–12, typography, 48 dp targets, motion and the literal-colour lint.

---

## 2. Colours (Day and Dark): same-hue panel

A soft surface needs the panel and its keys in one hue, a small lightness step between them, and the light falling from the top-left. The brand stays: Day is a cool slate-navy tint (hue ≈ 250°), Dark is deep navy, and teal is the only accent.

| Role | Token | Day | Dark | Night (for completeness) |
|---|---|---|---|---|
| Panel (window) | `bg` | **#E6EDF4** (was #EAF1F8) | **#12263D** (was #07192F) | #000000 (unchanged) |
| Raised face: cards, list containers, keys | `surface` | **#F1F5F9** (was #FFFFFF) | **#162B44** (was #0F2138) | #0A0000 (unchanged) |
| Raised face: pad keys, knobs, selected segment | `surface-raised` | **#F1F5F9** (was #FFFFFF) | **#162B44** (was #182B42) | #120000 (unchanged) |
| Inset well: fields, tracks, readout well, scan slot | `surface-inset` **(new)** | **#E6EDF4** (= `bg`) | **#0E2137** | **#0A0000** (= `surface`; today's field fill) |
| Overlay face: sheets, dialogs, menus | `surface-overlay` | **#F4F7FA** (was #FFFFFF) | **#1B314B** (was #22354D) | #120000 (unchanged) |
| Sunken (progress-area fills, legacy uses) | `bg-sunken` | **#E6EDF4** (was #D1DAE5) | **#0E2137** (was #010F24) | #000000 (unchanged) |
| Control edge | `edge` **(new)** | **#606A74** (= `border-strong`) | **#7A8AA3** | **#C00000** (= `border-strong`) |
| Hairline | `border` | **#CDD6E1** (was #D1DAE5) | #2D415A (unchanged) | #5C0000 (unchanged) |
| Divider | `divider` | #D1DAE5 (unchanged) | #2D415A (unchanged) | #5C0000 (unchanged) |
| Hover composite (DeX) | `state-hover` | **#E4E9EE** (was #EBECED) | **#1F344C** (was #223248) | #120000 (unchanged) |
| Pressed composite (rows) | `state-pressed` | **#DCE2E8** (was #E1E2E4) | **#283C53** (was #2B3B50) | #1A0000 (unchanged) |
| Shadow light (top-left) | in shadow tokens | **#FFFFFF** | **#385478** (`rgb(56 84 120)`) | none |
| Shadow dark (bottom-right) | in shadow tokens | **#506380** (`rgb(80 99 128)`) | **#020914** (`rgb(2 9 20)`) | none |

All other colour tokens are **unchanged**: text, accent, action, status (all 20 per theme), selection, scrim, disabled and progress.

Why these values:

- **Day `bg` #E6EDF4 is the binding constraint.** It has to be dark enough for a white highlight to show (1.17:1 white on bg) and light enough for `text-faint` (4.67, floor 4.5), `accent-text` (7.51, floor 7) and `status-ok-fg` (7.13) on it. The classic neumorphic base #E0E5EC would fail `text-faint` (4.35) and `edge` (4.35), so it was rejected. #DCE4ED would fail `accent-text` (6.91).
- **Day `surface-inset` = `bg`.** An inset well shows the panel through the cut. Making it darker than bg drops `accent-text` below 7 (#E3EAF2 gives 7.31, but `border-strong` on it falls to 4.54, which is too thin a margin). The inset shadow and the edge carry the recess.
- **Day `surface` #F1F5F9, not white.** The raised face is a lit version of the panel, the same hue at +L. White keys on a tinted panel would read as the old flat cards with a drop shadow.
- **Dark `bg` lifted from #07192F to #12263D.** On near-black navy the dark shadow has nowhere to go. #12263D is still deep navy, and all Dark text keeps ≥ 7:1 (`text-muted` 9.72 on bg).
- **Dark `edge` #7A8AA3.** It is calmer than `border-strong` #95A0AB (a 1 dp line at 6:1 reads as wire on navy) and still ≥ 3.43:1 on every surface it touches, including the pressed tonal key. The first pick, #71819A, scored 3.04 on `accent-muted-pressed`, too thin a margin, so it was lightened.
- **State composites recomputed.** "Text 12 % over surface" on the new Dark surface gives #31445A, where `text-muted` is 6.33. That **fails** the 7.0 floor, so pressed was set to #283C53 (7.15). Day "12 %" gives #D4D9DF (`text-muted` 6.54, **fails**), so pressed was set to #DCE2E8 (7.12). Hover was chosen so the `text-faint` chevron stays ≥ 4.5. **On a pressed fill, chevrons switch to `text-muted`** (a pressed row's chevron in `text-faint` would be 4.22 Day, 4.24 Dark).

---

## 3. Shadow tokens

Convention: light source top-left. Raised = light layer at negative offset, dark layer at positive offset. Inset = the reverse, inside. **Max two layers per token.** Blur ≤ 14 px. Night is `0 0 #0000` for every token, the transparent "no shadow" that still composes with Tailwind rings (a bare `none` voids the whole list; see DESIGN.md §6b).

| Token | Day | Dark | Night | Use |
|---|---|---|---|---|
| `--shadow-soft-raised-1` | `-3px -3px 6px rgb(255 255 255 / 0.95), 3px 3px 7px rgb(80 99 128 / 0.30)` | `-2px -2px 5px rgb(56 84 120 / 0.60), 3px 3px 7px rgb(2 9 20 / 0.65)` | `0 0 #0000` | Cards, list containers, keys at rest, knobs, selected segment |
| `--shadow-soft-raised-2` | `-5px -5px 12px rgb(255 255 255 / 1), 6px 6px 14px rgb(80 99 128 / 0.32)` | `-4px -4px 10px rgb(56 84 120 / 0.60), 6px 6px 14px rgb(2 9 20 / 0.75)` | `0 0 #0000` | Interactive card on hover (DeX), FAB |
| `--shadow-soft-inset` | `inset 2px 2px 4px rgb(80 99 128 / 0.26), inset -2px -2px 4px rgb(255 255 255 / 0.85)` | `inset 2px 2px 4px rgb(2 9 20 / 0.60), inset -1px -1px 3px rgb(56 84 120 / 0.50)` | `0 0 #0000` | Fields, search, toggle and segmented tracks, theme track, readout well, scan slot |
| `--shadow-soft-pressed` | `inset 3px 3px 6px rgb(80 99 128 / 0.34), inset -1px -1px 2px rgb(255 255 255 / 0.60)` | `inset 3px 3px 6px rgb(2 9 20 / 0.70), inset -1px -1px 2px rgb(56 84 120 / 0.50)` | `0 0 #0000` | Neutral and tonal keys while held, selected FilterPill, selected nav well |
| `--shadow-soft-pressed-solid` **(added)** | `inset 0 2px 5px rgb(3 15 29 / 0.40)` | `inset 0 2px 5px rgb(2 9 20 / 0.55)` | `0 0 #0000` | Filled keys while held: primary, danger, FAB, checked toggle track |
| `--shadow-soft-overlay` **(added)** | `inset 0 1px 0 rgb(255 255 255 / 1), 0 12px 32px rgb(3 15 29 / 0.24)` | `inset 0 1px 0 rgb(56 84 120 / 1), 0 12px 32px rgb(2 9 20 / 0.60)` | `0 0 #0000` (Night keeps its 1 dp `border-strong` edge) | Sheets, dialogs, menus, the snackbar |

The brief asked for four tokens. Two more were added, and each fixes a defect that showed up in the previews:

- **`pressed-solid`**: the light inner layer of `soft-pressed` drew a white haze inside the teal primary and the cyan tonal key (v1 preview). A light layer on a saturated fill reads as glow. Filled keys press in with a single dark inner shadow. Tonal keys keep `soft-pressed`, with its light layer shrunk to `-1px -1px 2px`.
- **`overlay` instead of `raised-2` on sheets**: a sheet always sits on the scrim. The white top-left layer of `raised-2` would paint a light haze over the dark scrim, which is a glow. Overlays get a one-pixel inner bevel along their top edge (inside the sheet, not a halo) and the existing deep drop shadow.

**Retire `--shadow-1/2/3`.** Alias them for one release so nothing breaks mid-migration: `--shadow-1: var(--shadow-soft-raised-1)`, `--shadow-2: var(--shadow-soft-raised-2)`, `--shadow-3: var(--shadow-soft-overlay)`. Delete them when `grep -rn "shadow-(--shadow-[123])" src` is empty.

**Composition rule.** A Tailwind `ring-*` is itself a box-shadow layer. On a soft element in Day or Dark, **draw edges with `border`, never `ring`**, so the element stays at two layers. Night rings (`selection-edge`) are fine, because every Night soft shadow is the zero-cost transparent layer. Today's `danger` button uses `ring-1 ring-status-overdue-border`; change it to `border-status-overdue-border`.

---

## 4. Per component: which state uses which token

"Edge" means a 1 dp `border-edge` in Day and Dark. Night columns describe what Night keeps (today's flat rendering). Night never receives a soft token.

| Component | Rest | Pressed / active | Selected / checked | Hover (DeX) | Disabled | Night |
|---|---|---|---|---|---|---|
| **Card** (static) | `surface` + `--shadow-soft-raised-1` + 1 dp `border` hairline (decorative; keeps the card visible when glare kills the shadow) | — | — | — | — | unchanged: `surface` + 1 dp `border` |
| **Card, interactive** | as Card + trailing `ChevronRight` `text-faint` (the affordance, 5.03 Day) | `surface-inset` + `--shadow-soft-pressed`; chevron → `text-muted` | `selection` + title `accent-text` (unchanged) + `raised-1` | `--shadow-soft-raised-2` | — | unchanged: `state-pressed` fill |
| **ListGroup** (one container) | `surface` + `--shadow-soft-raised-1` + 1 dp `border` + 1 dp `divider` between rows, inset 56 | rows: `state-pressed` fill only, **no row shadows** | rows: `selection` (unchanged) | rows: `state-hover` | — | unchanged |
| **SettingRow** | inside a ListGroup-style Card (as today) | as list rows | — | — | — | unchanged |
| **Button primary** | `action-bg` fill + 1 dp `action-border` + `--shadow-soft-raised-1` | `action-pressed` + `--shadow-soft-pressed-solid` | — | `raised-2` | flat: `disabled-bg` + 1 dp `border`, no shadow | unchanged: 2 dp `#FF0000` frame on #1A0000 |
| **Button secondary** | `surface-raised` + edge + `--shadow-soft-raised-1`, `text` label | `surface-inset` + `--shadow-soft-pressed` | — | `raised-2` | flat | unchanged: 1 dp `border-strong`, transparent |
| **Button tonal** | `accent-muted` + edge + `--shadow-soft-raised-1`, `accent-text` label | `accent-muted-pressed` + `--shadow-soft-pressed` | — | `raised-2` | flat | unchanged |
| **Button ghost** | flat, transparent, `accent-text` | `state-pressed` fill | — | `state-hover` | `disabled-fg` | unchanged |
| **Button danger-ghost** | flat, transparent, `status-overdue-fg` + `Trash2` | `state-pressed` fill | — | `state-hover` | `disabled-fg` | unchanged (`action-fg`) |
| **Button danger** (confirm) | `status-overdue-solid` + 1 dp `border-status-overdue-border` (border, not ring) + `raised-1` | same fill + `--shadow-soft-pressed-solid` | — | `raised-2` | flat | unchanged (red frame) |
| **IconButton** (app bar, field clear) | flat | `state-pressed` fill | — | `state-hover` | `disabled-fg` | unchanged |
| **FAB / Quick add** | `action-bg` + `action-border` + `--shadow-soft-raised-2` | `action-pressed` + `--shadow-soft-pressed-solid` | — | — | — | unchanged (frame) |
| **TextField / SelectField / DateField / NumberField** | `surface-inset` + edge + `--shadow-soft-inset` | — | focus: 2 dp `accent` border + 2 dp `focus-ring` outline, offset 2 (unchanged) | — | flat: `disabled-bg` + 1 dp `border`, no inset | unchanged: 2 dp `border-strong` on `surface-inset` (= #0A0000, today's fill) |
| **Field error** | as rest, border → 2 dp `status-overdue-border` + `TriangleAlert` message (unchanged) | — | — | — | — | unchanged |
| **SearchField** | as TextField | — | as TextField | — | as TextField | unchanged |
| **Toggle** | track: `surface-inset` + edge + `--shadow-soft-inset`; knob: `surface-raised` + edge + `raised-1` | — | track: `accent` fill + `accent` border + `--shadow-soft-pressed-solid`; knob: `on-accent` + `Check` 14 in `accent` | — | flat track and knob, `disabled-*` | unchanged (knob `border-strong`, checked #FF0000 knob) |
| **Segmented** (`default`) | track: `surface-inset` + edge + `--shadow-soft-inset` | unselected segment: `state-pressed` | segment: `surface-raised` + edge + `raised-1` + `accent-text` + leading `Check` | `state-hover` | flat | unchanged: `accent-muted` + 2 dp inset `#FF0000` |
| **Segmented radio-list fallback** | rows inside one raised ListGroup | `state-pressed` | `selection` + `Check` (unchanged) | `state-hover` | — | unchanged |
| **Theme control** (`track`: app bar, rail) | track: `surface-inset` + 1 dp `border` hairline + `--shadow-soft-inset`; unselected glyph `text-muted` | `state-pressed` | segment: `surface-raised` + edge + `raised-1` + `accent-text` glyph | `state-hover` | — | unchanged: `surface-raised` + 2 dp `selection-edge` |
| **Theme control** (`default`: Settings, onboarding, lock) | as Segmented `default` | | | | | unchanged |
| **FilterPill** | `surface-raised` + edge + `raised-1`, `text` label | `surface-inset` + `--shadow-soft-pressed` | **inset**: `surface-inset` + 1 dp `accent` border + `--shadow-soft-pressed` + `accent-text` + leading `Check` 16 | `state-hover` | flat | unchanged: 2 dp frame, `accent-muted` + `Check` |
| **RadioCard** | `surface-raised` + edge + `raised-1` | `surface-inset` + `--shadow-soft-pressed` | inset (`surface-inset` + `soft-pressed`) + 1 dp `accent` border + `Check` + `accent-text` title | `raised-2` | flat | unchanged |
| **Checkbox** | 24 box, 2 dp `border-strong`, flat (too small for shape-by-shadow) | `state-pressed` on the row | `accent` fill + `on-accent` `Check` (unchanged) | — | unchanged | unchanged |
| **Number pad / PIN keys** | `surface-raised` + edge + `raised-1` | `surface-inset` + `--shadow-soft-pressed` | — | `raised-2` | flat | unchanged: `surface-raised` + 1 dp `border-strong` |
| **Top app bar** | **flat on `bg`**, no border at scroll top | — | — | — | — | unchanged |
| **Top app bar, scrolled** | `bg` + 1 dp `divider` bottom hairline. **No shadow**: the bar sits on the panel, and content slides under the seam | — | — | — | — | unchanged |
| **Bottom nav** | **flat on `bg`** + 1 dp top `divider` (was `surface`) | item: `state-pressed` on the 56 × 32 well | selected: 56 × 32 **inset well**: `accent-muted` fill + `--shadow-soft-pressed` + `accent-text` icon and label | `state-hover` on the well | — | unchanged: `accent-muted` + 2 dp `selection-edge` |
| **Nav rail** | **flat on `bg`** (was `bg-sunken`) + 1 dp `divider` on the content edge | as bottom nav | as bottom nav (inset well) | as bottom nav | — | unchanged (`bg-sunken` #000) |
| **Sheet / Dialog / Menu** | `surface-overlay` + `--shadow-soft-overlay`, over `scrim` | — | — | — | — | unchanged: 1 dp `border-strong` edge |
| **Snackbar** | `surface-inverse` + `--shadow-soft-overlay` (Day/Dark) | — | — | — | — | unchanged |
| **StatusChip / Badge / placard** | **Unchanged**: tint (`status-*-bg` + `status-*-fg` + 1 dp `status-*-border`) or solid (`status-*-solid` + `on-solid` + bezel). **Flat, never embossed, never same-colour-as-surface.** The bezel is ≥ 7.13 Day, ≥ 5.80 Dark on every soft surface | — | — | — | — | unchanged (pattern language) |
| **Tag** | **flat**, transparent fill, 1 dp `border-strong` hairline, `text-muted` word + icon 16. The fill step it used to sit on is invisible on a soft panel, so the frame carries the shape. Being flat also keeps it from reading as a key | — | — | — | — | unchanged: 1 dp `border`, no fill |
| **InlineNotice / DisclaimerBanner** | flat, full 1 dp frame (unchanged). Never raised: it is content | — | — | — | — | unchanged |
| **ScanSlot, empty** | **inset**: `surface-inset` + `--shadow-soft-inset` + 2 dp **dashed** `border-strong` (the only dashed thing, unchanged) | `state-pressed` fill | — | `state-hover` | flat, `disabled-*` | unchanged |
| **ScanSlot, filled / busy / error** | `surface` + 1 dp `border` (flat frame; the image is content); preview area `surface-inset` | — | — | — | — | unchanged |
| **Readout** | optional **instrument well**: the value, ledger and status line sit in a `surface-inset` panel, radius 10, padding 12 × 16, + `--shadow-soft-inset` + 1 dp `border` hairline. One well per Readout; on Home tiles only for the signature figure. `numeral-fg` on the well: Day 16.32, Dark 16.26 | — | — | — | — | Night: no well, no shadow (today's flat Readout) |
| **ProgressBar** | track `progress-track` (unchanged, flat); optional `--shadow-soft-inset` on the track only when the bar is ≥ 8 dp | — | — | — | — | unchanged |
| **Skeleton** | flat `divider` blocks (unchanged). Never soft | — | — | — | — | unchanged |
| **KeyValue, SectionHeader, EmptyState, Divider** | flat (content) | — | — | — | — | unchanged |

Rules that keep this calm:

- **One raised level per region.** A raised card holds flat content and, at most, raised keys and inset fields. Raised inside raised inside raised is the Dribbble tell. Cards are never nested (as today).
- **A long list is one container.** Rows never carry their own shadow. A register of 200 rows costs one shadow.
- **Shadows never animate on touch.** Swap them instantly on `:active` / `[aria-pressed]`. Keep the existing colour transitions at `--duration-1`. Animating `box-shadow` repaints every frame in the WebView. **One allowed exception, already in the motion agent's `src/design/motion.css` (rule "9 / 19 DeX mouse only")**: an interactive card transitions `box-shadow` at `--duration-1` on DeX pointer hover (one element at a time, mouse only, `data-motion="rich"`). Reconcile it at merge time: (1) its Day `var(--shadow-2)` becomes `--shadow-soft-raised-2` (automatic through the alias), and Dark gets the same soft hover instead of only a `border-strong` edge; Night keeps the border change; (2) add `[data-interactive]:active { transition-property: color, background-color, border-color; }` so the press into `--shadow-soft-pressed` stays an instant cut, not a 120 ms fade; (3) keep its 1 px lift on hover only, never on press (the press must sink, not rise).
- **The focus ring is untouched**: a 2 dp `focus-ring` `outline` with offset 2, drawn outside the shadow.

---

## 5. Contrast proof

Method as in DESIGN.md §4: WCAG 2.x relative luminance, computed by script (`proof.mjs`, from the same token list that drew the previews). Floors as in DESIGN.md: text 7.0 · 7.0 · 4.5; status text 7.0 · 4.5 · 4.5; faint 4.5 · 4.5 · 3.0; non-text 4.5 · 3.0 · 3.0 (Day · Dark · Night). The soft shadow colours are not in the table, because a shadow is never a boundary (rule above).

**Result: 80 pairs × 3 themes = 240 cells: 230 pass, 0 fail, 10 not applicable.** The 10 are `edge` in Night (Night uses `border-strong`, which is proven in rows 40–42) and the Night info bezel (by Night rule 6, info is a frameless #330000 block; its word on the block is row 75, 4.60).

Groups: **A** text on the new bg and surfaces; **B** edges and boundaries of interactive elements; **C** the focus ring against soft surfaces; **D** every status placard on every new surface.

| # | Group | Foreground | Background | Use | Floor (Day · Dark · Night) | Day | Dark | Night |
|---|---|---|---|---|---|---|---|---|
| 1 | A text | `text` | `bg` |  | text ≥ 7 · 7 · 4.5 | 16.32 ✓ | 14.64 ✓ | 4.85 ✓ |
| 2 | A text | `text` | `surface` |  | text ≥ 7 · 7 · 4.5 | 17.59 ✓ | 13.71 ✓ | 4.78 ✓ |
| 3 | A text | `text` | `surface-inset` |  | text ≥ 7 · 7 · 4.5 | 16.32 ✓ | 15.53 ✓ | 4.78 ✓ |
| 4 | A text | `text` | `surface-overlay` |  | text ≥ 7 · 7 · 4.5 | 17.92 ✓ | 12.64 ✓ | 4.73 ✓ |
| 5 | A text | `text-muted` | `bg` |  | text ≥ 7 · 7 · 4.5 | 7.87 ✓ | 9.72 ✓ | 4.71 ✓ |
| 6 | A text | `text-muted` | `surface` |  | text ≥ 7 · 7 · 4.5 | 8.48 ✓ | 9.10 ✓ | 4.65 ✓ |
| 7 | A text | `text-muted` | `surface-inset` |  | text ≥ 7 · 7 · 4.5 | 7.87 ✓ | 10.31 ✓ | 4.65 ✓ |
| 8 | A text | `text-muted` | `surface-overlay` |  | text ≥ 7 · 7 · 4.5 | 8.64 ✓ | 8.39 ✓ | 4.59 ✓ |
| 9 | A text | `accent-text` | `bg` |  | text ≥ 7 · 7 · 4.5 | 7.51 ✓ | 9.00 ✓ | 5.25 ✓ |
| 10 | A text | `accent-text` | `surface` |  | text ≥ 7 · 7 · 4.5 | 8.09 ✓ | 8.43 ✓ | 5.19 ✓ |
| 11 | A text | `accent-text` | `surface-inset` |  | text ≥ 7 · 7 · 4.5 | 7.51 ✓ | 9.55 ✓ | 5.19 ✓ |
| 12 | A text | `accent-text` | `surface-overlay` |  | text ≥ 7 · 7 · 4.5 | 8.25 ✓ | 7.77 ✓ | 5.12 ✓ |
| 13 | A text | `numeral-fg` | `bg` |  | text ≥ 7 · 7 · 4.5 | 16.32 ✓ | 15.32 ✓ | 5.25 ✓ |
| 14 | A text | `numeral-fg` | `surface` |  | text ≥ 7 · 7 · 4.5 | 17.59 ✓ | 14.35 ✓ | 5.19 ✓ |
| 15 | A text | `numeral-fg` | `surface-inset` |  | text ≥ 7 · 7 · 4.5 | 16.32 ✓ | 16.26 ✓ | 5.19 ✓ |
| 16 | A text | `numeral-fg` | `surface-overlay` |  | text ≥ 7 · 7 · 4.5 | 17.92 ✓ | 13.23 ✓ | 5.12 ✓ |
| 17 | A text | `text` | `state-pressed` | pressed row | text ≥ 7 · 7 · 4.5 | 14.76 ✓ | 10.78 ✓ | 4.64 ✓ |
| 18 | A text | `text-muted` | `state-pressed` | pressed row | text ≥ 7 · 7 · 4.5 | 7.12 ✓ | 7.15 ✓ | 4.51 ✓ |
| 19 | A text | `text-muted` | `state-hover` | DeX hover row | text ≥ 7 · 7 · 4.5 | 7.61 ✓ | 8.05 ✓ | 4.59 ✓ |
| 20 | A text | `accent-text` | `accent-muted` | selected nav well, tonal key | text ≥ 7 · 7 · 4.5 | 8.09 ✓ | 7.87 ✓ | 5.03 ✓ |
| 21 | A text | `accent-text` | `accent-muted-pressed` | tonal key pressed | text ≥ 7 · 7 · 4.5 | 7.40 ✓ | 7.06 ✓ | 4.60 ✓ |
| 22 | A text | `text` | `selection` | selected row | text ≥ 7 · 7 · 4.5 | 16.07 ✓ | 12.80 ✓ | 4.64 ✓ |
| 23 | A text | `text-faint` | `bg` | chevrons, meta | faint ≥ 4.5 · 4.5 · 3 | 4.67 ✓ | 5.76 ✓ | 3.68 ✓ |
| 24 | A text | `text-faint` | `surface` | chevrons, meta | faint ≥ 4.5 · 4.5 · 3 | 5.03 ✓ | 5.40 ✓ | 3.64 ✓ |
| 25 | A text | `text-faint` | `surface-inset` | chevrons, meta | faint ≥ 4.5 · 4.5 · 3 | 4.67 ✓ | 6.11 ✓ | 3.64 ✓ |
| 26 | A text | `text-faint` | `surface-overlay` | chevrons, meta | faint ≥ 4.5 · 4.5 · 3 | 5.12 ✓ | 4.97 ✓ | 3.59 ✓ |
| 27 | A text | `text-faint` | `state-hover` | chevron on hover row | faint ≥ 4.5 · 4.5 · 3 | 4.51 ✓ | 4.77 ✓ | 3.59 ✓ |
| 28 | A text | `action-fg` | `action-bg` | primary key | text ≥ 7 · 7 · 4.5 | 7.22 ✓ | 10.68 ✓ | 5.03 ✓ |
| 29 | A text | `action-fg` | `action-pressed` | primary key pressed | text ≥ 7 · 7 · 4.5 | 8.87 ✓ | 9.31 ✓ | 4.60 ✓ |
| 30 | A text | `on-accent` | `accent` | toggle check glyph | text ≥ 7 · 7 · 4.5 | 7.22 ✓ | 10.68 ✓ | 5.25 ✓ |
| 31 | A text | `status-overdue-fg` | `bg` | danger-ghost, field error | status ≥ 7 · 4.5 · 4.5 | 8.10 ✓ | 6.72 ✓ | 5.25 ✓ |
| 32 | A text | `status-overdue-fg` | `surface` | danger-ghost, field error | status ≥ 7 · 4.5 · 4.5 | 8.73 ✓ | 6.29 ✓ | 5.19 ✓ |
| 33 | A text | `status-overdue-fg` | `surface-overlay` | danger-ghost in sheet | status ≥ 7 · 4.5 · 4.5 | 8.89 ✓ | 5.80 ✓ | 5.12 ✓ |
| 34 | B edges | `edge` | `bg` | raised key / field / pill / toggle edge | nontext ≥ 4.5 · 3 · 3 | 4.67 ✓ | 4.37 ✓ | — |
| 35 | B edges | `edge` | `surface` | raised key / field / pill / toggle edge | nontext ≥ 4.5 · 3 · 3 | 5.03 ✓ | 4.10 ✓ | — |
| 36 | B edges | `edge` | `surface-inset` | raised key / field / pill / toggle edge | nontext ≥ 4.5 · 3 · 3 | 4.67 ✓ | 4.64 ✓ | — |
| 37 | B edges | `edge` | `surface-overlay` | raised key / field / pill / toggle edge | nontext ≥ 4.5 · 3 · 3 | 5.12 ✓ | 3.77 ✓ | — |
| 38 | B edges | `edge` | `accent-muted` | tonal key edge inside | nontext ≥ 4.5 · 3 · 3 | 5.03 ✓ | 3.82 ✓ | — |
| 39 | B edges | `edge` | `accent-muted-pressed` | tonal key edge, pressed | nontext ≥ 4.5 · 3 · 3 | 4.60 ✓ | 3.43 ✓ | — |
| 40 | B edges | `border-strong` | `bg` | scan-slot dashes, Night 2 dp frames | nontext ≥ 4.5 · 3 · 3 | 4.67 ✓ | 5.76 ✓ | 3.24 ✓ |
| 41 | B edges | `border-strong` | `surface` | scan-slot dashes, Night 2 dp frames | nontext ≥ 4.5 · 3 · 3 | 5.03 ✓ | 5.40 ✓ | 3.20 ✓ |
| 42 | B edges | `border-strong` | `surface-inset` | scan-slot dashes, Night 2 dp frames | nontext ≥ 4.5 · 3 · 3 | 4.67 ✓ | 6.11 ✓ | 3.20 ✓ |
| 43 | B edges | `accent` | `bg` | selected pill edge, focused field, checked toggle track | nontext ≥ 4.5 · 3 · 3 | 6.11 ✓ | 8.53 ✓ | 5.25 ✓ |
| 44 | B edges | `accent` | `surface` | selected pill edge, focused field, checked toggle track | nontext ≥ 4.5 · 3 · 3 | 6.59 ✓ | 7.99 ✓ | 5.19 ✓ |
| 45 | B edges | `accent` | `surface-inset` | selected pill edge, focused field, checked toggle track | nontext ≥ 4.5 · 3 · 3 | 6.11 ✓ | 9.06 ✓ | 5.19 ✓ |
| 46 | B edges | `action-border` | `bg` | primary key on page | nontext ≥ 4.5 · 3 · 3 | 6.11 ✓ | 8.53 ✓ | 5.25 ✓ |
| 47 | B edges | `action-border` | `surface` | primary key in card | nontext ≥ 4.5 · 3 · 3 | 6.59 ✓ | 7.99 ✓ | 5.19 ✓ |
| 48 | B edges | `action-border` | `surface-overlay` | primary key in sheet | nontext ≥ 4.5 · 3 · 3 | 6.71 ✓ | 7.37 ✓ | 5.12 ✓ |
| 49 | B edges | `on-accent` | `accent` | toggle knob on checked track | nontext ≥ 4.5 · 3 · 3 | 7.22 ✓ | 10.68 ✓ | 5.25 ✓ |
| 50 | B edges | `accent` | `progress-track` | progress fill on track | nontext ≥ 4.5 · 3 · 3 | 5.11 ✓ | 5.90 ✓ | 5.03 ✓ |
| 51 | C focus | `focus-ring` | `bg` | 2 dp ring, offset 2 | nontext ≥ 4.5 · 3 · 3 | 6.11 ✓ | 8.53 ✓ | 5.25 ✓ |
| 52 | C focus | `focus-ring` | `surface` | 2 dp ring, offset 2 | nontext ≥ 4.5 · 3 · 3 | 6.59 ✓ | 7.99 ✓ | 5.19 ✓ |
| 53 | C focus | `focus-ring` | `surface-inset` | 2 dp ring, offset 2 | nontext ≥ 4.5 · 3 · 3 | 6.11 ✓ | 9.06 ✓ | 5.19 ✓ |
| 54 | C focus | `focus-ring` | `surface-overlay` | 2 dp ring, offset 2 | nontext ≥ 4.5 · 3 · 3 | 6.71 ✓ | 7.37 ✓ | 5.12 ✓ |
| 55 | C focus | `focus-ring` | `accent-muted` | 2 dp ring, offset 2 | nontext ≥ 4.5 · 3 · 3 | 6.59 ✓ | 7.46 ✓ | 5.03 ✓ |
| 56 | C focus | `focus-ring` | `state-pressed` | 2 dp ring, offset 2 | nontext ≥ 4.5 · 3 · 3 | 5.53 ✓ | 6.28 ✓ | 5.03 ✓ |
| 57 | D status | `status-ok-fg` | `status-ok-bg` | tint placard word + icon | status ≥ 7 · 4.5 · 4.5 | 7.62 ✓ | 8.36 ✓ | 4.65 ✓ |
| 58 | D status | `status-ok-on-solid` | `status-ok-solid` | solid placard word + icon | status ≥ 7 · 4.5 · 4.5 | 7.02 ✓ | 7.02 ✓ | 5.03 ✓ |
| 59 | D status | `status-ok-border` | `bg` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 7.13 ✓ | 8.66 ✓ | 3.24 ✓ |
| 60 | D status | `status-ok-border` | `surface` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 7.68 ✓ | 8.11 ✓ | 3.20 ✓ |
| 61 | D status | `status-ok-border` | `surface-inset` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 7.13 ✓ | 9.18 ✓ | 3.20 ✓ |
| 62 | D status | `status-ok-border` | `surface-overlay` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 7.83 ✓ | 7.47 ✓ | 3.16 ✓ |
| 63 | D status | `status-due-fg` | `status-due-bg` | tint placard word + icon | status ≥ 7 · 4.5 · 4.5 | 8.16 ✓ | 8.49 ✓ | 5.03 ✓ |
| 64 | D status | `status-due-on-solid` | `status-due-solid` | solid placard word + icon | status ≥ 7 · 4.5 · 4.5 | 8.77 ✓ | 8.77 ✓ | 4.60 ✓ |
| 65 | D status | `status-due-border` | `bg` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 7.92 ✓ | 8.57 ✓ | 4.71 ✓ |
| 66 | D status | `status-due-border` | `surface` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 8.54 ✓ | 8.03 ✓ | 4.65 ✓ |
| 67 | D status | `status-due-border` | `surface-inset` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 7.92 ✓ | 9.10 ✓ | 4.65 ✓ |
| 68 | D status | `status-due-border` | `surface-overlay` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 8.70 ✓ | 7.40 ✓ | 4.59 ✓ |
| 69 | D status | `status-overdue-fg` | `status-overdue-bg` | tint placard word + icon | status ≥ 7 · 4.5 · 4.5 | 8.34 ✓ | 7.16 ✓ | 5.03 ✓ |
| 70 | D status | `status-overdue-on-solid` | `status-overdue-solid` | solid placard word + icon | status ≥ 7 · 4.5 · 4.5 | 7.87 ✓ | 7.87 ✓ | 5.25 ✓ |
| 71 | D status | `status-overdue-border` | `bg` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 8.10 ✓ | 6.72 ✓ | 5.25 ✓ |
| 72 | D status | `status-overdue-border` | `surface` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 8.73 ✓ | 6.29 ✓ | 5.19 ✓ |
| 73 | D status | `status-overdue-border` | `surface-inset` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 8.10 ✓ | 7.13 ✓ | 5.19 ✓ |
| 74 | D status | `status-overdue-border` | `surface-overlay` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 8.89 ✓ | 5.80 ✓ | 5.12 ✓ |
| 75 | D status | `status-info-fg` | `status-info-bg` | tint placard word + icon | status ≥ 7 · 4.5 · 4.5 | 7.34 ✓ | 6.89 ✓ | 4.60 ✓ |
| 76 | D status | `status-info-on-solid` | `status-info-solid` | solid placard word + icon | status ≥ 7 · 4.5 · 4.5 | 8.71 ✓ | 8.71 ✓ | 4.60 ✓ |
| 77 | D status | `status-info-border` | `bg` | bezel (Night info is a frameless #330000 block, rule 6) | nontext ≥ 4.5 · 3 · 3 | 7.38 ✓ | 11.85 ✓ | — |
| 78 | D status | `status-info-border` | `surface` | bezel (Night info is a frameless #330000 block, rule 6) | nontext ≥ 4.5 · 3 · 3 | 7.95 ✓ | 11.10 ✓ | — |
| 79 | D status | `status-info-border` | `surface-inset` | bezel (Night info is a frameless #330000 block, rule 6) | nontext ≥ 4.5 · 3 · 3 | 7.38 ✓ | 12.58 ✓ | — |
| 80 | D status | `status-info-border` | `surface-overlay` | bezel (Night info is a frameless #330000 block, rule 6) | nontext ≥ 4.5 · 3 · 3 | 8.10 ✓ | 10.23 ✓ | — |

**Values adjusted during the proof** (each was a classic or first-pass value that failed or sat too close to a floor):

| Candidate | Failed | Fixed to |
|---|---|---|
| Classic neumorphic base #E0E5EC as Day `bg` | `text-faint` 4.35 and `edge` 4.35 (< 4.5) | #E6EDF4 (4.67) |
| Day `bg` #DCE4ED (deeper inset look) | `accent-text` 6.91 (< 7) | rejected; inset = `bg` |
| Classic "no hard lines" (no edge, shadow-only keys) | key boundary 1.08–1.27:1 | 1 dp `edge` on every raised and inset control |
| Day `state-pressed` = text 12 % on new surface (#D4D9DF) | `text-muted` 6.54 (< 7) | #DCE2E8 (7.12) |
| Dark `state-pressed` = text 12 % on new surface (#31445A) | `text-muted` 6.33 (< 7) | #283C53 (7.15) |
| `text-faint` chevron on a pressed row | Day 4.22, Dark 4.24 (< 4.5) | chevron takes `text-muted` while pressed |
| Dark `edge` #71819A | 3.04 on the pressed tonal key (passes, no margin) | #7A8AA3 (3.43) |

**Lowest margins (re-run the proof before touching these):** Day `text-faint` and `edge` on `bg`/`surface-inset` 4.67; Day `text-faint` on `state-hover` 4.51; Day `edge` on `accent-muted-pressed` 4.60; Day `text-muted` on `state-pressed` 7.12; Dark `text-muted` on `state-pressed` 7.15; Dark `accent-text` on `accent-muted-pressed` 7.06; Dark `edge` on `accent-muted-pressed` 3.43.

**Glare cost (honest).** The tinted Day panel costs contrast compared with white cards. With the DESIGN.md veil model (a fraction of peak white added to both luminances):

| Day pair | Lab | +10 % | +20 % | +35 % | Was (white card) at +20 % |
|---|---|---|---|---|---|
| `text` on `surface` | 17.59 | 6.85 | 4.55 | 3.23 | 4.91 |
| `text-muted` on `surface` | 8.48 | 4.97 | 3.70 | 2.83 | 3.99 |
| `text-muted` in a field (`surface-inset`) | 7.87 | 4.64 | 3.48 | 2.68 | 3.99 |
| `accent-text` on `surface-inset` | 7.51 | 4.53 | 3.42 | 2.65 | 3.93 |
| `action-fg` on `action-bg` | 7.22 | 4.68 | 3.62 | 2.83 | 3.62 |
| `edge` 1 dp on `bg` | 4.67 | 3.40 | 2.79 | 2.29 | 3.20 (2 dp `border-strong` on white) |
| card face vs panel (`surface` vs `bg`) | 1.08 | 1.07 | 1.06 | 1.06 | — (shape is carried by the hairline + edge) |

Primary text stays above 4.5 under a 20 % veil, and the primary action is unchanged. Control edges drop from 3.20 to 2.79 at 20 %. The mitigation is in Risks §10.

---

## 6. Before → after: exact edits for `src/design/tokens.css`

Edit DESIGN.md's frontmatter colours, its §3 table, §3a composites and its "CSS implementation" block **in the same commit** (tokens.css says "edit both together").

**A. `@theme static` (Dark defaults):**

```
--color-bg: #07192F;              → #12263D;   /* navy, soft panel */
--color-bg-sunken: #010F24;       → #0E2137;
--color-surface: #0F2138;         → #162B44;
--color-surface-raised: #182B42;  → #162B44;
--color-surface-overlay: #22354D; → #1B314B;
--color-state-hover: #223248;     → #1F344C;
--color-state-pressed: #2B3B50;   → #283C53;
+ --color-surface-inset: #0E2137;  /* new: wells, fields, tracks */
+ --color-edge: #7A8AA3;           /* new: 1 dp edge of soft controls, >= 3.43:1 */
```

**B. `:root` (first paint, Dark):** add the six soft shadow tokens with the Dark values from §3. Keep `--shadow-1/2/3` as aliases: `--shadow-1: var(--shadow-soft-raised-1); --shadow-2: var(--shadow-soft-raised-2); --shadow-3: var(--shadow-soft-overlay);`.

**C. `[data-theme="day"]`:**

```
--color-bg: #EAF1F8;              → #E6EDF4;
--color-bg-sunken: #D1DAE5;       → #E6EDF4;
--color-surface: #FFFFFF;         → #F1F5F9;
--color-surface-raised: #FFFFFF;  → #F1F5F9;
--color-surface-overlay: #FFFFFF; → #F4F7FA;
--color-border: #D1DAE5;          → #CDD6E1;
--color-state-hover: #EBECED;     → #E4E9EE;
--color-state-pressed: #E1E2E4;   → #DCE2E8;
+ --color-surface-inset: #E6EDF4;
+ --color-edge: #606A74;
--shadow-1: 0 1px 2px …, 0 2px 8px …; → var(--shadow-soft-raised-1);
--shadow-2: 0 4px 16px …;             → var(--shadow-soft-raised-2);
--shadow-3: 0 12px 32px …;            → var(--shadow-soft-overlay);
+ --shadow-soft-raised-1: -3px -3px 6px rgb(255 255 255 / 0.95), 3px 3px 7px rgb(80 99 128 / 0.30);
+ --shadow-soft-raised-2: -5px -5px 12px rgb(255 255 255 / 1), 6px 6px 14px rgb(80 99 128 / 0.32);
+ --shadow-soft-inset: inset 2px 2px 4px rgb(80 99 128 / 0.26), inset -2px -2px 4px rgb(255 255 255 / 0.85);
+ --shadow-soft-pressed: inset 3px 3px 6px rgb(80 99 128 / 0.34), inset -1px -1px 2px rgb(255 255 255 / 0.60);
+ --shadow-soft-pressed-solid: inset 0 2px 5px rgb(3 15 29 / 0.40);
+ --shadow-soft-overlay: inset 0 1px 0 rgb(255 255 255 / 1), 0 12px 32px rgb(3 15 29 / 0.24);
```

**D. `[data-theme="dark"]`:** the same colour edits as A. Replace `--shadow-1/2/3: 0 0 #0000` with the aliases, and add:

```
+ --shadow-soft-raised-1: -2px -2px 5px rgb(56 84 120 / 0.60), 3px 3px 7px rgb(2 9 20 / 0.65);
+ --shadow-soft-raised-2: -4px -4px 10px rgb(56 84 120 / 0.60), 6px 6px 14px rgb(2 9 20 / 0.75);
+ --shadow-soft-inset: inset 2px 2px 4px rgb(2 9 20 / 0.60), inset -1px -1px 3px rgb(56 84 120 / 0.50);
+ --shadow-soft-pressed: inset 3px 3px 6px rgb(2 9 20 / 0.70), inset -1px -1px 2px rgb(56 84 120 / 0.50);
+ --shadow-soft-pressed-solid: inset 0 2px 5px rgb(2 9 20 / 0.55);
+ --shadow-soft-overlay: inset 0 1px 0 rgb(56 84 120 / 1), 0 12px 32px rgb(2 9 20 / 0.60);
```

**E. `[data-theme="night"]`:** colours unchanged except the two new tokens. Shadows all transparent:

```
+ --color-surface-inset: #0A0000;  /* = surface, today's field fill */
+ --color-edge: #C00000;           /* = border-strong; Night controls keep 2 dp */
+ --shadow-soft-raised-1: 0 0 #0000; --shadow-soft-raised-2: 0 0 #0000;
+ --shadow-soft-inset: 0 0 #0000; --shadow-soft-pressed: 0 0 #0000;
+ --shadow-soft-pressed-solid: 0 0 #0000; --shadow-soft-overlay: 0 0 #0000;
```

The Night palette unit test (`#RR0000` or black only) must keep passing. `#0000` is the transparent shorthand already used by `--shadow-1/2/3` today. Confirm the test still accepts it for the new names.

**F. Component class changes** (for the implementer's checklist; the tokens resolve per theme, so components never branch on the theme except where Night keeps today's frame):

- `styles.ts`: add `softRaised = 'shadow-(--shadow-soft-raised-1) active:shadow-(--shadow-soft-pressed)'`, `softInset = 'shadow-(--shadow-soft-inset)'`. `fieldBoxClass`: `border-2 border-border-strong bg-surface` → `border border-edge bg-surface-inset shadow-(--shadow-soft-inset) night:border-2 night:border-border-strong`; focus keeps 2 dp `accent` (compensate padding by 1 px so the text does not shift).
- `Button.tsx`: `border-2` → `border` in Day/Dark (`night:border-2` keeps Night frames); primary/danger add `shadow-(--shadow-soft-raised-1) active:shadow-(--shadow-soft-pressed-solid)`; secondary → `bg-surface-raised border-edge` + soft raised/pressed + `active:bg-surface-inset`; tonal adds `border-edge` + soft raised/pressed; `danger` ring → border. Disabled: `shadow-none` (or `0 0 #0000`).
- `Card.tsx` `ELEVATION`: 1 → `border border-border shadow-(--shadow-soft-raised-1)`; 2 → `shadow-(--shadow-soft-raised-2)`; interactive: `active:bg-surface-inset active:shadow-(--shadow-soft-pressed)`, `hover:shadow-(--shadow-soft-raised-2)`; header chevron `group-active/card:text-text-muted`.
- `ListItem.tsx` `ListGroup`: `shadow-(--shadow-1)` → `shadow-(--shadow-soft-raised-1)`. Rows unchanged, plus chevron `group-active:text-text-muted`.
- `Toggle.tsx`: track `border-2` → `border border-edge bg-surface-inset shadow-(--shadow-soft-inset)`; checked `shadow-(--shadow-soft-pressed-solid)`; knob unchecked `bg-surface-raised border border-edge shadow-(--shadow-soft-raised-1)` (Night keeps `bg-border-strong`).
- `Segmented.tsx`: container → `bg-surface-inset shadow-(--shadow-soft-inset) border border-edge` (track look: `border-border`); selected (both looks) → `bg-surface-raised border border-edge shadow-(--shadow-soft-raised-1) text-accent-text` (+ `Check` in default); remove `dark:ring-1 dark:ring-border` and Day `shadow-(--shadow-1)`; Night classes unchanged.
- `FilterPill.tsx`: `border-2 border-border-strong bg-surface` → `border border-edge bg-surface-raised shadow-(--shadow-soft-raised-1)`; selected → `border-accent bg-surface-inset shadow-(--shadow-soft-pressed) text-accent-text` + `Check`; Night keeps `night:border-2 night:bg-accent-muted`.
- `Tag.tsx`: `border-border bg-bg-sunken day:bg-bg` → `border-border-strong bg-transparent night:border-border`.
- `ScanSlot.tsx` empty: `bg-surface` → `bg-surface-inset shadow-(--shadow-soft-inset)`.
- `Modal.tsx`: `shadow-(--shadow-3)` → `shadow-(--shadow-soft-overlay)`.
- `BottomNav.tsx`: `border-t border-border bg-surface` → `border-t border-divider bg-bg`; active well `bg-accent-muted shadow-(--shadow-soft-pressed)`.
- `NavRail.tsx`: `bg-bg-sunken` → `bg-bg` (Night: `night:bg-bg-sunken`, both black); active well as BottomNav.
- `TopBar.tsx`: scrolled `bg-surface shadow-(--shadow-1)` → `bg-bg border-divider` (no shadow).
- `Numeral`/Readout: add an `instrumentWell` prop (default off) rendering the inset panel from §4.
- `PinKeypad` / pad keys: as secondary key.

---

## 7. What the previews show

Rendered with the exact tokens above (Atkinson fonts from `node_modules`), at 2× device scale with Playwright, looked at, and iterated four times. Changes between rounds: v1 → v2 added the dark-only pressed shadow for filled keys, shrank the light inner layer and strengthened the Dark highlight. v2 → v3 calmed the Day nav well (`selection` → `accent-muted`) and added the Day card hairline. v3 → v4 lightened the Dark `edge` for margin and kept `border`/`divider` at their current values.

| File | Content |
|---|---|
| `/tmp/claude-0/s/614090061852/scratchpad/soft/soft-all.png` | Day · Dark · Night side by side (Night column approximates today's flat Night) |
| `/tmp/claude-0/s/614090061852/scratchpad/soft/soft-day.png` | Full Day column: app bar + theme track, Readout card with instrument well, interactive card rest/pressed, list container with a pressed row, tint and solid placards, Tag, primary/secondary/tonal rest and pressed, ghost, danger-ghost, field, search, focused field, toggle off/on, filter pills, segmented, scan slot, sheet over scrim, bottom nav |
| `/tmp/claude-0/s/614090061852/scratchpad/soft/soft-dark.png` | The same in Dark |
| `/tmp/claude-0/s/614090061852/scratchpad/soft/soft-night.png` | The same in Night: flat, red on black, hairlines, no shadows |
| `/tmp/claude-0/s/614090061852/scratchpad/soft/soft-day-top.png`, `soft-dark-top.png` | Close-up: theme track, Readout well, cards |
| `/tmp/claude-0/s/614090061852/scratchpad/soft/soft-day-controls.png`, `soft-dark-controls.png` | Close-up: placards, buttons rest vs pressed |
| `/tmp/claude-0/s/614090061852/scratchpad/soft/soft-day-bottom.png`, `soft-dark-bottom.png` | Close-up: pills, segmented, scan slot, sheet, nav |
| `/tmp/claude-0/s/614090061852/scratchpad/soft/soft-day-glare20.png` | Day under a simulated 20 % glare veil: shadows gone, edges and placards still define every control |

Generator and proof (re-runnable): `tokens.mjs` (single source), `build.mjs` → `preview.html`, `shot.mjs` / `crop.mjs` / `glare.mjs` (Playwright), `proof.mjs` → `proof.md`, all in `/tmp/claude-0/s/614090061852/scratchpad/soft/`. The scratchpad can be cleared, so copy anything worth keeping.

What to look for: the keys read as pressable before you read their labels. Pressed keys visibly sink. Placards are the only saturated objects on the panel and the eye lands on them first. The Readout sits in a recessed instrument window. Nothing glows.

---

## 8. Night

Night does not change. Every soft token is `0 0 #0000`. `surface-inset` = #0A0000 (today's field fill) and `edge` = #C00000 (= `border-strong`). Components keep their existing `night:` classes: 2 dp frames, `selection-edge`, the red-frame primary, black wells. No highlight, no gradient and no light added. Night rules 1–12 are untouched. The DOM G = B = 0 check passes trivially, because no new colour reaches Night.

---

## 9. Do / Don't

**Do**

- Give every pressable thing a raised shape **and** an edge or solid fill at the non-text floor.
- Press in: raised → inset, instantly, with the existing haptic.
- Put a whole list in one raised container with hairline dividers.
- Keep wells for entry (fields, search), for things that slide (toggle, segmented, theme track) and for the one figure that matters (the Readout well).
- Keep status as the solid or tinted placard with its bezel, icon and word: flat, saturated, unmistakable on the matte panel.
- Keep Night flat.
- Re-run `proof.mjs` (or DESIGN.md's generator) after any surface change.

**Don't**

- Don't let a shadow be the only boundary of a control (UUPM Neumorphism's "no hard lines").
- Don't emboss status, Tags or notices, and never make a placard the panel colour.
- Don't stack raised on raised on raised. Never more than two shadow layers on an element, and never a Tailwind `ring` on a soft element in Day or Dark.
- Don't animate `box-shadow`, use `filter: blur()` or `backdrop-filter`, or put a shadow on each list row.
- Don't use gradients for "convexity" (UUPM's `linear-gradient(145deg, …)` hint), `transform: scale` on press (UUPM's 0.97, which DESIGN.md bans), pastel tints or a second accent.
- Don't use a light shadow on a saturated fill (it reads as glow), or an outer highlight over a scrim.
- Don't apply soft shadows in Night, to disabled controls, or to Skeleton blocks.

**Anti-patterns avoided**

| Source | Anti-pattern | How this spec avoids it |
|---|---|---|
| UUPM `Neumorphism` | "Do not use for … high-contrast required"; accessibility risk high | Follows `Soft UI Evolution` instead: measured contrast (230/230 cells), visible focus, edges |
| UUPM `Neumorphism` | Pastel palette, `linear-gradient` surfaces, 2–3 shadow layers, `scale` on press | Brand navy and teal only, no gradients, ≤ 2 layers, no scale |
| UUPM `Neumorphism (Mobile)` | `not-recommended` for dark mode | Dark gets a lifted navy panel so the depth reads, plus edges; Night has no soft look at all |
| UUPM pro-rules | Icon/boundary contrast ≥ 3:1; stable press states without layout shift; elevation scale consistent | Edges ≥ 3.43 (Dark) / 4.60 (Day); shadow swap only, bounds fixed; one six-token scale |
| UUPM quick-reference `blur-purpose` | Blur as decoration | No filter blur, no backdrop-filter |
| Impeccable craft-floor | "Soft-shadowed rounded rectangles standing in for content" | Shape follows affordance; static content is flat; no empty decorative tiles |
| Impeccable craft-floor | "Glass and blur as decoration" | None |
| Impeccable craft-floor | "Zero-offset coloured halos are decoration"; "shadows carry an offset and soft blur" | Every shadow is offset, panel-hued and soft; no halos; no accent or status shadows |
| Impeccable craft-floor | "A bar down one side … inset shadow" | Inset shadows are always all-round wells, never a one-sided bar; status keeps full frames |
| Impeccable craft-floor | "Light or dark picked by category" | Themes are still chosen by scene; the soft look only skins Day and Dark |
| Impeccable craft-floor | Hard offset shadows outside neobrutalism | None |
| Impeccable SKILL "the brief wins" | — | The owner's soft-surface brief is honoured; the owner's hard constraints win where they collide |
| DESIGN.md | Status as colour alone; opacity-disabled; nested cards | Unchanged bans; disabled is flat, not faded |

---

## 10. Risks

| Risk | Detail | Mitigation |
|---|---|---|
| **Sunlight: shadows vanish** | Under a 20 % veil the white highlight disappears and the dark shadow halves. The panel then reads as flat. | By design: every boundary is an edge or a fill, and the glare render confirms controls stay findable. Card hairlines stay in Day. |
| **Sunlight: thinner outlines** | The 1 dp `edge` at 4.67 falls to 2.79 under a 20 % veil, while today's 2 dp `border-strong` on white falls to 3.20. Tinted cards also cost ~0.3 of ratio on muted text under glare (3.70 vs 3.99). | On the first bridge-wing check (S25 Ultra, full brightness, noon): if fields are hard to find, set **Day fields and search to a 2 dp `edge`** (no token change; `day:border-2`). If muted text struggles, Day `surface` can go back toward white (#F6F9FC) with only the highlight getting weaker. Do not darken `bg`: it is the binding constraint. |
| **Sunlight: the light-from-top-left convention** | In landscape on the tablet, or for a left-handed hold, real light comes from anywhere. | The shadows are small (≤ 6 px offset) and secondary to the edge. The direction is a convention, not a simulation. |
| **WebView cost: paint** | `box-shadow` with blur is painted on the CPU or GPU raster per element; ~10 raised cards plus their keys on Home is fine, but per-row shadows in a 200-row register would not be. | One container per list; blur ≤ 14 px; ≤ 2 layers; no shadow on rows, skeletons or table cells. Measure the Documents register (50+ rows) and Home with Chrome remote DevTools (Rendering › Paint flashing, Performance) on the S25 Ultra at 120 Hz. Budget: no dropped frames while flinging. |
| **WebView cost: animation** | Transitions on `box-shadow` repaint every frame. | Shadow swaps are instant; only colours transition (as today). Sheets animate `transform`, so the overlay shadow is painted once on a promoted layer. |
| **WebView cost: inset shadows on scrolled fields** | Long forms (sea service, documents) have 10–20 fields, each with an inset shadow. | Acceptable at a 4 px blur. If profiling shows jank, drop the light layer of `--shadow-soft-inset` (one layer) before touching anything else. |
| **Ring composition** | Tailwind rings add a box-shadow layer; ring + soft shadow = 3 layers, and a bare `none` in a token voids the ring. | Edges use `border`; Night tokens use `0 0 #0000`; the `danger` ring becomes a border. |
| **Night leakage** | A soft token added without a Night value would fall back to the `:root` Dark value: blue-tinted shadows at 03:00. | Every soft token is defined in the Night block as `0 0 #0000`. The palette unit test plus the Playwright Night pixel scan (G = B = 0) catch any leak. Add the six new names to the test's expectations. |
| **Night: no soft "pressed"** | Pressed in Night is the fill step only (`state-pressed` / `action-pressed`), as today. | Unchanged behaviour, plus haptics. Night rule 7 keeps shape and position as the accent. |
| **Dark identity shift** | `bg` moves from #07192F to #12263D; the app reads a step lighter in the cabin. | Still deep navy; text ratios stay 9–16:1. If the owner wants the old depth, #0D2036 still works (`text-faint` 6.18) with slightly weaker shadows. |
| **Parallel edits** | While this spec was written, other agents had uncommitted changes in `Button`, `FilterPill`, `Segmented`, `ListItem`, `Modal`, `ThemeSwitcher` and new `src/design/motion.css`. The class strings quoted in §6F were read before those changes landed. | Apply §6F by intent (token → state), not by literal string replacement; re-read each component first. |
| **Visual debt mid-migration** | Half-migrated screens mix flat white cards and soft keys. | Ship tokens and components in one batch (the `--shadow-1/2/3` aliases make untouched call sites adopt the soft look automatically); run DESIGN.md pre-flight check 11 on all three themes afterwards. |
