# Craft rules: the owner's five lists, applied to Seafarer Assistant

> **Update, 24 Dec 2026.** The owner chose a new look from a reference picture: always light, blue, gradient hero card and tiles (`DESIGN.md`). These rules still bind, with four changes:
> - Everything about Dark, Night red, raised and inset surfaces is void.
> - Gradients are allowed where DESIGN.md §2 lists them (never on text).
> - Coloured icon tiles in menus are allowed, in the blue family only.
> - The coloured shadow under the primary button is allowed; other glows stay banned.

On 13 Dec 2026 the owner sent five lists:
- 20 Practical Animation Tips
- 10 Niche Design Hacks
- 20 Practical Design Tips
- 20 AI Design Slop Indicators
- 20 Design Laws

The instruction was: "Implement these also. Avoid AI slop."

This file turns each list item into a concrete rule for this app. It binds every agent, alongside DESIGN.md, `docs/phase-2/polish-plan.md`, `docs/design/soft-surface.md` and `docs/phase-3/motion.md`.

Where an item conflicts with a hard owner requirement, the requirement wins and the conflict is noted. The hard requirements are:
- Night red adds no light.
- Text meets the 7:1 sunlight contrast floor.
- Targets are at least 48 dp.
- Status is shown as icon + word.
- Everything works offline.

## A. Animation (all rich motion is tablet-only; phones keep quiet motion)

1. **Press feedback.** Buttons and pressable cards scale to 0.97 on press (transform, 120 ms). With soft UI, press also moves from raised to inset.
2. **Never animate from scale 0.** Popovers, sheets and toasts enter from scale 0.96–0.98 plus opacity.
3. **Tooltips.** Once one tooltip is open, the next opens with no delay and no animation. (DeX hover hints.)
4. **Popovers grow from their trigger.** Set transform-origin to the trigger side for menus, the select, the filter sheet on tablet, and the date sheet when anchored.
5. **Fast.** Durations are 120, 180 or 240 ms only. Nothing over 300 ms. Screens open instantly; navigation has no entrance animation.
6. **No animation on key presses:** the PIN keypad, typing and keyboard shortcuts. Press colour only, with no scale on the keypad.
7. **Frequent UI is not animated:** tab switches, list scrolling, row selection highlight, theme switch (instant cut). Animate rare feedback only.
8. **Hover the parent, move the child** (DeX mouse). Hovering a card nudges its chevron 2 px. The card itself only changes its shadow or border.
9. **Hit areas.** Every target is at least 48 dp. Small icons get an enlarged invisible hit area (for example a chevron inside a 48 dp box).
10. **Easing.** Ease-out for entering and exiting. Ease-in-out for things moving on screen (panels resizing, the FAB hiding).
11. **Ease-in-out** for moving UI, as in 10.
12. **No hover on touch.** Hover styles sit inside `@media (hover:hover) and (pointer:fine)` only.
13. **Custom easing.** Use the tokens `--ease-out: cubic-bezier(0.2, 0.8, 0.2, 1)` and `--ease-in-out: cubic-bezier(0.65, 0, 0.35, 1)`, or DESIGN.md's tokens if they are already defined. No `linear` and no default `ease`.
14. **Icon swaps crossfade with a short blur** (2 px, 120 ms) on tablet. Night uses opacity only, since blur over red is fine but the extra cost is not worth it.
15. **Stagger.** When the detail panel content appears (tablet), sections stagger by 30 ms, capped at 4 steps. Lists never stagger.
16. **Swap in place.** Text state swaps ("Back up now" → "Backing up…" → "Backed up") keep the button width fixed (min-width from the longest label), so nothing jumps.
17. **Arcs:** not applicable. Nothing in this app travels across the screen.
18. **Lifted items** (dragging, a FAB press) gain scale 1.02 and a deeper shadow (Day and Dark only).
19. **Roll numbers, don't swap.** Readout and count changes roll digit by digit (tabular figures, so widths stay steady).
20. **No shaky animations.** Animate transform and opacity only, use `will-change` sparingly, keep pixel-aligned resting positions, and never animate width, height or top.

