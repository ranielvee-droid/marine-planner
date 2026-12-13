# Phase 1 verification report

# Seafarer Assistant Phase 1: combined design critique and audit triage

**Method.** Critiques A and B ran as separate sub-agents and did not see each other's results. The detector could not run (launcher unavailable in this environment), so B took Playwright measurements instead: 324 page loads, plus 81 more at 360, 600 and 800 wide. Three more reviews also reported: a technical audit, a UI UX Pro Max pre-delivery checklist (its Python scripts were not run; the reviewer read the rules and judged by hand), and a security and offline review. The synthesizer spot-checked each finding against the source code, e.g. `ThemeToggleButton.tsx`, `Segmented.tsx`, `panels.ts`/`PanelLayout.tsx`, `AutosaveField.tsx`, `MeScreen.tsx`, `ShipScreen.tsx`, the ship and settings `routes.tsx`, `DisclaimerBanner.tsx`, `attempts.ts`, the backup `index.ts`, `AndroidManifest.xml`, `index.html`, the i18n files and `DashboardScreen.tsx`. Matching findings from different reviewers were merged.

## Scores
- **Design Health Score (critique A):** 26/40, *Acceptable* (65%, one point below Good). Weakest heuristics: H3 User control, H4 Consistency, H5 Error prevention and H7 Flexibility, each 2/4. Cognitive load: 3 failures (moderate).
- **Audit Health Score:** **14/20, Good.** Accessibility 3, Performance 2, Theming 3, Responsive 3, Implementation Integrity 3.
- **Browser checks (B):** 34/40. Weakest is overflow, 2/4.
- **Security and offline:** 73/90.

## UI UX Pro Max checklist summary
72/90 across the 9 categories that apply: 54 checks pass, 9 fail, 5 not applicable.
- **Pass:** Style, Typography & Colour, Animation, Performance (with a note on bundle size).
- **Pass with gaps:** Accessibility (every clear button is just named 'Clear'; no focus move or skip link on route change; heading skip on Planner), Touch (one-tap Clear with no undo; a haptic on every autosave), Forms (no enterkeyhint on Ship/Me; DD/MM/YYYY dates rejected).
- **Fail:** Layout & Responsive (Segmented overflows at 360 dp or with large fonts), Navigation (theme cycle goes Night to Day; ship detail has no Back on phone; Settings shows Back on tablet).
- **Owner requirements:** all pass except "three themes in one tap" (FAIL). Two are only partly met: the adaptive layout breaks at 360 dp and between 600 and 800 dp, and haptics fire too often.

## Security and offline summary
- **No P0.** No request leaves localhost: 0 in 405 loads by B, 0 in 108 by the audit, and the offline-check script passes both its static and dynamic checks.
- **Night red never leaks.** 54,468 colour samples and 135 Night screenshots contain no green or blue.
- **Backup crypto meets the spec:** AES-256-GCM, PBKDF2 at 600k iterations, transactional restore, and a safety backup before restoring.
- **The lock gate cannot be bypassed.**
- **Gaps:**
  - P1 SEC-01: automatic and pre-restore backups are unencrypted ZIPs in shared Documents.
  - P1 SEC-02: the Android manifest still declares INTERNET.
  - P2: no CSP (SEC-05).
  - P2: the PIN attempt guard is in memory only and resets on restart (SEC-03).
  - P2: Backup and Restore are reachable around the Me lock (SEC-04).
  - P2: some licences need your decision (LIC-01).
  - P3: dev and demo hooks ship in production (SEC-06); device_* data-extraction domains are missing and the Firebase hook is still in Gradle (SEC-08).

