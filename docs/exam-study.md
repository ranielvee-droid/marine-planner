# Exam study

Built 24 Dec 2026, after the owner said "Next phase, build the exam study" (plan section 6.8). Screens: `/study`
(overview), `/study/session` (questions one by one) and `/study/questions` (the bank). Rules: `src/domain/study.ts`.
Record: tables `study_question`, `study_progress` and `study_answer` (schema v8), all in the backup.

## The questions

279 questions for the Second Officer examination: navigation 46, COLREGs 57, stability 45, cargo 45, meteorology 44,
GMDSS 42. They live in `src/features/study/bank/` and are part of the app, so they work offline.

- **Written for this app.** No question is copied from a book, a question bank or an official examination. They are not
  from MARINA or any other authority, and no authority has checked them. The screen says so.
- **English only**, like the examination.
- `bank.test.ts` guards them: at least 40 a subject, one right answer and three different wrong ones, no answer that
  stands out by its length, and 33 calculated answers worked out again by the test.
- **Not confirmed against the official text** (this environment cannot open it): the details of the IMSBC can test,
  the 8 hours of a radar SART after standby, the 4 hours for entering a position by hand, and the 25° for the largest
  GZ. They come from general knowledge of the rules. Check them before you rely on them.

## Own questions

Subject, question and right answer are enough. With wrong answers (up to three) it is asked like the others; without
them it is a card: show the answer, then say whether you knew it. Own questions can be changed and deleted (with Undo).
The app's own questions can only be taken out and brought back.

## When a question returns

| Right answers in a row | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| Days until it returns | 1 | 2 | 5 | 10 | 21 | 45 | 90 | 180 |

- A wrong answer, "I do not know" and "I guessed" bring it back the next day.
- A question counts as **known** from the fourth right answer in a row.
- Wrong questions come again at the end of the same session until they are right. These repeats are not counted.
- A day has the questions that are due plus 10 new ones (choose none, 5, 10, 20 or 30). A session asks 20 at most.
- Practice of a subject counts like any other answer.
- **Often wrong** lists questions asked three times or more, wrong in at least one of three, and not known by now.

The days follow the ship's date, as in the planner.

## Charts

- Answers a day for the last 14 days, right and wrong. Tap a day, or use the arrow keys, to read it.
- Each subject: known, learning and not asked yet, with the share of right answers of the last 30 days.

## Left out

- A timed mock examination with a pass mark.
- A reminder to study.
- The other parts of plan section 6.8 (COLREGs in motion, the library of summaries): they wait until the owner asks.
