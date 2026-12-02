# User Journeys

Each journey lists its trigger, steps (with screens), the target emotion and the failure branches the design must handle. Screen codes refer to [information-architecture.md](information-architecture.md).

---

## Learner journeys

### L1: First run to first exam

**Emotion:** hope, then confidence.

1. **A01 Splash:** no session, so the learner goes to **A02 Onboarding**. Three short panels: what Sulong is, how exam modes work, and that Sulong is independent and not affiliated with the PRC. Message: "Your future begins with preparation."
2. **A04 Sign Up**, then **A06 Email Verification**. The learner can keep the verification screen open while checking email. A resend link is available.
3. **A07 Learner Setup:** choose a track (Elementary with an optional specialization, or Secondary plus a major), an optional target exam date and a daily goal size.
4. **B01 Overview (first visit):**
   - One goal is already genuinely complete: "Complete Learner Setup" (endowed progress, which is real and not fabricated).
   - The primary card recommends a short Practice set.
   - Readiness shows how to unlock it instead of a fake number.
5. **B04 → B05 → B08:** the learner finishes the first Practice. Results recognise the first completed session.

**Failure branches:**

- The verification email doesn't arrive: resend, with a cooldown timer.
- The learner abandons setup: the next sign-in resumes at A07.
- The learner is offline during sign-up: the form is blocked with "Sign up needs a connection."

### L2: Daily study session (the core loop)

**Emotion:** motivation and direction.

1. Open the app at **B01**. The greeting and today's goals are visible in the first viewport.
2. Tap the primary card's **Start Exam**, which opens **B04 Exam Overview**, then **Start**. Alternatively, tap a Daily Goal row, which deep-links to the activity that advances it.
3. **B05** for the session, then **B08 Exam Results.** Results show the score, XP earned and any goal progress.
4. **Back to Home** shows the updated goals. Any newly completed goal shows a static checked state with its XP, not an animation.

**Failure branches:**

- The connection drops mid-Practice: the session continues offline and syncs later.
- The learner leaves mid-session: the progress persists and Home shows **Resume**.

### L3: Mock Board Exam (realistic simulation)

**Emotion:** preparedness, then focus under realistic pressure, then understanding.

1. **B02 Exam Selection:** choose Mock Board Exam.
2. **B03 Subject Selection:** for example General Education, Professional Education or the learner's Specialization.
3. **B04 Exam Overview:** rules, item count, duration, passing requirement, attempts left and the connection requirement. Message: "Trust what you've learned."
4. **Start** creates a server attempt with a server deadline, and the **B05 Examination** focus shell opens.
   - Answers auto-save, and the learner can mark questions for review.
   - **B06 Question Navigator** shows answered, unanswered and marked questions.
5. **Submit** opens **B07 Submission Confirmation**, listing unanswered and marked counts. Then **B08 Exam Results.**
6. **B09 Answer Review:** correct answers and explanations are released only after submission.

**Failure branches:**

- **The timer expires:** "Time's Up" appears, the attempt is auto-submitted by the server and the learner goes to B08.
- **The app is closed or refreshed:** on return, Home shows **Resume Exam** with the server's remaining time.
- **The connection drops mid-exam:** answers queue locally, a header indicator shows "Saving offline" and the queue syncs on reconnect. The deadline stays server-side.
- **No attempts remain:** B04 shows the Start button disabled with the reason and the date of the next available attempt.

### L4: Interrupted exam recovery

**Emotion:** reassurance.

1. The learner closes the browser mid-Mock Board Exam.
2. On reopen, **A01** routes to **B01**. The primary card becomes "Exam in progress": answered count, time left from the server and a **Resume Exam** button.
3. One tap returns the learner to **B05** at the last question viewed.

**Failure branch:** if the deadline passed while away, the card says "Time's Up. Your exam was submitted." and offers **View Results**.

### L5: Recovery after Needs Improvement

**Emotion:** improvement and recovery, never shame.

1. **B08** shows Needs Improvement with "Every attempt is an opportunity to improve." The weakest topics are listed with a **Review** action.
2. **B11 Review** offers a personalised set from the incorrect answers and weak competencies.
3. Spaced repetition re-surfaces the items on later days through Home's **Recommended Review**.

### L6: Offline practice

**Emotion:** control.

1. While online, the learner downloads a practice set from **B10** or **B22**.
2. Offline, Home shows an offline strip. Mock Board and Challenge are disabled with the reason shown, and **Practice Offline** opens B22.
3. The learner completes the practice offline. Answers are stored in IndexedDB and the sync queue counter shows "3 sessions waiting to sync".
4. On reconnect, the queue syncs with duplicate-safe idempotent submissions. XP is awarded by the server after verification and is never shown as final while it is pending.

### L7: Tracking progress

**Emotion:** confidence and self-awareness.

1. **Progress tab → B17 Performance Analytics:**
   - the readiness estimate, with "How it's calculated";
   - subject and topic mastery;
   - trends and personal bests.
2. Drill into a weak topic, which opens **B11 Review**.
3. **B18 Exam History → B08 → B09:** revisit any past attempt.

### L8: Rewards and recognition

**Emotion:** recognition and satisfaction.

1. **B08** shows the XP earned and any newly unlocked achievement as one quiet line.
2. **Rewards tab → B16:**
   - level and rank progress;
   - the next milestone ("150 XP to Level 8");
   - unlocked rewards.
3. **B14 Achievements** shows earned achievements and the requirements for locked ones. Nothing is hidden or random (no gambling mechanics).
4. **B15 Leaderboard** is opt-in. When enabled it defaults to the personal-best view: "Compete with who you were yesterday."

---

## Administrator journeys

### D1: Author and publish a question

1. **C06 Question Bank**, then **New question**.
2. **C07 Question Editor:**
   - stem and choices (configurable count);
   - the correct answer and an explanation;
   - subject, topic, competency and difficulty;
   - tags and source or reference.
   - The question is saved as **Draft**, and validation runs inline.
3. **Publish** creates version 1. A later edit creates a new version, and past attempts keep the version they used.

**Failure branches:**

- Possible duplicate detected: the editor shows a side-by-side comparison before saving.
- The question has no source: Publish is blocked until a source or reference is added.

### D2: Bulk import

1. **C08 Question Import:** upload CSV or Excel, map columns and preview.
2. Validation report: rows that are valid, have warnings (possible duplicates) or have errors (with the row and field).
3. Import valid rows as **Draft**. The import runs as a background job with a progress indicator, and an audit log entry is written.

### D3: Build and schedule an exam

1. **C09 Exam Management**, then **New exam**.
2. **C10 Exam Builder:**
   - mode;
   - question pool rules (by subject, topic, competency and difficulty) or a fixed selection;
   - subject weighting.
3. **C11 Exam Settings:**
   - duration;
   - passing score and per-subject minimums;
   - attempt limits;
   - randomization and hints (Practice only);
   - feedback policy.
4. Preview as a learner, then **Publish**. The configuration snapshot is versioned.

### D4: Configure XP and rewards

1. **C18 Rewards → C14 XP Configuration:**
   - XP value per event;
   - anti-exploit caps: daily XP cap per activity, and no XP for retaking an already-passed identical set within N days.
2. **C15 Rank Management:** rank names and thresholds.
3. Changes show their impact ("12 learners would change rank"), are effective from a set date and are written to the audit log.

### D5: Monitor a live exam

1. **C12 Exam Monitoring:** live attempts, time remaining and integrity flags (for example repeated focus loss or large clock drift).
2. Open an attempt for read-only detail. Interventions are limited to configured actions, for example extending time for a documented reason, and every action is audit-logged.