## Priority issues (in triage order)
**1. Broken tasks, data loss, unreachable controls**
- **P1 Theme control is a cycle** (A-F1, AU-F1, U-UUPM-01, B-B9). Day to Night takes two taps, and leaving Night shows full white Day on a dark bridge. This breaks the "one tap" rule and DESIGN.md §7 / Night rule 10. → batch 1
- **P1 The clear X wipes autosaved data with no undo** (A-F2, U-UUPM-03, U-UUPM-04). → batch 4
- **P1 Auto-lock and theme Segmented controls are clipped or overflow** at 360, 600 and 800 dp and with large fonts. The selected value can become impossible to see or tap (B-B1, U-UUPM-02, AU-F2). → batches 2, 1, 5
- **P1 At 600–799 dp the two panels are only 260 px each**, so field values are cut off (B-B2). → batch 1
- **P1 Automatic and pre-restore backups are unencrypted** (S-SEC-01). → batch 5, plus an owner question
- **P1 INTERNET permission is declared** (S-SEC-02). → batch 6
- **P1 The native window, splash and navigation bar are navy** (not a token colour), including in Night (AU-F3). → batch 6
- **P2 Backup and Restore bypass the Me lock** (S-SEC-04); **the PIN attempt guard resets on restart** (S-SEC-03); **the restore warning is below the fold** (A-F14). → batch 5
- **P2 Ship detail has no Back on phone** (U-UUPM-05). → batch 4

**2. Missing states and safeguards**
- No CSP (S-SEC-05, AU-F9). → batch 6
- 'No PIN set' uses the same badge as unbuilt features (A-F10). → batch 5

**3. Flow, hierarchy, responsive layout and system drift**
- Home order and zero tiles (A-F3, A-F4). → batch 3
- Tablets are mostly empty space (A-F5, U-UUPM-14). → batches 3, 4, 6
- No route shows three panels yet (B-B4, documented). → batch 6
- Green placards on things that are not status (A-F6). → batches 3, 4
- Day counts disagree between Home and Me (A-F7). → batch 3
- Large date shown in ISO format (A-F8). → batch 6
- Project jargon reaches users (A-F9). → batches 3–6
- Ship time is hard to change (A-F13). → batches 3, 5
- Stepper shows bare numbers (A-F15). → batch 6
- Pills and radio cards rebuilt outside the kit (AU-F6). → batch 2
- Entry chunk 278 kB gzipped (AU-F4, U-UUPM-13). → batch 5
- Dashboard re-renders every second (AU-F5). → batch 3

**4. Visual and motion**
- Night decoration brighter than status (A-F11). → batches 2, 6
- Night selection and main action hard to tell apart (A-F12). → batch 2
- Owner contrast floors missed (B-B3 Day disclaimer 6.58:1; B-B6 Dark notice text 6.89:1). → batch 2
- Layout-property transitions (AU-F8). → batch 2

**5. Cleanup (P3, only in files already being changed)**
- B-B5, B-B7, A-F17, A-F18, A-F19, A-F20, A-F21, A-F22, A-F24, A-F25, AU-F7, U-UUPM-06 to U-UUPM-12, S-SEC-06, S-SEC-08.

