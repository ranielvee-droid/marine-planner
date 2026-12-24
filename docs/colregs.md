# COLREGs

Built 24 Dec 2026, after the owner said "Ok go approve all. Make also animations and UI techniques." (plan section 6.8).
The open questions were left to the builder, so each choice below can still be changed. It sits under Exam study
(`/study/colregs`). Rules and drawings: `src/domain/colregs/` and `src/features/colregs/`.

| Screen | What it does |
|---|---|
| `/study/colregs` | The way in: quiz, four tools, the Rules by Part, the quiz by topic |
| `/encounter` | Two ships meet: head-on, crossing from either side, overtaking and overtaken. Play, pause, seek, drag the other ship, turn her, change speeds. Choose whether both follow the Rules, one does nothing, or nobody acts |
| `/lights` | 15 kinds of vessel, night or day, turned by finger or slider, with the arcs from above and a list of what is seen |
| `/fog` | Rule 19(d) on a radar scope: where the contact is, which turn to avoid, and the run |
| `/sounds` | 17 signals: manoeuvring and warning, channel, fog, anchor and aground. Heard and seen |
| `/rules` | 43 cards: Rules 1 to 38, 39 to 41 on one card, and Annexes I to IV |
| `/quiz` | Ten pictures a round, from 51 |

## The texts

- **Written for this app.** No sentence is copied from the Convention or from a textbook. The screens say that on board
  the official text decides. No authority has checked them.
- **English only**, like the examination.

## The simulator is a teaching model

Flat sea, no wind or stream, ships drawn far too large, turning at 40° a minute. The Rules give no figures for the
following, so these are the app's own, and the screen says so:

- Head-on: each ship within 6° of the other's bow.
- Risk of collision: a closest point under 1 mile. A manoeuvre aims to pass at least that far.
- Overtaking follows the Rule: from more than 22.5° abaft the beam.
- In fog no ship holds on, and no manoeuvring signal is given, because the ships do not see each other.

## Sound

Made by the device (Web Audio) from the numbers of Annex III, with no recordings: a lower whistle for a longer ship. A
short blast lasts 1 second and a prolonged one 4.5 (the Rules say 4 to 6). The pauses between signals of up to two minutes are left out. The
signal can also be read, as bars and in words.

## The quiz

- Six topics: lights at night (13), shapes by day (10), which way she heads (4), who gives way (5), sound signals (15)
  and turns in fog (4). The case is fixed, the drawing (side, bearing, version of the vessel) is new each time.
- Only pictures with one possible answer are asked: a test compares each night picture with every other vessel from
  every side. Pushing ahead is never asked at night, since her lights are also those of other vessels.
- What was answered wrong comes first, then what was never asked, then the rest. An item is known after two right
  answers in a row.
- Every answer is stored (table `colregs_answer`, schema v10) and is in the backup. The quiz does not change the daily
  questions or the mock exams.

## Confirmed and not confirmed

This environment cannot open the official pages; it sees only extracts from a web search. **Confirmed that way**
(24 Dec 2026): the ranges of the lights (Rule 22), towing lights and the 200 m limit (Rule 24), the
fog signals of a vessel aground and of 12 to 20 m (Rule 35), the extra lights of trawlers and purse seiners (Annex II),
the whistle frequencies and distances and the size of the bell (Annex III), and from Annex IV the gun, the red flare, the
square flag with a ball, orange smoke, EPIRB and satellite alerts, and the dates of Part F.

**Written from general knowledge, please check in your own copy of the COLREGs:**

- Rule 27: the red and green lights, balls and diamonds of a vessel dredging; the three green lights or balls of a mine
  clearance vessel and the 1,000 m; what a vessel under 12 m may leave out.
- Rule 30: deck lights required from 100 m, and what a vessel under 12 m aground may leave out.
- Annex IV: the orange canvas with a black square and circle, the dye marker, and the raised and lowered arms.
- Rule 21: the sectors of the lights (225°, 112.5°, 135°).
- Annex I: the spacing and heights of the lights.
- Rule 38: which old exemptions still exist.

## Left out

- Vessels under tow, rafts and submerged tows are described on the card of Rule 24 but have no drawing to turn.
- The answers of the quiz cannot be cleared on their own.
