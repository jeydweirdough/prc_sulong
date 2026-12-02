# B02 Exam Selection: Screen Design Evaluation

**Status:** low-fi, awaiting approval
**Wireframe:** [../wireframes/index.html?screen=b02](../wireframes/index.html?screen=b02) (7 states, mobile, tablet and desktop)

## 1. Mandatory evaluation

| Item | Decision |
|---|---|
| **Screen name** | B02 Exam Selection (root of the Exams tab) |
| **Purpose** | Lets the learner pick how to study. It makes the differences between the four modes clear enough to choose without trial and error. |
| **User objective** | "Choose the right kind of session for how much time and pressure I want today." |
| **Primary action** | Choose a mode. There is one highlighted choice: the **Recommended** mode, which comes from the same recommendation engine as Home's Next Step. If an attempt is live, **Resume Exam** becomes the primary action. |
| **Secondary actions** | The other modes, the track's **Change** link (opens Settings, B21) and **Offline Library** (B22). |
| **Essential information** | The learner's track; for each mode, its timing, feedback, hints, XP and attempt limit; why a mode is unavailable; Review items due; downloaded sets. |
| **Entry points** | The Exams tab, "Choose Another" on B01, and Back from B03, B10 and B11. |
| **Exit points** | Practice goes to **B10 Practice** (subject and topic sets, downloadable). Challenge goes to **B03 Subject Selection**. Mock Board Exam goes to **B03** (exam part). Review goes to **B11 Review**. Also B21, B22 and B05 (through Resume). |
| **Applied UX laws** | Hick: four options, one recommended. Jakob: plan-comparison table on desktop, list rows on mobile. Fitts: full-row targets of at least 104 px. Gestalt: rule facts are grouped the same way in every mode (similarity). Miller: three facts per mode on mobile. |
| **Applied psychology** | Self-determination theory: autonomy through four real choices, with the recommendation framed as a suggestion. Self-efficacy: Practice comes first, so lower-stakes options lead. Ethical gamification: XP is shown plainly with no scarcity framing. Attempt limits are stated as facts, not countdown pressure. |
| **Intended emotion** | Clarity and control. |

## 2. Layout

### Mobile, in reading order

1. Top bar.
2. Offline strip (when offline).
3. "Exam Selection" with "Preparation builds confidence." and a line reading "Your track: Secondary · English **Change**".
4. Resume strip, only when an attempt is live.
5. **Mode list.** One full-row link per mode. Each row has:
   - the name, plus a Recommended tag on one mode;
   - a one-sentence description;
   - three facts with icons (timing, feedback, XP);
   - a status line (sets downloaded, attempts left or items due);
   - when blocked, the reason.
6. **Offline Library** row.
7. A note that Mock Board Exams follow the PRC weighting and that scores are practice results, not LET results.
8. Bottom navigation, with Exams current.

### Desktop (1200 px and up)

The list becomes a **comparison table**:

- **Columns:** Practice, Challenge, Mock Board Exam and Review.
- **Rows:** Timing, Feedback, Hints, XP and Attempts.
- A status row and a **Choose** button for each column. Only the recommended column's button is filled.

Learners compare modes side by side, as they would compare plans, instead of reading four paragraphs. The track line aligns to the right of the heading.

### Tablet

Same as mobile, using the icon rail.

## 3. Essential design decisions

1. **Modes are told apart by their rules, not by icons.** No same-size icon cards. Each mode shows exactly what changes (timing, feedback and XP) so the learner understands what a mode means before entering it. This sets expectations for the pressure ahead, which is a stated emotional goal for exams.
2. **One recommendation, matching Home.** Challenge is tagged Recommended because Home's Next Step recommends it. The two screens never disagree.
3. **Blocked modes stay visible with the reason.** Hiding them would make the navigation change shape. The reasons are "Needs a connection", "Finish your current exam first", "Available after your first exam" and "No attempts left. Next on Dec 1".
4. **One live timed attempt at a time (proposed rule).** While a Mock Board Exam or Challenge is running against the server timer, the other timed modes are blocked. Practice and Review stay open.
5. **The mode determines the next screen.** Practice goes to B10, because Practice is set-based and downloadable. Review goes to B11, because it is a personal set with no subject choice needed. Only Challenge and Mock Board Exam go through B03.
6. **The track is visible and changeable,** because every exam shown depends on it. Learners with an Elementary track and no specialization will see their Mock Board Exam parts limited to General Education and Professional Education in B03.
7. **The PRC disclaimer sits close to the exams.** "Scores are practice results, not LET results" appears near the place where pressure starts.

## 4. Content

| Mode | Description | Facts (mobile) | Status line |
|---|---|---|---|
| Practice | Learn at your own pace. See the answer after each question. | Untimed · Instant feedback · +100 XP per set | 3 sets downloaded |
| Challenge | Timed sets that build speed and accuracy. | Timed per set · Score at the end · +10 XP per correct answer | (none) |
| Mock Board Exam | One board exam part under real conditions. | Strict · 2 to 3.5 hours · Results after submission · +300 XP if passed | 2 of 3 left this month |
| Review | Revisit questions you missed, spaced over time. | Untimed · Instant feedback · +10 XP per correct answer | 24 questions due today |

- **Durations** of 2 to 3.5 hours come from the PRC program (see `docs/requirements/let-exam-rules.md`).
- **XP values and attempt limits** are sample values that admins configure.
- **Desktop table rows:** Timing, Feedback ("After each answer", "At the end", "After submission"), Hints ("Available" or "None"), XP and Attempts.
- **Footer:** "Mock Board Exams follow the PRC weighting for your track. Scores are practice results, not LET results."

## 5. States

| State | Behaviour |
|---|---|
| **Default** | Four modes, with one recommended. |
| **First visit** | Review is disabled: "Available after your first exam." |
| **Exam in progress** | The Resume strip shows first. Challenge and Mock Board are disabled: "Finish your current exam first." |
| **No attempts left** | Mock Board is disabled: "No attempts left. Next on Dec 1." The limit and reset period come from C11. |
| **Offline** | Challenge and Mock Board are disabled: "Needs a connection." Practice reads "3 sets available offline". Offline Library becomes the main path. |
| **Loading** | Four skeleton rows. The track line shows a skeleton. |
| **Error** | "We couldn't load your exams. Check your connection and try again." with a **Try Again** button. |

## 6. Accessibility

- Each mobile row is a single link with a full accessible name: "Challenge. Timed sets that build speed and accuracy. Choose a subject."
- Disabled rows use `aria-disabled` and state their reason in visible text.
- The desktop table has a caption, row headers and column headers. Each **Choose** button carries the mode name in its accessible label.
- Status is never shown by color alone. "Recommended" is a text tag.

## 7. Decisions for sign-off

1. **One live timed attempt at a time.** Proposed above.
2. **Practice goes to B10 and Review goes to B11, skipping B03.**
3. **XP is shown on the mode list.** Keep it, or move it to B04 only to keep the focus on learning? I recommend keeping it, because it is factual and small.
4. **Attempt limit wording.** "2 of 3 left this month" assumes admins set a period-based limit in C11.