## All findings
| id | sev | category | location | status |
|---|---|---|---|---|
| A-F1 (+AU-F1, U-UUPM-01, B-B9) | P1 | Theme control | ThemeToggleButton, AppShell, NavRail, OnboardingFrame | accepted → batch 1 |
| A-F2 (+U-UUPM-03) | P1 | Data loss / undo | AutosaveField, Ship, Me | accepted → batch 4 |
| B-B1 (+U-UUPM-02, AU-F2) | P1 | Overflow | Segmented; Settings Security / Appearance; Backup | accepted → batches 2 / 1 / 5 |
| B-B2 | P1 | Adaptive panels at 600–799 | panels.ts, PanelLayout | accepted → batch 1 |
| AU-F3 | P1 | Native theming | capacitor.config, colors.xml, systemBars.ts | accepted → batch 6 |
| S-SEC-01 | P1 | Backup privacy | data/backup | accepted → batch 5 (+ owner question) |
| S-SEC-02 | P1 | Offline enforcement | AndroidManifest | accepted → batch 6 |
| A-F3 | P2 | Hierarchy | Home phone | accepted → batch 3 |
| A-F4 | P2 | Readout / zero state | Home tiles | accepted → batches 3, 2 |
| A-F5 (+U-UUPM-14) | P2 | Tablet density | Home / Planner / Nav / Me / onboarding | accepted → batches 3, 4, 6 |
| A-F6 | P2 | Status vocabulary | Ship / Me / Home 'Current', 'On contract' | accepted → batches 3, 4 |
| A-F7 | P2 | Figure consistency | Home contract vs Me | accepted → batch 3 |
| A-F8 | P2 | Date format | Onboarding contract Readout | accepted → batch 6 |
| A-F9 | P2 | Jargon copy | i18n (home, me, settings, planner, navigation) | accepted → batches 3–6 |
| A-F10 | P2 | Placeholder affordance | Planner / Nav rows; 'No PIN set' | accepted → batches 6, 5 |
| A-F11 | P2 | Night tier law | Stepper, ProgressBar, InlineNotice | accepted → batches 2, 6 |
| A-F12 | P2 | Night selection | Segmented, Button | accepted → batch 2 |
| A-F13 | P2 | Ship time | Settings > Time, Home | accepted → batches 5, 3 |
| A-F14 | P2 | Destructive restore | RestoreSheet | accepted → batch 5 |
| A-F15 | P2 | Onboarding length | Onboarding | partly accepted (stepper part, batch 6); Templates step / early finish → owner question |
| A-F16 | P2 | Typed dates | Date inputs | rejected (documented Phase 2 deferral; owner question) |
| B-B3 | P2 | Contrast floor | DisclaimerBanner (Day) | accepted → batch 2 |
| B-B4 | P2 | Three panels unused | Shell / docs | accepted (documentation) → batch 6 |
| AU-F4 (+U-UUPM-13) | P2 | Bundle size | boot.ts, data/backup | accepted → batch 5 (motion part batch 2) |
| AU-F5 | P2 | Re-render cost | DashboardScreen useClock | accepted → batch 3 |
| AU-F6 | P2 | Kit drift | ChoiceChips, parts.tsx, WatchStep | accepted → batch 2 |
| U-UUPM-04 | P2 | SR labels | Clear buttons | accepted → batch 4 |
| U-UUPM-05 | P2 | Back | /ship/:shipId | accepted → batch 4 |
| S-SEC-03 | P2 | PIN throttling | data/security/attempts.ts | accepted → batch 5 |
| S-SEC-04 | P2 | Me lock scope | Backup screens | accepted → batch 5 |
| S-SEC-05 (+AU-F9) | P2 / P3 | CSP, predictive back, /dev/kit | index.html, manifest, dev routes | accepted → batch 6 |
| S-LIC-01 | P2 | Licences | package-lock | owner question; sql.js move → batch 6 |
| A-F17 | P3 | Security nudge | Onboarding / Settings Security | accepted → batches 6, 5 |
| A-F18 | P3 | Rail label, gear state | NavRail, BottomNav | accepted → batch 1 |
| A-F19 (+AU-F7 settings) | P3 | Duplicate titles | SectionFrame | accepted → batch 5 |
| A-F20 | P3 | Next watch | TodayCard | accepted → batch 3 |
| A-F21 | P3 | Loud previews | Appearance | accepted → batches 5, 2 |
| A-F22 | P3 | Mono file names | Backup list | accepted → batch 5 |
| A-F23 | P3 | PIN dots | PinKeypad | accepted, not batched (later polish) |
| A-F24 | P3 | Label wrap | Appearance segment | accepted → batch 5 |
| A-F25 | P3 | Me order | MeScreen | accepted → batch 4 |
| B-B5 | P3 | Focus on scroll containers | tokens.css | accepted → batch 2 |
| B-B6 | P3 | Contrast floor | InlineNotice (Dark) | accepted → batch 2 |
| B-B7 | P3 | Placeholder clipping | Ship notes | accepted → batch 4 |
| B-B8 | P3 | Target spacing | DESIGN.md pre-flight 5 | rejected (WCAG passes; wording is an owner question) |
| AU-F7 (+U-UUPM-10) | P3 | Heading order | EmptyState, SectionFrame | accepted → batches 2, 5 |
| AU-F8 | P3 | Layout transitions | ProgressBar, Toggle | accepted → batch 2 |
| U-UUPM-06 | P3 | Haptic overuse | AutosaveField | accepted → batch 4 |
| U-UUPM-07 | P3 | enterkeyhint | Ship / Me fields | accepted → batch 4 |
| U-UUPM-08 | P3 | Date parsing | src/lib/dates.ts | accepted → batch 4 |
| U-UUPM-09 | P3 | Focus on route change, skip link | AppShell | accepted → batch 1 |
| U-UUPM-11 | P3 | Uneven tiles, nav labels at 200% | Home, BottomNav | accepted (Home part) → batch 3 |
| U-UUPM-12 | P3 | Back on root Settings (tablet) | settings/routes.tsx | accepted → batch 1 |
| S-SEC-06 | P3 | Dev code in production | dev/routes.tsx | accepted → batch 6 |
| S-SEC-07 | P3 | Attachment hashes | backup format | accepted, deferred to Phase 2 |
| S-SEC-08 | P3 | Extraction rules, Firebase hook | android/ | accepted → batch 6 |
| S-MU-01 | P3 | Multi-user | feature hooks | accepted, deferred |
| S-PII-01 | P3 | Seed IMO | seed.ts | owner question |
| S-PIN-01 | P3 | PIN iterations | pin.ts | accepted, deferred |