## B. Niche design hacks

1. **Disable on submit.** Create, Save, Back up, Export, Finish onboarding and Renew go disabled and busy while running, and a double submit is impossible. The PIN already guards against this.
2. **Bigger hit areas:** see A9.
3. **No theme flash.** The theme applies before first paint (the inline init script plus the native launch window). It holds across lock, onboarding and reload. Night never flashes Day.
4. **Image aspect ratios.** Scans, thumbnails and the profile photo use `aspect-ratio` and `object-fit: contain` (scans) or `cover` (photo), with a reserved box, so nothing shifts while loading.
5. **Enter to submit.** Enter in single-field sheets (PIN, renew number, target months, search) submits. In multi-field forms Enter moves to the next field and the last field submits.
6. **Scroll margin.** Focused fields and anchor targets get `scroll-margin` that clears the sticky app bar and the keyboard, so they are never hidden.
7. **Validate on blur, not while typing.** Once a field has shown an error, re-validate on each change so the error clears as soon as it is fixed.
8. **Error states.** Every async view has loading, empty, error-with-retry and success states. Errors say what happened and what to do next.
9. **Pause toasts on hover** (DeX) and while focused. Toasts with an action stay until dismissed. Error toasts never auto-dismiss.
10. **Open Graph images:** not applicable. This is an offline app with no web pages.

## C. Design tips

1. **Left-align long text.** Only short empty-state titles may be centred; descriptions are always left-aligned.
2. **Button text fills about half the button.** Horizontal padding is roughly equal to the label width on short labels. Use `px-5` minimum for buttons with text, and don't make full-width buttons on tablet.
3. **Body text is regular weight (400).** Bold is only for titles, labels of emphasis and Readouts.
4. **Tint the greys blue.** Neutrals use the navy hue (cool grey), never pure grey. This already holds in DESIGN.md; keep it in soft UI.
5. **Keep Delete far from Save.** Delete goes at the bottom of a detail view, or on the opposite side of a dialog's button row from the confirming action, never next to the primary.
6. **Tight headline line height:** 1.1–1.2 for headlines and Readouts, 1.5 for body.
7. **Layer shadows.** Soft UI shadows are two layers (key and ambient), as `docs/design/soft-surface.md` specifies. Day and Dark only.
8. **Sentence case everywhere**, including buttons, titles, tabs and status words.
9. **Tint text on colour.** Text on a coloured fill is a tinted shade of that hue (meeting contrast floors), not pure black or white, except where the contrast floor needs it.
10. **Align on the baseline.** Readout number and unit, label and value rows, and chip text with neighbouring text align on the text baseline (`items-baseline`).
11. **Labels, not placeholders.** Every field has a visible label. Placeholders only show a format example ("e.g. 13 Jun 2027") or are absent.
12. **One hue per colour role.** Accent is teal, OK is green, due is amber, overdue is red, info is steel. Never two different greens, and never teal used for status.
13. **More padding on the sides** than top and bottom in buttons, chips and cards.
14. **Say what buttons do.** Use verb + object: "Back up now", "Create PDF", "Add document", "Delete account", never "OK", "Submit" or "Yes".
15. **More space above headings than below** (proximity: a heading belongs to what follows it).
16. **Mute colours in dark mode.** Dark status and accent colours are slightly desaturated while still meeting contrast. Night is governed by its own law.
17. **Right-align numbers** in tables and columns (register PDF, totals, quantities, GRT/kW), using tabular figures.
18. **Gap = small text height.** The gap between an icon and its label, or a chip and its text, is about the x-height of the small text (6–8 px).
19. **Every empty state has a CTA** that says what to do: "Add your first document", "Add equipment", "Run the weekly check".
20. **Bigger landing-page CTAs:** not applicable (no landing page). The onboarding Welcome CTA is the analogue: one large primary.

