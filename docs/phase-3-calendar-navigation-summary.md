# Phase 3 summary: Duty calendar and Navigation

Status: **built and checked. Waiting for your review.** Nothing new starts until you approve.

This replaces the first Phase 3 (ship features), which was removed on 14 Dec 2026 at your request. See
`docs/scope-change-2026-12-14.md`.

## What was built

### Ship features removed
- The LSA/FFA register, ship certificates, checklists, defects, ship reports and their alerts are gone.
- Migration 004 deletes their tables and scans. Older backups still restore; the removed parts are skipped.
- The Ship tab keeps the ship's particulars and your contract.

### Duty calendar (Planner tab)
- **Job orders:** a task with a due date.
  - Each one has a title, details, who gave it, an optional start, a due date with an optional time,
    a status (to do, in progress, done), notes, a reminder (default 1 hour before) and an optional high
    priority.
  - Times are in ship time.
- **Views:** Day, Week and Month.
  - Overdue jobs and jobs in progress are pinned at the top.
  - Your watches show with the jobs.
  - The week is one list with a heading for each day.
- **Tablet landscape:** the calendar, the agenda and the open job sit side by side.
- **8-inch tablet and phone:** the job opens over the calendar.
- **Reminders:** the phone notification shows the title only, and tapping it opens the job.
- **Home:** today's jobs appear beside your watches, and overdue jobs count in the Overdue tile.

### Navigation tab
Every tool:
- shows "Cross-check only. Doesn't replace official methods, publications or ECDIS.";
- takes the time in UTC, zone time or LMT;
- updates as you type;
- shows its working steps;
- can be saved to the log.

The tools:

| Tool | Gives you |
|---|---|
| Sight reduction (LOP) | Intercept toward or away, Ho, Hc, Zn, the intercept point and a plot. Covers the Sun, Moon, planets and 58 stars. |
| Fix from sights | A fix from two or more lines, an optional running fix, angles of cut, an error ellipse (1 nm per line, your choice) and each line's distance from the fix. |
| Gyro error: Sun azimuth | Gyro error High, Low or Nil. Add a compass bearing to get compass error and deviation. |
| Gyro error: amplitude | Rising or setting Sun. You choose the method each time; the app remembers the last one. |
| Gyro error: star or planet | As for the Sun, from any planet or navigational star. |
| Almanac | GHA, SHA, declination, SD and HP for any time, plus equation of time and meridian passage. |
| Almanac check sheet | The five check dates with the app's figures and blank columns for the printed values. It can be printed as a PDF. |
| Log | Every saved result with its working. Exports as CSV or PDF. |
| Settings | Height of eye, index error, temperature, pressure and the last DR. DUT1 is under advanced settings and is 0 by default. |

- **Caution notes:** Sirius and Rigil Kentaurus carry "Check against the Nautical Almanac."
- **Tablet layout:** in landscape the inputs are on the left and the result stays in view on the
  right, with the plot and the working beside it.
- **Phone:** a one-line result bar sits above the tabs.

## Accuracy

The almanac is computed on the device, from the VSOP87 theory for the Sun and planets, a standard lunar
theory for the Moon and Hipparcos catalogue positions for the stars. It was checked against two
independent sources:

| Compared with | Dates | Largest difference |
|---|---|---|
| A second ephemeris library (astronomia) | 168 instants, 2024 to 2030 | Sun 0.002′, planets 0.003′, stars 0.009′, Moon 0.041′ |
| JPL DE421 | Sample dates, 2024 to 2030 | Sun, planets and Aries 0.007′, Moon 0.040′ |

Your limit is 0.2′. **Still to do on board:** fill in the printed Nautical Almanac values for the five
dates. Use the check sheet in the app (Navigation → Almanac → Print the check sheet) or
`docs/navigation/almanac-check.md`. The method is written up in `docs/navigation/method.md`.

## Checks before approval

| Check | Result |
|---|---|
| Typecheck and lint | Pass |
| Unit tests | 1,680 of 1,680 pass. They cover the calculations against reference values, and the screens show the same figures as the calculations. |
| End-to-end tests, 5 screen sizes | 80 of 80 pass |
| Airplane-mode test (offline check) | 57 screens and 3 exports, 0 network requests. No INTERNET permission. |
| Night red | No green or blue light on any Planner or Navigation screen |
| Impeccable finish review | 8 fixes found; all done, including 2 blocking |
| GitHub build (APK) | Navigation commit 0396f73 passed. The final commit is building. |

Screenshots: `docs/screenshots/phase3-calendar-nav/`. Every screen is captured on 4 screen sizes (tablet
landscape, tablet portrait, 8-inch tablet, phone) in Day, Dark and Night red.

## To test on the tablet

1. Turn on airplane mode.
2. Add a job order due in 2 hours, with a reminder 1 hour before. Check that the notification arrives
   and that tapping it opens the job.
3. Reduce a real sight from your last watch. Compare the intercept and Zn with your own working.
4. Do a gyro error by amplitude at sunrise or sunset. Try both methods.
5. Print the almanac check sheet, then fill it in from the Nautical Almanac.

## Questions for you

**Navigation**
1. Height of eye stays blank until you enter it. Is that right?
2. If you change height of eye or index error inside a tool, it also becomes your default. Should it?
3. The time of a sight starts blank, with a "Use the time now" button, rather than filled with the
   current time. Is that what you want?
4. Chronometer error applies only when you enter the time as UTC. Is that right?
5. Amplitude works for the Sun only. Do you want the Moon too?
6. The app warns of a poor fix when no two lines cross at 30° or more. Is 30° right?
7. A running fix moves all the lines to the time of the last sight. Do you need to choose a different
   fix time?

**Duty calendar**
8. Keep the "High priority" tick?
9. Do you need jobs that repeat (daily, weekly or monthly)?
10. A job with no due time shows "Any time". Would you prefer "By end of day"?
11. Should job orders belong to a contract, so they're kept with that contract when it ends?

**Earlier questions still open**
12. On the phone, where should the status chip go?
13. Should restoring a backup ask you to confirm a second time?
14. Should times show "Zone Z" for UTC?
15. Should the phone PIN field shake on a wrong PIN?
16. Should exports mask numbers by default?