## Fix batches (file sets do not overlap)
1. Shell: theme control, panels, navigation
2. Design kit and tokens
3. Home dashboard
4. Ship and Me fields
5. Settings, Backup and Security
6. Onboarding, Planner, Navigation and platform (Android, CSP, docs)

## Run notes
- The detector did not run (launcher unavailable in this environment). The UI UX Pro Max Python scripts were not run either. All judgments are manual, backed by the reviewers' Playwright measurements and the synthesizer's code checks.
- The synthesizer started no server, wrote no repository files, committed nothing and did not touch .claude/settings.json.
- Batches 2 and 3 depend on each other only loosely: batch 3 relies on batch 2's StatusChip nowrap. Batch 5 relies on batch 2's Segmented fix for the Appearance and Auto-lock overflow.
- Batch 3 reuses the inclusive day-count helper in `src/lib/dates.ts` (owned by batch 4) without editing it.
- Not verified on a device: Android-native behaviour (system bars, splash, predictive back, haptics, Keystore, Documents visibility).


## Impeccable finish review, round 1

disposition: fix

Missing inputs: this is an Operate-mode, code-led refinement build on an existing DESIGN.md world. There is no direction contract, concept seed, comp round, `.impeccable/build` state, QUALITY BAR card or detector findings. I treated DESIGN.md and PRODUCT.md as the direction (THESIS/OWN-WORLD equivalents). The seed check (check 4) and comp-fidelity diff (check 2 measurement) are marked not applicable rather than failed. I judged GROUND against the colours DESIGN.md names. Detector did not run (launcher unavailable in this environment). Read: PRODUCT.md, DESIGN.md (sections 1–12 and Appendix B), craft-floor.md, android.md, scripts/screenshot-routes.json, and grep extracts of docs/integration-notes/shell.md and phase1-summary-input.md. docs/architecture.md was not read. Screenshots viewed: home (phone-portrait dark/night, phone-landscape day, tablet-landscape day, tablet-portrait dark), ship tablet-landscape dark, me (phone-portrait day, tablet-landscape night), backup tablet-landscape night, lock-app phone-portrait night, settings tablet-landscape day, navigation phone-portrait dark, planner tablet-landscape night, onboarding-watch phone-portrait day, onboarding-welcome tablet-landscape dark. The other ~390 captures were checked by script only: present, correct dimensions, not blank, and the Night pixel scan. Their visual content was not inspected.

