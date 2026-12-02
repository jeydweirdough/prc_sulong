# Content & Microcopy Guidelines

This is the single source for user-facing strings. In code, these strings live in one `content/` module (terminology, messages and status labels), so every screen reuses the same wording.

## 1. Approved terminology (binding)

| Use | Never use |
|---|---|
| Learner | Player |
| Overview | Player Dashboard |
| Challenge | Battle |
| Start Exam | Start Battle |
| Exam Selection | Battle Selection |
| Exam Overview | Battle Preparation |
| Examination | Examination Arena |
| Mock Board Exam | Boss Battle |
| Practice | Training Grounds |
| Review | Recovery Mode |
| Exam Results | Battle Results |
| Daily Goals / Weekly Goals | Daily Quests / Weekly Quests |
| XP | Experience Points |
| Rewards | Reward Center |
| Exam History | Game History |
| Time's Up | Game Over |
| Needs Improvement | Defeated |
| Passed | Victory |

## 2. Terms approved with B01 (2026-11-29)

These terms are now binding, alongside the list in §1.

| Term | Where | Why |
|---|---|---|
| **Exam Readiness** | B01 and B17 section heading | Names the academic estimate and keeps it separate from "Progress" (XP). |
| **Recent Exams** | B01 section heading | Shorter than "Recent Examination Activity". It links to Exam History. |
| **Recommended Review** | B01 section heading | Taken directly from the brief's Overview requirements. |
| **Your Progress** | B01 section heading | The gamification group (level, rank, XP, streak). |
| **Resume Exam** | NextStepCard (in-progress variant) | The action label for an interrupted attempt. |
| **Exam in progress** | NextStepCard and the persistent strip | Status label. |
| **Estimated range** | ReadinessEstimate | Wording that avoids implying a prediction. |
| **Passing mark** | ReadinessEstimate | Admin-configured threshold. The LET default must be verified with PRC. |

## 3. Motivational messages (one per context, never rotating)

| Context | Message |
|---|---|
| Onboarding | Your future begins with preparation. |
| Sign In | One step closer to your license. |
| **Overview** | **Small progress is still progress.** |
| Exam Selection | Preparation builds confidence. |
| Exam Overview | Trust what you've learned. |
| Mock Board Exam | Prepare with purpose. Perform with confidence. |
| Examination | Stay focused. One question at a time. (Shown once on the start screen only, never during the exam.) |
| Passed | Your preparation is paying off. |
| Needs Improvement | Every attempt is an opportunity to improve. |
| Review | Learn from yesterday. Improve today. |
| Achievements | Every milestone matters. |
| Daily Goals | Consistency creates results. |
| Leaderboard | Compete with who you were yesterday. |
| Rewards | Your effort deserves recognition. |
| Progress | Progress, not perfection. |

**Rule:** at most one motivational message per screen. It sits directly under the screen's heading or greeting, in secondary text, and never in a banner.

## 4. Writing rules

- **Length limits:**
  - headings: 1–4 words;
  - buttons: 1–3 words, verb first ("Start Exam", "Review", "Try Again");
  - descriptions: at most two short sentences;
  - motivational lines: under 12 words.
- **Capitalization:** Title Case for headings, buttons and navigation. Sentence case for descriptions, helper text and errors.
- **Punctuation:** no exclamation marks in system copy and no emojis.
- **Errors:** say what happened and what to do, for example "We couldn't load your goals. Try again." Never blame the learner.
- **Disabled controls:** always say why, for example "Needs a connection" or "Next attempt available Dec 2".
- **Readiness copy:** always "estimate" or "estimated". Never "you will pass", "guaranteed" or "predicted score".
- **Independence:** the line "Sulong is an independent review platform, not affiliated with the PRC." appears in onboarding, sign-in, the footer of B01 and Settings > About.

## 5. Formats

| Item | Format | Example |
|---|---|---|
| Scores | Whole-number percent | 68% |
| Score change | Signed, with the period stated | +4% from last week |
| XP | Thousands separator and the word "XP" | 3,350 XP |
| Counts | "n of m" | 12 of 20 questions |
| Dates (this week) | Weekday | Thu |
| Dates (older) | Mon D | Nov 27 |
| Time left | h:mm:ss under an hour; "1h 12m" in summaries | 1h 12m left |
| Times | 12-hour clock, Philippine time | 8:42 PM |

## 6. Greeting logic (B01)

| Condition | Greeting |
|---|---|
| 05:00–11:59 | Good morning, {first name} |
| 12:00–17:59 | Good afternoon, {first name} |
| 18:00–04:59 | Good evening, {first name} |
| First visit after setup | Welcome, {first name} |
| Return after 7 or more days away | Welcome back, {first name} |

The return greeting carries no guilt. It never says "You've been away" or "You lost your streak".
