# B01 Overview: Screen Design Evaluation

**Status:** low-fi, **approved 2026-11-29**
**Wireframe:** [../wireframes/index.html](../wireframes/index.html) (7 states, mobile, tablet and desktop)

## 1. Mandatory evaluation

| Item | Decision |
|---|---|
| **Screen name** | B01 Overview (Home tab) |
| **Purpose** | Gives direction and motivation: what to do next, how today is going and where the learner stands. |
| **User objective** | "Start the right study session quickly, and see that I'm improving." |
| **Primary action** | **Start Exam** on the recommended exam. If an attempt is live, the primary action is **Resume Exam** instead. There is exactly one filled button on the screen. |
| **Secondary actions** | Choose Another (opens B02), the Daily Goal rows (go to their activity), Review per topic (B11), Recent exam rows (B08), and the links Weekly Goals, Analytics, View All and Exam History. The Progress strip opens Rewards, and the bell opens Notifications. |
| **Essential information** | Greeting and message; level, rank, XP to the next level and streak; next exam; today's goals; readiness range, average score and change; the two weakest topics; the three latest exams. |
| **Entry points** | App launch (A01 routes here), the Home tab, Back to Home from B08, and the end of Learner Setup (A07). |
| **Exit points** | B04 (through Start Exam), B05 (through Resume Exam), B02, B12/B13, B17, B11, B08, B18, B16, B20, and B22 (when offline). |
| **Intended emotion** | Motivation and direction. Calm, never pressured. |

## 2. Layout

### Mobile (390 px), in reading order

1. **Top bar:** wordmark and notifications bell.
2. **Connectivity strip:** only when offline.
3. **Greeting and the Overview message** ("Small progress is still progress.").
4. **Your Progress strip:** Level, rank tag, XP bar, "N XP to Level X", streak and the week's dots. Tapping it opens Rewards.
5. **Next Step card:** the only primary button.
6. **Daily Goals:** three at most.
7. **Exam Readiness:** range track, average score and change, with "How it's calculated" expanding inline.
8. **Recommended Review:** two topics.
9. **Recent Exams:** three rows.
10. **Independence statement.**
11. **Bottom navigation:** Home, Exams, Progress, Rewards and Profile.

The greeting, Progress strip and Next Step card all fit in the first viewport, and Daily Goals starts above the fold.

### Tablet (768 to 1199 px)

- An 80 px icon rail replaces the bottom navigation.
- Content is a single column, 720 px at most.
- Card buttons sit inline instead of full width.

### Desktop (1200 px and up)

- A 240 px sidebar.
- Two columns at roughly 60/40:
  - **Left (doing):** Next Step, Daily Goals, Recent Exams.
  - **Right (standing):** Exam Readiness, Recommended Review.
- The greeting spans the left column and the Progress strip sits beside it on the right.
- The DOM order stays the mobile reading order, so keyboard and screen-reader order matches what a phone user sees.

## 3. Essential design decisions

1. **XP and readiness are visually separated.** XP, level, rank and streak live in one compact strip. Readiness gets a full section with a range, the evidence behind it and a disclosure. The difference in size and weight carries the brief's rule that XP must never read as proof of readiness. This applies common region from Gestalt.
2. **One primary action, which adapts to state.** A live attempt always outranks a recommendation (L4 recovery). The recommendation shows one exam with a reason, and Choose Another keeps the learner in control (autonomy in self-determination theory). This applies Hick's law.
3. **Readiness is shown as a range, not a single score.**
   - "64–70% estimated range" sits on a 0–100 track with the passing mark drawn as a dashed tick.
   - The track shows the gap to the passing mark honestly, without alarming language.
   - The evidence count and the "not a prediction" statement sit one tap away in an inline disclosure, not a modal.
   - The section stays locked until real data exists. No fake number is shown on day one.