## persistence
- Pass. PRODUCT.md and DESIGN.md exist, and DESIGN.md predates this pass, so it is the binding world.
- Evidence check passes:
  - All 27 routes × 5 viewports × 3 themes are present in docs/screenshots/phase1 (405 PNGs plus index.html).
  - Dimensions match each named viewport at DPR 2 (phone-portrait 824×1830, tablet-landscape 3946×2464, and so on).
  - No capture is flat or blank.
- Night palette law holds in the pixels: none of the 135 night PNGs has a pixel with G or B above 0.
- Not applicable: no comp round, state.json, hero-repro or approval records (code-led Operate build).
- Doc drift (not material on its own): the Night progress fill is #C00000 (`tokens.css`, with a rationale comment), but DESIGN.md progress-bar row says "Night: always `accent`". DESIGN.md has not been reconciled.

## fidelity
No comp. Element matrix against DESIGN.md and PRODUCT.md as direction:
- **GROUND: match.** Sampled from pixels:
  - Day `bg` #EAF1F8, `surface` #FFFFFF
  - Dark `bg` #07192F, `surface` #0F2138
  - Night `bg` #000000, `surface` #0A0000
  - No drift toward warm cream or blue-black slate.
- **TYPE: match.** Atkinson Hyperlegible Next for UI and Mono with slashed zeros for every figure (clocks, dates, IMO/MMSI, sizes, counts). Mono is used for data, not as costume.
- **MATERIAL: match.** Flat tonal cards; Day soft shadow only; hairlines in Dark and Night. No glow, bevel or imitation material.
- **Status placard (icon + word + tier): match.** OK / Due / Overdue chips with CircleCheck / Clock / TriangleAlert on Home, Backup and Settings preview. Night pattern tiers are correct (solid overdue, framed due, hairline OK).
- **Three-theme one-tap control: acceptable adaptation, weakly cited.**
  - On phone it sits in the app bar as three segments, which matches.
  - On tablet (≥600 wide and tall) it moves to the rail footer. DESIGN.md says "the trailing slot always holds the theme segmented control".
  - The only citation is the builder's shell.md note, not an owner answer. Still one tap from every screen, so the owner requirement is met, but DESIGN.md and the build disagree.
- **Adaptive shell: match.** Phone bottom tabs; rail at ≥600; list + detail on Ship, Me, Settings and Backup.
- **Teal accent discipline: contradicted.**
  - "On contract" (Home) and "Current" (Ship, Me) are teal `accent-muted` chips used as state labels.
  - DESIGN section 1 says teal is only for action, selection, checked, focus and progress, "never a status".
- **Placard consistency: contradicted.** "Current" has an anchor icon on Ship tablet but is a text-only chip on Me (phone and tablet). DESIGN says the placard is one object with one vocabulary.
- **Dashboard tablet composition: contradicted.**
  - The routes file says tablet sizes render a "no-scroll grid", but the screen does not use the space.
  - Tablet-landscape: the Today's duties card is about 55 % empty below its clocks, and the bottom quarter of the viewport is blank.
  - Tablet-portrait: the bottom ~35 % of the viewport is blank.
  - Landscape never forms the two- or three-panel reading PRODUCT.md promises for >840 dp.
- **Me tablet sea-service readout: contradicted (Readout rule).** "Total sea service" sits at the left and "46 d" at the far right, about 1,800 px apart on tablet-landscape. The label and the value no longer read as one unit, and the detail panel below is empty.
- **Readout (137 d left): acceptable adaptation.** Value + qualifier on one baseline, progress, mono figures. There is no ledger or status line, but this is a countdown, not a computed result.
- **Quick actions card: added without approval.**
  - Duplicates "Back up now" (filled button in the Backup card beside or above it) and Settings (already in the rail and app bar).
  - DESIGN.md defines Quick add as a FAB opening Task / Note / Log / Expiry. shell.md documents that FAB as off for Phase 1, so its absence is a cited adaptation; the substitute tile card is not.
