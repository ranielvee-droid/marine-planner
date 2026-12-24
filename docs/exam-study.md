# Exam study

Built 24 Dec 2026, after the owner said "Next phase, build the exam study" (plan section 6.8). Screens: `/study`
(overview), `/study/session` (questions one by one), `/study/questions` (the bank) and `/study/exam` (mock exams, below).
Rules: `src/domain/study.ts` and `src/domain/studyExam.ts`. Record: tables `study_question`, `study_progress` and
`study_answer` (schema v8) and `study_exam` (schema v9), all in the backup.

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

## Mock exam

Built 24 Dec 2026. The owner asked for a timed mock exam and left every decision to the builder, so each choice below
can still be changed.

| Exam | Questions | Time | Subjects |
|---|---|---|---|
| Full | 60 | 90 min | 10 from each |
| Short | 30 | 45 min | 5 from each |
| One subject | 20 | 30 min | the one you choose |

- **A minute and a half a question.** With fewer questions available the time shrinks with them. These are not the
  numbers of an official examination.
- **Pass mark:** 60, 70, 75 or 80 %, first set to 70. It is the officer's own target and the screen says so. Each exam
  keeps the mark it was taken with. The score is rounded down, so 69.9 % never reads as a pass at 70.
- **Which questions:** drawn at random, those that were never in an exam first, then those whose last exam is longest
  ago. Own questions take part when they have wrong answers. Questions taken out and cards do not.
- **During the exam** nothing says whether an answer is right. Go back and forth, change answers, mark a question for
  later, jump from the overview. Tablets show the overview beside the question, phones behind a button.
- **The clock runs by the time of day.** It goes on when the exam is left or the app is closed. The last five minutes
  turn amber with words. When the time is up the exam is handed in as it stands, also when the app was closed: it is
  then marked the next time the app opens, with the end of its time as the time it was finished.
- Each answer is stored at once. There is one exam at a time. Leaving it is not giving up: Exam study and Home lead
  back to it, at the first question without an answer. "Cancel exam" deletes it, after asking.
- **The result:** the score, passed or not, time used, right, wrong and not answered for each subject, and every
  question with both answers and the explanation. A result can be deleted (with Undo).
- **It does not touch the daily study.** An exam changes nothing about when a question returns, and is not in the
  "Your answers" chart. "Study the missed questions" starts a normal practice session with them (20 at a time).
- The chart shows the last ten exams, each with the pass mark it was measured against.

## Charts

- Answers a day for the last 14 days, right and wrong. Tap a day, or use the arrow keys, to read it.
- Each subject: known, learning and not asked yet, with the share of right answers of the last 30 days.

## Left out

- A reminder to study.
- The COLREGs in pictures and motion have their own page: `docs/colregs.md`. The rest of plan section 6.8 (buoyage,
  flags, Morse, weather, search and rescue) waits until the owner asks.