4. **Goals use the goal-gradient effect.** Each row shows "12 of 20" plus a bar, its XP value and a done state with a text equivalent. Three goals at most (Miller and Hick). Each row links straight to the activity that advances it.
5. **Endowed progress is genuine.** On a first visit, "Complete Learner Setup" shows as done, because it really is. It carries no XP, because XP for setup isn't in the approved XP table.
6. **The streak never punishes.** Missed or rest days show as empty dots. There are no "don't lose your streak" messages and no warning colors. The rest-day policy is an open decision (§6).
7. **Status is never shown by color alone.** "Passed" and "Needs Improvement" are text, goals have check icons plus "Done", and the current navigation item uses icon, weight and an indicator bar.
8. **Thumb reach and target size (Fitts).** The primary button is 48 px tall and full width on mobile. Rows and links are at least 44 px. The bottom navigation sits in the thumb zone. Inline "View all" style links have padded hit areas.
9. **Familiar patterns (Jakob).** Bottom tabs on mobile, a sidebar on desktop, a bell for notifications and lists with chevrons for drill-in. Nothing here needs to be learned.
10. **No decorative elements.** No banners, illustrations, rotating tips, celebration animation or hero KPI tiles. Every element maps to a purpose: guide, motivate, measure, enable action or protect (the disclaimer).

## 4. Content and microcopy

| Element | Copy |
|---|---|
| Greeting | "Good evening, Andrea" or "Welcome, Andrea" (first visit). See content-guidelines §6. |
| Message | Small progress is still progress. |
| Progress strip | "Level 7", "Silver", "150 XP to Level 8", "5-day streak". First visit: "Level 1", "Recruit", "100 XP to Level 2", "Start a streak". |
| Next Step (recommended) | Tag: "Challenge". Title: "Professional Education Challenge". Details: "50 items", "60 minutes". Reason: "Builds on your Nov 26 Challenge." Buttons: **Start Exam**, Choose Another. |
| Next Step (first visit) | "General Education Practice". Details: "20 questions", "Untimed". Reason: "A gentle start. See the answer after each question." |
| Next Step (in progress) | Tag: "Exam in progress". Title: "Mock Board Exam · General Education". Timer: "1:12:40 time left". Progress: "64 of 150 answered". Note: "Your answers are saved. The timer keeps running while you're away." Button: **Resume Exam**. |
| Next Step (expired) | "Time's Up. Your exam was submitted." Button: **View Results**. |
| Next Step (offline) | "Challenges need a connection." Buttons: **Practice Offline** (enabled) and Start Exam (disabled). |
| Daily Goals | Heading "Daily Goals". Meta: "1 of 3 done" or "All done for today". Link: "Weekly Goals". Rows: "12 of 20", "Done", "+50 XP", "50 XP earned". |
| Goals done | "150 XP earned today. New goals start at midnight." |
| Exam Readiness | Heading "Exam Readiness". Meta: "Secondary · English". Link: "Analytics". Values: "64–70%", "estimated range", "Passing mark 75%". Stats: "Average score 68% (last 5 exams)" and "Change +4% (from last week)". Disclosure: "How it's calculated", which reads "Based on 6 exams and 412 answers in your track. Recent Mock Board Exams count most." and "This is an estimate, not a prediction of your LET result." |
| Readiness locked | "Take 1 Mock Board Exam to see your estimate. It uses your real results only." Link: "Browse Mock Board Exams". |
| Recommended Review | Heading "Recommended Review". Note: "From your last 5 exams." Row: "Assessment of Learning", "Professional Education", "48% accuracy · 14 questions". Button: **Review**. |
| Review empty | "After your first exam, topics to strengthen will appear here." |
| Recent Exams | Heading "Recent Exams". Link: "Exam History". Row: "Mock Board Exam", "General Education · Nov 27", "72%", "Needs Improvement". |
| Recent empty | "No exams yet. Your results will appear here after your first session." |
| Offline strip | "**You're offline.** Showing data from 8:42 PM. 1 session waiting to sync." |
| Section error | "We couldn't load your readiness estimate." Button: **Try Again**. |
| Footer | Sulong is an independent review platform, not affiliated with the PRC. |