- **Onboarding step rail: contradicted state.** onboarding-welcome tablet shows "Step 1 of 8" with steps 2–7 already ticked. This is likely the preview/demo seed leaking completion, but the capture presents a first-run screen with a false state.
- **Navigation phone: acceptable but redundant.** An intro paragraph, the cross-check Info note and a "These tools arrive in app updates" Info box stack three explanatory blocks above the content. The tool rows look like tappable list rows but have no chevron and no unavailable state.
- **Lock / PIN, Backup, Settings, Ship forms: match.**
  - 48 dp+ targets, 2 dp control outlines, primary action at the bottom on phone.
  - Night action renders as a red frame on #1A0000.
  - Sentence-case status words.
  - Autosave copy ("Changes save as you type", "Saved" chip in onboarding).

## ceiling
- **The Readout signature is under-spent.** DESIGN.md calls it "the one authored moment", yet no screen shows the full Readout anatomy (value, ledger line, status line). Home's 137 d countdown and Me's 46 d sit as loose numbers.
- **The 48 dp dashboard placard tile is unused.** It is the third placard size DESIGN.md defines. Home's Overdue and Expiring soon cards fall back to a 32 dp OK chip plus a sentence, leaving each card mostly empty.
- **Tablet landscape never uses a third column or the tool-panel width.** At 1973 dp, Planner and Navigation are a single ~730 dp centred column in a black or navy field.
- **Motion and haptics cannot be judged from stills.** Not assessed.

## material_fixes
1. Recompose the tablet Home grid (landscape and portrait) so the no-scroll grid fills the viewport. Size Today's duties to its content, or give it the watch strip from onboarding. Present Overdue / Expiring soon as 48 dp placard tiles. Do not leave half-empty cards and a blank lower third. (fidelity: dashboard composition; PRODUCT >840 dp layout)
2. Move "On contract" and "Current" off teal. Use the neutral steel Info tier, or a plain outlined chip with the anchor icon, so teal stays reserved for action, selection and focus. (fidelity: Restrained colour strategy, DESIGN section 1)
3. Make "Current" one placard everywhere: the anchor icon plus the word, on Me (phone and tablet) as on Ship. (fidelity: placard consistency)
4. On Me tablet, set "46 d" beside or under "Total sea service" as one Readout unit (value + qualifier on one baseline, ledger line, contract count as meta). Do not pin the label and value to opposite edges 1,800 px apart. (fidelity: Readout rule)
5. Remove or rethink the Home Quick actions card. It duplicates Back up now and Settings. Either drop it for Phase 1 or replace it with actions that are not already on screen. (fidelity: added without approval)
6. Fix the onboarding step rail so a step shows as done only after the user completes it in this run. Preview mode must not tick steps 2–7 while on Welcome; otherwise recapture with a fresh-state preview. (fidelity: contradicted state; truth)
7. Navigation phone:
   - merge the intro paragraph and the "These tools arrive in app updates" box into one block above the fixed cross-check note;
   - give the tool rows a visible unavailable state (a "Coming" chip with an icon), so they do not read as tappable rows that do nothing.
   (floor: states / copy)
8. Reconcile DESIGN.md with the build on two decisions, through the owner (phase1-summary-input already lists the theme-control question as open):
   - the tablet theme control in the rail footer versus the app-bar trailing slot;
   - the Night progress fill #C00000 versus `accent`.
   (persistence: binding doc drift)

## keep
Keep these intact while fixing:
- Night is red-only (zero G or B pixels across all 135 night captures), with the overdue-first light order.
- Atkinson Hyperlegible Next and Mono with slashed-zero figures.
- Status is always icon + word + tier.
- One-tap three-segment theme control on every screen.
- Exact navy, slate and white grounds.