## D. AI design slop: banned in this app

| # | Indicator | Rule here |
|---|---|---|
| 1 | Arrows on every button | Chevrons only on navigation rows and cards that open something. Never on action buttons ("Create PDF →" is banned). |
| 2 | Little dots between words | **Banned.** Do not join facts with " · ". Use layout instead: separate lines, label and value pairs, or commas in prose. This replaces existing uses such as "Bulk carrier · 32,000 GRT · 9,000 kW" and "Expired · 12 d". |
| 3 | Overusing eyebrows | No small all-caps or grey label above a title. Section labels are allowed only where they name a group of rows (settings groups). |
| 4 | Cream backgrounds | Backgrounds are navy-tinted cool neutrals. No cream, beige or warm off-white. |
| 5 | One italic word in the headline | No italics for emphasis in UI. |
| 6 | Sparkle icons | Banned. No Sparkles or Wand icons, and nothing labelled "smart" or "AI". |
| 7 | Everything in a card | Cards only group related, actionable content. Page intros, section descriptions, single notes and simple lists sit on the background. In soft UI, a single raised container holds a list, never a card per row. |
| 8 | The word "quiet" | Banned in UI copy. "Real" is banned too (16). |
| 9 | Numbered sections | No "01 / 02" section numbering. Onboarding's "Step 2 of 8" is functional and allowed. |
| 10 | Pulsing green dots | No pulsing or "live" dots. "On watch" is a static placard. |
| 11 | Blurry glows behind the hero | No glows, anywhere. |
| 12 | Instrument Serif | Not used. Atkinson Hyperlegible Next and Mono only. |
| 13 | Coloured left borders | No coloured left-edge stripes on cards, notices or rows. Status shows through placards. |
| 14 | Three icon cards in a row | No three-up feature-card grids with an icon on top. Tool lists use rows or a grid of plain items without icon tiles. The Appearance theme previews show actual themes, not icon cards, and are allowed. |
| 15 | Pills above the headline | No badge or pill above a page title. |
| 16 | The word "real" | Banned in UI copy. |
| 17 | Made-up stats | Never show invented numbers. Demo data is clearly fictional and only in `?seed=demo`. Empty states show no fake zeros or charts. |
| 18 | Two-word sentences | Copy uses full plain sentences. No "Fast. Offline. Yours."-style fragments. |
| 19 | Sections fading in on scroll | Banned. Nothing animates on scroll. |
| 20 | Dithering | No dither or noise textures. |

## E. Design laws: how each shows up here

1. **Aesthetic-usability:** the soft-surface polish raises trust, but never at the cost of contrast or affordance.
2. **Proximity:** spacing groups things (C15). A label sits closer to its value than to the next row.
3. **Von Restorff:** one thing stands out per view. Overdue or expired status is the brightest item, and there is one primary button.
4. **Zeigarnik:** incomplete work stays visible. Open defects, unfinished onboarding (resume) and checklists started but not saved (resume draft).
5. **Tesler's law:** the app absorbs complexity. It computes due dates, survey windows, sea-service totals and the 6-month rule, so the user doesn't.
6. **Prägnanz:** use simple shapes and the fewest visual devices. Three chip shapes only.
7. **Serial position:** the most important items go first and last. Bottom nav runs Home … Me; a list shows "Needs attention" first; the primary action comes last in a footer.
8. **Progressive disclosure:** advanced fields (course dates, revalidation, window overrides, service log) sit behind "More details" or appear only when relevant.
9. **Common region:** related controls share one container (one raised group for a settings block or a list).
10. **Goal gradient:** show progress through onboarding steps, checklist completion ("7 of 12 checked") and contract days.
11. **Similarity:** the same thing always looks the same: status placards, tags, open, add and delete.
12. **Recognition over recall:** presets, pickers, recent values and visible labels instead of typing from memory.
13. **Pareto:** Home and the top of each list serve the 20 % of tasks used 80 % of the time: what's due, what's expired, back up.
14. **Occam's razor:** remove anything without a job, such as duplicate counts, repeated titles or decorative icons.
15. **Parkinson's law:** quick actions finish fast. "Mark done" is one tap with today's date, editable afterwards. A checklist is "all OK" in one tap, then you mark the exceptions.
16. **Uniform connectedness:** steps and related items connect visibly (the renewal history chain, the checklist → defect link).
17. **Paradox of the active user:** people don't read manuals, so the UI teaches in place with helper text under fields and empty states that explain.
18. **Cognitive load:** at most one decision per sheet, filters folded into a sheet, about 7 items per visible group.
19. **Default effect:** safe defaults. Alerts are on. Backups are on, keeping 7. Masking is on for exports. Intervals are pre-filled and marked "verify".
20. **Peak-end:** the peak and the end of a flow feel good. Finishing a task (backup, export, checklist saved, onboarding done) ends with a clear success state, which is a success check on tablet, and the next step.

