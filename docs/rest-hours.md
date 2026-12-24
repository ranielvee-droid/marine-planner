# Rest hours

Built 24 Dec 2026, after the owner said "Next phase" (plan section 6.6). Screens: `/planner/rest` (month) and
`/planner/rest/:day`. Rules engine: `src/domain/restHours.ts`. Record: table `rest_day` (schema v7).

This is the officer's own check. The official record is the one kept on board, and the app says so.

## The limits checked

| Limit | Rule | How the app reads it |
|---|---|---|
| Rest in any 24 h | at least 10 h | Every 24 h, at every minute, not only 00–24. |
| Rest in any 7 days | at least 77 h | Every 168 h, at every minute. |
| Two rests | the 10 h in no more than two rests, one of 6 h or more | The 24 h counted from each start of work. Only the two longest rests make the 10 h. |
| Between rests | no more than 14 h | From the end of one rest to the start of the next. |

Source of the limits: STCW Code Section A-VIII/1 and MLC, 2006 Standard A2.3.

## Readings that needed a choice

Where a text can be read in two ways the app takes the stricter one.

1. **A break under 1 h is not rest.** It counts as work, and it does not end a stretch of work.
2. **No exceptions.** The 70 h week and the three-rest day need the flag State's approval, so they show as breaches.
3. **A third rest is not a breach by itself.** It counts towards the 77 h, never towards the 10 h.
4. **The entire watch is work**, as marked.
5. **Time nobody recorded is never rest.** A check that needs it says so. Without the last 24 h the app gives no time to stop work.
6. **A clock change** is counted at midnight: a day is 23, 24 or 25 h long (up to 3 h of change either way). At the
   date line a date can be recorded twice or be left out.
7. **A breach belongs to the day the limit is passed**, not to the day the 24 h began.
8. **The master's right to call out crew in an emergency** is not modelled. Such work shows as a breach; the remark explains it.

## Latest time to stop work

The first minute at which one of the four limits would break if the officer worked on from now without a rest. It uses
the record only, never the plan.

## Warning before a breach

- On the screens: "Breach ahead" with the day and time, when the recorded days and the planned watches lead to a breach in the next 7 days.
- As a notification (id 7002) one hour before that breach. It gives the time only. Android may deliver it some minutes late, because the app does not ask for the exact-alarm permission.
- The app cannot know about work that is not marked, so it cannot warn about it.

## What counts as recorded

A day is recorded only when the officer marks or fills it. Today and later days are a plan. A day filled in before it
was over waits for "Confirm". A day filled after it was over counts as confirmed.

## The monthly record

- PDF: one A4 landscape page for each ship, in our own layout, with the fields of the usual IMO/ILO record: ship, IMO number, flag, name, rank, watchkeeper, a half-hour grid, rest in the day, least rest in any 24 h and any 7 days, remarks, and lines to sign. Figures under a limit carry `*`.
- CSV: one row for each recorded day.
- Days not recorded and days not over are left blank. File names carry the type and month only (`Rest-hours_2026-12.pdf`).

## Sources

The documents below could not be opened from the build environment (its network blocks these sites). The readings come
from the passages a web search returned, so check them against the originals or the ship's own instructions.

- Norwegian Maritime Authority, questions on hours of work and rest (rolling 24 h, breaks under 1 h, the entire watch is work): https://www.sdir.no/en/Seafarers/Working-and-living-conditions-for-seafarers/hours-of-work-and-rest/ofte-stilte-sporsmal-om-arbeids--og-hviletid/
- UK MCA, MSN 1842 (24 h counted from the start of work): https://assets.publishing.service.gov.uk/media/5a81a30840f0b62302698611/1842.pdf
- UK MCA, MSN 1877: https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/874664/MSN1877_Combined.pdf
- ILO, MLC questions, C2.3.i (short breaks are not rest): https://faqmlc.ilo.org/en/knowledgebase-category/c23/c23i
- IMO/ILO model record of hours of rest: https://wwwcdn.imo.org/localresources/en/OurWork/HumanElement/Documents/ILO-IMO-Hours%20of%20rest_1.pdf

## Tests

`src/domain/restHours.test.ts` holds breach and non-breach examples worked by hand, and a second, slow implementation
that counts half-hour cells on 60 random records of 12 days and must agree with the engine.
