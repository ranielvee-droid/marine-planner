# Professional-look polish plan (all screens)

The owner asked to "fix the UI in everything, use Impeccable and UI UX Pro Max, make it look professional".
Four independent reviews ran:
- Impeccable critique and audit of the Phase 2 screens: 27/40, 13/20.
- A whole-app launch review (Impeccable + UI UX Pro Max): 26/40, 15/20, checklist 27 pass / 3 fail.
- The UI UX Pro Max checklist with browser measurements: pending when this was written.
- Security / privacy / accuracy: fixed separately in the data layer.

This file is the single fix list. **Keep** what the reviews praised:
- Night red (pure #RR0000, scans gated)
- token discipline
- the status placard (icon + word + tier)
- Atkinson type with slashed-zero tabular figures
- 48 dp targets
- skeleton loading
- plain, exact copy
- visual restraint: no gradients, glow or glass

## Decisions taken by the lead (binding for all fixers)

- **Mono rule.** Mono is for Readouts, clocks, IDs and numbers in data cells, table columns and list-row data lines. Prose sentences and chip words stay in the UI face; Atkinson Next already has tabular, slashed-zero figures. ProgressBar value text: mono only on the number. Human dates use one formatter everywhere, "02 Jan 2027" with a leading zero. Record this in DESIGN.md.
- **Three chip shapes only:**
  - `StatusChip` for status.
  - `Tag` for neutral facts (Current, Next, Coming, In renewal, Submitted). Spec: 1 dp `border`, `bg-bg-sunken`, `text-text-muted`, 16 px icon, never dashed.
  - `FilterPill` for interactive filters.
  - Dashes stay only on empty scan slots.
- **Document status words** are always "Expired" / "Expiring soon" / "Valid" / "No expiry". On Home, documents use the same words with days ("Expired 12 d", "In 20 d"). Never use "Renew" as a status.
- **One name per feature:**
  - "Documents" for the register (Me list, hub card, title).
  - "Next-contract check" for that screen and every entry to it.
- **Open / add / delete grammar:**
  - Open: whole-card interactive with a trailing chevron. No footer link that repeats the title.
  - Add: the register uses an extended FAB on phone and a filled button in the list header on tablet. Everywhere else, a tonal "Add …" in the SectionHeader action slot.
  - Delete: a `danger-ghost` button, red text plus Trash2; Night uses action-fg.
- **One primary per view.**
- **Notices:**
  - The title takes the text colour.
  - DisclaimerBanner becomes a compact InlineNotice.
  - New `caution` kind (neutral frame, CircleAlert) for undated advice.
  - Amber only for time-based "due".
- **Night scan viewer:** no true-colour toggle in Night. If the user needs true colours, the viewer says "Switch to Dark to see true colours". The red law has no exception.
- **Width rule:** `PageContainer` with three variants, all left-aligned to the app-bar title gutter, never centred:
  - `form` max-w-4xl
  - `reading` max-w-[68ch]
  - `dashboard` full width

  The PanelLayout list width is `clamp(320px, 28vw, 400px)`.
- **Cards size to their content** on tablet: `align-items: start`, `grid-auto-rows: min-content`. A shorter page is better than empty card interiors.
- **No tinted-circle icon discs** (the template tell). Use bare 24 px icons in text-muted, or none. Lock screens all use the AppMark.

## Batches

- **A. Design system and shell** (src/design/**, src/app/shell/**, DESIGN.md, shell/common/kit i18n)
  - S1 app bar
  - S2 PageContainer and panel widths
  - S4 Tag
  - S5 Button danger-ghost, SectionHeader action slot, Card interactive
  - S6 notices
  - S7 ProgressBar
  - S9 Segmented radio-list fallback and SettingRow
  - S10 lighter theme control, "Night" in the rail
  - Sheet close button
  - ImageViewer Night rule
  - ScanSlot nowrap
  - KeyValue at wide widths
  - Night text weight hierarchy
  - "Works offline" pill moved to About
- **B. Home, Planner, Navigation, Ship:** S3 tiles and grid, the Today card, the Planner/Navigation tablet grids and single notice, Ship width, Home empty-register state.
- **C. Documents (certificates):**
  - urgent-first order
  - filters in a sheet
  - row layout ("Expires …")
  - Renew near the status
  - medium-tablet pinned scan preview, and a scan column on create
  - naming
  - delete dialog wording
  - No-expiry hint
  - detail header actions
  - scan preview duplication
  - scroll the selected row into view
  - next-contract row wording
- **D. Me and exports:**
  - hub cards (open grammar)
  - add/delete grammar on bank, next of kin, employers and sea service
  - the contract screen's stretched card, "Expires before" wording and Renew chip
  - sea-service number formats
  - exports: one primary, tablet layout, Documents-folder note
  - CV tidy-up (no eyebrow label, one table style, duration format, a particulars line)
  - icons
  - demo avatar
- **E. Settings, Backup, Onboarding, Lock:**
  - S9 frames
  - Security auto-lock list, "No PIN set" as a Tag
  - Appearance previews
  - Backup action placement
  - onboarding: Saved chip, tinted discs, Today button, tablet width, landscape footer, Security footer
  - lock screen marks, PIN dots, one verb "Set a PIN"

## Added from the UI UX Pro Max measurement review (68/90)

Batch A (sent to the shell agent): the 360 px top bar, the shell scroll lock, the exact Night photo filter, `<html lang>`, the RadioCard border, the 14 px status words, the rail gap, the list width, and a hook to move focus to the detail panel.

Batch C, Documents:
- The hidden "Number" label in register rows is positioned against `<body>` and stretches the page. Make the row `relative`, or use the clip-based visually-hidden pattern.
- Masked numbers are read aloud as "bullet bullet…". Hide the bullets from screen readers and add hidden text "Number ending 000A".
- The search placeholder is cut off at 360 and 412 px. Change it to "Search documents".
- After opening a row in two-pane layouts, move focus to the detail heading.

Filipino is partial by design (about 12 % of the certificates and Me strings), so English and Filipino can mix inside one card. Full translation is out of scope for this pass. It is listed as an owner item.

## Requests from the data and security fixes (for the feature batches)

- **Batch B, Home:** `useDashboardItems` in src/features/home/statusProvider.ts should read `const meLocked = useLockStore(selectLocked('me'))` from `@/data/security`. Add meLocked to the cache key (`${today}|${windowMonths}|${meLocked}`) and to the effect dependencies, so custom labels hide and show again when the Me lock changes.
- **Batch C, Documents:**
  - Add `certificates.json` `types.custom`: "Custom document" and tell the lead. The provider's redacted label will switch to it.
  - Delete dialog wording:
    - When deleting an older version: `delete.olderTitle` "Delete this older version?" and `delete.olderBody` "This removes this older version and its scans from the renewal history. The current document stays as it is."
    - When deleting a current document that has history: `delete.currentWithHistoryBody` "This deletes the document and its scans. The previous version, which expires on {{date}}, becomes the current document again."
  - `alerts.ts` may call `requestAlertsReschedule(db)` from `@/data/platform/alertsRescheduler` instead of its own debounce.
  - Shared scan file names: use the preset type label (never the custom text) through `safeExportFileName`.
- **Batch D, Me and exports:**
  - Sea-service sign-off validation goes through `seaServiceDatesError(signOn, signOff, today)`: 'reversed' maps to `entry.reversed`, 'future' to `entry.future` "Sign-off can't be after today."
  - Records with `days === 0` are labelled `service.notStarted` "Not started yet".
  - Exports screen: `exports.json` `sharedFolderNote` "Exports are saved in Documents › SeafarerAssistant › Exports. Other apps that can open your files can read them, and they stay after you uninstall the app." and `sharedFolderDelete` "Delete them in the Files app when you no longer need them."

## Final Impeccable review after the polish (disposition: fix)

The review compared the BEFORE and AFTER screenshot sets. Its material fixes are queued to run after the tablet-motion work, because both touch src/design and src/app/shell.

1. **Tablet-landscape width.**
   - Problem: Navigation, Planner, Exports, onboarding, me-bank, me-next-of-kin and me-employers use under half of a 1973 px screen. The cause is `form max-w-4xl` applied to every tab root.
   - Decision:
     - Tab roots and hubs use `dashboard`, with multi-column grids at 840 dp and up.
     - Navigation and Planner: a 3-column tool grid.
     - Exports: a card grid.
     - Onboarding: bring back the "Your answers so far" panel beside the form.
     - Me lists (bank, next of kin, employers): a 2-column card grid at expanded width.
     - `form` stays for real forms only.
2. **Phone detail screens show two stacked large titles** ("Documents" above "Passport"). In single-pane detail the record name is the one large title; the section name is not repeated.
3. **The old theme control remains** on onboarding, the lock screen and the kit gallery. Use one component everywhere.
4. **SectionHeader descriptions are squeezed beside the action on phone.** Put the description full width under the title and action row.
5. **InlineNotice action links** wrap onto two centred lines. Left-align them. Dates never break inside ("29 Apr 2027" stays on one line).
6. **The register FAB covers the first row's status chip at rest.** The list needs bottom padding of the FAB height plus 16 dp, and the first viewport must never hide a status.
7. **Navigation still stacks two notices.** Merge them into one; the cross-check sentence stays word for word.
8. **Me overview on tablet:** an orphan Security card. Fold it into the grid or drop it, since the list already has Security. Show "Remove photo" only when a real photo exists.

Ceiling ideas, optional: a live readout strip (UTC, ship time, next watch) on the Planner and Navigation hubs; on Night switches, an outlined knob for the off state.