## Impeccable finish review, round 2 (verdict)

Missing inputs: this is an Operate-mode, code-led refinement build on an existing DESIGN.md world. There is no direction contract, concept seed, comp round, `.impeccable/build` state or QUALITY BAR card. I treated DESIGN.md and PRODUCT.md as the direction (THESIS/OWN-WORLD equivalents), marked the seed and comp-fidelity checks not applicable rather than failed, and judged GROUND against the colours DESIGN.md names. Detector did not run (launcher unavailable in this environment).

**Recaptures checked (check 0 passes):** 405 PNGs in /home/user/marine-planner/docs/screenshots/phase1, all stamped 04:40–04:49. Every one has the right dimensions for its viewport and none is blank. A pixel scan of the 135 Night captures found no pixel with G or B above 0. I viewed:
- home tablet-landscape day, home tablet-portrait dark, home phone-portrait night
- me tablet-landscape night, me phone-portrait day
- ship tablet-landscape dark
- onboarding-welcome tablet-landscape dark
- navigation phone-portrait dark

I also read section 9 of docs/integration-notes/phase1-summary-input.md.

## verdict
1. **Tablet Home grid — partial.**
   - Fixed: the blank lower third is gone, the Quick actions card is gone, and the watch strip with its now mark is on the Today card. Overdue and Expiring soon are tiles with a roughly 48 dp OK placard.
   - Not fixed: the half-empty cards are still there; the grid now stretches them instead of leaving blank space. On tablet-landscape:
     - the Contract card has a dead band of about 900 px between the dates and "Ship details";
     - the "Coming in an app update" card is about 75 % empty;
     - the Today card has about 280 px of air above the strip;
     - each of Overdue and Expiring soon holds one centred chip in a mostly empty card.
   - Tablet-portrait has the same faults: Contract is about 40 % empty and the Overdue/Expiring tiles are mostly empty.
   - Rows were moved to fill the height, but the quality the finding asked for (cards sized to their content) is still missing.
2. **"On contract" / "Current" off teal — resolved.** Both are now neutral outlined chips with the anchor icon, in Day, Dark and Night (home tablet day, home phone night, ship tablet dark).
3. **"Current" as one placard — resolved.** The anchor and the word appear together on Me phone, Me tablet and Ship.
4. **Me sea-service Readout — resolved.** On Me tablet and phone, "Total sea service" sits over "46" with "d" on the same baseline, then a 1 dp ledger line, then "From 1 contract". The label and value read as one unit.
5. **Quick actions card — resolved.** It is absent from every Home capture viewed.
6. **Onboarding step rail — resolved.** onboarding-welcome tablet shows "Step 1 of 8" with Welcome current and steps 2–8 as plain numbered circles; none is ticked.
7. **Navigation phone — resolved.**
   - There is now one merged "These tools arrive in app updates" notice above the cross-check note.
   - Each tool row carries a neutral "Coming" placard (CircleDashed + word) and has no chevron.
8. **DESIGN.md drift — partial (by design).** Owner questions 2 (theme control in the rail footer vs the app bar) and 5 (Night progress fill #C00000 vs #FF0000) are now recorded in phase1-summary-input.md. DESIGN.md and the build still disagree until the owner answers.

**Regressions from the fix batch:** none seen in the captures viewed.

## remaining
- **Fix 1 (still open):** cards on the tablet Home grid (landscape and portrait) are stretched to fill the height, leaving large empty interiors.
  - Size the cards to their content and let the grid distribute the space. For example: the Contract card should not span both rows in landscape; the Coming card should not be a full-height tile; the Overdue/Expiring tiles need a compact height.
  - Or show the Readout ledger and status lines in the space.
  - Stretching the rows to the window height does not count as composing the no-scroll grid.
- **Fix 8 (open until the owner answers):** DESIGN.md versus the build on the tablet theme-control placement and the Night progress fill. The questions are recorded; the drift remains.

disposition: fix
