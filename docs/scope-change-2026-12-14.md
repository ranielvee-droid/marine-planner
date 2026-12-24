# Scope change, 14 Dec 2026 (owner)

The owner said: "I dont need the lsa ffa, i need only personal details, Calendar for duty can input job order,
calculates LOP, azimuth, gyro error. This will be in tablet."

Clarified with the owner on the same day:

| Question | Owner's answer |
|---|---|
| Ship features built in Phase 3 (LSA/FFA, ship certificates, checklists, defects, ship reports) | **Remove all of them.** The Ship tab keeps only the ship name and particulars, and the owner's contract. |
| Devices | **Tablet first, phone still works.** Design and check every new screen for the Galaxy Tab S11 Ultra first. Phone layouts must keep working, with less polish. |
| Job order | **A task with a due date**: a job given to the owner (by the Chief Mate or Master) with title, details, who gave it, start and due date and time, status (to do / in progress / done) and notes. Shown on the duty calendar together with the watch schedule. |
| Navigation | **All four**: gyro error by sun azimuth, gyro error by amplitude, celestial LOP (sight reduction by the intercept method) for Sun, Moon, stars and planets, and star and planet azimuth. |

## Remaining scope

- **Personal details:** Phase 2, kept. Profile, documents register, sea service, contract tracker, exports.
- **Duty calendar with job orders:** new, in the Planner tab.
- **Navigation:** new, in the Navigation tab.
  - LOP (sight reduction).
  - Azimuth: Sun, star and planet.
  - Amplitude.
  - Gyro error, with a log.
- **Kept unchanged:** Home, Settings, Backup, lock, onboarding, soft surface, craft rules, tablet motion.
- **Out of scope until the owner asks again:** the rest of the original plan (COLREGs, library, voyage file, rest hours and so on). Rest hours came back on 24 Dec 2026: see `docs/rest-hours.md`. The exam study, with a timed mock exam, followed on the same day: see `docs/exam-study.md`, and so did the COLREGs: see `docs/colregs.md`.

## Binding rules for the navigation tools (owner's plan, sections 6.5 and 8)

- Every tool shows *"Cross-check only. Doesn't replace official methods, publications or ECDIS."*
- Inputs in UTC, zone time or LMT. Every result shows **expandable working steps** and can be saved to a log with date, time and position.
- **Accuracy.** The plan asks: "Check sun, star and planet GHA/Dec against the Nautical Almanac on at least 5 dates. They must agree within 0.2′. Show me the comparison table."
  - The almanac in this app is computed on the device, from formulas that work offline.
  - This environment cannot get the Nautical Almanac. Instead, the app's results are compared with a second, independent ephemeris implementation on many dates. The two must agree within 0.1′.
  - The table is laid out so the owner can add the printed Nautical Almanac values for 5 dates and confirm the 0.2′ check.
- **Libraries:** only MIT, Apache-2.0 or BSD licences. No network access.
- **Navigational stars:** positions come from public catalogue data. Star names are facts. No text is copied from publications.
