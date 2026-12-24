# Soft-surface direction: "The Instrument Panel"

Status: **superseded on 24 Dec 2026** by the blue, always-light look (`DESIGN.md`, `docs/scope-change-2026-12-24.md`). Kept for the record; do not build from it.

Original status: proposed spec. Owner requests: "Use neomorphism or soft surface UI", then "Implement these also. Avoid AI slop." (`docs/design/craft-rules.md`, sections A–F, binding). Where the craft rules and this spec touch the same thing, this spec implements the craft rule and cites it, for example "(C7)".

**In one line:** Day and Dark become one matte, navy-tinted panel lit from the top-left. Pressable things are raised keys with a crisp 1 dp edge. Inputs and tracks are inset wells. Content sits flat on the panel. Status placards, Night red and every contrast floor stay as they are.

---

## 1. Rationale

The owner wants a soft, tactile surface. The product also needs sunlight legibility, a red-only Night theme and status that never relies on colour. Classic neumorphism fails all three. The UI UX Pro Max (UUPM) `Neumorphism` row (style #2) lists **"Do Not Use For: complex apps, critical accessibility, data-heavy dashboards, high-contrast required"** and **accessibility risk: high**. Its "no hard lines" rule and its pastel palette are the reason. Measured on its own reference palette, muted text `#6B7280` on `#E0E5EC` is 3.82:1, the accent `#6C63FF` is 3.41:1, and the white highlight that is meant to draw the shape is 1.27:1.

The direction here follows UUPM's **`Soft UI Evolution`** row (#19: "softer than flat, clearer than neumorphism; measured contrast; focus visible"; risk low). It is applied as a **quality hardware instrument panel** (E1 aesthetic-usability, F12 overall appeal): a matte, single-hue panel; keys that stand slightly proud, each with a machined edge; recessed wells for entry and for readouts. Physical panels earn their depth because the depth tells you what you can press. That is the only reason depth exists here.

### 1a. The affordance grammar (binding in Day and Dark)

| Shape | Means | Gets |
|---|---|---|
| **Raised** | Pressable | `--shadow-soft-raised-1`, a 1 dp `edge` (or a solid fill ≥ the non-text floor), a lit `surface-raised` face |
| **Inset** | Enter a value, or a track or well something sits in | `surface-inset` fill, `--shadow-soft-inset`, a 1 dp `edge` when it is a control |
| **Flat** | Content: text, page intros, notes, placards, tags, ghost actions | No shadow. A hairline at most |
| **Pressed** | A raised key while held | Raised → inset (`--shadow-soft-pressed`, or `--shadow-soft-pressed-solid` on filled keys) **plus scale 0.97** on tablets (A1, F1). See §7 |

A soft shadow **never** defines a control on its own. Every interactive boundary keeps an edge or a fill at the DESIGN.md non-text floor (Day 4.5, Dark 3.0, Night 3.0). That is stricter than the owner's 3:1 in Day. The shadow adds shape on top. When glare washes the shadow out, the edge still holds (see the glare preview).

### 1b. How this amends DESIGN.md

There is no sentence in DESIGN.md that literally says "no faked physicality". The rule lives in the places below. Each is amended as follows.

| DESIGN.md location | Current text (abridged) | Amended to |
|---|---|---|
| Overview › Key Characteristics, last bullet | "Flat and tonal: soft shadows only in Day; hairlines in Dark and Night; no glow anywhere." | "Soft instrument panel in Day and Dark: a matte navy-tinted panel lit from the top-left, raised keys and inset wells, each control with a crisp edge; content flat on the panel. Night stays flat (red on black, hairlines). No glow anywhere." |
| §1 Scene, Day bullet | "white cards, near-black text, heavier strokes (body weight 500), 2 dp control outlines" | "a matte slate panel (`bg` #E6EDF4) with lit, lighter raised surfaces (#F1F5F9), near-black text, a 1 dp `edge` (≥ 4.5:1) on every control. 2 dp is kept for focus, error, focused fields and every Night frame." Body weight follows craft rule C3 (see the Typography owner). |
| §3 Status, "lamp colours" bullet | "`status-*-solid` is identical in Day and Dark … a lamp does not change colour with the room" | "Status solids are lamp colours, **dimmed in Dark** (C16): a bridge panel's lamps go to a lower, less saturated setting in a dark room. Day #006128 / #EBA002 / #A50C1C / #3E4C61; Dark #1B6533 / #E6A232 / #9F2024 / #3F4C5F. Fill tier still leads, then icon, then word, then hue." |
| §6b Elevation | "Depth is tonal first. Shadows exist only in Day… Dark is tonal only… Night uses hairlines only." | Replace with §2–§5 of this spec: one top-left light, key + ambient shadows in Day and Dark, hairlines only in Night. |
| §6b The No-Glow Rule | "No zero-offset halos, no coloured shadows and no blur in any theme." | "**The No-Glow Rule.** No layer of any shadow is lighter than the surface it falls on: nothing emits light. No accent- or status-coloured shadows. No `filter: blur()`, no `backdrop-filter`, no noise or dither texture, in any theme. Shadows are navy-tinted, two layers (key + ambient), blur ≤ 20 px, all cast from one top-left light. Night has no shadows at all. A bright edge at night is light pollution, not elevation." |
| §6c Borders, second bullet | "2 dp `border-strong` for control outlines: fields, outlined buttons, checkboxes, the segmented-control container, pills" | "Day and Dark: **1 dp `edge`** for raised keys, inset fields, pills, toggles and segmented tracks (Day 4.60–5.12, Dark 3.43–4.64). Checkboxes and radio rings keep 2 dp `border-strong`, because they are too small to carry shape. **Night: 2 dp `border-strong` everywhere it is today**, unchanged." |
| §7 State grammar, `pressed` row | "… No scale transform, no layout change, bounds never move." | "Raised keys go raised → inset (§7 of soft-surface.md) instantly, and on tablets (`data-motion="rich"`) also scale to 0.97 over `--duration-1` (A1). The layout box never moves; the transform does not reflow. Pad and PIN keys never scale (A6). Rows inside a container use the fill only." |
| §7 State grammar, `disabled` row | (unchanged text) | Add: "Disabled controls are **flat**: no soft shadow, because a flat control is not pressable." |
| Do's and Don'ts | (add) | §12 and §13 of this spec. |

Everything else in DESIGN.md stands: the status placard, Night red rules 1–12, typography, 48 dp targets, motion and the literal-colour lint.

---

## 2. Light model: one source, top-left (F11, C7)

- **One light, top-left, for the whole app.** The light falls from up and to the left on every screen, in every component, in Day and Dark. No component casts toward a different side, and nothing tilts in 3D (F11).
- **Two layers per shadow (C7), never more:**
  - **Key**: the directional shadow the top-left light casts down and to the right (positive x and y offsets, soft blur).
  - **Ambient**: the soft contact shadow directly beneath (x = 0, small y, small blur) that seats the object on the panel.
- **No light layer.** Classic neumorphism draws a white (or light-navy) shadow at the top-left. Here the highlight comes from the **lit face** instead: raised surfaces are lighter than the panel (Day #F1F5F9 on #E6EDF4; Dark #162B44 on #12263D). So no shadow layer emits light, which keeps the No-Glow Rule (D11) strict in Dark, where a lighter-navy halo can read as a glow.
- **Inset follows the same light.** A well is lit from the same top-left source, so its inner shadow falls on its top-left inner wall (positive inset offsets), with an ambient inner contact line.
- **Night: no light model.** No shadows. Hairlines only.

---

## 3. Colours: a navy-tinted, same-hue panel

Neutrals are navy-tinted cool greys everywhere: no pure grey, no cream, beige or warm off-white (C4, D4). Brand stays: Day is a cool slate-navy tint, Dark is deep navy, and teal is the only accent (C12).

### 3a. Surfaces, edges and composites

| Role | Token | Day | Dark | Night (unchanged unless noted) |
|---|---|---|---|---|
| Panel (window) | `bg` | **#E6EDF4** (was #EAF1F8) | **#12263D** (was #07192F) | #000000 |
| Lit raised face: cards, list containers, keys | `surface` | **#F1F5F9** (was #FFFFFF) | **#162B44** (was #0F2138) | #0A0000 |
| Lit raised face: pad keys, knobs, selected segment | `surface-raised` | **#F1F5F9** (was #FFFFFF) | **#162B44** (was #182B42) | #120000 |
| Inset well: fields, tracks, readout well, scan slot | `surface-inset` **(new)** | **#E6EDF4** (= `bg`) | **#0E2137** | **#0A0000** (new; = today's field fill) |
| Overlay face: sheets, dialogs, menus | `surface-overlay` | **#F4F7FA** (was #FFFFFF) | **#1B314B** (was #22354D) | #120000 |
| Sunken (legacy uses) | `bg-sunken` | **#E6EDF4** (was #D1DAE5) | **#0E2137** (was #010F24) | #000000 |
| Control edge | `edge` **(new)** | **#606A74** (= `border-strong`) | **#7A8AA3** | **#C00000** (new; = `border-strong`) |
| Hairline | `border` | **#CDD6E1** (was #D1DAE5) | #2D415A | #5C0000 |
| Divider | `divider` | #D1DAE5 | #2D415A | #5C0000 |
| Hover composite (DeX) | `state-hover` | **#E4E9EE** (was #EBECED) | **#1F344C** (was #223248) | #120000 |
| Pressed composite (rows) | `state-pressed` | **#DCE2E8** (was #E1E2E4) | **#283C53** (was #2B3B50) | #1A0000 |
| Shadow colour (key and ambient) | in shadow tokens | `rgb(48 68 100)` navy-slate; `rgb(3 15 29)` for overlays and filled keys | `rgb(2 9 20)` navy-black | none |

Why these values:

- **Day `bg` #E6EDF4 is the binding constraint.** It is light enough for `text-faint` (4.67, floor 4.5), `accent-text` (7.51, floor 7) and `status-ok-fg` (7.13) on it. The classic neumorphic base #E0E5EC would fail `text-faint` (4.35) and `edge` (4.35), so it was rejected. #DCE4ED would fail `accent-text` (6.91).
- **Day `surface-inset` = `bg`.** An inset well shows the panel through the cut. Making it darker drops `accent-text` below 7. The inset shadow and the edge carry the recess.
- **Day `surface` #F1F5F9, not white.** The raised face is the lit panel: the same hue at higher lightness. It carries the highlight that a neumorphic white shadow would otherwise draw (§2).
- **Dark `bg` lifted from #07192F to #12263D.** On near-black navy the key shadow has nowhere to go. #12263D is still deep navy, and all Dark text keeps ≥ 7:1 (`text-muted` 9.72 on bg).
- **Dark `edge` #7A8AA3.** It is calmer than `border-strong` #95A0AB (a 1 dp line at 6:1 reads as wire on navy) and still ≥ 3.43:1 on every surface it touches.
- **State composites recomputed.** "Text 12 % over surface" gives Day #D4D9DF (`text-muted` 6.54, **fails**) and Dark #31445A (6.33, **fails**). So pressed was set to #DCE2E8 (7.12) and #283C53 (7.15). Hover was chosen so the `text-faint` chevron stays ≥ 4.5. **On a pressed fill, chevrons switch to `text-muted`.**

### 3b. Muted accent and status in Dark (C16)

In Dark, accent and status hues are desaturated in OKLCH, with lightness held, and then re-proven against the floors:
- the accent family: chroma × 0.80
- status text, borders and tints: × 0.85
- status solids ("lamps"): × 0.90, so the overdue lamp stays the most salient object (E3)

| Token (Dark) | Was | Now |
|---|---|---|
| `accent`, `action-bg`, `action-border`, `focus-ring`, `progress-fill` | #56D3D7 | **#73CFD2** |
| `accent-pressed`, `action-pressed` | #46C6CA | **#66C2C5** |
| `accent-text` | #5ED8DC | **#7FD9DC** (× 0.80, then +0.015 L: the plain mute gave 6.995 on `accent-muted-pressed`) |
| `accent-muted`, `selection` | #023537 | **#113435** |
| `accent-muted-pressed` | #043D40 | **#153C3E** |
| `status-ok-fg` / `-border` · `-bg` · `-solid` | #75D78D · #0C2E16 · #09672E | **#83D495 · #122D19 · #1B6533** |
| `status-due-fg` / `-border` · `-bg` · `-solid` | #FCB442 · #352206 · #EBA002 | **#F4B75E · #33230D · #E6A232** |
| `status-overdue-fg` / `-border` · `-bg` · `-solid` | #FF8A82 · #3D110F · #A50C1C | **#F59189 · #391512 · #9F2024** |
| `status-info-fg` / `-border` · `-bg` · `-solid` | #D9E3F4 · #324A72 · #3E4C61 | **#DAE3F1 · #364A6C · #3F4C5F** |

Night is governed by its own law and is not muted (C16).

### 3c. Tinted text on colour (C9)

Text and glyphs on a coloured fill are a tint of that fill's hue: OKLCH L 0.975, C 0.022 for light text, and L 0.19, C 0.045 for dark text, both at the fill's hue. They are never pure white or black. Where the tint could not meet the floor on today's fill, the **fill** was darkened by the minimum, instead of falling back to white.

| Pair | Day | Dark |
|---|---|---|
| `action-fg` on `action-bg` (primary key) | **#E7FCFC** on **#035C5F** (fill was #0C6164; white on it was 7.22, a tint was 7.06, so the fill darkened 3 OKLCH-L steps) = 7.31 | **#00191B** on #73CFD2 = 10.03 |
| `action-fg` on `action-pressed` | #E7FCFC on #005355 = 8.33 | #00191B on #66C2C5 = 8.74 |
| `on-accent` (Check glyph on checkbox, teal knob, done step) | **#E7FCFC** on `accent` #0C6164 = 6.78 (glyph: non-text floor 4.5) | **#00191B** = 10.03 |
| `status-ok-on-solid` | **#EDFBEF** on **#006128** (fill was #09672E, where the tint misses 7) = 7.17 | #EDFBEF on #1B6533 = 6.65 |
| `status-due-on-solid` | **#1F1000** on #EBA002 = 8.44 | #1F1000 on #E6A232 = 8.46 |
| `status-overdue-on-solid` | **#FFF2EF** on #A50C1C = 7.19 | #FFF2EF on #9F2024 = 7.09 |
| `status-info-on-solid` | **#EEF8FF** on #3E4C61 = 8.09 | #EEF8FF on #3F4C5F = 8.09 |
| `text-inverse` on `surface-inverse` (snackbar) | **#EDF8FF** on #07192F = 16.37 | #010F24 (navy, unchanged) |
| Tint placards, tonal keys, selected wells | Already hue-tinted (`status-*-fg` on `status-*-bg`, `accent-text` on `accent-muted`); unchanged | same |

Day `accent` itself (#0C6164: focus ring, checked marks, selected pill edge) is unchanged. Only the primary key's fill moved, so the primary is the darkest, most solid teal object on the screen (E3).

---

## 4. Shadow tokens (key + ambient)

Max two layers per element, including any ring (§4a). Blur ≤ 20 px. Night is `0 0 #0000` for every token: the transparent "no shadow" that still composes with Tailwind rings. A bare `none` voids the whole list (DESIGN.md §6b).

| Token | Day (key, ambient) | Dark (key, ambient) | Night | Use |
|---|---|---|---|---|
| `--shadow-soft-raised-1` | `3px 4px 10px rgb(48 68 100 / 0.16), 0 1px 2px rgb(48 68 100 / 0.20)` | `3px 4px 10px rgb(2 9 20 / 0.45), 0 1px 2px rgb(2 9 20 / 0.55)` | `0 0 #0000` | Cards, list containers, keys at rest, knobs, selected segment |
| `--shadow-soft-raised-2` | `5px 8px 20px rgb(48 68 100 / 0.20), 0 2px 4px rgb(48 68 100 / 0.16)` | `5px 8px 20px rgb(2 9 20 / 0.55), 0 2px 4px rgb(2 9 20 / 0.45)` | `0 0 #0000` | FAB at rest; lifted items (A18); interactive card hover (DeX) |
| `--shadow-soft-inset` | `inset 2px 3px 5px rgb(48 68 100 / 0.20), inset 0 1px 1px rgb(48 68 100 / 0.12)` | `inset 2px 3px 5px rgb(2 9 20 / 0.55), inset 0 1px 1px rgb(2 9 20 / 0.40)` | `0 0 #0000` | Fields, search, toggle and segmented tracks, theme track, readout well, scan slot |
| `--shadow-soft-pressed` | `inset 3px 4px 7px rgb(48 68 100 / 0.26), inset 0 1px 2px rgb(48 68 100 / 0.18)` | `inset 3px 4px 7px rgb(2 9 20 / 0.65), inset 0 1px 2px rgb(2 9 20 / 0.45)` | `0 0 #0000` | Neutral and tonal keys while held; selected FilterPill; selected nav well |
| `--shadow-soft-pressed-solid` | `inset 2px 3px 5px rgb(3 15 29 / 0.32), inset 0 1px 1px rgb(3 15 29 / 0.30)` | `inset 2px 3px 5px rgb(2 9 20 / 0.45), inset 0 1px 1px rgb(2 9 20 / 0.40)` | `0 0 #0000` | Filled keys while held: primary, danger |
| `--shadow-soft-overlay` | `0 16px 36px rgb(3 15 29 / 0.22), 0 2px 6px rgb(3 15 29 / 0.12)` | `0 16px 36px rgb(2 9 20 / 0.60), 0 2px 6px rgb(2 9 20 / 0.40)` | `0 0 #0000` (Night keeps its 1 dp `border-strong` edge) | Sheets, dialogs, menus, the snackbar. Overlays sit above the panel on the scrim; their key falls straight down |

History, for the reviewer. The first draft used the classic neumorphic pair: a white or light-navy highlight layer plus a dark layer. The previews showed that a light layer on a saturated fill reads as a glow, and that over the scrim it paints a light haze. Craft rule C7 then fixed the pair as **key + ambient**. Moving the highlight into the lit face satisfies C7, D11 and the owner's "no added light" at once.

### 4a. Composition and retirement

- **Draw edges with `border`, never `ring`**, on soft elements in Day and Dark. A Tailwind `ring-*` is itself a box-shadow layer, and ring + key + ambient = 3. Night rings (`selection-edge`) are fine, because Night soft tokens are the zero-cost transparent layer. Today's `danger` button `ring-1 ring-status-overdue-border` becomes `border-status-overdue-border`.
- **Retire `--shadow-1/2/3`.** Alias them for one release: `--shadow-1: var(--shadow-soft-raised-1)`, `--shadow-2: var(--shadow-soft-raised-2)`, `--shadow-3: var(--shadow-soft-overlay)`. Delete them when `grep -rn "shadow-(--shadow-[123])" src` is empty.

---

## 5. What is raised and what sits flat (D7, E9, E14)

Soft UI's failure mode is wrapping everything in a pillow. The rule is the opposite: **the panel is the default. A raised surface must earn its place by grouping related, actionable content, or by being a control.** When unsure, keep it flat.

### 5a. Raised surface (one `raised-1` container)

| Content | Why it earns a surface |
|---|---|
| **A list of records** (documents, LSA items, defects, sea service, contacts): **one** container, rows divided by 1 dp hairlines, never one card per row | E9 common region: the rows are one set you act on |
| **A settings block** (one group of SettingRows) | E9: related controls |
| **A dashboard tile that opens something** (interactive card with chevron) | Pressable: the open grammar |
| **A Readout with its working** (the signature figure, its status line and the "Working" toggle) | Related, actionable content: the result and its checks |
| **A form section with several related fields** (only when a screen has two or more distinct groups; a single-group form sits flat) | Groups fields the user completes together |
| **Controls themselves**: buttons (except ghost), FilterPills, keys, toggle knob, selected segment, RadioCards | Raised = pressable |
| **Overlays**: sheets, dialogs, menus, the snackbar (`overlay` shadow) | They float above the page by definition |

### 5b. Flat on the background (no surface, no shadow)

| Content | Rendering |
|---|---|
| **Page title, page intro, section headings and section descriptions** | Text on `bg`. More space above a heading than below (C15). No eyebrow above it (D3) and no pill above it (D15) |
| **A single note or advice** (InlineNotice, DisclaimerBanner) | Flat, full 1 dp frame, icon + text. Never raised, never a left stripe (D13) |
| **A simple list of a few plain lines** (key–value particulars, a 3-line summary, a "what this does" list) | Flat KeyValue rows with hairline dividers on `bg` |
| **Status placards, Tags, count badges** | Flat objects inside whatever holds them |
| **Empty states** | Flat: icon, title, one sentence, one CTA (C19), centred title only (C1) |
| **App bar, bottom nav, rail** | Flat on `bg`, separated by a 1 dp `divider` |
| **Ghost and danger-ghost actions, IconButtons** | Flat: text actions |
| **Skeletons** | Flat `divider` blocks |
| **Charts, plotting sheet, scan images** | Flat content; a scan sits in its slot's frame |

### 5c. Nesting and density rules

- **One raised level per region.** A raised container holds flat content and, at most, raised keys and inset fields. Never a raised container inside a raised container: cards are never nested (DESIGN.md).
- **A list is one container.** A register of 200 rows costs one shadow. Rows take `state-pressed` on press and never carry a shadow.
- **No grid of identical icon cards** (D14). Tool hubs (Navigation, Planner) use rows in one container, or a grid of plain items without icon tiles.
- **Two raised containers in a row is the maximum** on phone. A tablet grid of tiles is allowed only for tiles that each open something and carry different content.

---

## 6. Per component: which state uses which token

"Edge" means a 1 dp `border-edge` in Day and Dark. "Press" means §7: raised → inset, plus scale 0.97 on tablets. Night columns describe what Night keeps, which is today's flat rendering. Night never receives a soft token.

| Component | Rest | Pressed | Selected / checked | Hover (DeX) | Disabled | Night |
|---|---|---|---|---|---|---|
| **Card** (static, only per §5a) | `surface` + `--shadow-soft-raised-1` + 1 dp `border` hairline (keeps the card visible when glare removes the shadow) | — | — | — | — | unchanged: `surface` + 1 dp `border` |
| **Card, interactive** | as Card + trailing `ChevronRight` `text-faint` (the affordance, 5.03 Day; chevrons only on things that open, D1) | Press: `surface-inset` + `--shadow-soft-pressed` + scale 0.97 (tablet); chevron → `text-muted` | `selection` + title `accent-text` + `raised-1` | `--shadow-soft-raised-2`; chevron nudges 2 px (A8) | — | unchanged: `state-pressed` fill |
| **ListGroup** (one container) | `surface` + `raised-1` + 1 dp `border` + 1 dp `divider` between rows, inset 56 | rows: `state-pressed` fill only; no row shadow, no row scale | rows: `selection` | rows: `state-hover` | — | unchanged |
| **Button primary** (**one per view**, the only solid teal fill, E3) | `action-bg` + 1 dp `action-border` + `raised-1`, tinted `action-fg` | Press: `action-pressed` + `--shadow-soft-pressed-solid` + scale 0.97 | — | `raised-2` | flat: `disabled-bg` + 1 dp `border` (only while busy, B1) | unchanged: 2 dp #FF0000 frame on #1A0000 |
| **Button secondary** | `surface-raised` + edge + `raised-1`, `text` label | Press: `surface-inset` + `--shadow-soft-pressed` + 0.97 | — | `raised-2` | flat | unchanged |
| **Button tonal** ("Add …") | `accent-muted` + edge + `raised-1`, `accent-text` label | Press: `accent-muted-pressed` + `--shadow-soft-pressed` + 0.97 | — | `raised-2` | flat | unchanged |
| **Button ghost / danger-ghost** | flat, transparent | `state-pressed` fill + 0.97 | — | `state-hover` | `disabled-fg` | unchanged |
| **Button danger** (the confirm step; it is that dialog's one primary) | `status-overdue-solid` + 1 dp `border-status-overdue-border` + `raised-1`, tinted `on-solid` | Press: same fill + `pressed-solid` + 0.97 | — | `raised-2` | flat | unchanged (red frame) |
| **IconButton** | flat | `state-pressed` fill | — | `state-hover` | `disabled-fg` | unchanged |
| **FAB / Quick add** (the register's primary) | `action-bg` + `action-border` + `--shadow-soft-raised-2` | **Lift**, not sink (A18): scale 1.02 + `raised-2` key deepened by the press; the shadow already sits at raised-2, so the scale carries the lift | — | — | — | unchanged (frame, no scale in Night is optional) |
| **TextField / Select / Date / NumberField / SearchField** | `surface-inset` + edge + `--shadow-soft-inset`; visible label above (C11) | — | focus: 2 dp `accent` border + 2 dp `focus-ring` outline, offset 2 | — | flat: `disabled-bg` + 1 dp `border`, no inset | unchanged: 2 dp `border-strong` on `surface-inset` (#0A0000) |
| **Field error** | border → 2 dp `status-overdue-border` + `TriangleAlert` message (unchanged) | — | — | — | — | unchanged |
| **Toggle** | track: `surface-inset` + edge + `--shadow-soft-inset`; knob: `surface-raised` + edge + `raised-1` | — | track: **`accent-muted`** + 1 dp `accent` border + `--shadow-soft-inset`; knob: **`accent`** (a small solid mark) + tinted `on-accent` `Check` 14. The track is no longer solid teal, so the primary stays the only solid teal fill (E3) | — | flat track and knob | unchanged (`border-strong` knob; checked #FF0000 knob on #1A0000) |
| **Checkbox / done step / radio dot** | 24 box, 2 dp `border-strong`, flat | `state-pressed` on the row | `accent` fill + tinted `on-accent` `Check`: small solid marks, allowed under E3 | — | unchanged | unchanged |
| **Segmented** (`default`) | track: `surface-inset` + edge + `--shadow-soft-inset` | unselected: `state-pressed` | segment: `surface-raised` + edge + `raised-1` + `accent-text` + leading `Check` | `state-hover` | flat | unchanged |
| **Theme control** (`track`: app bar, rail) | track: `surface-inset` + 1 dp `border` + `--shadow-soft-inset` | `state-pressed` | segment: `surface-raised` + edge + `raised-1` + `accent-text` glyph | `state-hover` | — | unchanged |
| **FilterPill** | `surface-raised` + edge + `raised-1`, `text` label | Press: `surface-inset` + `soft-pressed` + 0.97 | **inset**: `surface-inset` + 1 dp `accent` border + `--shadow-soft-pressed` + `accent-text` + leading `Check` 16 | `state-hover` | flat | unchanged |
| **RadioCard** | `surface-raised` + edge + `raised-1` | Press + 0.97 | inset + 1 dp `accent` border + `Check` + `accent-text` title | `raised-2` | flat | unchanged |
| **Number pad / PIN keys** | `surface-raised` + edge + `raised-1` | `surface-inset` + `soft-pressed`, **instant, no scale, no transition** (A6: no animation on key presses) | — | — | flat | unchanged |
| **Top app bar** | flat on `bg`; once scrolled, + 1 dp `divider` (no shadow) | — | — | — | — | unchanged |
| **Bottom nav / Nav rail** | flat on `bg` + 1 dp `divider` (rail was `bg-sunken`) | item: `state-pressed` on the 56 × 32 well | selected: 56 × 32 **inset well**: `accent-muted` + `--shadow-soft-pressed` + `accent-text` icon and label | `state-hover` | — | unchanged |
| **Sheet / Dialog / Menu / Snackbar** | `surface-overlay` (snackbar `surface-inverse`) + `--shadow-soft-overlay`, over `scrim` | — | — | — | — | unchanged: 1 dp `border-strong` edge |
| **StatusChip / Badge / placard** | **Unchanged and flat**: tint or solid with 1 dp bezel; tinted on-solid text (§3c). Never embossed, never panel-coloured. Bezel ≥ 7.13 Day, ≥ 5.85 Dark on every soft surface | — | — | — | — | unchanged (pattern language) |
| **Tag** | **flat**, transparent, 1 dp `border-strong` hairline, `text-muted` word + icon 16 | — | — | — | — | unchanged: 1 dp `border` |
| **InlineNotice / DisclaimerBanner** | **flat**, full 1 dp frame, icon + `text` (§5b) | — | — | — | — | unchanged |
| **ScanSlot, empty** | **inset**: `surface-inset` + `--shadow-soft-inset` + 2 dp dashed `border-strong` (the only dashed thing) | `state-pressed` | — | `state-hover` | flat | unchanged |
| **ScanSlot, filled / busy / error** | `surface` + 1 dp `border` (flat frame); preview area `surface-inset`; image box keeps `aspect-ratio` (B4) | — | — | — | — | unchanged |
| **Readout** | optional **instrument well**: value, ledger and status line in a `surface-inset` panel, radius 10, padding 12 × 16 (more at the sides, C13), `--shadow-soft-inset`, 1 dp `border`. Value and unit align on the baseline (C10). One well per Readout | — | — | — | — | no well, no shadow |
| **ProgressBar** | track `progress-track`, flat; fill `progress-fill` (an 8 dp bar: a small solid mark) | — | — | — | — | unchanged |
| **Skeleton, KeyValue, SectionHeader, EmptyState, Divider** | flat | — | — | — | — | unchanged |

---

## 7. Press and lift (A1, A6, A18, F1, F2, F17)

| Thing | On touch down | On release |
|---|---|---|
| **Buttons, pills, RadioCards, interactive cards** | **Instantly** (0 ms): shadow raised → inset (`soft-pressed`, or `soft-pressed-solid` on filled keys), fill → its pressed token, haptic tick. **On tablets** (`data-motion="rich"`), also `transform: scale(0.97)` over `--duration-1` 120 ms with `--ease-out` | Shadow and fill cut back instantly; scale returns over 120 ms |
| **Phones** (quiet motion tier) | The instant raised → inset swap, fill and haptic. **No scale** (rich motion is tablet-only, A header) | Instant |
| **Pad and PIN keys** | Instant raised → inset and fill. **No scale, no transition** (A6) | Instant |
| **FAB, dragged items** | **Lift** (A18): scale 1.02 and `raised-2` (tablet); phones get the fill change only | Back to rest over 120 ms |
| **Reduced motion** | Instant raised → inset only; no scale anywhere | Instant |
| **Night** | Fill step only (`state-pressed` / `action-pressed`); scale 0.97 on tablets is allowed because it adds no light | Instant |

Rules:
- `box-shadow` **never transitions**. Only `transform` and colours animate (A20). The inset swap is a cut, so the press reads within one frame (F2 "the instant press state", F17 Doherty).
- Scale is a transform: the layout box never moves and neighbours never reflow (F1: 0.97 and 1.02 are the only squash allowed).
- **Reconciling `src/design/motion.css`** (the motion agent's "9 / 19 DeX mouse only" rule, which transitions `box-shadow` on interactive-card hover and lifts the card 1 px):
  1. Its Day `var(--shadow-2)` becomes `--shadow-soft-raised-2` through the alias. Dark gets the same soft hover instead of only a `border-strong` edge, and Night keeps its border change.
  2. Add `[data-interactive]:active { transition-property: color, background-color, border-color, transform; }` so the press into `soft-pressed` is a cut, while the 0.97 scale still eases.
  3. Keep its 1 px hover lift on hover only. A press must sink (0.97 + inset), never rise.

---

## 8. Contrast proof

Method as in DESIGN.md §4: WCAG 2.x relative luminance, computed by script (`proof.mjs`) from the same token list that drew the previews. Floors as in DESIGN.md: text 7.0 · 7.0 · 4.5; status text 7.0 · 4.5 · 4.5; faint 4.5 · 4.5 · 3.0; non-text 4.5 · 3.0 · 3.0 (Day · Dark · Night). Shadow colours are not in the table, because a shadow is never a boundary (§1a).

**Result: 81 pairs × 3 themes = 243 cells: 233 pass, 0 fail, 10 not applicable.** The 10 are `edge` in Night (Night uses `border-strong`, proven in rows 40–42) and the Night info bezel (by Night rule 6, info is a frameless #330000 block; its word on the block is row 76, 4.60).

Groups: **A** text on the new bg and surfaces, including the tinted text on colour; **B** edges and boundaries of interactive elements; **C** the focus ring against soft surfaces; **D** every status placard on every new surface.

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
| 9 | A text | `accent-text` | `bg` |  | text ≥ 7 · 7 · 4.5 | 7.51 ✓ | 9.39 ✓ | 5.25 ✓ |
| 10 | A text | `accent-text` | `surface` |  | text ≥ 7 · 7 · 4.5 | 8.09 ✓ | 8.79 ✓ | 5.19 ✓ |
| 11 | A text | `accent-text` | `surface-inset` |  | text ≥ 7 · 7 · 4.5 | 7.51 ✓ | 9.96 ✓ | 5.19 ✓ |
| 12 | A text | `accent-text` | `surface-overlay` |  | text ≥ 7 · 7 · 4.5 | 8.25 ✓ | 8.10 ✓ | 5.12 ✓ |
| 13 | A text | `numeral-fg` | `bg` |  | text ≥ 7 · 7 · 4.5 | 16.32 ✓ | 15.32 ✓ | 5.25 ✓ |
| 14 | A text | `numeral-fg` | `surface` |  | text ≥ 7 · 7 · 4.5 | 17.59 ✓ | 14.35 ✓ | 5.19 ✓ |
| 15 | A text | `numeral-fg` | `surface-inset` |  | text ≥ 7 · 7 · 4.5 | 16.32 ✓ | 16.26 ✓ | 5.19 ✓ |
| 16 | A text | `numeral-fg` | `surface-overlay` |  | text ≥ 7 · 7 · 4.5 | 17.92 ✓ | 13.23 ✓ | 5.12 ✓ |
| 17 | A text | `text` | `state-pressed` | pressed row | text ≥ 7 · 7 · 4.5 | 14.76 ✓ | 10.78 ✓ | 4.64 ✓ |
| 18 | A text | `text-muted` | `state-pressed` | pressed row | text ≥ 7 · 7 · 4.5 | 7.12 ✓ | 7.15 ✓ | 4.51 ✓ |
| 19 | A text | `text-muted` | `state-hover` | DeX hover row | text ≥ 7 · 7 · 4.5 | 7.61 ✓ | 8.05 ✓ | 4.59 ✓ |
| 20 | A text | `accent-text` | `accent-muted` | selected nav well, tonal key | text ≥ 7 · 7 · 4.5 | 8.09 ✓ | 8.21 ✓ | 5.03 ✓ |
| 21 | A text | `accent-text` | `accent-muted-pressed` | tonal key pressed | text ≥ 7 · 7 · 4.5 | 7.40 ✓ | 7.36 ✓ | 4.60 ✓ |
| 22 | A text | `text` | `selection` | selected row | text ≥ 7 · 7 · 4.5 | 16.07 ✓ | 12.81 ✓ | 4.64 ✓ |
| 23 | A text | `text-faint` | `bg` | chevrons, meta | faint ≥ 4.5 · 4.5 · 3 | 4.67 ✓ | 5.76 ✓ | 3.68 ✓ |
| 24 | A text | `text-faint` | `surface` | chevrons, meta | faint ≥ 4.5 · 4.5 · 3 | 5.03 ✓ | 5.40 ✓ | 3.64 ✓ |
| 25 | A text | `text-faint` | `surface-inset` | chevrons, meta | faint ≥ 4.5 · 4.5 · 3 | 4.67 ✓ | 6.11 ✓ | 3.64 ✓ |
| 26 | A text | `text-faint` | `surface-overlay` | chevrons, meta | faint ≥ 4.5 · 4.5 · 3 | 5.12 ✓ | 4.97 ✓ | 3.59 ✓ |
| 27 | A text | `text-faint` | `state-hover` | chevron on hover row | faint ≥ 4.5 · 4.5 · 3 | 4.51 ✓ | 4.77 ✓ | 3.59 ✓ |
| 28 | A text | `action-fg` | `action-bg` | primary key | text ≥ 7 · 7 · 4.5 | 7.31 ✓ | 10.03 ✓ | 5.03 ✓ |
| 29 | A text | `action-fg` | `action-pressed` | primary key pressed | text ≥ 7 · 7 · 4.5 | 8.33 ✓ | 8.74 ✓ | 4.60 ✓ |
| 30 | A text | `text-inverse` | `surface-inverse` | snackbar (tinted) | text ≥ 7 · 7 · 4.5 | 16.37 ✓ | 16.84 ✓ | 5.03 ✓ |
| 31 | A text | `status-overdue-fg` | `bg` | danger-ghost, field error | status ≥ 7 · 4.5 · 4.5 | 8.10 ✓ | 6.78 ✓ | 5.25 ✓ |
| 32 | A text | `status-overdue-fg` | `surface` | danger-ghost, field error | status ≥ 7 · 4.5 · 4.5 | 8.73 ✓ | 6.35 ✓ | 5.19 ✓ |
| 33 | A text | `status-overdue-fg` | `surface-overlay` | danger-ghost in sheet | status ≥ 7 · 4.5 · 4.5 | 8.89 ✓ | 5.85 ✓ | 5.12 ✓ |
| 34 | B edges | `edge` | `bg` | raised key / field / pill / toggle edge | nontext ≥ 4.5 · 3 · 3 | 4.67 ✓ | 4.37 ✓ | — |
| 35 | B edges | `edge` | `surface` | raised key / field / pill / toggle edge | nontext ≥ 4.5 · 3 · 3 | 5.03 ✓ | 4.10 ✓ | — |
| 36 | B edges | `edge` | `surface-inset` | raised key / field / pill / toggle edge | nontext ≥ 4.5 · 3 · 3 | 4.67 ✓ | 4.64 ✓ | — |
| 37 | B edges | `edge` | `surface-overlay` | raised key / field / pill / toggle edge | nontext ≥ 4.5 · 3 · 3 | 5.12 ✓ | 3.77 ✓ | — |
| 38 | B edges | `edge` | `accent-muted` | tonal key edge inside | nontext ≥ 4.5 · 3 · 3 | 5.03 ✓ | 3.83 ✓ | — |
| 39 | B edges | `edge` | `accent-muted-pressed` | tonal key edge, pressed | nontext ≥ 4.5 · 3 · 3 | 4.60 ✓ | 3.43 ✓ | — |
| 40 | B edges | `border-strong` | `bg` | scan-slot dashes, Night 2 dp frames | nontext ≥ 4.5 · 3 · 3 | 4.67 ✓ | 5.76 ✓ | 3.24 ✓ |
| 41 | B edges | `border-strong` | `surface` | scan-slot dashes, Night 2 dp frames | nontext ≥ 4.5 · 3 · 3 | 5.03 ✓ | 5.40 ✓ | 3.20 ✓ |
| 42 | B edges | `border-strong` | `surface-inset` | scan-slot dashes, Night 2 dp frames | nontext ≥ 4.5 · 3 · 3 | 4.67 ✓ | 6.11 ✓ | 3.20 ✓ |
| 43 | B edges | `accent` | `bg` | selected pill edge, focused field, checked toggle track | nontext ≥ 4.5 · 3 · 3 | 6.11 ✓ | 8.45 ✓ | 5.25 ✓ |
| 44 | B edges | `accent` | `surface` | selected pill edge, focused field, checked toggle track | nontext ≥ 4.5 · 3 · 3 | 6.59 ✓ | 7.92 ✓ | 5.19 ✓ |
| 45 | B edges | `accent` | `surface-inset` | selected pill edge, focused field, checked toggle track | nontext ≥ 4.5 · 3 · 3 | 6.11 ✓ | 8.97 ✓ | 5.19 ✓ |
| 46 | B edges | `action-border` | `bg` | primary key on page | nontext ≥ 4.5 · 3 · 3 | 6.59 ✓ | 8.45 ✓ | 5.25 ✓ |
| 47 | B edges | `action-border` | `surface` | primary key in card | nontext ≥ 4.5 · 3 · 3 | 7.10 ✓ | 7.92 ✓ | 5.19 ✓ |
| 48 | B edges | `action-border` | `surface-overlay` | primary key in sheet | nontext ≥ 4.5 · 3 · 3 | 7.23 ✓ | 7.30 ✓ | 5.12 ✓ |
| 49 | B edges | `on-accent` | `accent` | Check glyph on teal knob / checkbox (tinted) | nontext ≥ 4.5 · 3 · 3 | 6.78 ✓ | 10.03 ✓ | 5.25 ✓ |
| 50 | B edges | `accent` | `accent-muted` | teal knob on checked (tinted) toggle track | nontext ≥ 4.5 · 3 · 3 | 6.59 ✓ | 7.40 ✓ | 5.03 ✓ |
| 51 | B edges | `accent` | `progress-track` | progress fill on track | nontext ≥ 4.5 · 3 · 3 | 5.11 ✓ | 5.75 ✓ | 5.03 ✓ |
| 52 | C focus | `focus-ring` | `bg` | 2 dp ring, offset 2 | nontext ≥ 4.5 · 3 · 3 | 6.11 ✓ | 8.45 ✓ | 5.25 ✓ |
| 53 | C focus | `focus-ring` | `surface` | 2 dp ring, offset 2 | nontext ≥ 4.5 · 3 · 3 | 6.59 ✓ | 7.92 ✓ | 5.19 ✓ |
| 54 | C focus | `focus-ring` | `surface-inset` | 2 dp ring, offset 2 | nontext ≥ 4.5 · 3 · 3 | 6.11 ✓ | 8.97 ✓ | 5.19 ✓ |
| 55 | C focus | `focus-ring` | `surface-overlay` | 2 dp ring, offset 2 | nontext ≥ 4.5 · 3 · 3 | 6.71 ✓ | 7.30 ✓ | 5.12 ✓ |
| 56 | C focus | `focus-ring` | `accent-muted` | 2 dp ring, offset 2 | nontext ≥ 4.5 · 3 · 3 | 6.59 ✓ | 7.40 ✓ | 5.03 ✓ |
| 57 | C focus | `focus-ring` | `state-pressed` | 2 dp ring, offset 2 | nontext ≥ 4.5 · 3 · 3 | 5.53 ✓ | 6.22 ✓ | 5.03 ✓ |
| 58 | D status | `status-ok-fg` | `status-ok-bg` | tint placard word + icon | status ≥ 7 · 4.5 · 4.5 | 7.62 ✓ | 8.35 ✓ | 4.65 ✓ |
| 59 | D status | `status-ok-on-solid` | `status-ok-solid` | solid placard word + icon | status ≥ 7 · 4.5 · 4.5 | 7.17 ✓ | 6.65 ✓ | 5.03 ✓ |
| 60 | D status | `status-ok-border` | `bg` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 7.13 ✓ | 8.62 ✓ | 3.24 ✓ |
| 61 | D status | `status-ok-border` | `surface` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 7.68 ✓ | 8.08 ✓ | 3.20 ✓ |
| 62 | D status | `status-ok-border` | `surface-inset` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 7.13 ✓ | 9.15 ✓ | 3.20 ✓ |
| 63 | D status | `status-ok-border` | `surface-overlay` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 7.83 ✓ | 7.44 ✓ | 3.16 ✓ |
| 64 | D status | `status-due-fg` | `status-due-bg` | tint placard word + icon | status ≥ 7 · 4.5 · 4.5 | 8.16 ✓ | 8.49 ✓ | 5.03 ✓ |
| 65 | D status | `status-due-on-solid` | `status-due-solid` | solid placard word + icon | status ≥ 7 · 4.5 · 4.5 | 8.44 ✓ | 8.46 ✓ | 4.60 ✓ |
| 66 | D status | `status-due-border` | `bg` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 7.92 ✓ | 8.60 ✓ | 4.71 ✓ |
| 67 | D status | `status-due-border` | `surface` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 8.54 ✓ | 8.05 ✓ | 4.65 ✓ |
| 68 | D status | `status-due-border` | `surface-inset` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 7.92 ✓ | 9.12 ✓ | 4.65 ✓ |
| 69 | D status | `status-due-border` | `surface-overlay` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 8.70 ✓ | 7.42 ✓ | 4.59 ✓ |
| 70 | D status | `status-overdue-fg` | `status-overdue-bg` | tint placard word + icon | status ≥ 7 · 4.5 · 4.5 | 8.34 ✓ | 7.20 ✓ | 5.03 ✓ |
| 71 | D status | `status-overdue-on-solid` | `status-overdue-solid` | solid placard word + icon | status ≥ 7 · 4.5 · 4.5 | 7.19 ✓ | 7.09 ✓ | 5.25 ✓ |
| 72 | D status | `status-overdue-border` | `bg` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 8.10 ✓ | 6.78 ✓ | 5.25 ✓ |
| 73 | D status | `status-overdue-border` | `surface` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 8.73 ✓ | 6.35 ✓ | 5.19 ✓ |
| 74 | D status | `status-overdue-border` | `surface-inset` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 8.10 ✓ | 7.20 ✓ | 5.19 ✓ |
| 75 | D status | `status-overdue-border` | `surface-overlay` | placard bezel vs soft surface | nontext ≥ 4.5 · 3 · 3 | 8.89 ✓ | 5.85 ✓ | 5.12 ✓ |
| 76 | D status | `status-info-fg` | `status-info-bg` | tint placard word + icon | status ≥ 7 · 4.5 · 4.5 | 7.34 ✓ | 6.90 ✓ | 4.60 ✓ |
| 77 | D status | `status-info-on-solid` | `status-info-solid` | solid placard word + icon | status ≥ 7 · 4.5 · 4.5 | 8.09 ✓ | 8.09 ✓ | 4.60 ✓ |
| 78 | D status | `status-info-border` | `bg` | bezel (Night info is a frameless #330000 block, rule 6) | nontext ≥ 4.5 · 3 · 3 | 7.38 ✓ | 11.85 ✓ | — |
| 79 | D status | `status-info-border` | `surface` | bezel (Night info is a frameless #330000 block, rule 6) | nontext ≥ 4.5 · 3 · 3 | 7.95 ✓ | 11.10 ✓ | — |
| 80 | D status | `status-info-border` | `surface-inset` | bezel (Night info is a frameless #330000 block, rule 6) | nontext ≥ 4.5 · 3 · 3 | 7.38 ✓ | 12.57 ✓ | — |
| 81 | D status | `status-info-border` | `surface-overlay` | bezel (Night info is a frameless #330000 block, rule 6) | nontext ≥ 4.5 · 3 · 3 | 8.10 ✓ | 10.23 ✓ | — |

**Values adjusted during the proof** (classic or first-pass values that failed, or sat on a floor):

| Candidate | Failed | Fixed to |
|---|---|---|
| Classic neumorphic base #E0E5EC as Day `bg` | `text-faint` 4.35 and `edge` 4.35 (< 4.5) | #E6EDF4 (4.67) |
| Day `bg` #DCE4ED (deeper inset look) | `accent-text` 6.91 (< 7) | rejected; inset = `bg` |
| Classic "no hard lines" (shadow-only keys) | key boundary 1.08–1.27:1 | 1 dp `edge` on every raised and inset control |
| Day `state-pressed` = text 12 % on new surface (#D4D9DF) | `text-muted` 6.54 | #DCE2E8 (7.12) |
| Dark `state-pressed` = text 12 % (#31445A) | `text-muted` 6.33 | #283C53 (7.15) |
| `text-faint` chevron on a pressed row | Day 4.22, Dark 4.24 | chevron takes `text-muted` while pressed |
| Dark `edge` #71819A | 3.04 on the pressed tonal key (no margin) | #7A8AA3 (3.43) |
| Tinted `action-fg` #E7FCFC on Day #0C6164 (C9) | 7.06 at the floor's edge | fill #035C5F (7.31) |
| Tinted `status-ok-on-solid` on Day #09672E (C9) | < 7 | fill #006128 (7.17) |
| Muted Dark `accent-text` #7AD4D7 (C16) | 6.995 on `accent-muted-pressed` | #7FD9DC (7.36) |

**Lowest margins (re-run the proof before touching these):**
- Day:
  - `text-faint` and `edge` on `bg` / `surface-inset`: 4.67
  - `text-faint` on `state-hover`: 4.51
  - `edge` on `accent-muted-pressed`: 4.60
  - `text-muted` on `state-pressed`: 7.12
  - `status-ok-on-solid`: 7.17
  - `status-overdue-on-solid`: 7.19
  - `action-fg` on `action-bg`: 7.31
- Dark:
  - `text-muted` on `state-pressed`: 7.15
  - `edge` on `accent-muted-pressed`: 3.43

**Glare cost (honest).** The DESIGN.md veil model adds a fraction of peak white to both luminances:

| Day pair | Lab | +10 % | +20 % | +35 % | Was (white card) at +20 % |
|---|---|---|---|---|---|
| `text` on `surface` | 17.59 | 6.85 | 4.55 | 3.23 | 4.91 |
| `text-muted` on `surface` | 8.48 | 4.97 | 3.70 | 2.83 | 3.99 |
| `text-muted` in a field (`surface-inset`) | 7.87 | 4.64 | 3.48 | 2.68 | 3.99 |
| `accent-text` on `surface-inset` | 7.51 | 4.53 | 3.42 | 2.65 | 3.93 |
| `action-fg` on `action-bg` (tinted) | 7.31 | 4.62 | 3.54 | 2.76 | 3.62 |
| `status-overdue-on-solid` (tinted) | 7.19 | 4.54 | 3.48 | 2.71 | 3.75 |
| `edge` 1 dp on `bg` | 4.67 | 3.40 | 2.79 | 2.29 | 3.20 (2 dp `border-strong` on white) |

Primary text stays above 4.5 under a 20 % veil. Edges and the tinted on-colour text lose about 0.1–0.4 at 20 % compared with today. The mitigation is in Risks §15.

---

## 9. Before → after: exact edits for `src/design/tokens.css`

Edit DESIGN.md's frontmatter colours, its §3 table, §3a composites, §4 proof and its "CSS implementation" block **in the same commit** (tokens.css says "edit both together").

**A. `@theme static` (Dark defaults) and `[data-theme="dark"]`:**

```
--color-bg: #07192F;                    → #12263D;
--color-bg-sunken: #010F24;             → #0E2137;
--color-surface: #0F2138;               → #162B44;
--color-surface-raised: #182B42;        → #162B44;
--color-surface-overlay: #22354D;       → #1B314B;
--color-state-hover: #223248;           → #1F344C;
--color-state-pressed: #2B3B50;         → #283C53;
--color-accent: #56D3D7;                → #73CFD2;   /* C16 muted */
--color-accent-pressed: #46C6CA;        → #66C2C5;
--color-accent-text: #5ED8DC;           → #7FD9DC;
--color-accent-muted: #023537;          → #113435;
--color-accent-muted-pressed: #043D40;  → #153C3E;
--color-on-accent: #010F24;             → #00191B;   /* C9 tinted */
--color-action-bg: #56D3D7;             → #73CFD2;
--color-action-fg: #010F24;             → #00191B;
--color-action-border: #56D3D7;         → #73CFD2;
--color-action-pressed: #46C6CA;        → #66C2C5;
--color-focus-ring: #56D3D7;            → #73CFD2;
--color-selection: #023537;             → #113435;
--color-progress-fill: #56D3D7;         → #73CFD2;
--color-status-ok-fg / -border: #75D78D → #83D495;  -bg: #0C2E16 → #122D19;  -solid: #09672E → #1B6533;  -on-solid: #FFFFFF → #EDFBEF;
--color-status-due-fg / -border: #FCB442 → #F4B75E; -bg: #352206 → #33230D;  -solid: #EBA002 → #E6A232;  -on-solid: #030F1D → #1F1000;
--color-status-overdue-fg / -border: #FF8A82 → #F59189; -bg: #3D110F → #391512; -solid: #A50C1C → #9F2024; -on-solid: #FFFFFF → #FFF2EF;
--color-status-info-fg / -border: #D9E3F4 → #DAE3F1; -bg: #324A72 → #364A6C; -solid: #3E4C61 → #3F4C5F; -on-solid: #FFFFFF → #EEF8FF;
+ --color-surface-inset: #0E2137;
+ --color-edge: #7A8AA3;
```

Shadows go in `:root` (first paint) and in `[data-theme="dark"]`. Replace `--shadow-1/2/3: 0 0 #0000` with the aliases from §4a, and add:

```
+ --shadow-soft-raised-1: 3px 4px 10px rgb(2 9 20 / 0.45), 0 1px 2px rgb(2 9 20 / 0.55);
+ --shadow-soft-raised-2: 5px 8px 20px rgb(2 9 20 / 0.55), 0 2px 4px rgb(2 9 20 / 0.45);
+ --shadow-soft-inset: inset 2px 3px 5px rgb(2 9 20 / 0.55), inset 0 1px 1px rgb(2 9 20 / 0.40);
+ --shadow-soft-pressed: inset 3px 4px 7px rgb(2 9 20 / 0.65), inset 0 1px 2px rgb(2 9 20 / 0.45);
+ --shadow-soft-pressed-solid: inset 2px 3px 5px rgb(2 9 20 / 0.45), inset 0 1px 1px rgb(2 9 20 / 0.40);
+ --shadow-soft-overlay: 0 16px 36px rgb(2 9 20 / 0.60), 0 2px 6px rgb(2 9 20 / 0.40);
```

**B. `[data-theme="day"]`:**

```
--color-bg: #EAF1F8;               → #E6EDF4;
--color-bg-sunken: #D1DAE5;        → #E6EDF4;
--color-surface: #FFFFFF;          → #F1F5F9;
--color-surface-raised: #FFFFFF;   → #F1F5F9;
--color-surface-overlay: #FFFFFF;  → #F4F7FA;
--color-border: #D1DAE5;           → #CDD6E1;
--color-state-hover: #EBECED;      → #E4E9EE;
--color-state-pressed: #E1E2E4;    → #DCE2E8;
--color-text-inverse: #FFFFFF;     → #EDF8FF;   /* C9 tinted */
--color-on-accent: #FFFFFF;        → #E7FCFC;
--color-action-bg: #0C6164;        → #035C5F;   /* darkened so tinted text clears 7:1 */
--color-action-border: #0C6164;    → #035C5F;
--color-action-fg: #FFFFFF;        → #E7FCFC;
--color-status-ok-solid: #09672E;  → #006128;
--color-status-ok-on-solid: #FFFFFF;      → #EDFBEF;
--color-status-due-on-solid: #030F1D;     → #1F1000;
--color-status-overdue-on-solid: #FFFFFF; → #FFF2EF;
--color-status-info-on-solid: #FFFFFF;    → #EEF8FF;
+ --color-surface-inset: #E6EDF4;
+ --color-edge: #606A74;
--shadow-1: …; → var(--shadow-soft-raised-1);
--shadow-2: …; → var(--shadow-soft-raised-2);
--shadow-3: …; → var(--shadow-soft-overlay);
+ --shadow-soft-raised-1: 3px 4px 10px rgb(48 68 100 / 0.16), 0 1px 2px rgb(48 68 100 / 0.20);
+ --shadow-soft-raised-2: 5px 8px 20px rgb(48 68 100 / 0.20), 0 2px 4px rgb(48 68 100 / 0.16);
+ --shadow-soft-inset: inset 2px 3px 5px rgb(48 68 100 / 0.20), inset 0 1px 1px rgb(48 68 100 / 0.12);
+ --shadow-soft-pressed: inset 3px 4px 7px rgb(48 68 100 / 0.26), inset 0 1px 2px rgb(48 68 100 / 0.18);
+ --shadow-soft-pressed-solid: inset 2px 3px 5px rgb(3 15 29 / 0.32), inset 0 1px 1px rgb(3 15 29 / 0.30);
+ --shadow-soft-overlay: 0 16px 36px rgb(3 15 29 / 0.22), 0 2px 6px rgb(3 15 29 / 0.12);
```

Day `accent` #0C6164, `accent-pressed`, `action-pressed` #005355, `accent-text` and every other status token are unchanged.

**C. `[data-theme="night"]`:** colours unchanged except the two new tokens. Shadows all transparent:

```
+ --color-surface-inset: #0A0000;  /* = surface, today's field fill */
+ --color-edge: #C00000;           /* = border-strong; Night controls keep 2 dp */
+ --shadow-soft-raised-1: 0 0 #0000; --shadow-soft-raised-2: 0 0 #0000;
+ --shadow-soft-inset: 0 0 #0000;    --shadow-soft-pressed: 0 0 #0000;
+ --shadow-soft-pressed-solid: 0 0 #0000; --shadow-soft-overlay: 0 0 #0000;
```

The Night palette unit test (`#RR0000` or black only) must keep passing. `#0000` is the transparent shorthand `--shadow-1/2/3` already use. Add the six new names to the test's expectations.

**D. Component changes** (by intent: re-read each component first, because other agents had uncommitted edits in several of them):

- **`styles.ts`**:
  - Add `softRaised` (`shadow-(--shadow-soft-raised-1)`), `softPressed` (`active:shadow-(--shadow-soft-pressed)`), `softPressedSolid` and `softInset` fragments.
  - Add `pressScale` = `[html[data-motion=rich]_&]:active:scale-[0.97] transition-transform duration-(--duration-1) ease-out`.
  - `fieldBoxClass` → `border border-edge bg-surface-inset shadow-(--shadow-soft-inset) night:border-2 night:border-border-strong`; focus keeps 2 dp `accent`.
- **`Button.tsx`**:
  - Every variant: `border-2` → `border` (`night:border-2` keeps Night frames); add `pressScale`.
  - Primary and danger: + `softRaised` and `active:shadow-(--shadow-soft-pressed-solid)`.
  - Secondary: `bg-surface-raised border-edge` + soft raised/pressed + `active:bg-surface-inset`.
  - Tonal: + `border-edge` + soft raised/pressed.
  - Danger: replace the ring with a border.
  - Disabled: no shadow.
- **`Card.tsx`**:
  - `ELEVATION` 1 → `border border-border shadow-(--shadow-soft-raised-1)`; 2 → `shadow-(--shadow-soft-raised-2)`.
  - Interactive: `active:bg-surface-inset active:shadow-(--shadow-soft-pressed)` + `pressScale`, hover `raised-2`, chevron `group-active/card:text-text-muted`.
- **`ListItem.tsx` `ListGroup`**: `shadow-(--shadow-soft-raised-1)`. Rows unchanged, plus chevron `group-active:text-text-muted`.
- **`Toggle.tsx`**:
  - Track `border border-edge bg-surface-inset shadow-(--shadow-soft-inset)`; checked `bg-accent-muted border-accent`.
  - Knob unchecked `bg-surface-raised border border-edge shadow-(--shadow-soft-raised-1)`; knob checked `bg-accent text-on-accent`.
  - Night classes unchanged.
- **`Segmented.tsx`**:
  - Container `bg-surface-inset shadow-(--shadow-soft-inset) border border-edge` (track look: `border-border`).
  - Selected `bg-surface-raised border border-edge shadow-(--shadow-soft-raised-1) text-accent-text` (+ `Check` in default).
  - Drop the Dark ring and the Day `--shadow-1`. Night unchanged.
- **`FilterPill.tsx`**:
  - Rest: `border border-edge bg-surface-raised shadow-(--shadow-soft-raised-1)` + `pressScale`.
  - Selected: `border-accent bg-surface-inset shadow-(--shadow-soft-pressed) text-accent-text` + `Check`.
  - Night keeps `night:border-2 night:bg-accent-muted`.
- **`Tag.tsx`**: `border-border-strong bg-transparent night:border-border`.
- **`ScanSlot.tsx`** (empty): `bg-surface-inset shadow-(--shadow-soft-inset)`.
- **`Modal.tsx`**: `shadow-(--shadow-soft-overlay)`.
- **`BottomNav.tsx`**: `border-t border-divider bg-bg`; active well `bg-accent-muted shadow-(--shadow-soft-pressed)`.
- **`NavRail.tsx`**: `bg-bg` (`night:bg-bg-sunken`); active well as BottomNav.
- **`TopBar.tsx`**: scrolled `bg-bg border-divider`, no shadow.
- **`PinKeypad` / pad keys**: soft raised; pressed inset with no transition and no scale.
- **`QuickAddButton` (FAB)**: `raised-2` + `[html[data-motion=rich]_&]:active:scale-[1.02]`.
- **Readout**: an `instrumentWell` prop (default off).

---

## 10. Previews

Rendered with the exact tokens above (Atkinson fonts from `node_modules`) at 2× device scale with Playwright, looked at, and iterated five times:
- **v1 → v2**: added a dark-only pressed shadow for filled keys.
- **v2 → v3**: calmed the Day nav well and added the Day card hairline.
- **v3 → v4**: lightened the Dark `edge` for margin.
- **v4 → v5**: applied the craft rules:
  - key + ambient shadows with no light layer, and a lit face
  - muted Dark colours and tinted on-colour text
  - a tinted toggle track, so the primary is the only solid teal fill
  - the delete confirm as a red danger button
  - no "·" joiners and sentence-case labels
  - a flat page intro and note above one list container
  - pressed keys at 0.97

| File | Content |
|---|---|
| `/tmp/claude-0/s/614090061852/scratchpad/soft/soft-all.png` | Day · Dark · Night side by side (the Night column approximates today's flat Night) |
| `/tmp/claude-0/s/614090061852/scratchpad/soft/soft-day.png` | Full Day column: app bar + theme track, Readout card with instrument well, interactive cards (rest, pressed), flat section heading + intro + note, one list container with a pressed row, tint and solid placards, Tag, primary/secondary/tonal rest and pressed, ghost, danger-ghost, field, search, focused field, toggle off/on, filter pills, segmented, scan slot, delete sheet over scrim, bottom nav |
| `/tmp/claude-0/s/614090061852/scratchpad/soft/soft-dark.png` | The same in Dark (muted accent and status) |
| `/tmp/claude-0/s/614090061852/scratchpad/soft/soft-night.png` | The same in Night: flat, red on black, hairlines, no shadows |
| `…/soft-day-top.png`, `…/soft-dark-top.png` | Close-up: theme track, Readout well, cards |
| `…/soft-day-controls.png`, `…/soft-dark-controls.png` | Close-up: list container, placards, buttons rest vs pressed |
| `…/soft-day-bottom.png`, `…/soft-dark-bottom.png` | Close-up: pills, segmented, scan slot, sheet, nav |
| `…/soft-day-glare20.png` | Day under a simulated 20 % glare veil: shadows gone, edges and placards still define every control |

All of these files are in `/tmp/claude-0/s/614090061852/scratchpad/soft/`, together with the generator and proof, which can be re-run:
- `tokens.mjs` (the single source, with the v5 craft-rule overrides at the end)
- `build.mjs` → `preview.html`
- `shot.mjs`, `crop.mjs`, `glare.mjs`
- `proof.mjs` → `proof.md`
- `oklch.mjs` and `tint.mjs` (the C16 muting and C9 tints)

The scratchpad can be cleared; copy anything worth keeping.

---

## 11. Night

Night does not change:
- Every soft token is `0 0 #0000`. `surface-inset` = #0A0000 (today's field fill) and `edge` = #C00000 (= `border-strong`).
- Components keep their existing `night:` classes: 2 dp frames, `selection-edge`, the red-frame primary, black wells.
- No highlight, no gradient, no added light. C16 muting and C9 tinting do not apply (Night's own law governs).
- Night rules 1–12 are untouched. The DOM G = B = 0 check passes trivially, because no new colour reaches Night.

---

## 12. Do / Don't

**Do**
- Default to flat. Raise only what §5a lists: controls, one container per list or settings block, tiles that open something, and the Readout.
- Light everything from the top-left with key + ambient shadows, and let the lit face carry the highlight.
- Give every pressable thing a raised shape **and** an edge or solid fill at the non-text floor.
- Press in: raised → inset instantly; on tablets, scale 0.97. Lift only the FAB and dragged items (1.02).
- Keep one primary per view as the only solid teal fill; checked marks stay small.
- Keep status as the flat solid or tinted placard with its bezel, icon and word.
- Keep Night flat.
- Re-run `proof.mjs` (or DESIGN.md's generator) after any surface or colour change.

**Don't**
- Don't wrap page intros, section descriptions, single notes or short lists in cards, or put a card per list row (D7).
- Don't let a shadow be the only boundary of a control, or add any shadow layer lighter than its surface (D11).
- Don't emboss status, Tags or notices, or draw a coloured left stripe (D13).
- Don't stack raised on raised, use more than two shadow layers, or put a Tailwind `ring` on a soft element in Day or Dark.
- Don't animate `box-shadow`, use `filter: blur()`, `backdrop-filter`, noise or dither (D20), or put a shadow on each list row.
- Don't use gradients for convexity, pastel tints, a second accent, pure grey or cream neutrals (C4, D4).
- Don't give a second button the solid teal fill, or put arrows on action buttons (D1).
- Don't apply soft shadows in Night, to disabled controls, or to skeletons.

**Anti-patterns avoided** (UUPM and Impeccable)

| Source | Anti-pattern | How this spec avoids it |
|---|---|---|
| UUPM `Neumorphism` | "Do not use for … high-contrast required"; accessibility risk high | Follows `Soft UI Evolution`: measured contrast (233/233 cells), visible focus, edges |
| UUPM `Neumorphism` | Pastels, `linear-gradient` surfaces, 2–3 shadow layers, light/dark shadow pair | Brand navy and teal only, no gradients, two layers (key + ambient), no light layer |
| UUPM `Neumorphism (Mobile)` | `not-recommended` for dark mode | Dark gets a lifted navy panel so depth reads, plus edges; Night has no soft look at all |
| UUPM pro-rules | Icon and boundary contrast ≥ 3:1; stable press states; consistent elevation scale | Edges ≥ 3.43 (Dark) / 4.60 (Day); transform-only press, bounds fixed; one six-token scale |
| UUPM `blur-purpose` | Blur as decoration | No filter blur, no backdrop-filter |
| Impeccable craft-floor | "Soft-shadowed rounded rectangles standing in for content" | §5: content is flat; only controls and real groups are raised |
| Impeccable craft-floor | "Glass and blur as decoration"; "zero-offset coloured halos" | None; every shadow is navy-tinted and cast by the top-left light |
| Impeccable craft-floor | "A bar down one side … inset shadow" | Insets are all-round wells; status keeps full frames |
| Impeccable craft-floor | "Light or dark picked by category" | Themes are still chosen by scene; the soft look only skins Day and Dark |
| Impeccable SKILL "the brief wins" | — | The owner's soft brief and craft rules are honoured; the hard constraints win where they collide |

---

## 13. Slop check (craft rules D1–D20)

| # | Indicator | How the soft direction avoids it |
|---|---|---|
| D1 | Arrows on every button | Chevrons only on interactive cards and navigation rows that open something. Buttons carry a leading verb icon at most ("Delete record" with `Trash2`). No "→" on actions |
| D2 | Little dots between words | No " · " joiners in any soft component or preview copy. The Readout meta, list supporting lines and card subtitles use separate lines or plain phrases ("From 3 sights", "Expires 14 Feb 2027") |
| D3 | Eyebrows | No label above a title. Section headings are flat `title` text on the panel, with no kicker, all-caps tag or pill. Settings group labels name a group of rows only |
| D4 | Cream backgrounds | The panel is navy-tinted slate (#E6EDF4) in Day and navy (#12263D) in Dark. Every neutral and shadow is navy-tinted (C4). No warm off-white |
| D5 | One italic word in the headline | Not used. No italics anywhere in the soft components |
| D6 | Sparkle icons | No `Sparkles` or `Wand`. Soft depth is never used to dress up "smart" features |
| D7 | Everything in a card | §5 is the rule. Page intros, section descriptions, single notes, short lists, empty states, placards and bars sit flat on the panel. A list is **one** raised container with hairline dividers, never a card per row. Nothing nests |
| D8 | The word "quiet" | Not in any UI copy in this spec or the previews |
| D9 | Numbered sections | No "01 / 02" in the UI. (This spec's own document sections are numbered for cross-reference only.) |
| D10 | Pulsing green dots | No pulsing or live dots. Status is a static placard. Shadows never animate |
| D11 | Blurry glows behind the hero | No layer of any shadow is lighter than its surface (§2). No halo, no coloured shadow, no blur filter. The highlight is the lit face, not an emitted glow |
| D12 | Instrument Serif | Atkinson Hyperlegible Next and Mono only (the previews load them from `node_modules`) |
| D13 | Coloured left borders | Status shows through full-frame placards. Notices have full frames. Inset wells are all-round. No one-sided stripe or inset bar |
| D14 | Three icon cards in a row | §5c bans grids of identical icon cards. Hubs use rows in one container. The two-up tiles in the preview carry different content and no icon tile |
| D15 | Pills above the headline | No pill or badge above a page title. Placards sit beside the title, in the card header's trailing slot |
| D16 | The word "real" | Not in any UI copy |
| D17 | Made-up stats | Previews use labelled specimen data only. Empty states show no fake zeros. No soft "stat tiles" |
| D18 | Two-word sentences | Notes and descriptions are full sentences ("Keep the originals on board. The app tracks the dates.") |
| D19 | Sections fading in on scroll | Nothing animates on scroll. Soft surfaces render complete on the first frame |
| D20 | Dithering | No dither, grain or noise texture on the panel. The matte look comes from flat fills and shadows only |

---

## 14. Craft rules C, E and F: where this spec applies them

| Rule | Applied |
|---|---|
| C2, C13 | Buttons `px-5` minimum; padding wider at the sides than top and bottom, in keys, pills, the Readout well and cards |
| C4 | All neutrals and shadows are navy-tinted (§3a) |
| C7 | Two-layer key + ambient shadows (§2, §4) |
| C9 | Tinted text on colour (§3c) |
| C10 | Readout value and unit align on the baseline in the well |
| C11 | Fields keep visible labels; placeholders are format examples only |
| C12 | One hue per role; teal never status |
| C15 | Flat headings: more space above than below (§5b) |
| C16 | Muted Dark accent and status (§3b) |
| C19 | Flat empty states with one CTA |
| E3 Von Restorff | One primary per view, the only solid teal fill; the overdue placard is the brightest object in every theme |
| E6 Prägnanz | Three shapes only: raised, inset, flat |
| E9 Common region | One raised container per list or settings block |
| E11 Similarity | Every key is raised the same way and every well inset the same way |
| E14 Occam | Content flat; no decorative surfaces |
| F1, F2 | 0.97 press and 1.02 lift are the only squash; the instant press state is the only anticipation (§7) |
| F4 | Rest → pressed → rest; no idle shadow animation |
| F11 | One top-left light, two-layer shadows, no 3D tilt (§2) |
| F12 | One calm instrument panel; the slop rules apply (§13) |
| F13 | One primary, large and in thumb reach; destructive actions are ghost text away from it, and only the confirm step is a filled red key |
| F17 | Press state within one frame (shadow cut is instant) |

---

## 15. Risks

| Risk | Detail | Mitigation |
|---|---|---|
| **Sunlight: shadows vanish** | Under a 20 % veil the key shadow halves and the ambient line disappears. The panel then reads as flat. | By design: every boundary is an edge or a fill, and the glare render confirms controls stay findable. Card hairlines stay in Day. |
| **Sunlight: thinner outlines and tinted text** | The 1 dp `edge` at 4.67 falls to 2.79 under a 20 % veil, while today's 2 dp `border-strong` on white falls to 3.20. Tinted cards cost ~0.3 on muted text (3.70 vs 3.99), and the tinted primary sits at 3.54 vs 3.62. | On the first bridge-wing check (S25 Ultra, full brightness, noon): if fields are hard to find, set **Day fields and search to a 2 dp `edge`** (`day:border-2`, no token change). If muted text struggles, Day `surface` can move toward #F6F9FC. Do not darken `bg`: it is the binding constraint. |
| **No light layer: does it still read as "soft"?** | Without the neumorphic white highlight, softness comes from the lit face, a wide soft key shadow, inset wells and rounded keys. In Dark the face/panel step is small (1.06). | The v5 previews show raised and inset reading clearly in both themes. If Dark keys look flat on device, raise Dark `surface` toward #192F49 (re-run the proof). Do not add a light layer. |
| **WebView cost: paint** | A blurred `box-shadow` is painted per element. ~10 raised containers plus their keys on Home is fine; a shadow per row in a 200-row register would not be. | One container per list (§5); blur ≤ 20 px; ≤ 2 layers; no shadow on rows, skeletons or table cells. Measure the Documents register (50+ rows) and Home with Chrome remote DevTools (Paint flashing, Performance) on the S25 Ultra at 120 Hz. Budget: no dropped frames while flinging. |
| **WebView cost: animation** | Transitions on `box-shadow` repaint every frame. | Shadows cut; only `transform` and colours animate. The 0.97 scale is a composited transform. Sheets animate `transform`, so the overlay shadow is painted once. |
| **WebView cost: inset shadows on long forms** | Long forms have 10–20 fields, each with an inset shadow. | Acceptable at a 5 px blur. If profiling shows jank, drop the ambient inset layer first. |
| **Ring composition** | A Tailwind ring adds a layer, and a bare `none` voids the ring. | Edges use `border`; Night tokens use `0 0 #0000`; the `danger` ring becomes a border. |
| **Night leakage** | A soft token without a Night value would fall back to the `:root` Dark value: navy shadows at 03:00. | Every soft token is defined in the Night block as `0 0 #0000`. The palette unit test plus the Playwright Night pixel scan (G = B = 0) catch any leak. |
| **Dark identity shift** | `bg` moves from #07192F to #12263D, and accent and status are muted. The app reads a step lighter and calmer in the cabin. | Still deep navy; text ratios 9–16:1. If the owner wants the old depth, #0D2036 still works (`text-faint` 6.18) with slightly weaker shadows. |
| **Lamp colours no longer identical** | Day and Dark solids now differ (C9 tinting, C16 muting). | The tier grammar is unchanged (solid > tint > plain, then icon, word, hue), and the bezel keeps each solid crisp. DESIGN.md §3's "lamp" bullet is amended (§1b). |
| **Parallel edits** | Other agents had uncommitted changes in `Button`, `FilterPill`, `Segmented`, `ListItem`, `Modal`, `ThemeSwitcher` and `src/design/motion.css`. | Apply §9D by intent, re-reading each component first, and reconcile `motion.css` per §7. |
| **Visual debt mid-migration** | Half-migrated screens mix flat white cards and soft keys. | Ship tokens and components in one batch (the `--shadow-1/2/3` aliases move untouched call sites automatically), then run DESIGN.md pre-flight check 11 in all three themes. |
