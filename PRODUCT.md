# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Shipped as an Android APK through Capacitor. The web app runs inside an Android WebView on Samsung devices, so Android conventions apply on top of web ones: 48 dp touch targets, system Back, window insets, split-screen and DeX resizing.)

## Stack

delegated: React 19 + TypeScript + Vite, Tailwind CSS 4 for tokens and utilities, Motion for animation, Capacitor 8 for the Android shell, `@capacitor-community/sqlite` (SQLite on Android, sql.js in the browser) with versioned migrations, Vitest for calculation and data tests, Playwright for screen checks. Chosen because the owner's plan suggested this stack and every library is MIT/Apache/BSD licensed and bundles fully offline.

## Users

- **Primary:** a newly promoted Third Officer (3rd Mate) on merchant ships. On board for months at a time with no internet. Uses the app on a Samsung Galaxy Tab S11 Ultra (landscape and portrait, S Pen) and a Galaxy S25 Ultra (mostly portrait, one-handed). Situations: on the bridge during watch (day glare on the bridge wing, a dark bridge at night), in the cabin off-watch, in port with brief connectivity, and at home between contracts.
- **Secondary (later):** other seafarers of any rank who install the APK. Start from a clean app with onboarding. English first; Filipino planned.

The job: keep the 3rd Mate's responsibilities under control without a laptop: personal certificates and documents, the duty calendar with job orders, hours of rest (added 24 Dec 2026, `docs/rest-hours.md`), and navigation cross-checks (LOP, azimuth, amplitude, gyro error). The ship's LSA/FFA register was removed on 14 Dec 2026 by owner decision (`docs/scope-change-2026-12-14.md`); exam study for Second Officer came back on 24 Dec 2026, with a timed mock exam (`docs/exam-study.md`).

## Product Purpose

Seafarer Assistant is an offline personal assistant for a ship's officer. It records what must not be forgotten (expiries, inspections, drills, rest hours), computes what must be right (gyro error, celestial lines of position, CPA, UKC, tides) with visible working, and teaches what must be known (COLREGs, buoyage, signals) with interactive infographics. Success: nothing expires unnoticed, every inspection is on time with a dated record, every calculation can be cross-checked on a real bridge, and the owner can switch ships every contract without losing history.

## Positioning

Built for one real 3rd Mate's actual duties, organised by person and by ship (contracts), fully offline with on-device data and file-based backup. Navigation tools show their working steps and carry a cross-check note; they are decision aids, never a replacement for official publications or ECDIS.

## Operating Context

- No network after installation: no CDNs, remote fonts, APIs, analytics or cloud AI. Updates arrive as an APK file in port.
- Used with gloves or a wet hand on a moving ship; in direct sunlight on the bridge wing. At night the app is still light (owner's decision, 24 Dec 2026): lower the device brightness on a dark bridge.
- Alongside: the ship's PMS, SMS, official publications (COLREGs, SOLAS, IAMSAR, Bowditch), the company's forms, the agency's certificate requests, the Master's standing and night orders.
- Data stays on the device. Daily automatic backups to device storage (keep 7), manual backup and restore, reminders to copy backups to a USB-C drive or laptop. Offline sync between tablet and phone by QR code and backup file (later phase).
- Phone: one-handed, bottom bar with a raised Navigation button, home-screen widget (later). Tablet: a sidebar, two or three panels, S Pen drawing and markup (later), keyboard and mouse in DeX.

## Capabilities and Constraints

- Works 100% offline. Everything is bundled.
- One APK, adaptive layout: phone (< 600 dp) one panel with the bottom bar; tablets a sidebar (full from 960 dp wide, narrow below) with two panels from 800 dp and three from 1400 dp. Re-layouts on rotation, Android split-screen and DeX.
- Main tabs: Home · Planner · Navigation · Ship · Me.
- One look: always light, blue. No dark mode, no Night red, no theme switch (owner's decision, 24 Dec 2026, `docs/scope-change-2026-12-24.md`).
- Status vocabulary everywhere: green OK, amber due soon, red overdue/expired, always with an icon and a text label, never colour alone.
- Tabular numerals for bearings, times and positions, so columns line up. One bundled icon set (Lucide).
- Touch targets at least 48 dp. Screens open instantly; animations are small and never slow.
- Autosave every field as it is edited. Nothing lost on app close or battery death.
- Optional PIN or fingerprint lock for the whole app and separately for the "Me" section. Bank details masked to the last 4 digits. Sensitive data encrypted at rest where Capacitor and SQLite allow it.
- Errors logged locally, viewable in Settings, never sent anywhere.
- Multi-user ready: nothing personal is hard-coded; a `Person` has many `ShipAssignment`s; ship records belong to a ship; database migrations are versioned; all UI text lives in translation files.
- Original content only: no text copied from copyrighted publications. Users import their own PDFs.
- Undecided: Play Store listing details, optional accounts and cloud backup (architecture must leave room, no rewrite).
- Terminology: 3rd Mate / Third Officer, OOW, LSA/FFA, PMS, SMS, COC, COE, STCW, GMDSS, LOP, CPA/TCPA, UKC, HRU, EPIRB, SART, PEME, SIRB, SID.

## Brand Commitments

- Name: **Seafarer Assistant**.
- Look (binding, owner's direction of 24 Dec 2026, which replaces the first brief's navy, teal and three themes): always light and blue, after a reference picture the owner sent. White, very round cards on a pale blue ground, one blue gradient card per screen, vivid figure tiles, clear status colours, high contrast readable in sunlight. `DESIGN.md` is the spec.
- Voice: plain, exact, professional. Short labels. No hype. Every navigation tool carries: "Cross-check only. Doesn't replace official methods, publications or ECDIS."

## Evidence on Hand

- The owner's build plan (the brief) with full module and feature lists for 12 phases.
- No real certificates, ships or sights are in the repository; the owner will test with real data privately. Demonstration data in screenshots is synthetic and labelled so.

## Product Principles

1. Offline is not a mode; it is the only mode.
2. Never depend on colour alone, hover, or a steady hand.
3. Show the working: every calculated number can be checked step by step.
4. The ship changes, the history stays: everything belongs to a person or a ship.
5. Nothing personal in code: a new user starts clean.

## Accessibility & Inclusion

Legible in direct sunlight. Minimum 4.5:1 text contrast (3:1 for large text and controls). 48 dp targets with 8 dp gaps. Respects reduced motion and system font scaling. Keyboard and mouse usable in DeX. Screen-reader names on every control.