## F. 20 Principles of UX & Animation (owner, 13 Dec 2026)

Rich motion is tablet-only, as in section A. The UX laws apply everywhere.

1. **Squash and stretch.** Only the 0.97 press scale and the 1.02 lift (A1, A18). No elastic or bouncy deformation, because this is an instrument.
2. **Anticipation.** No wind-up before actions; it would delay the user. The only allowed form is the instant press state that comes before release.
3. **Staging the focus.** When a sheet or dialog opens, the scrim dims everything else and focus moves into it. When a detail opens on tablet, focus moves to its heading. One thing changes at a time.
4. **Pose to pose.** Animate between clear states only: rest → pressed → done. No idle or looping animation.
5. **Follow-through.** A success check finishes its stroke after the button text settles: a stagger of about 60 ms, inside the 240 ms budget.
6. **Slow in and slow out.** Use the easing tokens (A10, A13). Nothing moves linearly except the progress fill.
7. **Moving in arcs.** Not applicable (A17).
8. **Secondary action.** Haptics accompany the motion (press tick, success, error). The icon swaps while the label swaps. Never decorative extras.
9. **Snappy timing.** 120, 180 and 240 ms only (A5).
10. **Exaggerated feedback.** Feedback is clear but not exaggerated: the error shake is at most 6 px, the success check is a single stroke, and status words carry the meaning.
11. **Solid drawing in 3D.** The soft-surface light source is the same everywhere: top-left, two-layer shadows (docs/design/soft-surface.md). No 3D tilt.
12. **Overall appeal.** One calm, coherent instrument panel. The slop rules in section D apply.
13. **Fitts's law.** Primary actions are large and near the thumb on phone (bottom footers, the FAB) or near the content on tablet. Destructive actions are small and far from primaries (C5).
14. **Bigger hit areas.** 48 dp minimum, with invisible padding for small icons (A9, B2).
15. **Hick's law.** Few choices per view: filters folded into a sheet, about 3 options before "More", one primary.
16. **Miller's law.** Chunk information: numbers grouped (32,000), document numbers masked to the last 4, about 7 items per group, long checklists split into sections.
17. **Doherty threshold.** Respond within 400 ms. Show the press state instantly. Show a skeleton when work takes over 150 ms, and progress when it takes over 1 s (exports, backups). Use optimistic UI for autosave.
18. **Postel's law.** Be liberal in what you accept: typed dates in many formats, spaces or dashes in numbers, any capitalisation, pasted IMO numbers with the "IMO" prefix. Be strict and consistent in what you show.
19. **Jakob's law.** Follow Android conventions users already know: Back behaviour, the bottom nav, the system share sheet, the system file picker, the FAB, swipe to dismiss sheets, pull-down only where it is native.
20. **Frequency of use.** Daily tasks (what's due, mark done, run the weekly check, back up) take one or two taps from Home. Rare tasks (change type, export the register, survey overrides) sit deeper.