## 5. States

| State | Behaviour |
|---|---|
| **Loading** | The greeting renders immediately from the session. Every section shows a skeleton with its final geometry. Pulse animation only when reduced motion is not requested. `aria-busy` is set on each loading section. |
| **First visit (empty)** | Real endowed progress (setup done). The primary card offers a gentle Practice. Readiness, Review and Recent explain how to unlock them, each in one sentence. |
| **Returning (default)** | As specified above. |
| **Exam in progress** | The Resume card replaces the recommendation. The time left comes from the server deadline, not the device clock. |
| **Expired while away** | The card shows "Time's Up" and offers View Results (B08). |
| **Offline** | Cached data is shown with its age. Challenge and Mock Board are disabled with the reason. Practice Offline becomes the primary action. Review is enabled for downloaded topics only and shows "Needs a connection" on the others. The sync queue count shows in the strip. |
| **Section error** | Errors are isolated per section, with Try Again. The other sections stay usable. A whole-page error only occurs when there is no cache and no network. |
| **Success (goals done)** | Static checked rows and an XP total line. No confetti, modal or toast. |
| **Disabled** | Every disabled control shows its reason next to it (offline, or no attempts left). |

## 6. Accessibility

- **Landmarks and headings:** `header`, `nav` (labelled "Primary"), `main` and one `h1` (the greeting). Each section has an `h2`.
- **Readiness track:** `role="img"` with an accessible label that reads "Estimated range 64 to 70 percent. Passing mark 75 percent."
- **Progress values:** stated in text ("12 of 20"). The bars are presentational.
- **Disabled controls:** use `aria-disabled` and stay focusable, so screen-reader users hear the reason through `aria-describedby`.
- **Focus:** a 2 px outline with 2 px offset. Tab order follows the mobile reading order at every breakpoint.
- **Timer:** no live announcements on Home. The timer only announces inside B05, at configured thresholds.
- **Contrast:** wireframe grays are at least 4.5:1 for text. Final tokens must keep this.
- **Reduced motion:** no transitions at all, except the disclosure chevron and the skeleton pulse, and both are disabled under reduced motion.

## 7. Decisions (resolved at review)

1. **Passing mark.** Verified as a 75% general weighted average with no part below 50% (see `docs/requirements/let-exam-rules.md`). The value stays admin-configured. B01 shows the 75% average. B17 shows the 50% floor for each part.
2. **Readiness.** Unlocks after 1 Mock Board Exam and is shown as a range. The formula, which must use the PRC weights and the 50% floor, is decided in Phase 3.
3. **Level curve.** Configured by admins in C14. The design just displays "N XP to Level X".
4. **Streak.** Rest days keep the streak alive.
5. **New terms.** Approved.
6. **Start Exam.** Opens B04 Exam Overview first.
7. **Next Step logic.** Priority order: live attempt, then an expired attempt whose results haven't been seen, then the weakest recommended activity, then the next incomplete daily goal.

## 8. Purpose check (brief §3)

| Element | Purpose | If removed |
|---|---|---|
| Greeting and message | Motivate | Home feels transactional and the time context is lost. |
| Progress strip | Reward and motivate | The goal-gradient cue to the next level disappears. |
| Next Step card | Guide and enable action | Learners must choose from B02 every time (Hick). |
| Daily Goals | Guide and motivate | No daily structure (goal-setting theory). |
| Exam Readiness | Measure and inform | Learners can't see where they stand academically. |
| Recommended Review | Educate and guide | Weak areas stay invisible until the Progress tab. |
| Recent Exams | Inform | A two-tap path to recent results is lost. |
| Independence statement | Protect | Fails the brief's legal and clarity requirement. |
